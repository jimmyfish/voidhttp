//! One call: the request stream, the answers, metadata both ways and status codes by name.

use std::time::{Duration, Instant};

use base64::Engine;
use http::uri::PathAndQuery;
use prost::Message as _;
use prost_reflect::{
    DescriptorPool, DeserializeOptions, DynamicMessage, MessageDescriptor, MethodDescriptor,
    SerializeOptions,
};
use serde_json::json;
use tauri::ipc::Channel as IpcChannel;
use tokio::sync::mpsc;
use tokio_stream::wrappers::ReceiverStream;
use tonic::{
    metadata::{AsciiMetadataValue, BinaryMetadataValue, KeyAndValueRef, MetadataKey, MetadataMap},
    Status,
};

use crate::http::{root_cause, Kv};

use super::{
    codec::DynamicCodec,
    conn::{connect, CallTiming},
    status::decode_details,
    types::{GrpcEvent, InvokeRequest},
    MAX_MESSAGE,
};

// ---------- the call ----------

/// A call with its own timing, sent before the End (or before an Err) as `grpc_invoke` does.
#[cfg(test)]
pub(super) async fn run_call(
    request: &InvokeRequest,
    method: &MethodDescriptor,
    rx: mpsc::Receiver<DynamicMessage>,
    events: &IpcChannel<GrpcEvent>,
    started: Instant,
) -> Result<(), String> {
    let timing = CallTiming::new();
    let streamed = method.is_server_streaming() || method.is_client_streaming();
    let res = crate::timing::run(
        timing.trace(),
        run_timed(request, method, rx, events, started, &timing),
    )
    .await;
    if res.is_err() {
        timing.emit(events, streamed);
    }
    res
}

/// The call itself. Run it inside `timing::run(timing.trace(), ..)` so the headers and body-end
/// stamps land. Sends the Timing event: a unary call's just before its End, a stream's right after
/// its headers (or before its End, when it fails first).
pub(super) async fn run_timed(
    request: &InvokeRequest,
    method: &MethodDescriptor,
    rx: mpsc::Receiver<DynamicMessage>,
    events: &IpcChannel<GrpcEvent>,
    started: Instant,
    timing: &CallTiming,
) -> Result<(), String> {
    let streamed = method.is_server_streaming() || method.is_client_streaming();
    let channel = connect(&request.target, Some(timing)).await?;
    let mut grpc = tonic::client::Grpc::new(channel)
        .max_decoding_message_size(MAX_MESSAGE)
        .max_encoding_message_size(MAX_MESSAGE);
    grpc.ready()
        .await
        .map_err(|e| format!("Connection failed: {}", root_cause(&e)))?;

    let mut req = tonic::Request::new(ReceiverStream::new(rx));
    apply_metadata(req.metadata_mut(), &request.target.metadata)?;
    // only a unary call gets a deadline: streams stay open as long as someone is sending or listening
    if !streamed && request.timeout_ms > 0 {
        req.set_timeout(Duration::from_millis(request.timeout_ms));
    }
    let path = PathAndQuery::try_from(format!(
        "/{}/{}",
        method.parent_service().full_name(),
        method.name()
    ))
    .map_err(|e| format!("Invalid method path: {e}"))?;
    let codec = DynamicCodec {
        output: method.output(),
    };
    let elapsed = || started.elapsed().as_millis() as u64;

    let end_with = |status: &Status, pool: &DescriptorPool| GrpcEvent::End {
        code: status.code() as i32,
        status: code_name(status.code() as i32).into(),
        message: status.message().to_string(),
        details: decode_details(status.details(), pool),
        trailers: metadata_list(status.metadata()),
        elapsed_ms: elapsed(),
    };
    // the call is over: the timing goes out ahead of the End (a stream's has already gone)
    let finish = || {
        crate::timing::body_end();
        timing.emit(events, streamed);
    };
    let pool = method.parent_pool();

    let response = grpc.streaming(req, path, codec).await;
    // a status without a body (Err) still came as the response headers
    crate::timing::headers();
    let response = match response {
        Ok(r) => r,
        Err(status) => {
            finish();
            let _ = events.send(end_with(&status, pool));
            return Ok(());
        }
    };
    let _ = events.send(GrpcEvent::Headers {
        metadata: metadata_list(response.metadata()),
    });
    if streamed {
        timing.emit(events, true);
    }
    let mut stream = response.into_inner();
    loop {
        match stream.message().await {
            Ok(Some(msg)) => emit_message(events, "in", &msg, started),
            Ok(None) => break,
            Err(status) => {
                finish();
                let _ = events.send(end_with(&status, pool));
                return Ok(());
            }
        }
    }
    let trailers = match stream.trailers().await {
        Ok(t) => t.map(|m| metadata_list(&m)).unwrap_or_default(),
        Err(status) => {
            finish();
            let _ = events.send(end_with(&status, pool));
            return Ok(());
        }
    };
    finish();
    let _ = events.send(GrpcEvent::End {
        code: 0,
        status: "OK".into(),
        message: String::new(),
        details: None,
        trailers,
        elapsed_ms: elapsed(),
    });
    Ok(())
}

pub(super) fn emit_message(
    events: &IpcChannel<GrpcEvent>,
    dir: &'static str,
    msg: &DynamicMessage,
    started: Instant,
) {
    let _ = events.send(GrpcEvent::Message {
        dir,
        json: to_json(msg),
        size: msg.encoded_len(),
        at_ms: started.elapsed().as_millis() as u64,
    });
}

pub(super) fn find_method(
    pool: &DescriptorPool,
    service: &str,
    method: &str,
) -> Result<MethodDescriptor, String> {
    let svc = pool
        .get_service_by_name(service)
        .ok_or_else(|| format!("Service {service} is not in the schema"))?;
    let found = svc.methods().find(|m| m.name() == method);
    found.ok_or_else(|| format!("Method {method} is not in {service}"))
}

pub(super) fn parse_message(desc: MessageDescriptor, text: &str) -> Result<DynamicMessage, String> {
    let text = if text.trim().is_empty() { "{}" } else { text };
    let mut de = serde_json::Deserializer::from_str(text);
    let msg =
        DynamicMessage::deserialize_with_options(desc.clone(), &mut de, &DeserializeOptions::new())
            .map_err(|e| format!("Message does not fit {}: {e}", desc.full_name()))?;
    de.end().map_err(|e| format!("Invalid JSON: {e}"))?;
    Ok(msg)
}

pub(super) fn to_json(msg: &DynamicMessage) -> String {
    let opts = SerializeOptions::new()
        .use_proto_field_name(true)
        .skip_default_fields(false);
    let mut out = Vec::new();
    let mut ser = serde_json::Serializer::new(&mut out);
    match msg.serialize_with_options(&mut ser, &opts) {
        Ok(()) => String::from_utf8(out).unwrap_or_default(),
        Err(e) => json!({ "error": format!("Could not show this message: {e}") }).to_string(),
    }
}

pub(super) fn apply_metadata(map: &mut MetadataMap, metadata: &[Kv]) -> Result<(), String> {
    for kv in metadata.iter().filter(|kv| !kv.key.trim().is_empty()) {
        let key = kv.key.trim().to_lowercase();
        if key.ends_with("-bin") {
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(kv.value.trim())
                .map_err(|_| format!("Metadata {key} ends in -bin, so its value must be base64"))?;
            let k = MetadataKey::from_bytes(key.as_bytes())
                .map_err(|_| format!("Invalid metadata key: {key}"))?;
            map.append_bin(k, BinaryMetadataValue::from_bytes(&bytes));
        } else {
            let k = MetadataKey::from_bytes(key.as_bytes())
                .map_err(|_| format!("Invalid metadata key: {key}"))?;
            let v: AsciiMetadataValue = kv
                .value
                .parse()
                .map_err(|_| format!("Invalid value for metadata {key}"))?;
            map.append(k, v);
        }
    }
    Ok(())
}

/// Metadata as shown: the status keys are left out, the status line already says them.
fn metadata_list(map: &MetadataMap) -> Vec<Kv> {
    map.iter()
        .filter(|entry| {
            let key = match entry {
                KeyAndValueRef::Ascii(k, _) => k.as_str(),
                KeyAndValueRef::Binary(k, _) => k.as_str(),
            };
            !matches!(
                key,
                "grpc-status" | "grpc-message" | "grpc-status-details-bin"
            )
        })
        .map(|entry| match entry {
            KeyAndValueRef::Ascii(k, v) => Kv {
                key: k.to_string(),
                value: String::from_utf8_lossy(v.as_encoded_bytes()).into_owned(),
            },
            KeyAndValueRef::Binary(k, v) => Kv {
                key: k.to_string(),
                value: String::from_utf8_lossy(v.as_encoded_bytes()).into_owned(),
            },
        })
        .collect()
}

pub fn code_name(code: i32) -> &'static str {
    match code {
        0 => "OK",
        1 => "CANCELLED",
        2 => "UNKNOWN",
        3 => "INVALID_ARGUMENT",
        4 => "DEADLINE_EXCEEDED",
        5 => "NOT_FOUND",
        6 => "ALREADY_EXISTS",
        7 => "PERMISSION_DENIED",
        8 => "RESOURCE_EXHAUSTED",
        9 => "FAILED_PRECONDITION",
        10 => "ABORTED",
        11 => "OUT_OF_RANGE",
        12 => "UNIMPLEMENTED",
        13 => "INTERNAL",
        14 => "UNAVAILABLE",
        15 => "DATA_LOSS",
        16 => "UNAUTHENTICATED",
        _ => "UNKNOWN",
    }
}
