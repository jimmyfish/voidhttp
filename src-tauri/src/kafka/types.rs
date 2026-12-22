//! What crosses the IPC boundary: requests from the webview and events back to it.

use serde::{Deserialize, Serialize};

// ---------- wire types (camelCase to the webview) ----------

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KafkaRequest {
    /// client id, used to produce, seek and close
    pub id: String,
    /// bootstrap brokers, host:port separated by commas, spaces or new lines
    pub brokers: String,
    pub topic: String,
    #[serde(default)]
    pub client_id: String,
    /// "none", "plain", "scram-sha-256" or "scram-sha-512"
    #[serde(default)]
    pub sasl: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub tls: bool,
    #[serde(default)]
    pub insecure: bool,
    /// where reading starts
    pub from: Seek,
    /// 0 none, 1 the leader, -1 all in-sync replicas
    #[serde(default = "acks_default")]
    pub acks: i16,
    /// "none", "gzip", "lz4", "snappy" or "zstd", for produced records
    #[serde(default)]
    pub compression: String,
    #[serde(default)]
    pub timeout_ms: u64,
}

fn acks_default() -> i16 {
    -1
}

/// Where reading starts: the newest end, the oldest kept record, the last n of each partition,
/// a point in time (ms since the epoch), or one partition at an offset.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "kind"
)]
pub enum Seek {
    Latest,
    Earliest,
    Last { n: i64 },
    Time { ms: i64 },
    Offset { partition: i32, offset: i64 },
}

/// A record to produce. The key comes as base64 (the webview turned String / JSON / Base64 / Hex
/// into bytes); the value is the editor's text.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Produce {
    pub seq: u64,
    #[serde(default)]
    pub key: Option<String>,
    #[serde(default)]
    pub value: Option<String>,
    #[serde(default)]
    pub headers: Vec<crate::http::Kv>,
    /// None picks one: from the key (Kafka's murmur2, like the Java client), else round robin
    #[serde(default)]
    pub partition: Option<i32>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Broker {
    pub id: i32,
    pub host: String,
    pub port: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rack: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PartitionInfo {
    pub partition: i32,
    pub leader: i32,
    pub replicas: Vec<i32>,
    pub isr: Vec<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub earliest: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latest: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// What the Topic tab shows: the cluster, then the topic's partitions with their offsets.
#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Cluster {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cluster_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub controller_id: Option<i32>,
    pub brokers: Vec<Broker>,
    pub topic: String,
    pub partitions: Vec<PartitionInfo>,
    /// every topic name on the cluster, for the Topic field's suggestions
    pub topics: Vec<String>,
    /// the bootstrap broker that answered, host:port
    pub bootstrap: String,
    /// "SCRAM-SHA-512" and so on; None without SASL
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sasl: Option<String>,
    pub tls: bool,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Header {
    pub key: String,
    /// text, or base64 when `bin`
    pub value: String,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub bin: bool,
}

#[derive(Debug, Serialize, Clone)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "type"
)]
pub enum KafkaEvent {
    /// the cluster answered and the topic exists; reading starts now
    Connected {
        cluster: Cluster,
        from: Seek,
        elapsed_ms: u64,
    },
    /// fresh topic facts (Refresh on the Topic tab)
    Topic {
        cluster: Cluster,
    },
    /// a record read ("in", kind "record"), one produced ("out", kind "record"), or the broker's answer to a produce ("in", kind "ack")
    Message {
        dir: &'static str,
        kind: &'static str,
        partition: i32,
        #[serde(skip_serializing_if = "Option::is_none")]
        offset: Option<i64>,
        /// the record's own time, ms since the epoch
        #[serde(skip_serializing_if = "Option::is_none")]
        ts: Option<i64>,
        /// text, or base64 when `key_bin`; None for a record without a key
        #[serde(skip_serializing_if = "Option::is_none")]
        key: Option<String>,
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        key_bin: bool,
        /// the value: text, or base64 when `value_bin`
        data: String,
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        value_bin: bool,
        /// a tombstone: the record has no value at all
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        value_null: bool,
        #[serde(skip_serializing_if = "Vec::is_empty")]
        headers: Vec<Header>,
        /// a produced record and its ack share this
        #[serde(skip_serializing_if = "Option::is_none")]
        ack_id: Option<u64>,
        /// an ack: how long the broker took
        #[serde(skip_serializing_if = "Option::is_none")]
        ack_ms: Option<u64>,
        /// an ack: the acks setting it was sent with
        #[serde(skip_serializing_if = "Option::is_none")]
        acks: Option<i16>,
        /// an ack: the produce failed
        #[serde(skip_serializing_if = "Option::is_none")]
        error: Option<String>,
        size: usize,
        /// ms since the connection was made
        at_ms: u64,
    },
    /// reading moved: the list starts over
    Seeked {
        from: Seek,
        at_ms: u64,
    },
    Paused {
        paused: bool,
        at_ms: u64,
    },
    /// while paused: records on the topic past where reading stopped
    Waiting {
        count: i64,
    },
    /// something to say that doesn't end the connection (a seek that could not be done)
    Notice {
        message: String,
    },
    /// the connection never got to reading; it ends here
    Failed {
        /// "connect" (no bootstrap broker), "tls", "sasl", "broker" (a leader the cluster named), "topic"
        stage: &'static str,
        #[serde(skip_serializing_if = "Option::is_none")]
        broker: Option<String>,
        message: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        hint: Option<String>,
        /// topic names on the cluster, when the topic was not found
        #[serde(skip_serializing_if = "Vec::is_empty")]
        topics: Vec<String>,
        elapsed_ms: u64,
    },
    Close {
        /// "client" (Disconnect) or "lost"
        by: &'static str,
        reason: String,
        /// ms the connection was open
        elapsed_ms: u64,
    },
}
