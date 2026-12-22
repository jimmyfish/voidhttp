//! Connecting: open the link, CONNECT, wait for CONNACK, then hand over to the session.

use tokio::{sync::mpsc, time::Instant};

use crate::session::until_close;

use super::{
    link::{hint_for, open_link, Failure, Link},
    opts::{Opts, Target},
    packet::{self, Packet},
    session::Session,
    types::{ConnInfo, MqttEvent, SubRequest, UserProp},
    Cmd, Emit, MAX_IN,
};

// ---------- connecting ----------

/// Opens the link, sends CONNECT, waits for CONNACK, subscribes and runs the session. Every
/// outcome ends in exactly one Failed or Close event. Close on `rx` while connecting stops it.
pub(super) async fn connect_and_run(
    t: &Target,
    opts: &Opts,
    subs: &[SubRequest],
    rx: &mut mpsc::Receiver<Cmd>,
    emit: Emit<'_>,
) {
    run_over(open_link(t, opts), t, opts, subs, rx, emit).await
}

/// connect_and_run over whatever link `open` makes (tests hand in an in-memory one).
pub(super) async fn run_over(
    open: impl std::future::Future<Output = Result<(Link, Option<String>), Failure>>,
    t: &Target,
    opts: &Opts,
    subs: &[SubRequest],
    rx: &mut mpsc::Receiver<Cmd>,
    emit: Emit<'_>,
) {
    let started = Instant::now();
    let fail = |f: Failure| {
        let hint = f.hint.clone().or_else(|| hint_for(&f, t, opts));
        emit(MqttEvent::Failed {
            stage: f.stage,
            broker: t.addr(),
            message: f.message,
            hint,
            code: f.code,
            elapsed_ms: started.elapsed().as_millis() as u64,
        });
    };
    let setup = async {
        let (mut link, ip) = open.await?;
        let hs = handshake(&mut link, opts).await?;
        Ok::<_, Failure>((link, ip, hs))
    };
    // Disconnect while connecting stops it; publishes before the broker said yes have nowhere to go
    let res = tokio::select! {
        r = setup => r,
        _ = until_close(rx) => {
            emit(MqttEvent::Close { by: "client", code: None, reason: "Cancelled".into(), elapsed_ms: started.elapsed().as_millis() as u64 });
            return;
        }
    };
    let (link, ip, hs) = match res {
        Ok(x) => x,
        Err(f) => return fail(f),
    };
    let mut info = conn_info(t, opts, &hs.ack, started);
    info.ip = ip;
    let session = Session::new(link, opts, &hs, info.keep_alive);
    emit(MqttEvent::Connected { info });
    session.run(subs, rx, emit).await;
}

/// The broker's yes, and what came with it.
pub(super) struct Handshake {
    pub(super) ack: packet::ConnAck,
    /// bytes read after CONNACK: queued or retained messages often share its TCP segment or frame
    pub(super) rest: Vec<u8>,
    /// when CONNECT went out: the broker's keep-alive clock starts there
    pub(super) connect_sent: Instant,
}

/// CONNECT, then the broker's CONNACK. A CONNACK that says no is a "refused" Failure.
pub(super) async fn handshake(link: &mut Link, opts: &Opts) -> Result<Handshake, Failure> {
    let v = opts.version;
    let within = |what: &str| format!("Timed out after {} ms {what}", opts.timeout.as_millis());
    tokio::time::timeout(opts.timeout, link.write(opts.connect_packet().encode(v)))
        .await
        .map_err(|_| Failure::new("mqtt", within("sending CONNECT")))?
        .map_err(|e| Failure::new("mqtt", format!("Sending CONNECT failed: {e}")))?;
    let connect_sent = Instant::now();
    let mut buf = Vec::new();
    let wait = async {
        loop {
            match packet::decode(&buf, v, MAX_IN) {
                Ok(Some((p, used))) => {
                    buf.drain(..used);
                    return Ok(p);
                }
                Ok(None) => {}
                Err(e) => return Err(Failure::new("mqtt", e.to_string())),
            }
            match link.read(&mut buf).await {
                Ok(true) => {}
                Ok(false) => {
                    return Err(Failure::new(
                        "mqtt",
                        "The broker closed the connection without answering CONNECT",
                    ))
                }
                Err(e) => {
                    return Err(Failure::new(
                        "mqtt",
                        format!("The connection broke before CONNACK: {e}"),
                    ))
                }
            }
        }
    };
    let first = tokio::time::timeout(opts.timeout, wait)
        .await
        .map_err(|_| Failure::new("mqtt", within("waiting for CONNACK")))??;
    let ack = match first {
        Packet::ConnAck(a) => a,
        Packet::Disconnect(d) => {
            return Err(Failure {
                stage: "refused",
                message: format!(
                    "DISCONNECT 0x{:02X} {}{}",
                    d.code,
                    packet::reason(d.code),
                    d.props
                        .reason_string
                        .map(|r| format!(": {r}"))
                        .unwrap_or_default()
                ),
                hint: None,
                code: Some(d.code),
            })
        }
        Packet::Auth(_) => {
            return Err(Failure {
                stage: "refused",
                message: "The broker started enhanced authentication (AUTH)".into(),
                hint: None,
                code: Some(0x8C),
            })
        }
        other => {
            return Err(Failure::new(
                "mqtt",
                format!("The broker answered CONNECT with {}", other.name()),
            ))
        }
    };
    if ack.code != 0 {
        let mut message = format!(
            "CONNACK 0x{:02X} {}",
            ack.code,
            packet::connack_reason(v, ack.code)
        );
        if let Some(r) = &ack.props.reason_string {
            message.push_str(&format!(": {r}"));
        }
        if let Some(s) = &ack.props.server_reference {
            message.push_str(&format!(" · use {s}"));
        }
        return Err(Failure {
            stage: "refused",
            message,
            hint: None,
            code: Some(ack.code),
        });
    }
    Ok(Handshake {
        ack,
        rest: buf,
        connect_sent,
    })
}

fn conn_info(t: &Target, opts: &Opts, ack: &packet::ConnAck, started: Instant) -> ConnInfo {
    let p = &ack.props;
    let assigned = p.assigned_client_id.clone();
    ConnInfo {
        broker: t.addr(),
        ip: None,
        transport: t.transport().into(),
        path: t.ws.then(|| t.path.clone()),
        version: opts.version.label().into(),
        client_id: assigned.clone().unwrap_or_else(|| opts.client_id.clone()),
        random_id: opts.random_id,
        assigned_id: assigned.is_some(),
        clean_start: opts.clean_start,
        keep_alive: p.server_keep_alive.unwrap_or(opts.keep_alive),
        server_keep_alive: p.server_keep_alive.filter(|k| *k != opts.keep_alive),
        session_expiry: p.session_expiry.unwrap_or(opts.session_expiry),
        session_present: ack.session_present,
        username: opts.username.clone(),
        will: opts.will_label(),
        max_qos: p.max_qos,
        retain_available: p.retain_available.map(|b| b == 1),
        wildcards: p.wildcard_available.map(|b| b == 1),
        shared: p.shared_available.map(|b| b == 1),
        sub_ids: p.sub_ids_available.map(|b| b == 1),
        receive_max: p.receive_max,
        max_packet_size: p.max_packet_size,
        topic_alias_max: p.topic_alias_max,
        response_info: p.response_info.clone(),
        reason: p.reason_string.clone(),
        user: p
            .user
            .iter()
            .map(|(k, v)| UserProp {
                key: k.clone(),
                value: v.clone(),
            })
            .collect(),
        connect_ms: started.elapsed().as_millis() as u64,
    }
}
