//! The HTTP layer shared by the Pub/Sub engine and its sign-in code: reqwest clients built
//! like the HTTP engine's, and Google's error bodies turned into one readable line. Kept apart
//! from `pubsub.rs` so `auth.rs` can use it without importing its parent module.

use std::{collections::HashMap, sync::Mutex, time::Duration};

use reqwest::Client;
use serde_json::Value;

use crate::http::USER_AGENT;

/// reqwest clients per host: each host gets its own TLS setup (CA list, client certificate) from
/// Settings > Certificates, and Settings > Network (secure DNS, proxy) applies to all of them.
/// Kept by `scheme://host:port` and the settings generation (`net::generation`), so a change in
/// Settings reaches a session that is already open.
pub struct Clients {
    insecure: bool,
    map: Mutex<HashMap<(String, u64), Client>>,
}

impl Clients {
    pub fn new(insecure: bool) -> Self {
        Self {
            insecure,
            map: Mutex::new(HashMap::new()),
        }
    }

    pub fn get(&self, url: &str) -> Result<Client, String> {
        let u = reqwest::Url::parse(url).map_err(|e| format!("Invalid URL {url}: {e}"))?;
        let host = u
            .host_str()
            .unwrap_or_default()
            .trim_matches(['[', ']'])
            .to_string();
        let port = u.port_or_known_default().unwrap_or(443);
        let generation = crate::net::generation();
        let key = (format!("{}://{host}:{port}", u.scheme()), generation);
        if let Some(c) = self.map.lock().map_err(|e| e.to_string())?.get(&key) {
            return Ok(c.clone());
        }
        let mut builder = Client::builder()
            .user_agent(USER_AGENT)
            .connect_timeout(Duration::from_secs(15));
        let mut tls = if u.scheme() == "https" {
            crate::certs::tls_config(self.insecure, &host, port)?
        } else {
            plain_tls()?
        };
        tls.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];
        builder = builder.tls_backend_preconfigured(tls);
        let client = crate::net::current()
            .apply(builder)?
            .build()
            .map_err(|e| format!("failed to build HTTP client: {e}"))?;
        let mut map = self.map.lock().map_err(|e| e.to_string())?;
        // clients of older settings are never asked for again
        map.retain(|(_, g), _| *g == generation);
        Ok(map.entry(key).or_insert(client).clone())
    }
}

/// TLS for a plain-HTTP endpoint (an emulator), used only if it redirects to https: the public
/// roots on ring, as reqwest's own default was. reqwest is built without a crypto provider of its
/// own, so a client must never fall back to its default TLS setup.
fn plain_tls() -> Result<rustls::ClientConfig, String> {
    let roots = rustls::RootCertStore {
        roots: webpki_roots::TLS_SERVER_ROOTS.to_vec(),
    };
    Ok(
        rustls::ClientConfig::builder_with_provider(std::sync::Arc::new(
            rustls::crypto::ring::default_provider(),
        ))
        .with_safe_default_protocol_versions()
        .map_err(|e| format!("TLS setup failed: {e}"))?
        .with_root_certificates(roots)
        .with_no_client_auth(),
    )
}

/// `{"error":{"status":"PERMISSION_DENIED","message":"…"}}` -> "PERMISSION_DENIED: …";
/// `{"error":"invalid_grant","error_description":"…"}` -> "invalid_grant: …"; else the status and body.
pub fn google_error(status: u16, body: &[u8]) -> String {
    if let Ok(v) = serde_json::from_slice::<Value>(body) {
        match v.get("error") {
            Some(Value::Object(e)) => {
                let msg = e
                    .get("message")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .trim();
                let code = e.get("status").and_then(Value::as_str).unwrap_or("").trim();
                match (code.is_empty(), msg.is_empty()) {
                    (false, false) => return format!("{code}: {msg}"),
                    (true, false) => return msg.to_string(),
                    (false, true) => return code.to_string(),
                    _ => {}
                }
            }
            Some(Value::String(code)) => {
                return match v
                    .get("error_description")
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|d| !d.is_empty())
                {
                    Some(d) => format!("{code}: {d}"),
                    None => code.clone(),
                };
            }
            _ => {}
        }
    }
    let text = String::from_utf8_lossy(body);
    let text = text.trim();
    let cut: String = text.chars().take(300).collect();
    if cut.is_empty() {
        format!("HTTP {status}")
    } else {
        format!("HTTP {status}: {cut}")
    }
}
