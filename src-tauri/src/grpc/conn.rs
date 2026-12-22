//! The connection: the address as typed, TLS, Settings > Network and Certificates.

use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};

use tauri::ipc::Channel as IpcChannel;
use tonic::transport::{Channel, Endpoint};

use crate::http::{root_cause, USER_AGENT};

use super::types::{GrpcEvent, Target};

// ---------- connection ----------

/// host:port and whether to use TLS. A scheme in the address wins over the TLS switch.
pub(super) fn parse_address(address: &str, tls: bool) -> Result<(String, bool), String> {
    let raw = address.trim();
    if raw.is_empty() {
        return Err("Server address is empty".into());
    }
    let (rest, tls) = if let Some(r) = raw.strip_prefix("https://") {
        (r, true)
    } else if let Some(r) = raw.strip_prefix("http://") {
        (r, false)
    } else if let Some(r) = raw.strip_prefix("grpc://") {
        (r, tls)
    } else {
        (raw, tls)
    };
    let authority = rest.split('/').next().unwrap_or("").trim();
    if authority.is_empty() {
        return Err("Server address has no host".into());
    }
    // a port is needed; IPv6 literals keep their brackets
    let has_port = match authority.rfind(']') {
        Some(end) => authority[end..].contains(':'),
        None => authority.contains(':'),
    };
    let authority = if has_port {
        authority.to_string()
    } else {
        format!("{authority}:{}", if tls { 443 } else { 80 })
    };
    Ok((authority, tls))
}

/// One call's phase timing (`timing.rs`). The trace clock starts at `new`; the call runs inside
/// `timing::run(trace, ..)` so its own stamps (headers, body end) land, and the connector carries
/// the trace into tonic's connecting task.
pub(super) struct CallTiming {
    trace: Arc<Mutex<crate::timing::Trace>>,
    /// the address the TCP connection went to (the proxy's, behind one)
    remote: Arc<Mutex<Option<String>>>,
    sent: AtomicBool,
}

impl CallTiming {
    pub(super) fn new() -> Self {
        Self {
            trace: crate::timing::trace(),
            remote: Arc::new(Mutex::new(None)),
            sent: AtomicBool::new(false),
        }
    }

    pub(super) fn trace(&self) -> Arc<Mutex<crate::timing::Trace>> {
        self.trace.clone()
    }

    /// Whether the call got as far as opening a connection.
    pub(super) fn dialed(&self) -> bool {
        self.trace.lock().is_ok_and(|t| t.dialed())
    }

    /// Sends one GrpcEvent::Timing; any later call does nothing.
    /// A stream's timing ends at its response headers (or now, when it failed before them) and has
    /// no Download: messages keep coming for as long as the stream stays open.
    pub(super) fn emit(&self, events: &IpcChannel<GrpcEvent>, streamed: bool) {
        if self.sent.swap(true, Ordering::SeqCst) {
            return;
        }
        let remote = self.remote.lock().ok().and_then(|r| r.clone());
        let Ok(trace) = self.trace.lock() else {
            return;
        };
        let timing = if streamed {
            let end = trace.headers_at().unwrap_or_else(Instant::now);
            let mut t = trace.timing(end, remote);
            t.phases
                .retain(|p| p.name != crate::timing::PhaseName::Download);
            t
        } else {
            trace.timing(Instant::now(), remote)
        };
        let _ = events.send(GrpcEvent::Timing { timing });
    }
}

pub(super) async fn connect(
    target: &Target,
    timing: Option<&CallTiming>,
) -> Result<Channel, String> {
    let (authority, tls) = parse_address(&target.address, target.tls)?;
    let uri = format!("{}://{authority}", if tls { "https" } else { "http" });
    let endpoint = Endpoint::from_shared(uri)
        .map_err(|e| format!("Invalid server address: {e}"))?
        .user_agent(USER_AGENT)
        .map_err(|e| e.to_string())?
        .connect_timeout(Duration::from_secs(10))
        .tcp_nodelay(true);

    // the TCP connection comes from Settings > Network (secure DNS, proxy); rustls and h2 go on top
    let remote = timing.map(|t| t.remote.clone());
    let tcp = tower::service_fn(move |uri: http::Uri| {
        let remote = remote.clone();
        async move {
            let host = uri
                .host()
                .ok_or_else(|| std::io::Error::other("the address has no host"))?
                .to_string();
            let port = uri
                .port_u16()
                .unwrap_or(if uri.scheme_str() == Some("https") {
                    443
                } else {
                    80
                });
            let stream = crate::net::current().connect(&host, port).await?;
            if let (Some(slot), Ok(addr)) = (remote, stream.peer_addr()) {
                if let Ok(mut slot) = slot.lock() {
                    *slot = Some(addr.to_string());
                }
            }
            Ok::<_, std::io::Error>(hyper_util::rt::TokioIo::new(stream))
        }
    });
    let host = authority
        .rsplit_once(':')
        .map_or(authority.as_str(), |(h, _)| h)
        .trim_matches(['[', ']']);
    let port = authority
        .rsplit_once(':')
        .and_then(|(_, p)| p.parse().ok())
        .unwrap_or(if tls { 443 } else { 80 });
    let mut tls_config = crate::certs::tls_config(target.insecure, host, port)?;
    if timing.is_some() {
        // rustls' default session cache and no key log, each with a timing stamp (timing.rs)
        tls_config.resumption =
            rustls::client::Resumption::store(Arc::new(crate::timing::TimedSessions::new()));
        tls_config.key_log = Arc::new(crate::timing::TlsVersionLog);
    }
    let connector = hyper_rustls::HttpsConnectorBuilder::new()
        .with_tls_config(tls_config)
        .https_or_http()
        .enable_http2()
        .wrap_connector(tcp);

    let connected = match timing {
        Some(t) => {
            endpoint
                .connect_with_connector(crate::timing::scoped(t.trace(), connector))
                .await
        }
        None => endpoint.connect_with_connector(connector).await,
    };
    connected.map_err(|e| format!("Connection failed: {}", root_cause(&e)))
}
