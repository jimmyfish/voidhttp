//! The Pub/Sub REST API over HTTP: one call, its errors, and the calls the session makes.

use std::time::Duration;

use reqwest::Method;
use serde_json::{json, Value};

use super::{
    auth::{self, AuthReq},
    client::{google_error, Clients},
    DEFAULT_ENDPOINT, DEFAULT_TIMEOUT, MAX_PAGES, PULL_WAIT,
};

// ---------- HTTP ----------

/// A failed call: the HTTP status (0 when Google never answered) and Google's own message.
#[derive(Debug, Clone)]
pub struct ApiErr {
    pub status: u16,
    pub message: String,
    pub timeout: bool,
}

pub(super) struct Api {
    pub(super) clients: Clients,
    pub(super) auth: AuthReq,
    /// https://pubsub.googleapis.com, or http://localhost:8085 for the emulator
    pub(super) base: String,
    /// the endpoint as shown: host[:port]
    pub(super) host: String,
    pub(super) emulator: bool,
    pub(super) timeout: Duration,
    pub(super) quota_project: Option<String>,
}

impl Api {
    pub(super) fn new(
        auth: &AuthReq,
        endpoint: &str,
        insecure: bool,
        timeout_ms: u64,
    ) -> Result<Self, String> {
        let emulator = auth.emulator();
        let raw = if emulator {
            auth.emulator_host.trim()
        } else {
            endpoint.trim()
        };
        let host = raw
            .trim_start_matches("https://")
            .trim_start_matches("http://")
            .trim_end_matches('/');
        let host = if host.is_empty() {
            DEFAULT_ENDPOINT
        } else {
            host
        };
        let base = format!("{}://{host}", if emulator { "http" } else { "https" });
        reqwest::Url::parse(&base).map_err(|e| format!("Invalid endpoint {host}: {e}"))?;
        Ok(Self {
            clients: Clients::new(insecure),
            auth: auth.clone(),
            host: host.to_string(),
            base,
            emulator,
            timeout: if timeout_ms == 0 {
                DEFAULT_TIMEOUT
            } else {
                Duration::from_millis(timeout_ms)
            },
            quota_project: auth::quota_project(auth),
        })
    }

    pub(super) async fn token(&self) -> Result<Option<String>, auth::AuthError> {
        auth::access_token(&self.clients, &self.auth).await
    }

    pub(super) async fn call(
        &self,
        method: Method,
        url: &str,
        body: Option<Value>,
        timeout: Duration,
    ) -> Result<Value, ApiErr> {
        let token = self.token().await.map_err(|e| ApiErr {
            status: 401,
            message: e.message,
            timeout: false,
        })?;
        let client = self.clients.get(url).map_err(|message| ApiErr {
            status: 0,
            message,
            timeout: false,
        })?;
        let mut req = client.request(method, url).timeout(timeout);
        if let Some(t) = token {
            req = req.bearer_auth(t);
        }
        if let Some(q) = &self.quota_project {
            req = req.header("x-goog-user-project", q);
        }
        if let Some(b) = body {
            req = req
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .body(b.to_string());
        }
        let res = req.send().await.map_err(|e| ApiErr {
            status: 0,
            message: crate::http::root_cause(&e),
            timeout: e.is_timeout(),
        })?;
        let status = res.status().as_u16();
        let bytes = res.bytes().await.map_err(|e| ApiErr {
            status: 0,
            message: e.to_string(),
            timeout: e.is_timeout(),
        })?;
        if status >= 400 {
            return Err(ApiErr {
                status,
                message: google_error(status, &bytes),
                timeout: false,
            });
        }
        if bytes.iter().all(u8::is_ascii_whitespace) {
            return Ok(json!({}));
        }
        serde_json::from_slice(&bytes).map_err(|e| ApiErr {
            status,
            message: format!("The answer is not JSON: {e}"),
            timeout: false,
        })
    }

    pub(super) async fn get(&self, url: &str) -> Result<Value, ApiErr> {
        self.call(Method::GET, url, None, self.timeout).await
    }

    /// Every item of a paged list (`pageToken` / `nextPageToken`).
    pub(super) async fn list_all(&self, url: &str, field: &str) -> Result<Vec<Value>, ApiErr> {
        let mut out = Vec::new();
        let mut page: Option<String> = None;
        for _ in 0..MAX_PAGES {
            let u = match &page {
                Some(p) => format!(
                    "{url}{}pageToken={p}",
                    if url.contains('?') { "&" } else { "?" }
                ),
                None => url.to_string(),
            };
            let v = self.get(&u).await?;
            if let Some(items) = v.get(field).and_then(Value::as_array) {
                out.extend(items.iter().cloned());
            }
            page = v
                .get("nextPageToken")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(String::from);
            if page.is_none() {
                break;
            }
        }
        Ok(out)
    }

    pub(super) async fn subscriptions(&self, project: &str) -> Result<Vec<Value>, ApiErr> {
        self.list_all(
            &format!(
                "{}/v1/projects/{project}/subscriptions?pageSize=1000",
                self.base
            ),
            "subscriptions",
        )
        .await
    }

    pub(super) fn url(&self, path: &str) -> String {
        format!("{}/v1/{path}", self.base)
    }

    pub(super) async fn pull(
        &self,
        sub: &str,
        max: u32,
        immediately: bool,
    ) -> Result<Vec<Value>, ApiErr> {
        let mut body = json!({ "maxMessages": max });
        if immediately {
            // deprecated but still honoured: Peek must answer at once, not wait for traffic
            body["returnImmediately"] = json!(true);
        }
        let wait = if immediately { self.timeout } else { PULL_WAIT };
        let v = self
            .call(
                Method::POST,
                &self.url(&format!("{sub}:pull")),
                Some(body),
                wait,
            )
            .await?;
        Ok(v.get("receivedMessages")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default())
    }

    pub(super) async fn ack(&self, sub: &str, ids: Vec<String>) -> Result<(), ApiErr> {
        if ids.is_empty() {
            return Ok(());
        }
        self.call(
            Method::POST,
            &self.url(&format!("{sub}:acknowledge")),
            Some(json!({ "ackIds": ids })),
            self.timeout,
        )
        .await
        .map(|_| ())
    }

    /// Ack deadline 0: the messages go back to the subscription at once.
    pub(super) async fn hand_back(&self, sub: &str, ids: Vec<String>) -> Result<(), ApiErr> {
        if ids.is_empty() {
            return Ok(());
        }
        self.call(
            Method::POST,
            &self.url(&format!("{sub}:modifyAckDeadline")),
            Some(json!({ "ackIds": ids, "ackDeadlineSeconds": 0 })),
            self.timeout,
        )
        .await
        .map(|_| ())
    }
}
