//! What crosses the IPC boundary: requests from the webview and events back to it.

use serde::{Deserialize, Serialize};

use crate::session::text_or_b64;

use super::packet::Props;

// ---------- wire types (camelCase to the webview) ----------

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MqttRequest {
    /// the connection's id, used to publish, change subscriptions and close
    pub id: String,
    /// mqtt://, mqtts://, ws:// or wss://; host:port alone means mqtt://
    pub url: String,
    /// "5" or "3.1.1"
    #[serde(default)]
    pub version: String,
    /// empty: a random one for this connection
    #[serde(default)]
    pub client_id: String,
    #[serde(default = "yes")]
    pub clean_start: bool,
    /// seconds; 0 turns keep alive off
    #[serde(default = "keep_alive_default")]
    pub keep_alive: u16,
    /// MQTT 5: seconds the broker keeps the session after the connection ends
    #[serde(default)]
    pub session_expiry: u32,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub will: Option<WillRequest>,
    /// subscribed right after the broker accepts the connection
    #[serde(default)]
    pub subs: Vec<SubRequest>,
    /// Settings > Requests > skip TLS verification
    #[serde(default)]
    pub insecure: bool,
    #[serde(default)]
    pub timeout_ms: u64,
}

pub(super) fn yes() -> bool {
    true
}
fn keep_alive_default() -> u16 {
    60
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WillRequest {
    pub topic: String,
    #[serde(default)]
    pub payload: String,
    #[serde(default)]
    pub qos: u8,
    #[serde(default)]
    pub retain: bool,
    /// MQTT 5: seconds the broker waits before publishing it
    #[serde(default)]
    pub delay: u32,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SubRequest {
    pub filter: String,
    #[serde(default)]
    pub qos: u8,
    #[serde(default)]
    pub no_local: bool,
    #[serde(default)]
    pub retain_as_published: bool,
    /// 0 send retained messages, 1 only for a new subscription, 2 never
    #[serde(default)]
    pub retain_handling: u8,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UserProp {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublishRequest {
    /// a publish and its ack share this
    pub seq: u64,
    pub topic: String,
    #[serde(default)]
    pub payload: String,
    #[serde(default)]
    pub qos: u8,
    #[serde(default)]
    pub retain: bool,
    /// MQTT 5 properties; empty / None are left out
    #[serde(default)]
    pub content_type: String,
    #[serde(default)]
    pub utf8: Option<bool>,
    #[serde(default)]
    pub message_expiry: Option<u32>,
    #[serde(default)]
    pub response_topic: String,
    #[serde(default)]
    pub correlation: String,
    #[serde(default)]
    pub user: Vec<UserProp>,
}

/// What the broker said about the connection, and what we asked for.
#[derive(Debug, Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct ConnInfo {
    /// host:port
    pub broker: String,
    /// the address the name resolved to, when Settings > Network looked it up
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ip: Option<String>,
    /// "TCP", "TCP + TLS", "WebSocket", "WebSocket + TLS"
    pub transport: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    pub version: String,
    pub client_id: String,
    /// the client id was made up for this connection (or by the broker)
    pub random_id: bool,
    pub assigned_id: bool,
    pub clean_start: bool,
    pub keep_alive: u16,
    /// the broker set its own keep alive (MQTT 5)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_keep_alive: Option<u16>,
    pub session_expiry: u32,
    pub session_present: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub username: Option<String>,
    /// "topic · QoS 1 · retained · delay 5 s"
    #[serde(skip_serializing_if = "Option::is_none")]
    pub will: Option<String>,
    /// CONNACK properties (MQTT 5)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_qos: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub retain_available: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wildcards: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shared: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sub_ids: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub receive_max: Option<u16>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_packet_size: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub topic_alias_max: Option<u16>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response_info: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub user: Vec<UserProp>,
    /// ms from Connect until the broker accepted
    pub connect_ms: u64,
}

#[derive(Debug, Serialize, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SubResult {
    pub filter: String,
    /// the QoS asked for
    pub qos: u8,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub granted: Option<u8>,
    /// "0x87 Not authorized", or why it was never sent
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// MQTT 5 properties of a message, as the list shows them.
#[derive(Debug, Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct MsgProps {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub content_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub utf8: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message_expiry: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response_topic: Option<String>,
    /// text, or base64 when `correlation_bin`
    #[serde(skip_serializing_if = "Option::is_none")]
    pub correlation: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub correlation_bin: bool,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub user: Vec<UserProp>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub subscription_ids: Vec<u32>,
}

impl MsgProps {
    pub(super) fn of(p: &Props) -> Option<Self> {
        let (correlation, correlation_bin) = match &p.correlation {
            Some(c) => {
                let (s, bin) = text_or_b64(c);
                (Some(s), bin)
            }
            None => (None, false),
        };
        let m = MsgProps {
            content_type: p.content_type.clone(),
            utf8: p.payload_format.map(|f| f == 1),
            message_expiry: p.message_expiry,
            response_topic: p.response_topic.clone(),
            correlation,
            correlation_bin,
            user: p
                .user
                .iter()
                .map(|(k, v)| UserProp {
                    key: k.clone(),
                    value: v.clone(),
                })
                .collect(),
            subscription_ids: p.subscription_ids.clone(),
        };
        let empty = m.content_type.is_none()
            && m.utf8.is_none()
            && m.message_expiry.is_none()
            && m.response_topic.is_none()
            && m.correlation.is_none()
            && m.user.is_empty()
            && m.subscription_ids.is_empty();
        (!empty).then_some(m)
    }
}

#[derive(Debug, Serialize, Clone)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "type"
)]
pub enum MqttEvent {
    /// the broker accepted the connection
    Connected {
        info: ConnInfo,
    },
    /// the broker's answer to a SUBSCRIBE, or a filter that could not be sent
    Subscribed {
        results: Vec<SubResult>,
        at_ms: u64,
    },
    Unsubscribed {
        filters: Vec<String>,
        at_ms: u64,
    },
    /// a message received ("in", kind "publish"), one published ("out", kind "publish"),
    /// or the broker's answer to a publish ("in", kind "ack")
    Message {
        dir: &'static str,
        kind: &'static str,
        #[serde(skip_serializing_if = "Option::is_none")]
        topic: Option<String>,
        qos: u8,
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        retain: bool,
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        dup: bool,
        /// the payload: text, or base64 when `value_bin`
        data: String,
        #[serde(skip_serializing_if = "std::ops::Not::not")]
        value_bin: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        props: Option<MsgProps>,
        /// a publish and its ack share this
        #[serde(skip_serializing_if = "Option::is_none")]
        ack_id: Option<u64>,
        /// an ack: how long the broker took
        #[serde(skip_serializing_if = "Option::is_none")]
        ack_ms: Option<u64>,
        /// an ack: "PUBACK", or "PUBREC → PUBCOMP"
        #[serde(skip_serializing_if = "Option::is_none")]
        ack: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        packet_id: Option<u16>,
        /// an ack's reason code when it isn't plain Success, e.g. "0x10 No matching subscribers"
        #[serde(skip_serializing_if = "Option::is_none")]
        reason: Option<String>,
        /// an ack: the publish failed
        #[serde(skip_serializing_if = "Option::is_none")]
        error: Option<String>,
        size: usize,
        /// ms since the broker accepted the connection
        at_ms: u64,
    },
    /// the connection never got to the broker's yes; it ends here
    Failed {
        /// "connect", "tls", "ws", "mqtt" (no or a broken answer), "refused" (CONNACK said no)
        stage: &'static str,
        broker: String,
        message: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        hint: Option<String>,
        /// the CONNACK code when refused
        #[serde(skip_serializing_if = "Option::is_none")]
        code: Option<u8>,
        elapsed_ms: u64,
    },
    Close {
        /// "client" (Disconnect), "server" (a DISCONNECT from the broker) or "lost"
        by: &'static str,
        /// the broker's DISCONNECT reason code
        #[serde(skip_serializing_if = "Option::is_none")]
        code: Option<u8>,
        reason: String,
        /// ms the connection was open
        elapsed_ms: u64,
    },
}
