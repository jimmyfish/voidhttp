//! Open Socket.IO session loop: Engine.IO heartbeats, namespace join, events, acks and close.

use std::time::{Duration, Instant};

use futures_util::{SinkExt, StreamExt};
use serde_json::Value;
use tauri::ipc::Channel as IpcChannel;
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::{self, Message};

use crate::ws::{self, WsCloser};

use super::{
    packet::{
        decode, encode, fill_placeholders, Packet, ACK, BINARY_ACK, BINARY_EVENT, CONNECT,
        CONNECT_ERROR, DISCONNECT, EVENT,
    },
    types::SioEvent,
    Cmd,
};

pub(super) struct Session {
    pub(super) eio: u8,
    pub(super) nsp: String,
    pub(super) auth: Option<Value>,
}

/// A binary packet waiting for its attachments.
struct Partial {
    packet: Packet,
    bins: Vec<Vec<u8>>,
    size: usize,
}

pub(super) async fn run<S>(
    socket: tokio_tungstenite::WebSocketStream<S>,
    mut rx: mpsc::Receiver<Cmd>,
    events: &IpcChannel<SioEvent>,
    s: Session,
) where
    S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin,
{
    let opened = Instant::now();
    let at = || opened.elapsed().as_millis() as u64;
    let (mut sink, mut stream) = socket.split();
    let send = |text: String| Message::text(text);

    // set by Engine.IO's open packet
    let mut heartbeat: Option<(Duration, Duration)> = None;
    // the server must be heard from before this, or the socket is dead (ping timeout)
    let mut alive_until: Option<tokio::time::Instant> = None;
    // Engine.IO 3: the client pings
    let mut ping: Option<tokio::time::Interval> = None;
    let mut joined = false;
    let mut next_ack: u64 = 0;
    let mut waiting: Vec<(u64, Option<tokio::time::Instant>)> = vec![];
    let mut partial: Option<Partial> = None;
    let mut closer = WsCloser::default();
    // Socket.IO's reason for the close we started, or the server's
    let mut reason: Option<(&'static str, &'static str)> = None;

    macro_rules! start_close {
        ($why:expr, $by:expr) => {{
            reason.get_or_insert(($why, $by));
            if let Some((code, _, _)) = closer.start(&mut sink).await {
                break code;
            }
        }};
    }

    let code: u16 = loop {
        let ack_deadline = waiting.iter().filter_map(|(_, d)| *d).min();
        tokio::select! {
            cmd = rx.recv(), if !closer.is_closing() => match cmd {
                Some(Cmd::Emit { event, args, ack_ms }) => {
                    if !joined {
                        continue;
                    }
                    let id = ack_ms.map(|_| {
                        next_ack += 1;
                        next_ack - 1
                    });
                    let mut list = Vec::with_capacity(args.len() + 1);
                    list.push(Value::String(event.clone()));
                    list.extend(args.iter().cloned());
                    let text = format!("4{}", encode(EVENT, &s.nsp, id, Some(&Value::Array(list))));
                    let size = text.len();
                    if let Err(e) = sink.send(send(text)).await {
                        reason = Some(("transport error", "lost"));
                        break ws::lost(&e).0;
                    }
                    if let (Some(id), Some(ms)) = (id, ack_ms) {
                        waiting.push((id, (ms > 0).then(|| tokio::time::Instant::now() + Duration::from_millis(ms))));
                    }
                    let argc = args.len();
                    let data = Value::Array(args).to_string();
                    let _ = events.send(SioEvent::Message { dir: "out", kind: "event", event: Some(event), data, argc, ack_id: id, ack_ms, size, at_ms: at() });
                }
                Some(Cmd::Close) | None => {
                    if joined {
                        let _ = sink.send(send(format!("4{}", encode(DISCONNECT, &s.nsp, None, None)))).await;
                    }
                    start_close!("io client disconnect", "client");
                }
            },
            msg = stream.next() => match msg {
                Some(Ok(Message::Text(t))) => {
                    let text = t.as_str();
                    if let Some((interval, timeout)) = heartbeat {
                        alive_until = Some(tokio::time::Instant::now() + interval + timeout);
                    }
                    match text.as_bytes().first() {
                        // open: the heartbeat, then join the namespace
                        Some(b'0') => {
                            let open: Value = serde_json::from_str(&text[1..]).unwrap_or(Value::Null);
                            let interval = Duration::from_millis(open["pingInterval"].as_u64().unwrap_or(25_000));
                            let timeout = Duration::from_millis(open["pingTimeout"].as_u64().unwrap_or(20_000));
                            heartbeat = Some((interval, timeout));
                            alive_until = Some(tokio::time::Instant::now() + interval + timeout);
                            if s.eio < 4 {
                                ping = Some(tokio::time::interval_at(tokio::time::Instant::now() + interval, interval));
                            }
                            let _ = events.send(SioEvent::Engine {
                                sid: open["sid"].as_str().unwrap_or_default().to_string(),
                                upgrades: open["upgrades"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()).unwrap_or_default(),
                                ping_interval: interval.as_millis() as u64,
                                ping_timeout: timeout.as_millis() as u64,
                                max_payload: open["maxPayload"].as_u64(),
                                at_ms: at(),
                            });
                            // Engine.IO 4 joins every namespace, / too; Engine.IO 3 joins / by itself
                            if s.eio >= 4 || s.nsp != "/" {
                                let join = if s.eio >= 4 {
                                    encode(CONNECT, &s.nsp, None, s.auth.as_ref())
                                } else {
                                    format!("0{},", s.nsp)
                                };
                                if let Err(e) = sink.send(send(format!("4{join}"))).await {
                                    reason = Some(("transport error", "lost"));
                                    break ws::lost(&e).0;
                                }
                            }
                        }
                        Some(b'1') => start_close!("transport close", "server"),
                        // Engine.IO 4: the server pings, we answer
                        Some(b'2') => {
                            if let Err(e) = sink.send(send(format!("3{}", &text[1..]))).await {
                                reason = Some(("transport error", "lost"));
                                break ws::lost(&e).0;
                            }
                        }
                        Some(b'4') => {
                            let Some(p) = decode(&text[1..]) else {
                                start_close!("parse error", "lost");
                                continue;
                            };
                            if p.nsp != s.nsp {
                                continue; // Socket.IO 2 joins / first; other namespaces are not ours
                            }
                            if p.attachments > 0 {
                                partial = Some(Partial { packet: p, bins: vec![], size: text.len() });
                                continue;
                            }
                            match handle(p, text.len(), &mut joined, &mut waiting, &s, events, at()) {
                                Next::Go => {}
                                Next::Close(why, by) => start_close!(why, by),
                            }
                        }
                        _ => {} // pong, noop
                    }
                }
                Some(Ok(Message::Binary(b))) => {
                    if let Some(mut part) = partial.take() {
                        // Engine.IO 3 frames binary with a leading 4
                        let bytes = if s.eio < 4 && b.first() == Some(&4) { b[1..].to_vec() } else { b.to_vec() };
                        part.size += b.len();
                        part.bins.push(bytes);
                        if part.bins.len() < part.packet.attachments {
                            partial = Some(part);
                            continue;
                        }
                        let Partial { mut packet, bins, size } = part;
                        if let Some(d) = packet.data.as_mut() {
                            fill_placeholders(d, &bins);
                        }
                        packet.kind = if packet.kind == BINARY_ACK { ACK } else { EVENT };
                        if let Next::Close(why, by) = handle(packet, size, &mut joined, &mut waiting, &s, events, at()) {
                            start_close!(why, by);
                        }
                    }
                }
                Some(Ok(Message::Close(frame))) => {
                    if let Some((code, _, _)) = closer.on_frame(frame) {
                        break code;
                    }
                }
                Some(Ok(_)) => {}
                Some(Err(tungstenite::Error::ConnectionClosed)) | None => {
                    let (code, _, by) = closer.on_eof();
                    if by != "client" {
                        reason.get_or_insert(("transport close", by));
                    }
                    break code;
                }
                Some(Err(e)) => {
                    let (code, _, by) = closer.on_error(&e);
                    let why = if by == "server" {
                        "transport close"
                    } else {
                        "transport error"
                    };
                    reason.get_or_insert((why, by));
                    break code;
                }
            },
            _ = ws::tick(&mut ping) => {
                if let Err(e) = sink.send(send("2".into())).await {
                    reason = Some(("transport error", "lost"));
                    break ws::lost(&e).0;
                }
            }
            _ = ws::until(alive_until), if !closer.is_closing() => start_close!("ping timeout", "lost"),
            _ = ws::until(ack_deadline) => {
                let now = tokio::time::Instant::now();
                waiting.retain(|(id, d)| {
                    let late = d.is_some_and(|d| d <= now);
                    if late {
                        let _ = events.send(SioEvent::AckTimeout { ack_id: *id, at_ms: at() });
                    }
                    !late
                });
            }
            _ = ws::until(closer.deadline()) => break closer.on_timeout().0,
        }
    };

    let (why, by) = reason.unwrap_or(("io client disconnect", "client"));
    let _ = events.send(SioEvent::Close {
        code,
        reason: why.to_string(),
        by,
        elapsed_ms: at(),
    });
}

enum Next {
    Go,
    Close(&'static str, &'static str),
}

/// One whole packet of our namespace.
fn handle(
    p: Packet,
    size: usize,
    joined: &mut bool,
    waiting: &mut Vec<(u64, Option<tokio::time::Instant>)>,
    s: &Session,
    events: &IpcChannel<SioEvent>,
    at_ms: u64,
) -> Next {
    match p.kind {
        CONNECT => {
            *joined = true;
            let sid = p
                .data
                .as_ref()
                .and_then(|d| d["sid"].as_str())
                .map(str::to_string);
            let _ = events.send(SioEvent::Joined {
                namespace: s.nsp.clone(),
                sid,
                at_ms,
            });
            Next::Go
        }
        DISCONNECT => Next::Close("io server disconnect", "server"),
        CONNECT_ERROR => {
            // Socket.IO 3+: {"message", "data"}; Socket.IO 2: a string, or any value
            let (message, data) = match p.data {
                Some(Value::Object(mut o)) => (
                    o.get("message")
                        .and_then(Value::as_str)
                        .unwrap_or("Connection refused")
                        .to_string(),
                    o.remove("data").map(|d| d.to_string()),
                ),
                Some(Value::String(m)) => (m, None),
                Some(v) => (v.to_string(), None),
                None => ("Connection refused".into(), None),
            };
            let _ = events.send(SioEvent::ConnectError {
                namespace: s.nsp.clone(),
                message,
                data,
                at_ms,
            });
            Next::Close("connect_error", "server")
        }
        EVENT | BINARY_EVENT => {
            let mut list = match p.data {
                Some(Value::Array(a)) => a,
                _ => return Next::Go,
            };
            if list.is_empty() {
                return Next::Go;
            }
            let event = match list.remove(0) {
                Value::String(e) => e,
                other => other.to_string(),
            };
            let argc = list.len();
            let _ = events.send(SioEvent::Message {
                dir: "in",
                kind: "event",
                event: Some(event),
                data: Value::Array(list).to_string(),
                argc,
                ack_id: p.id,
                ack_ms: None,
                size,
                at_ms,
            });
            Next::Go
        }
        ACK | BINARY_ACK => {
            let Some(id) = p.id else { return Next::Go };
            waiting.retain(|(w, _)| *w != id);
            let list = match p.data {
                Some(Value::Array(a)) => a,
                Some(v) => vec![v],
                None => vec![],
            };
            let argc = list.len();
            let _ = events.send(SioEvent::Message {
                dir: "in",
                kind: "ack",
                event: None,
                data: Value::Array(list).to_string(),
                argc,
                ack_id: Some(id),
                ack_ms: None,
                size,
                at_ms,
            });
            Next::Go
        }
        _ => Next::Go,
    }
}
