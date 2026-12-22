//! Shared leaf types and helpers used across HTTP, mock server, binary bodies, and streaming
//! protocol engines. Keeps cross-cutting utilities out of `http.rs` so other modules don't depend
//! on the full HTTP engine.

use std::path::Path;

use http::HeaderMap;
use serde::{Deserialize, Serialize};

pub(crate) const USER_AGENT: &str = concat!("voidHTTP/", env!("CARGO_PKG_VERSION"));

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct Kv {
    pub key: String,
    pub value: String,
}

/// Converts an HTTP header map into the `{ key, value }` list sent to the webview.
pub(crate) fn header_list(headers: &HeaderMap) -> Vec<Kv> {
    headers
        .iter()
        .map(|(k, v)| Kv {
            key: k.as_str().to_string(),
            value: String::from_utf8_lossy(v.as_bytes()).into_owned(),
        })
        .collect()
}

/// Walks an error's `source()` chain into a single message and appends a TLS hint when applicable.
pub(crate) fn root_cause(e: &(dyn std::error::Error + 'static)) -> String {
    let mut msg = e.to_string();
    let mut src = e.source();
    while let Some(s) = src {
        msg = format!("{msg}: {s}");
        src = s.source();
    }
    match crate::certs::tls_hint(&msg) {
        Some(hint) => format!("{msg}. {hint}"),
        None => msg,
    }
}

/// The Content-Type a file's extension says, `application/octet-stream` when it says nothing.
pub(crate) fn mime_of(path: &Path) -> String {
    mime_guess::from_path(path)
        .first_or_octet_stream()
        .essence_str()
        .to_string()
}
