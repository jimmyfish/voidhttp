//! The HTTP layer shared by the Pub/Sub engine and its sign-in code: reqwest clients built
//! like the HTTP engine's, and Google's error bodies turned into one readable line. Kept apart
//! from `pubsub.rs` so `auth.rs` can use it without importing its parent module.

use std::{collections::HashMap, sync::Mutex, time::Duration};

use reqwest::Client;
use serde_json::Value;

const USER_AGENT: &str = concat!("voidHTTP/", env!("CARGO_PKG_VERSION"));

/// reqwest clients per host: each host gets its own TLS setup (CA list, client certificate) from
/// Settings > Certificates, and Settings > Network (secure DNS, proxy) applies to all of them.
pub struct Clients {
    insecure: bool,
    map: Mutex<HashMap<String, Client>>,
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
        let key = format!("{}://{host}:{port}", u.scheme());
        let mut map = self.map.lock().map_err(|e| e.to_string())?;
        if let Some(c) = map.get(&key) {
            return Ok(c.clone());
        }
        let mut builder = Client::builder()
            .user_agent(USER_AGENT)
            .connect_timeout(Duration::from_secs(15));
        if u.scheme() == "https" {
            let mut tls = crate::certs::tls_config(self.insecure, &host, port)?;
            tls.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];
            builder = builder.use_preconfigured_tls(tls);
        }
        let client = crate::net::current()
            .apply(builder)?
            .build()
            .map_err(|e| format!("failed to build HTTP client: {e}"))?;
        map.insert(key, client.clone());
        Ok(client)
    }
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
