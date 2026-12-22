//! Socket.IO client over the WebSocket engine (ws.rs). WebSocket transport only, no long-polling.
//! Speaks Engine.IO 4 (Socket.IO 3 and 4) and Engine.IO 3 (Socket.IO 2): the open packet,
//! heartbeats, one namespace with its handshake auth, events with one or more arguments,
//! acks and binary attachments (received only).

mod packet;
mod session;
mod types;

use serde_json::Value;
use tauri::{ipc::Channel as IpcChannel, State};

use crate::session::{until_close, Conns};
use crate::ws::{self, WsRequest};
use session::{run, Session};
pub use types::{SioEvent, SioRequest};

// ---------- state ----------

pub(super) enum Cmd {
    Emit {
        event: String,
        args: Vec<Value>,
        ack_ms: Option<u64>,
    },
    Close,
}

impl crate::session::Cmd for Cmd {
    fn close() -> Self {
        Cmd::Close
    }
    fn is_close(&self) -> bool {
        matches!(self, Cmd::Close)
    }
}

#[derive(Default)]
pub struct SioState {
    conns: Conns<Cmd>,
}

// ---------- commands ----------

/// Opens the socket, joins the namespace and runs until it closes. Err only when the socket never opened.
#[tauri::command]
pub async fn sio_connect(
    state: State<'_, SioState>,
    request: SioRequest,
    on_event: IpcChannel<SioEvent>,
) -> Result<(), String> {
    let (url, nsp) = endpoint(&request.url, &request.path, &request.namespace, request.eio)?;
    let (mut rx, _guard) = state.conns.open(&request.id)?;
    let ws_req = WsRequest {
        id: request.id.clone(),
        url,
        headers: request.headers,
        subprotocols: vec![],
        insecure: request.insecure,
        ping_sec: 0,
        timeout_ms: request.timeout_ms,
    };
    let (socket, handshake) = ws::upgrade(&ws_req, until_close(&mut rx)).await?;
    let Some(socket) = socket else {
        let _ = on_event.send(SioEvent::Refused(handshake));
        return Ok(());
    };
    let _ = on_event.send(SioEvent::Open(handshake));
    let auth = if request.eio >= 4 { request.auth } else { None };
    run(
        socket,
        rx,
        &on_event,
        Session {
            eio: request.eio,
            nsp,
            auth,
        },
    )
    .await;
    Ok(())
}

/// Emits one event on a joined namespace; `ack_ms` asks for an ack (0 waits as long as the socket is open).
#[tauri::command]
pub async fn sio_emit(
    state: State<'_, SioState>,
    id: String,
    event: String,
    args: Vec<Value>,
    ack_ms: Option<u64>,
) -> Result<(), String> {
    if event.trim().is_empty() {
        return Err("Enter an event name".into());
    }
    state
        .conns
        .send(
            &id,
            Cmd::Emit {
                event,
                args,
                ack_ms,
            },
        )
        .await
}

/// Leaves the namespace and closes the socket, or stops a handshake still running.
#[tauri::command]
pub async fn sio_close(state: State<'_, SioState>, id: String) -> Result<(), String> {
    state.conns.close(&id).await
}

// ---------- the endpoint ----------

/// The Engine.IO URL and the namespace: `https://host/chat` with an empty namespace joins /chat
/// on `wss://host/socket.io/?EIO=4&transport=websocket`, as socket.io-client reads it.
pub(super) fn endpoint(
    raw: &str,
    path: &str,
    namespace: &str,
    eio: u8,
) -> Result<(String, String), String> {
    let ws_url = ws::normalize_url(raw)?;
    let mut u = url::Url::parse(&ws_url).map_err(|e| format!("Invalid URL: {e}"))?;
    let mount = match path.trim().trim_matches('/') {
        "" => "socket.io".to_string(),
        p => p.to_string(),
    };
    let url_path = u.path().trim_matches('/').to_string();
    let ns = namespace.trim().trim_matches('/');
    let nsp = if !ns.is_empty() {
        format!("/{ns}")
    } else if !url_path.is_empty() && url_path != mount {
        format!("/{url_path}")
    } else {
        "/".to_string()
    };
    u.set_path(&format!("/{mount}/"));
    let keep: Vec<(String, String)> = u
        .query_pairs()
        .filter(|(k, _)| k != "EIO" && k != "transport")
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();
    u.query_pairs_mut()
        .clear()
        .extend_pairs(keep)
        .append_pair("EIO", if eio >= 4 { "4" } else { "3" })
        .append_pair("transport", "websocket");
    Ok((u.to_string(), nsp))
}

#[cfg(test)]
mod tests;
