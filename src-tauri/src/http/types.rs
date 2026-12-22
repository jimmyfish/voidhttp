//! HTTP request/response wire types shared with the webview and client pool options.

use base64::Engine;
use serde::{Deserialize, Serialize};

use crate::common::Kv;
use crate::cookies::CookieScope;
use crate::timing::Timing;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MultipartField {
    pub key: String,
    pub value: String,
    pub kind: FieldKind,
}

#[derive(Debug, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum FieldKind {
    /// value is an absolute path
    File,
    /// anything but "file" is sent as text
    #[serde(other)]
    Text,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum RequestBody {
    Text {
        content: String,
    },
    FormUrlEncoded {
        fields: Vec<Kv>,
    },
    Multipart {
        fields: Vec<MultipartField>,
    },
    /// The bytes of a file on disk, as they are. `path` is empty when none was chosen.
    File {
        path: String,
    },
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestOptions {
    #[serde(default = "default_timeout")]
    pub timeout_ms: u64,
    #[serde(default = "default_true")]
    pub follow_redirects: bool,
    #[serde(default)]
    pub insecure: bool,
}

fn default_timeout() -> u64 {
    30_000
}
fn default_true() -> bool {
    true
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequest {
    /// Client-generated id used for cancellation.
    pub id: String,
    pub method: String,
    pub url: String,
    pub headers: Vec<Kv>,
    pub body: Option<RequestBody>,
    pub options: RequestOptions,
    /// Digest, NTLM or AWS Signature: applied here, after the body is known (src/auth.rs)
    #[serde(default)]
    pub auth: Option<crate::auth::EngineAuth>,
    /// the collection's cookie jar and its switches (src/cookies.rs); None = the default jar
    #[serde(default)]
    pub cookies: Option<CookieScope>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponse {
    pub status: u16,
    pub status_text: String,
    pub http_version: String,
    pub url: String,
    pub headers: Vec<Kv>,
    /// UTF-8 text, or base64 when the payload is not valid UTF-8.
    pub body: String,
    pub body_encoding: BodyEncoding,
    pub size: usize,
    /// the same span as `timing.total_ms`, whole milliseconds
    pub elapsed_ms: u64,
    /// where the time went, phase by phase (timing.rs)
    pub timing: Timing,
}

/// How a body crosses to the webview: UTF-8 text as is, anything else as base64.
#[derive(Debug, Serialize, Deserialize, Clone, Copy, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum BodyEncoding {
    #[default]
    Utf8,
    Base64,
}

impl BodyEncoding {
    /// The bytes as text when they are UTF-8, else as base64.
    pub fn encode(bytes: Vec<u8>) -> (String, Self) {
        match String::from_utf8(bytes) {
            Ok(text) => (text, Self::Utf8),
            Err(e) => (
                base64::engine::general_purpose::STANDARD.encode(e.into_bytes()),
                Self::Base64,
            ),
        }
    }

    /// The bytes a body in this encoding stands for.
    pub fn decode(self, body: String) -> Result<Vec<u8>, String> {
        match self {
            Self::Utf8 => Ok(body.into_bytes()),
            Self::Base64 => base64::engine::general_purpose::STANDARD
                .decode(body.as_bytes())
                .map_err(|e| format!("the response body is not valid base64: {e}")),
        }
    }
}

/// A send that got no response: the message, and how far it got before it failed.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SendError {
    pub message: String,
    /// the person cancelled it; `message` is then "Request cancelled"
    pub cancelled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub timing: Option<Box<Timing>>,
}

impl SendError {
    pub(super) fn new(message: String) -> Self {
        Self {
            message,
            cancelled: false,
            timing: None,
        }
    }
}

/// How a pooled client behaves; one client per combination (and client certificate).
#[derive(Debug, Hash, Eq, PartialEq, Clone, Copy)]
pub(crate) struct ClientOpts {
    pub follow_redirects: bool,
    pub insecure: bool,
    /// HTTP/1.1 only (NTLM)
    pub http1: bool,
}
