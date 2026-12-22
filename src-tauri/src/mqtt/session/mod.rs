//! The session after CONNACK: publishes, acks, subscriptions, keep-alive and the end of it.

mod incoming;
mod publish;
mod subs;

use std::{
    collections::{BTreeMap, HashMap, HashSet},
    time::Duration,
};

use tokio::{sync::mpsc, time::Instant};

use super::{
    connect::Handshake,
    link::Link,
    opts::{random_u16, Opts},
    packet::{self, Disconnect, Packet, Props, SubOpts, Version},
    types::{MqttEvent, SubRequest},
    Cmd, Emit, MAX_IN,
};

/// A publish of ours waiting for the broker.
pub(super) struct Outgoing {
    pub(super) seq: u64,
    pub(super) sent: Instant,
    /// QoS 2: PUBREC came, PUBREL went, waiting for PUBCOMP
    pub(super) released: bool,
}

pub(super) struct Session {
    pub(super) link: Link,
    pub(super) v: Version,
    pub(super) buf: Vec<u8>,
    pub(super) since: Instant,
    next_pid: u16,
    pub(super) out: HashMap<u16, Outgoing>,
    /// QoS 2 messages received, waiting for the broker's PUBREL
    pub(super) in_q2: HashSet<u16>,
    pub(super) pending_sub: HashMap<u16, Vec<(String, SubOpts)>>,
    pub(super) pending_unsub: HashMap<u16, Vec<(String, SubOpts)>>,
    /// filters subscribed (or on their way), with the options they were sent with
    pub(super) subs: BTreeMap<String, SubOpts>,
    /// filters the broker refused with these options; not sent again until the options change
    pub(super) denied: BTreeMap<String, SubOpts>,
    pub(super) aliases: HashMap<u16, String>,
    pub(super) keep_alive: Duration,
    last_sent: Instant,
    pub(super) ping_sent: Option<Instant>,
    /// from CONNACK (MQTT 5)
    pub(super) max_out: Option<usize>,
    pub(super) receive_max: usize,
    pub(super) max_qos: u8,
    pub(super) retain_ok: bool,
    pub(super) wildcards_ok: bool,
    pub(super) shared_ok: bool,
    /// a write that takes longer than this means the broker stopped reading
    write_limit: Duration,
}

pub(super) enum End {
    Client,
    Server(u8, String),
    Lost(String),
}

impl Session {
    pub(super) fn new(link: Link, opts: &Opts, hs: &Handshake, keep_alive: u16) -> Self {
        let p = &hs.ack.props;
        let now = Instant::now();
        let keep = Duration::from_secs(keep_alive as u64);
        Self {
            link,
            v: opts.version,
            buf: hs.rest.clone(),
            since: now,
            // a resumed session may still hold ids from the last connection: don't start where it did
            next_pid: random_u16(),
            out: HashMap::new(),
            in_q2: HashSet::new(),
            pending_sub: HashMap::new(),
            pending_unsub: HashMap::new(),
            subs: BTreeMap::new(),
            denied: BTreeMap::new(),
            aliases: HashMap::new(),
            keep_alive: keep,
            last_sent: hs.connect_sent,
            ping_sent: None,
            max_out: p.max_packet_size.map(|n| n as usize),
            receive_max: p.receive_max.map(|n| n as usize).unwrap_or(65_535).max(1),
            max_qos: p.max_qos.unwrap_or(2),
            retain_ok: p.retain_available != Some(0),
            wildcards_ok: p.wildcard_available != Some(0),
            shared_ok: p.shared_available != Some(0),
            write_limit: if keep.is_zero() {
                opts.timeout
            } else {
                opts.timeout.max(keep + keep / 2)
            },
        }
    }

    pub(super) fn at_ms(&self) -> u64 {
        self.since.elapsed().as_millis() as u64
    }

    pub(super) async fn run(
        mut self,
        subs: &[SubRequest],
        rx: &mut mpsc::Receiver<Cmd>,
        emit: Emit<'_>,
    ) {
        let end = self.drive(subs, rx, emit).await;
        let elapsed_ms = self.at_ms();
        let event = match end {
            End::Client => {
                let bye = Packet::Disconnect(Disconnect {
                    code: 0,
                    props: Props::default(),
                })
                .encode(self.v);
                let _ = tokio::time::timeout(Duration::from_secs(2), self.link.write(bye)).await;
                MqttEvent::Close {
                    by: "client",
                    code: None,
                    reason: "Disconnected".into(),
                    elapsed_ms,
                }
            }
            End::Server(code, reason) => MqttEvent::Close {
                by: "server",
                code: Some(code),
                reason,
                elapsed_ms,
            },
            End::Lost(reason) => MqttEvent::Close {
                by: "lost",
                code: None,
                reason,
                elapsed_ms,
            },
        };
        let _ = tokio::time::timeout(Duration::from_secs(2), self.link.shutdown()).await;
        emit(event);
    }

    async fn drive(
        &mut self,
        subs: &[SubRequest],
        rx: &mut mpsc::Receiver<Cmd>,
        emit: Emit<'_>,
    ) -> End {
        if let Err(e) = self.sync(subs, emit).await {
            return End::Lost(e);
        }
        loop {
            // drain whole packets already read
            loop {
                match packet::decode(&self.buf, self.v, MAX_IN) {
                    Ok(Some((p, used))) => {
                        self.buf.drain(..used);
                        match self.on_packet(p, emit).await {
                            Ok(None) => {}
                            Ok(Some(end)) => return end,
                            Err(e) => return End::Lost(e),
                        }
                    }
                    Ok(None) => break,
                    Err(e) => {
                        // a broken packet ends the connection; MQTT 5 says why first
                        let code = if matches!(e, packet::Error::TooLarge(_)) {
                            0x95
                        } else {
                            0x81
                        };
                        self.say_bye(code).await;
                        return End::Lost(format!(
                            "The broker sent a packet voidHTTP can't read. {e}"
                        ));
                    }
                }
            }
            let tick = self.next_tick();
            tokio::select! {
                r = self.link.read(&mut self.buf) => match r {
                    Ok(true) => {}
                    Ok(false) => return End::Lost("The broker closed the connection".into()),
                    Err(e) => return End::Lost(format!("The connection broke: {e}")),
                },
                cmd = rx.recv() => {
                    let res = match cmd {
                        Some(Cmd::Publish(p)) => self.publish(p, emit).await,
                        Some(Cmd::Subs(list)) => self.sync(&list, emit).await,
                        Some(Cmd::Close) | None => return End::Client,
                    };
                    if let Err(e) = res {
                        return End::Lost(e);
                    }
                }
                _ = tokio::time::sleep_until(tick) => {
                    if let Some(sent) = self.ping_sent {
                        if sent.elapsed() >= self.ping_wait() {
                            return End::Lost(format!("No answer to the keep-alive ping in {} s", self.ping_wait().as_secs()));
                        }
                    } else if !self.keep_alive.is_zero() && self.last_sent.elapsed() >= self.keep_alive {
                        if let Err(e) = self.write(Packet::PingReq).await {
                            return End::Lost(e);
                        }
                        self.ping_sent = Some(Instant::now());
                    }
                }
            }
        }
    }

    /// How long a PINGRESP may take.
    fn ping_wait(&self) -> Duration {
        self.keep_alive.max(Duration::from_secs(5))
    }

    /// When the keep-alive needs a look next.
    fn next_tick(&self) -> Instant {
        if let Some(sent) = self.ping_sent {
            return sent + self.ping_wait();
        }
        if self.keep_alive.is_zero() {
            return Instant::now() + Duration::from_secs(3600);
        }
        self.last_sent + self.keep_alive
    }

    pub(super) async fn write(&mut self, p: Packet) -> Result<(), String> {
        self.send_bytes(p.encode(self.v), p.name()).await
    }

    /// Writes, or gives up when the broker stops taking bytes (nothing else runs meanwhile).
    pub(super) async fn send_bytes(&mut self, bytes: Vec<u8>, what: &str) -> Result<(), String> {
        match tokio::time::timeout(self.write_limit, self.link.write(bytes)).await {
            Ok(Ok(())) => {
                self.last_sent = Instant::now();
                Ok(())
            }
            Ok(Err(e)) => Err(format!("Sending {what} failed: {e}")),
            Err(_) => Err(format!(
                "The broker stopped taking data: sending {what} stalled for {} s",
                self.write_limit.as_secs()
            )),
        }
    }

    /// MQTT 5: tell the broker why we hang up.
    pub(super) async fn say_bye(&mut self, code: u8) {
        if self.v == Version::V5 {
            let _ = self
                .write(Packet::Disconnect(Disconnect {
                    code,
                    props: Props::default(),
                }))
                .await;
        }
    }

    pub(super) fn pid(&mut self) -> Result<u16, String> {
        for _ in 0..=u16::MAX {
            self.next_pid = self.next_pid.wrapping_add(1);
            let id = self.next_pid;
            if id != 0
                && !self.out.contains_key(&id)
                && !self.pending_sub.contains_key(&id)
                && !self.pending_unsub.contains_key(&id)
            {
                return Ok(id);
            }
        }
        Err("All 65,535 MQTT packet identifiers are in use".into())
    }
}

pub(super) fn ack_event(
    seq: u64,
    ack_ms: Option<u64>,
    ack: Option<String>,
    packet_id: Option<u16>,
    reason: Option<String>,
    error: Option<String>,
    at_ms: u64,
) -> MqttEvent {
    MqttEvent::Message {
        dir: "in",
        kind: "ack",
        topic: None,
        qos: 0,
        retain: false,
        dup: false,
        data: String::new(),
        value_bin: false,
        props: None,
        ack_id: Some(seq),
        ack_ms,
        ack,
        packet_id,
        reason,
        error,
        size: 0,
        at_ms,
    }
}
