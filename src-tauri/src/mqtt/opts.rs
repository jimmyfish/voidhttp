//! Where to connect (the broker URL) and the connection options taken from the request.

use std::time::Duration;

use super::{
    packet::{self, Connect, Packet, Props, Version, Will},
    types::MqttRequest,
    DEFAULT_TIMEOUT, MAX_IN,
};

// ---------- where to connect ----------

#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Target {
    pub(super) tls: bool,
    pub(super) ws: bool,
    pub(super) host: String,
    pub(super) port: u16,
    /// WebSocket only: the path and query
    pub(super) path: String,
}

impl Target {
    pub(super) fn parse(raw: &str) -> Result<Self, String> {
        let raw = raw.trim();
        if raw.is_empty() {
            return Err("Enter the broker URL, e.g. mqtt://broker.example.com:1883".into());
        }
        let (scheme, rest) = match raw.split_once("://") {
            Some((s, r)) => (s.to_ascii_lowercase(), r),
            None => ("mqtt".to_string(), raw),
        };
        let (tls, ws, port) = match scheme.as_str() {
            "mqtt" | "tcp" => (false, false, 1883),
            "mqtts" | "ssl" | "tls" | "mqtt+ssl" => (true, false, 8883),
            "ws" => (false, true, 80),
            "wss" => (true, true, 443),
            other => {
                return Err(format!(
                    "Unknown scheme {other}://. Use mqtt://, mqtts://, ws:// or wss://"
                ))
            }
        };
        // the url crate splits host, port and path; a non-special scheme keeps the port as typed
        let url = url::Url::parse(&format!(
            "{}://{rest}",
            if ws { scheme.as_str() } else { "mqtt" }
        ))
        .map_err(|e| format!("Not a broker URL: {e}"))?;
        let host = url
            .host_str()
            .unwrap_or_default()
            .trim_matches(['[', ']'])
            .to_string();
        if host.is_empty() {
            return Err("The broker URL has no host".into());
        }
        let port = url.port().unwrap_or(port);
        // most brokers serve MQTT over WebSocket at /mqtt; a URL with no path at all means that
        let path = if !ws {
            String::new()
        } else if !rest.contains('/') && !rest.contains('?') {
            "/mqtt".into()
        } else {
            match url.query() {
                Some(q) => format!("{}?{q}", url.path()),
                None => url.path().to_string(),
            }
        };
        Ok(Self {
            tls,
            ws,
            host,
            port,
            path,
        })
    }

    pub(super) fn transport(&self) -> &'static str {
        match (self.ws, self.tls) {
            (false, false) => "TCP",
            (false, true) => "TCP + TLS",
            (true, false) => "WebSocket",
            (true, true) => "WebSocket + TLS",
        }
    }

    pub(super) fn addr(&self) -> String {
        if self.host.contains(':') {
            format!("[{}]:{}", self.host, self.port)
        } else {
            format!("{}:{}", self.host, self.port)
        }
    }
}

// ---------- options ----------

#[derive(Debug, Clone)]
pub(super) struct Opts {
    pub(super) version: Version,
    pub(super) client_id: String,
    pub(super) random_id: bool,
    pub(super) clean_start: bool,
    pub(super) keep_alive: u16,
    pub(super) session_expiry: u32,
    pub(super) username: Option<String>,
    pub(super) password: Option<String>,
    pub(super) will: Option<Will>,
    pub(super) insecure: bool,
    pub(super) timeout: Duration,
}

impl Opts {
    pub(super) fn from(r: &MqttRequest) -> Result<Self, String> {
        let version = match r.version.trim() {
            "3.1.1" | "3" | "4" => Version::V311,
            _ => Version::V5,
        };
        let id = r.client_id.trim();
        let (client_id, random_id) = if id.is_empty() {
            (random_client_id(), true)
        } else {
            (id.to_string(), false)
        };
        let username = (!r.username.is_empty()).then(|| r.username.clone());
        let password = (!r.password.is_empty()).then(|| r.password.clone());
        if version == Version::V311 && password.is_some() && username.is_none() {
            return Err(
                "MQTT 3.1.1 sends a password only with a username. Add the username in Auth."
                    .into(),
            );
        }
        let long = |what: &str, s: &str| {
            (s.len() > packet::MAX_STR)
                .then(|| format!("{what} is longer than 65 535 bytes, the most MQTT carries"))
        };
        if let Some(e) = long("The client ID", id)
            .or_else(|| long("The username", &r.username))
            .or_else(|| long("The password", &r.password))
        {
            return Err(e);
        }
        if let Some(e) = r
            .will
            .as_ref()
            .and_then(|w| long("The Last Will message", &w.payload))
        {
            return Err(e);
        }
        let will = match &r.will {
            Some(w) => {
                let topic = w.topic.trim();
                if let Some(p) = packet::topic_name_problem(topic) {
                    return Err(format!("Last Will: {p}"));
                }
                Some(Will {
                    topic: topic.to_string(),
                    payload: w.payload.as_bytes().to_vec(),
                    qos: w.qos.min(2),
                    retain: w.retain,
                    props: Props {
                        will_delay: (version == Version::V5 && w.delay > 0).then_some(w.delay),
                        ..Default::default()
                    },
                })
            }
            None => None,
        };
        Ok(Self {
            version,
            client_id,
            random_id,
            clean_start: r.clean_start,
            keep_alive: r.keep_alive,
            session_expiry: r.session_expiry,
            username,
            password,
            will,
            insecure: r.insecure,
            timeout: if r.timeout_ms > 0 {
                Duration::from_millis(r.timeout_ms)
            } else {
                DEFAULT_TIMEOUT
            },
        })
    }

    pub(super) fn connect_packet(&self) -> Packet {
        let v5 = self.version == Version::V5;
        Packet::Connect(Connect {
            version: self.version,
            client_id: self.client_id.clone(),
            clean_start: self.clean_start,
            keep_alive: self.keep_alive,
            username: self.username.clone(),
            password: self.password.as_ref().map(|p| p.as_bytes().to_vec()),
            will: self.will.clone(),
            props: if v5 {
                Props {
                    session_expiry: (self.session_expiry > 0).then_some(self.session_expiry),
                    max_packet_size: Some(MAX_IN as u32),
                    ..Default::default()
                }
            } else {
                Props::default()
            },
        })
    }

    pub(super) fn will_label(&self) -> Option<String> {
        let w = self.will.as_ref()?;
        let mut s = format!("{} · QoS {}", w.topic, w.qos);
        if w.retain {
            s.push_str(" · retained");
        }
        if let Some(d) = w.props.will_delay {
            s.push_str(&format!(" · delay {d} s"));
        }
        Some(s)
    }
}

/// "voidhttp" and 10 hex digits: letters and digits only, 18 bytes, as strict 3.1.1 brokers want.
pub(super) fn random_client_id() -> String {
    use std::hash::{BuildHasher, Hasher};
    // RandomState is seeded per process from the OS; mix in the time so two connects differ
    let mut h = std::collections::hash_map::RandomState::new().build_hasher();
    h.write_u128(
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0),
    );
    format!("voidhttp{:010x}", h.finish() & 0xFF_FFFF_FFFF)
}

pub(super) fn random_u16() -> u16 {
    use std::hash::{BuildHasher, Hasher};
    let mut h = std::collections::hash_map::RandomState::new().build_hasher();
    h.write_u8(0);
    h.finish() as u16
}
