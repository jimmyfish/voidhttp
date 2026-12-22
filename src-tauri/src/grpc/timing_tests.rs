//! Unit tests: a call's phase timing (`CallTiming`) and the one timing event it sends.

use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

use serde_json::Value;
use tauri::ipc::Channel as IpcChannel;

use super::{conn::CallTiming, GrpcEvent};

/// A channel that keeps every event it is sent, as JSON.
fn collect() -> (IpcChannel<GrpcEvent>, Arc<Mutex<Vec<Value>>>) {
    let events = Arc::new(Mutex::new(Vec::<Value>::new()));
    let sink = events.clone();
    let channel: IpcChannel<GrpcEvent> = IpcChannel::new(move |body| {
        if let tauri::ipc::InvokeResponseBody::Json(j) = body {
            sink.lock().unwrap().push(serde_json::from_str(&j).unwrap());
        }
        Ok(())
    });
    (channel, events)
}

/// The timing events sent so far.
fn timings(events: &Arc<Mutex<Vec<Value>>>) -> Vec<Value> {
    events
        .lock()
        .unwrap()
        .iter()
        .filter(|e| e["type"] == "timing")
        .cloned()
        .collect()
}

fn phase_names(timing: &Value) -> Vec<String> {
    timing["phases"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["name"].as_str().unwrap().to_string())
        .collect()
}

fn phase<'a>(timing: &'a Value, name: &str) -> Option<&'a Value> {
    timing["phases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["name"] == name)
}

fn is_open(p: &Value) -> bool {
    p.get("open").and_then(Value::as_bool).unwrap_or(false)
}

/// Stamps the first byte and the end of the body inside the call's trace.
async fn stamp_reply(ct: &CallTiming) {
    crate::timing::run(ct.trace(), async {
        tokio::time::sleep(Duration::from_millis(5)).await;
        crate::timing::headers();
        tokio::time::sleep(Duration::from_millis(5)).await;
        crate::timing::body_end();
    })
    .await;
}

#[tokio::test]
async fn emit_sends_one_timing_event_only() {
    let (channel, events) = collect();
    let ct = CallTiming::new();
    stamp_reply(&ct).await;
    ct.emit(&channel, false);
    ct.emit(&channel, false);
    ct.emit(&channel, true);
    let t = timings(&events);
    assert_eq!(t.len(), 1, "{t:?}");
    // camelCase on the wire, inside the event's `timing` field
    let timing = &t[0]["timing"];
    assert!(timing.get("totalMs").is_some(), "{timing}");
    assert!(timing.get("beforeMs").is_some(), "{timing}");
    assert_eq!(timing["redirects"], 0);
    assert_eq!(timing["challenges"], 0);
}

#[tokio::test]
async fn unary_ends_with_wait_and_download_none_open() {
    let (channel, events) = collect();
    let ct = CallTiming::new();
    stamp_reply(&ct).await;
    ct.emit(&channel, false);
    let t = timings(&events);
    assert_eq!(t.len(), 1);
    let timing = &t[0]["timing"];
    let names = phase_names(timing);
    assert!(
        names.ends_with(&["wait".to_string(), "download".to_string()]),
        "{names:?}"
    );
    assert!(
        timing["phases"]
            .as_array()
            .unwrap()
            .iter()
            .all(|p| !is_open(p)),
        "{timing}"
    );
    // nothing stamped a connect: the trace reads as a reused connection
    assert_eq!(timing["reused"], true);
}

#[tokio::test]
async fn streamed_drops_download_and_closes_wait() {
    let (channel, events) = collect();
    let ct = CallTiming::new();
    stamp_reply(&ct).await;
    ct.emit(&channel, true);
    let t = timings(&events);
    assert_eq!(t.len(), 1);
    let timing = &t[0]["timing"];
    assert!(phase(timing, "download").is_none(), "{timing}");
    let wait = phase(timing, "wait").expect("a wait phase");
    assert!(!is_open(wait), "{timing}");
}

#[tokio::test]
async fn streamed_without_headers_leaves_wait_open() {
    let (channel, events) = collect();
    let ct = CallTiming::new();
    crate::timing::run(ct.trace(), async {
        tokio::time::sleep(Duration::from_millis(5)).await;
    })
    .await;
    ct.emit(&channel, true);
    let t = timings(&events);
    assert_eq!(t.len(), 1);
    let timing = &t[0]["timing"];
    assert!(phase(timing, "download").is_none(), "{timing}");
    let wait = phase(timing, "wait").expect("a wait phase");
    assert!(is_open(wait), "{timing}");
}
