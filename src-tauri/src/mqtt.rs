//! MQTT client. One connection per tab: `mqtt_connect` connects, subscribes to the Topics list and
//! runs until Disconnect; messages, acks and subscription answers arrive on an IPC channel.
//! `mqtt_publish`, `mqtt_subscriptions` (the whole Topics list; the difference is subscribed or
//! unsubscribed) and `mqtt_close` reach the running connection through a queue.
//!
//! MQTT 3.1.1 and 5.0 over TCP, TLS, WebSocket and secure WebSocket. The packets are our own
//! (mqtt/packet.rs); the connections come from Settings > Network (secure DNS, proxy) and
//! Settings > Certificates, the same as for HTTP, WebSocket, gRPC and Kafka.

mod connect;
mod link;
mod opts;
mod packet;
mod session;
mod types;

use std::{
    collections::{BTreeMap, HashMap, HashSet},
    io,
    time::Duration,
};

use base64::Engine;
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use tauri::{ipc::Channel as IpcChannel, State};
use tokio::{
    io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt},
    sync::mpsc,
    // tokio's clock, so keep-alive tests can run on paused time
    time::Instant,
};
use tokio_tungstenite::tungstenite::{self, client::IntoClientRequest, Message as WsFrame};

use crate::ws::Conns;
use connect::*;
use link::*;
use opts::*;
use packet::{
    Ack, Connect, Disconnect, Packet, Props, Publish, SubOpts, Subscribe, Unsubscribe, Version,
    Will,
};
use session::*;
pub use types::*;

/// Largest packet we take from a broker; MQTT 5 brokers are told so in CONNECT.
const MAX_IN: usize = 64 * 1024 * 1024;
/// Limit when Settings has none (0).
const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

// ---------- state ----------

enum Cmd {
    Publish(PublishRequest),
    Subs(Vec<SubRequest>),
    Close,
}

#[derive(Default)]
pub struct MqttState {
    conns: Conns<Cmd>,
}

// ---------- commands ----------

/// Connects, subscribes, then runs until Disconnect. Err only for input that can't be used
/// (a URL that isn't one); a broker that can't be reached ends with a Failed event instead.
#[tauri::command]
pub async fn mqtt_connect(
    state: State<'_, MqttState>,
    request: MqttRequest,
    on_event: IpcChannel<MqttEvent>,
) -> Result<(), String> {
    let target = Target::parse(&request.url)?;
    let opts = Opts::from(&request)?;
    let (mut rx, _guard) = state.conns.open(&request.id)?;
    let emit = |e: MqttEvent| {
        let _ = on_event.send(e);
    };
    connect_and_run(&target, &opts, &request.subs, &mut rx, &emit).await;
    Ok(())
}

#[tauri::command]
pub async fn mqtt_publish(
    state: State<'_, MqttState>,
    id: String,
    message: PublishRequest,
) -> Result<(), String> {
    send(&state, &id, Cmd::Publish(message)).await
}

/// The whole Topics list: what isn't subscribed yet is, what's gone is unsubscribed.
#[tauri::command]
pub async fn mqtt_subscriptions(
    state: State<'_, MqttState>,
    id: String,
    subs: Vec<SubRequest>,
) -> Result<(), String> {
    send(&state, &id, Cmd::Subs(subs)).await
}

/// Disconnect, or stop a connect still running.
#[tauri::command]
pub async fn mqtt_close(state: State<'_, MqttState>, id: String) -> Result<(), String> {
    if let Some(tx) = state.conns.get(&id) {
        let _ = tx.send(Cmd::Close).await;
    }
    Ok(())
}

async fn send(state: &State<'_, MqttState>, id: &str, cmd: Cmd) -> Result<(), String> {
    let tx = state.conns.get(id).ok_or("The connection is closed")?;
    tx.send(cmd)
        .await
        .map_err(|_| "The connection is closed".to_string())
}

type Emit<'a> = &'a (dyn Fn(MqttEvent) + Send + Sync);

#[cfg(test)]
mod tests;
