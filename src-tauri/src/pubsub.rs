//! Google Cloud Pub/Sub client over its REST API. One connection per tab: `pubsub_connect` signs in,
//! checks the topic, then reads as the Read tab says until Disconnect; messages, publish answers and
//! topic facts arrive on an IPC channel. `pubsub_publish`, `pubsub_pull`, `pubsub_pause`,
//! `pubsub_refresh` and `pubsub_close` reach the running connection through a queue.
//!
//! Pub/Sub subscribers compete for messages, so reading is a deliberate choice: a temporary
//! subscription of our own (deleted on Disconnect, expires after 24 h if we quit first), Peek
//! (pull on demand, hand every message straight back with ack deadline 0), Consume (pull and ack,
//! like a real subscriber) or publish only. `pubsub_inspect` and `pubsub_list` fill the project,
//! topic and subscription pickers. Every call goes through reqwest clients built like the HTTP
//! engine's, so Settings > Network and Settings > Certificates apply.

mod api;
mod auth;
mod client;
mod session;
#[cfg(test)]
mod tests;
mod types;
mod values;

use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
    time::{Duration, Instant},
};

use base64::Engine;
use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{ipc::Channel as IpcChannel, State};
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

pub use auth::{AuthReq, Inspect};
pub use client::{google_error, Clients};

use crate::{http::Kv, ws::Conns};
pub use api::*;
use session::*;
pub use types::*;
pub use values::*;

const DEFAULT_ENDPOINT: &str = "pubsub.googleapis.com";
/// Limit when Settings has none (0).
const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);
/// A pull is a long poll: Google holds it open until messages come or it gives up.
const PULL_WAIT: Duration = Duration::from_secs(60);
const PULL_MAX: u32 = 100;
/// Pull failures in a row before the connection counts as lost.
const MAX_FAILS: u32 = 3;
/// Pages followed when listing, at most.
const MAX_PAGES: usize = 20;

// ---------- state ----------

enum Cmd {
    Publish(Publish),
    Pull(u32),
    Pause(bool),
    Refresh,
    Close,
}

#[derive(Default)]
pub struct PubsubState {
    conns: Conns<Cmd>,
}

type Emit = Arc<dyn Fn(PubsubEvent) + Send + Sync>;

// ---------- commands ----------

/// Who the credentials are and which projects they name, read from files only.
#[tauri::command]
pub async fn pubsub_inspect(auth: AuthReq) -> Result<Inspect, String> {
    tokio::task::spawn_blocking(move || auth::inspect(&auth))
        .await
        .map_err(|e| e.to_string())
}

/// Projects, the project's topics, or the topic's subscriptions, for the pickers.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn pubsub_list(
    auth: AuthReq,
    endpoint: String,
    insecure: bool,
    timeout_ms: u64,
    what: String,
    project: String,
    topic: String,
) -> Result<Vec<ListItem>, String> {
    let api = Api::new(&auth, &endpoint, insecure, timeout_ms)?;
    api.token().await.map_err(|e| e.message)?;
    let project = project.trim();
    match what.as_str() {
        "projects" => {
            if api.emulator {
                return Err("The emulator has no project list".into());
            }
            let url = "https://cloudresourcemanager.googleapis.com/v1/projects?filter=lifecycleState:ACTIVE&pageSize=500";
            let all = api.list_all(url, "projects").await.map_err(|e| e.message)?;
            Ok(all
                .iter()
                .filter_map(|p| {
                    let id = p.get("projectId")?.as_str()?.to_string();
                    let name = p
                        .get("name")
                        .and_then(Value::as_str)
                        .filter(|n| *n != id)
                        .map(String::from);
                    Some(ListItem {
                        name: id,
                        detail: name,
                        disabled: false,
                    })
                })
                .collect())
        }
        "topics" => {
            check_id(project, "a project ID")?;
            let topics = api
                .list_all(
                    &format!("{}/v1/projects/{project}/topics?pageSize=1000", api.base),
                    "topics",
                )
                .await
                .map_err(|e| e.message)?;
            // one more call for how many subscriptions each topic has; skipped when not allowed
            let counts: Option<HashMap<String, usize>> =
                api.subscriptions(project).await.ok().map(|subs| {
                    let mut m = HashMap::new();
                    for s in subs {
                        if let Some(t) = s.get("topic").and_then(Value::as_str) {
                            *m.entry(short(t).to_string()).or_insert(0) += 1;
                        }
                    }
                    m
                });
            Ok(topics
                .iter()
                .filter_map(|t| t.get("name")?.as_str().map(short))
                .map(|name| ListItem {
                    detail: counts
                        .as_ref()
                        .map(|c| plural(c.get(name).copied().unwrap_or(0), "subscription")),
                    name: name.to_string(),
                    disabled: false,
                })
                .collect())
        }
        "subscriptions" => {
            check_id(project, "a project ID")?;
            let topic = topic.trim();
            check_id(topic, "a topic")?;
            let path = topic_path(project, topic);
            let subs = api.subscriptions(project).await.map_err(|e| e.message)?;
            Ok(subs
                .iter()
                .filter(|s| s.get("topic").and_then(Value::as_str) == Some(path.as_str()))
                .filter_map(|s| {
                    let name = short(s.get("name")?.as_str()?).to_string();
                    let d = delivery(s);
                    Some(ListItem {
                        name,
                        detail: Some(d.into()),
                        disabled: d != "Pull",
                    })
                })
                .collect())
        }
        other => Err(format!("Unknown list \"{other}\"")),
    }
}

/// Signs in, checks the topic, sets reading up, then runs until Disconnect. Err only for input
/// that can't be used; a refusal from Google ends with a Failed event instead.
#[tauri::command]
pub async fn pubsub_connect(
    state: State<'_, PubsubState>,
    request: PubsubRequest,
    on_event: IpcChannel<PubsubEvent>,
) -> Result<(), String> {
    check_request(&request)?;
    let api = Arc::new(Api::new(
        &request.auth,
        &request.endpoint,
        request.insecure,
        request.timeout_ms,
    )?);
    let (rx, _guard) = state.conns.open(&request.id)?;
    let emit: Emit = Arc::new(move |e| {
        let _ = on_event.send(e);
    });
    run(api, request, rx, emit).await;
    Ok(())
}

#[tauri::command]
pub async fn pubsub_publish(
    state: State<'_, PubsubState>,
    id: String,
    message: Publish,
) -> Result<(), String> {
    send(&state, &id, Cmd::Publish(message)).await
}

#[tauri::command]
pub async fn pubsub_pull(
    state: State<'_, PubsubState>,
    id: String,
    max: u32,
) -> Result<(), String> {
    send(&state, &id, Cmd::Pull(max)).await
}

#[tauri::command]
pub async fn pubsub_pause(
    state: State<'_, PubsubState>,
    id: String,
    paused: bool,
) -> Result<(), String> {
    send(&state, &id, Cmd::Pause(paused)).await
}

#[tauri::command]
pub async fn pubsub_refresh(state: State<'_, PubsubState>, id: String) -> Result<(), String> {
    send(&state, &id, Cmd::Refresh).await
}

#[tauri::command]
pub async fn pubsub_close(state: State<'_, PubsubState>, id: String) -> Result<(), String> {
    send(&state, &id, Cmd::Close).await
}

async fn send(state: &State<'_, PubsubState>, id: &str, cmd: Cmd) -> Result<(), String> {
    let tx = state.conns.get(id).ok_or("The connection is closed")?;
    tx.send(cmd)
        .await
        .map_err(|_| "The connection is closed".to_string())
}

fn check_id(s: &str, what: &str) -> Result<(), String> {
    if s.is_empty() {
        return Err(format!("Enter {what}"));
    }
    if s.contains('/') || s.contains(char::is_whitespace) {
        return Err(format!(
            "\"{s}\" is not a valid ID: use the short name, without spaces or slashes"
        ));
    }
    Ok(())
}

fn check_request(r: &PubsubRequest) -> Result<(), String> {
    check_id(r.project.trim(), "a project ID")?;
    check_id(r.topic.trim(), "a topic")?;
    match r.mode.as_str() {
        "temp" | "publish" => {}
        "peek" | "consume" => check_id(r.subscription.trim(), "a subscription")?,
        other => return Err(format!("Unknown read mode \"{other}\"")),
    }
    if r.auth.emulator() && r.auth.emulator_host.trim().is_empty() {
        return Err("Enter the emulator host, e.g. localhost:8085".into());
    }
    Ok(())
}
