//! What crosses the IPC boundary: Socket.IO requests in, events out.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::http::Kv;
use crate::ws::Handshake;

// ---------- wire types (camelCase to the webview) ----------

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SioRequest {
    /// client id, used to emit and close
    pub id: String,
    /// the server: http(s):// or ws(s)://; a path on it is read as the namespace when `namespace` is empty
    pub url: String,
    #[serde(default)]
    pub headers: Vec<Kv>,
    /// where the server mounts Socket.IO; /socket.io when empty
    #[serde(default)]
    pub path: String,
    #[serde(default)]
    pub namespace: String,
    /// sent with the namespace CONNECT (Engine.IO 4 only)
    #[serde(default)]
    pub auth: Option<Value>,
    /// Engine.IO version: 4 for Socket.IO 3 and 4, 3 for Socket.IO 2
    #[serde(default = "eio_default")]
    pub eio: u8,
    #[serde(default)]
    pub insecure: bool,
    #[serde(default)]
    pub timeout_ms: u64,
}

fn eio_default() -> u8 {
    4
}

#[derive(Debug, Serialize, Clone)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "type"
)]
pub enum SioEvent {
    /// the WebSocket upgrade succeeded (101)
    Open(Handshake),
    /// the server answered the upgrade with plain HTTP; the connection ends here
    Refused(Handshake),
    /// Engine.IO's open packet
    Engine {
        sid: String,
        upgrades: Vec<String>,
        ping_interval: u64,
        ping_timeout: u64,
        #[serde(skip_serializing_if = "Option::is_none")]
        max_payload: Option<u64>,
        at_ms: u64,
    },
    /// the namespace accepted the CONNECT
    Joined {
        namespace: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        sid: Option<String>,
        at_ms: u64,
    },
    /// the namespace refused the CONNECT; the connection closes after it
    ConnectError {
        namespace: String,
        message: String,
        /// the error's `data`, as JSON
        #[serde(skip_serializing_if = "Option::is_none")]
        data: Option<String>,
        at_ms: u64,
    },
    Message {
        /// "in" from the server, "out" to it
        dir: &'static str,
        /// "event", or "ack" answering the emit `ack_id`
        kind: &'static str,
        #[serde(skip_serializing_if = "Option::is_none")]
        event: Option<String>,
        /// the arguments, as a JSON array
        data: String,
        argc: usize,
        /// an event: the id its sender waits on an ack for; an ack: the emit it answers
        #[serde(skip_serializing_if = "Option::is_none")]
        ack_id: Option<u64>,
        /// an emit that waits for an ack: how long, 0 for no limit
        #[serde(skip_serializing_if = "Option::is_none")]
        ack_ms: Option<u64>,
        /// the frame's size, attachments included
        size: usize,
        /// ms since the socket opened
        at_ms: u64,
    },
    /// no ack for emit `ack_id` within its limit
    AckTimeout { ack_id: u64, at_ms: u64 },
    Close {
        /// the WebSocket close code
        code: u16,
        /// Socket.IO's reason: io server disconnect, io client disconnect, transport close,
        /// transport error, ping timeout, parse error, connect_error
        reason: String,
        /// "server" or "client" ended it; "lost" when it dropped or stopped answering
        by: &'static str,
        /// ms the socket was open
        elapsed_ms: u64,
    },
}
