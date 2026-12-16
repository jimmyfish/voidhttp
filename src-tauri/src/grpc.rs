//! gRPC engine. Messages are built at runtime from a schema (server reflection or
//! .proto files compiled in-process by protox), so no code is generated per service.
//! Every call, whatever its shape, goes over tonic's bidirectional `streaming` call:
//! on the wire a unary call is a stream with one message each way.

mod call;
mod codec;
mod conn;
mod example;
mod schema;
mod status;
mod types;

use std::{
    collections::HashMap,
    path::PathBuf,
    sync::Mutex,
    time::{Duration, Instant},
};

use base64::Engine;
use http::uri::PathAndQuery;
use prost::Message as _;
use prost_reflect::{
    DescriptorPool, DeserializeOptions, DynamicMessage, FieldDescriptor, Kind, MessageDescriptor,
    MethodDescriptor, SerializeOptions,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use tauri::{ipc::Channel as IpcChannel, State};
use tokio::sync::mpsc;
use tokio_stream::wrappers::ReceiverStream;
use tokio_util::sync::CancellationToken;
use tonic::{
    codec::{Codec, DecodeBuf, Decoder, EncodeBuf, Encoder},
    metadata::{AsciiMetadataValue, BinaryMetadataValue, KeyAndValueRef, MetadataKey, MetadataMap},
    transport::{Channel, Endpoint},
    Status,
};

use crate::http::{root_cause, Kv, USER_AGENT};
pub use call::code_name;
use call::*;
use codec::*;
use conn::*;
use example::*;
use schema::*;
use status::*;
pub use types::*;

/// Largest message accepted either way.
const MAX_MESSAGE: usize = 64 * 1024 * 1024;

// ---------- state ----------

struct Call {
    token: CancellationToken,
    /// open while the client may still send
    sender: Option<mpsc::Sender<DynamicMessage>>,
    input: MessageDescriptor,
    started: Instant,
    events: IpcChannel<GrpcEvent>,
}

#[derive(Default)]
pub struct GrpcState {
    /// schemas by source key; reflection results stay until reloaded
    pools: Mutex<HashMap<String, DescriptorPool>>,
    calls: Mutex<HashMap<String, Call>>,
}

/// Removes the call when it finishes, however it ends.
struct CallGuard<'a> {
    state: &'a GrpcState,
    id: String,
}

impl Drop for CallGuard<'_> {
    fn drop(&mut self) {
        if let Ok(mut calls) = self.state.calls.lock() {
            calls.remove(&self.id);
        }
    }
}

// ---------- commands ----------

/// Loads the schema (fresh, replacing any cached copy) and lists its services and methods.
#[tauri::command]
pub async fn grpc_describe(
    state: State<'_, GrpcState>,
    target: Target,
    schema: SchemaSource,
) -> Result<SchemaInfo, String> {
    let pool = load_pool(&target, &schema).await?;
    let info = describe(&pool);
    state
        .pools
        .lock()
        .map_err(|e| e.to_string())?
        .insert(pool_key(&target, &schema), pool);
    Ok(info)
}

/// Runs one call to its end. Messages and status arrive on `on_event`.
/// Err only when the call could not start: bad address, unknown method, invalid message, no connection.
#[tauri::command]
pub async fn grpc_invoke(
    state: State<'_, GrpcState>,
    request: InvokeRequest,
    on_event: IpcChannel<GrpcEvent>,
) -> Result<(), String> {
    let pool = cached_pool(&state, &request.target, &request.schema).await?;
    let method = find_method(&pool, &request.service, &request.method)?;
    let client_streams = method.is_client_streaming();

    // the first (or only) message is checked before connecting, so a typo fails fast
    let first = if client_streams {
        None
    } else {
        Some(parse_message(method.input(), &request.message)?)
    };

    let token = CancellationToken::new();
    let (tx, rx) = mpsc::channel::<DynamicMessage>(64);
    let started = Instant::now();
    state.calls.lock().map_err(|e| e.to_string())?.insert(
        request.id.clone(),
        Call {
            token: token.clone(),
            sender: if client_streams {
                Some(tx.clone())
            } else {
                None
            },
            input: method.input(),
            started,
            events: on_event.clone(),
        },
    );
    let _guard = CallGuard {
        state: &state,
        id: request.id.clone(),
    };

    if let Some(msg) = first {
        emit_message(&on_event, "out", &msg, started);
        tx.send(msg)
            .await
            .map_err(|_| "Could not queue the message".to_string())?;
    }
    // unary and server-streaming: the one message is all the client sends
    drop(tx);

    let timing = CallTiming::new();
    let streamed = method.is_server_streaming() || client_streams;
    let run = crate::timing::run(
        timing.trace(),
        run_timed(&request, &method, rx, &on_event, started, &timing),
    );
    tokio::select! {
        res = run => {
            // a call that failed to connect still shows how far it got; one that never dialed has nothing to show
            if res.is_err() && timing.dialed() {
                timing.emit(&on_event, streamed);
            }
            res
        }
        _ = token.cancelled() => {
            timing.emit(&on_event, streamed);
            let _ = on_event.send(GrpcEvent::End {
                code: 1,
                status: "CANCELLED".into(),
                message: "Cancelled by you".into(),
                details: None,
                trailers: vec![],
                elapsed_ms: started.elapsed().as_millis() as u64,
            });
            Ok(())
        }
    }
}

/// Sends one more message on an open client or bidi stream.
#[tauri::command]
pub async fn grpc_send(
    state: State<'_, GrpcState>,
    id: String,
    message: String,
) -> Result<(), String> {
    let (sender, input, started, events) = {
        let calls = state.calls.lock().map_err(|e| e.to_string())?;
        let call = calls.get(&id).ok_or("The call has ended")?;
        let sender = call
            .sender
            .clone()
            .ok_or("Sending has ended for this call")?;
        (
            sender,
            call.input.clone(),
            call.started,
            call.events.clone(),
        )
    };
    let msg = parse_message(input, &message)?;
    emit_message(&events, "out", &msg, started);
    sender
        .send(msg)
        .await
        .map_err(|_| "The call has ended".to_string())
}

/// Half-closes a client or bidi stream: no more messages from the client, replies keep coming.
#[tauri::command]
pub fn grpc_end(state: State<'_, GrpcState>, id: String) -> Result<(), String> {
    if let Some(call) = state.calls.lock().map_err(|e| e.to_string())?.get_mut(&id) {
        call.sender = None;
    }
    Ok(())
}

#[tauri::command]
pub fn grpc_cancel(state: State<'_, GrpcState>, id: String) -> Result<(), String> {
    if let Some(call) = state.calls.lock().map_err(|e| e.to_string())?.get(&id) {
        call.token.cancel();
    }
    Ok(())
}

#[cfg(test)]
mod tests;
#[cfg(test)]
mod timing_tests;
