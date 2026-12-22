//! What crosses the IPC boundary: requests from the webview and events back to it.

use serde::{Deserialize, Serialize};

use crate::http::Kv;

use super::auth::AuthReq;

// ---------- wire types (camelCase to the webview) ----------

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PubsubRequest {
    /// client id, used to publish, pull, pause and close
    pub id: String,
    pub project: String,
    /// the short topic id
    pub topic: String,
    pub auth: AuthReq,
    /// host only; empty for pubsub.googleapis.com
    #[serde(default)]
    pub endpoint: String,
    /// "temp", "peek", "consume" or "publish"
    pub mode: String,
    /// peek and consume: the short subscription id
    #[serde(default)]
    pub subscription: String,
    /// temp: an attribute filter
    #[serde(default)]
    pub filter: String,
    /// temp: enableMessageOrdering
    #[serde(default)]
    pub ordering: bool,
    /// seconds, temp and consume
    #[serde(default = "ack_default")]
    pub ack_deadline: u32,
    /// emulator only: make the topic when it is missing
    #[serde(default)]
    pub create_topic: bool,
    #[serde(default)]
    pub insecure: bool,
    #[serde(default)]
    pub timeout_ms: u64,
}

fn ack_default() -> u32 {
    60
}

/// A message to publish. `data` is the editor's text; Google wants it base64, that happens here.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Publish {
    pub seq: u64,
    #[serde(default)]
    pub data: String,
    #[serde(default)]
    pub attributes: Vec<Kv>,
    #[serde(default)]
    pub ordering_key: Option<String>,
}

#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ListItem {
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub disabled: bool,
}

#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DeadLetter {
    pub topic: String,
    pub max_attempts: u32,
}

/// One subscription on the topic, as the Topic tab lists it.
#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SubInfo {
    pub name: String,
    /// "Pull", "Push", "BigQuery" or "Cloud Storage"
    pub delivery: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub endpoint: Option<String>,
    pub ack_deadline: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub filter: Option<String>,
    /// "dead-letter-topic · 5"
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dead_letter: Option<String>,
    pub ordering: bool,
}

/// What the connected line and the Topic tab show.
#[derive(Debug, Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Info {
    pub project: String,
    pub topic: String,
    pub endpoint: String,
    pub emulator: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub identity: Option<String>,
    pub auth_kind: String,
    pub mode: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subscription: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dead_letter: Option<DeadLetter>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub retention: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub schema: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kms: Option<String>,
    pub labels: Vec<Kv>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subscriptions: Option<Vec<SubInfo>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subs_error: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "type"
)]
pub enum PubsubEvent {
    /// signed in, the topic is there and reading (if any) is set up
    Connected {
        info: Info,
        elapsed_ms: u64,
    },
    /// fresh topic facts (Refresh on the Topic tab)
    Topic {
        info: Info,
    },
    /// a message read ("in", kind "record"), one published ("out", kind "record"), or Google's answer to a publish ("in", kind "ack")
    Message {
        dir: &'static str,
        kind: &'static str,
        /// text, or base64 when `value_bin`
        data: String,
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        value_bin: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        message_id: Option<String>,
        /// the ordering key
        #[serde(skip_serializing_if = "Option::is_none")]
        key: Option<String>,
        /// the attributes
        #[serde(skip_serializing_if = "Vec::is_empty")]
        headers: Vec<Kv>,
        /// publishTime, ms since the epoch
        #[serde(skip_serializing_if = "Option::is_none")]
        ts: Option<i64>,
        /// deliveryAttempt, when the subscription counts them (dead-letter policy)
        #[serde(skip_serializing_if = "Option::is_none")]
        attempt: Option<u32>,
        /// a read message: "acked" or "returned" (Peek)
        #[serde(skip_serializing_if = "Option::is_none")]
        handed: Option<&'static str>,
        /// a published message and its answer share this
        #[serde(skip_serializing_if = "Option::is_none")]
        ack_id: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        ack_ms: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        error: Option<String>,
        size: usize,
        /// ms since Connect
        at_ms: u64,
    },
    /// Peek: pull number `n` brought `count` new messages and `skipped` already shown; its messages follow
    Pulled {
        n: u32,
        count: usize,
        skipped: usize,
        at_ms: u64,
    },
    Paused {
        paused: bool,
        at_ms: u64,
    },
    /// something to say that doesn't end the connection
    Notice {
        message: String,
    },
    /// the connection never got to reading; it ends here
    Failed {
        /// "auth", "topic" or "subscription"
        stage: &'static str,
        message: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        hint: Option<String>,
        elapsed_ms: u64,
    },
    Close {
        /// "client" (Disconnect) or "lost"
        by: &'static str,
        reason: String,
        elapsed_ms: u64,
    },
}
