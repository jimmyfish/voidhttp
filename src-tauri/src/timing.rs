//! Where the time of an HTTP send went: DNS lookup, TCP connect, TLS handshake, waiting for the
//! first byte, download. reqwest reports none of this, so each phase is stamped from a hook that
//! runs inside the send's own task:
//!
//! - DNS: the resolver reqwest is handed (`net.rs`, `Resolve`)
//! - connect start and end: a connector layer around reqwest's connector (`ConnectLayer`)
//! - TCP done, TLS begun: rustls asks its session store for a resumption ticket while it writes
//!   the ClientHello, which is the first thing it does on a fresh socket (`TimedSessions`)
//! - TLS version: the label rustls hands its key log (`TlsVersionLog`; the secret is never kept)
//! - first byte and body end: `http.rs` around `send_once` and the body read
//!
//! The stamps go to a task-local trace set up by `send` (http.rs). Work outside that task, such as a
//! connection hyper finishes in the background after a pooled one won the race, finds no trace and
//! records nothing.
//!
//! gRPC (`grpc/conn.rs`) reuses all of it. tonic connects in a task of its own, so its connector
//! is wrapped in `Scope`, which carries the call's trace into that task.

use std::{
    future::Future,
    pin::Pin,
    sync::{Arc, Mutex},
    task::{Context, Poll},
    time::Instant,
};

use rustls::{
    client::{
        ClientSessionMemoryCache, ClientSessionStore, Tls12ClientSessionValue,
        Tls13ClientSessionValue,
    },
    pki_types::ServerName,
    KeyLog, NamedGroup,
};
use serde::Serialize;

tokio::task_local! {
    static TRACE: Arc<Mutex<Trace>>;
}

/// One send's stamps. A hop is one request on the wire: the first, or one after a redirect or an
/// auth challenge. Connection stamps belong to the latest hop only.
#[derive(Debug)]
pub struct Trace {
    started: Instant,
    hop: Instant,
    redirects: u32,
    challenges: u32,
    dns: Option<(Instant, Option<Instant>)>,
    dns_source: Option<String>,
    connect: Option<(Instant, Option<Instant>)>,
    tls_start: Option<Instant>,
    tls_version: Option<&'static str>,
    headers: Option<Instant>,
    body_end: Option<Instant>,
}

impl Trace {
    fn new() -> Self {
        let now = Instant::now();
        Self {
            started: now,
            hop: now,
            redirects: 0,
            challenges: 0,
            dns: None,
            dns_source: None,
            connect: None,
            tls_start: None,
            tls_version: None,
            headers: None,
            body_end: None,
        }
    }

    fn next_hop(&mut self) {
        self.hop = Instant::now();
        self.dns = None;
        self.dns_source = None;
        self.connect = None;
        self.tls_start = None;
        self.tls_version = None;
        self.headers = None;
        self.body_end = None;
    }

    /// When the response headers arrived, if they have.
    pub fn headers_at(&self) -> Option<Instant> {
        self.headers
    }

    /// A connection was attempted: before it (a bad address) there is no phase to show.
    pub fn dialed(&self) -> bool {
        self.connect.is_some()
    }
}

/// A new trace for one send, its clock starting now; `run` the send inside it, then read its
/// `timing` once the send ends, however it ends.
pub fn trace() -> Arc<Mutex<Trace>> {
    Arc::new(Mutex::new(Trace::new()))
}

pub async fn run<F: Future>(trace: Arc<Mutex<Trace>>, f: F) -> F::Output {
    TRACE.scope(trace, f).await
}

fn mark(f: impl FnOnce(&mut Trace)) {
    let _ = TRACE.try_with(|t| {
        if let Ok(mut t) = t.lock() {
            f(&mut t);
        }
    });
}

/// The next request on the wire starts now: after a redirect reqwest follows by itself (the
/// redirect policy calls it) or before answering a Digest or NTLM challenge (`execute`).
pub fn hop(kind: Hop) {
    mark(|t| {
        match kind {
            Hop::Redirect => t.redirects += 1,
            Hop::Challenge => t.challenges += 1,
        }
        t.next_hop();
    });
}

#[derive(Clone, Copy)]
pub enum Hop {
    Redirect,
    Challenge,
}

pub fn dns_start() {
    mark(|t| t.dns = Some((Instant::now(), None)));
}

pub fn dns_end(source: &str) {
    mark(|t| {
        if let Some((s, None)) = t.dns {
            t.dns = Some((s, Some(Instant::now())));
            t.dns_source = Some(source.to_string());
        }
    });
}

pub fn headers() {
    mark(|t| t.headers = Some(Instant::now()));
}

pub fn body_end() {
    mark(|t| t.body_end = Some(Instant::now()));
}

fn connect_start() {
    mark(|t| {
        // a second connect in the same hop (hyper retrying a dead pooled connection) replaces the first
        t.connect = Some((Instant::now(), None));
        t.dns = None;
        t.tls_start = None;
        t.tls_version = None;
    });
}

fn connect_end() {
    mark(|t| {
        if let Some((s, None)) = t.connect {
            t.connect = Some((s, Some(Instant::now())));
        }
    });
}

fn tls_start() {
    mark(|t| {
        if t.connect.is_some_and(|(_, end)| end.is_none()) && t.tls_start.is_none() {
            t.tls_start = Some(Instant::now());
        }
    });
}

fn tls_version(v: &'static str) {
    mark(|t| t.tls_version = Some(v));
}

/// What the response pane draws. Times are milliseconds from the start of the send, so phases of
/// the last hop sit after any redirects or auth challenges before it.
#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Timing {
    pub total_ms: f64,
    /// time spent on earlier hops (redirects, auth challenges) before the last one began
    pub before_ms: f64,
    pub redirects: u32,
    pub challenges: u32,
    /// the last hop went out on a kept-alive connection: no DNS, connect or TLS
    pub reused: bool,
    pub phases: Vec<Phase>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dns: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tls: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub remote: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Phase {
    pub name: PhaseName,
    pub start_ms: f64,
    pub ms: f64,
    /// still running when the send ended: the phase a timeout or error hit
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub open: bool,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PhaseName {
    Dns,
    Tcp,
    Tls,
    Wait,
    Download,
}

impl Trace {
    /// The trace as of `end`. A phase without an end (the send failed in it) runs to `end`.
    pub fn timing(&self, end: Instant, remote: Option<String>) -> Timing {
        let at = |i: Instant| ms(i.saturating_duration_since(self.started));
        let mut phases = Vec::new();
        let mut push = |name: PhaseName, from: Instant, to: Option<Instant>| {
            phases.push(Phase {
                name,
                start_ms: at(from),
                ms: ms(to.unwrap_or(end).saturating_duration_since(from)),
                open: to.is_none(),
            });
        };
        // where the exchange begins: the end of a fresh connection, or the hop's start on a reused one
        let mut ready = Some(self.hop);
        if let Some((c0, c1)) = self.connect {
            let dns_end = match self.dns {
                Some((d0, d1)) => {
                    push(PhaseName::Dns, d0, d1);
                    d1
                }
                None => Some(c0),
            };
            if let Some(tcp_from) = dns_end {
                // no TLS stamp on a plain http:// connection: all of the connect is TCP
                let tcp_to = self.tls_start.or(c1);
                push(PhaseName::Tcp, tcp_from, tcp_to);
                if let Some(t0) = self.tls_start {
                    push(PhaseName::Tls, t0, c1);
                }
            }
            ready = c1;
        }
        if let Some(r) = ready {
            push(PhaseName::Wait, r, self.headers);
            if let Some(h) = self.headers {
                push(PhaseName::Download, h, self.body_end);
            }
        }
        // an open phase is the one the send ended in: only the latest can be
        let last = phases.len().saturating_sub(1);
        for (i, p) in phases.iter_mut().enumerate() {
            if i != last {
                p.open = false;
            }
        }
        Timing {
            total_ms: at(end),
            before_ms: at(self.hop),
            redirects: self.redirects,
            challenges: self.challenges,
            reused: self.connect.is_none(),
            phases,
            dns: self.dns_source.clone(),
            tls: self.tls_version,
            remote,
        }
    }
}

fn ms(d: std::time::Duration) -> f64 {
    (d.as_secs_f64() * 10_000.0).round() / 10.0
}

/// Stamps the start and end of every connection reqwest opens (TCP, a proxy tunnel, then TLS).
/// Generic over the request type: reqwest's own connector types are sealed.
#[derive(Clone, Copy, Default)]
pub struct ConnectLayer;

impl<S> tower::Layer<S> for ConnectLayer {
    type Service = Connect<S>;
    fn layer(&self, inner: S) -> Self::Service {
        Connect(inner)
    }
}

#[derive(Clone)]
pub struct Connect<S>(S);

impl<S, R> tower::Service<R> for Connect<S>
where
    S: tower::Service<R>,
    S::Future: Send + 'static,
{
    type Response = S::Response;
    type Error = S::Error;
    type Future = Pin<Box<dyn Future<Output = Result<S::Response, S::Error>> + Send>>;

    fn poll_ready(&mut self, cx: &mut Context<'_>) -> Poll<Result<(), Self::Error>> {
        self.0.poll_ready(cx)
    }

    fn call(&mut self, req: R) -> Self::Future {
        connect_start();
        let fut = self.0.call(req);
        Box::pin(async move {
            let res = fut.await;
            if res.is_ok() {
                connect_end();
            }
            res
        })
    }
}

/// A connector that stamps into a given trace wherever it runs: tonic drives connecting from its
/// own task, outside the call's `run` scope. Includes `ConnectLayer`.
pub fn scoped<S>(trace: Arc<Mutex<Trace>>, inner: S) -> Scope<Connect<S>> {
    Scope {
        trace,
        inner: Connect(inner),
    }
}

#[derive(Clone)]
pub struct Scope<S> {
    trace: Arc<Mutex<Trace>>,
    inner: S,
}

impl<S, R> tower::Service<R> for Scope<S>
where
    S: tower::Service<R>,
    S::Future: Send + 'static,
{
    type Response = S::Response;
    type Error = S::Error;
    type Future = Pin<Box<dyn Future<Output = Result<S::Response, S::Error>> + Send>>;

    fn poll_ready(&mut self, cx: &mut Context<'_>) -> Poll<Result<(), Self::Error>> {
        self.inner.poll_ready(cx)
    }

    fn call(&mut self, req: R) -> Self::Future {
        // `Connect` stamps the start in `call` itself, the rest while its future is polled
        let inner = &mut self.inner;
        let fut = TRACE.sync_scope(self.trace.clone(), || inner.call(req));
        Box::pin(TRACE.scope(self.trace.clone(), fut))
    }
}

/// rustls' own in-memory session cache, plus a stamp when the ClientHello is being written: rustls
/// looks for a ticket to resume with first thing, right after the TCP connection is up.
#[derive(Debug)]
pub struct TimedSessions(ClientSessionMemoryCache);

impl TimedSessions {
    pub fn new() -> Self {
        // the size rustls' default Resumption uses
        Self(ClientSessionMemoryCache::new(256))
    }
}

impl ClientSessionStore for TimedSessions {
    fn set_kx_hint(&self, server_name: ServerName<'static>, group: NamedGroup) {
        self.0.set_kx_hint(server_name, group)
    }
    fn kx_hint(&self, server_name: &ServerName<'_>) -> Option<NamedGroup> {
        tls_start();
        self.0.kx_hint(server_name)
    }
    fn set_tls12_session(&self, server_name: ServerName<'static>, value: Tls12ClientSessionValue) {
        self.0.set_tls12_session(server_name, value)
    }
    fn tls12_session(&self, server_name: &ServerName<'_>) -> Option<Tls12ClientSessionValue> {
        tls_start();
        self.0.tls12_session(server_name)
    }
    fn remove_tls12_session(&self, server_name: &ServerName<'static>) {
        self.0.remove_tls12_session(server_name)
    }
    fn insert_tls13_ticket(
        &self,
        server_name: ServerName<'static>,
        value: Tls13ClientSessionValue,
    ) {
        self.0.insert_tls13_ticket(server_name, value)
    }
    fn take_tls13_ticket(
        &self,
        server_name: &ServerName<'static>,
    ) -> Option<Tls13ClientSessionValue> {
        tls_start();
        self.0.take_tls13_ticket(server_name)
    }
}

/// Learns the TLS version from which secret rustls is about to log: TLS 1.3 derives handshake
/// traffic secrets, TLS 1.2 a master secret. `log` receives the secret and drops it unread.
#[derive(Debug)]
pub struct TlsVersionLog;

impl KeyLog for TlsVersionLog {
    fn will_log(&self, label: &str) -> bool {
        matches!(label, "CLIENT_HANDSHAKE_TRAFFIC_SECRET" | "CLIENT_RANDOM")
    }
    fn log(&self, label: &str, _client_random: &[u8], _secret: &[u8]) {
        match label {
            "CLIENT_HANDSHAKE_TRAFFIC_SECRET" => tls_version("TLS 1.3"),
            "CLIENT_RANDOM" => tls_version("TLS 1.2"),
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    fn t(base: Instant, ms: u64) -> Instant {
        base + Duration::from_millis(ms)
    }

    #[test]
    fn fresh_tls_connection() {
        let mut tr = Trace::new();
        let b = tr.started;
        tr.connect = Some((b, Some(t(b, 58))));
        tr.dns = Some((t(b, 1), Some(t(b, 9))));
        tr.tls_start = Some(t(b, 27));
        tr.headers = Some(t(b, 129));
        tr.body_end = Some(t(b, 142));
        let tm = tr.timing(t(b, 142), None);
        let names: Vec<_> = tm
            .phases
            .iter()
            .map(|p| (p.name, p.start_ms, p.ms))
            .collect();
        assert_eq!(
            names,
            vec![
                (PhaseName::Dns, 1.0, 8.0),
                (PhaseName::Tcp, 9.0, 18.0),
                (PhaseName::Tls, 27.0, 31.0),
                (PhaseName::Wait, 58.0, 71.0),
                (PhaseName::Download, 129.0, 13.0)
            ]
        );
        assert_eq!(
            serde_json::to_value(&tm.phases[4]).unwrap()["name"],
            "download"
        );
        assert!(!tm.reused);
        assert!(tm.phases.iter().all(|p| !p.open));
    }

    #[test]
    fn reused_connection_has_only_the_exchange() {
        let mut tr = Trace::new();
        let b = tr.started;
        tr.headers = Some(t(b, 71));
        tr.body_end = Some(t(b, 84));
        let tm = tr.timing(t(b, 84), None);
        assert!(tm.reused);
        assert_eq!(
            tm.phases.iter().map(|p| p.name).collect::<Vec<_>>(),
            vec![PhaseName::Wait, PhaseName::Download]
        );
    }

    #[test]
    fn timeout_in_tls_leaves_tls_open() {
        let mut tr = Trace::new();
        let b = tr.started;
        tr.connect = Some((b, None));
        tr.dns = Some((b, Some(t(b, 9))));
        tr.tls_start = Some(t(b, 27));
        let tm = tr.timing(t(b, 30_000), None);
        let last = tm.phases.last().unwrap();
        assert_eq!(
            (last.name, last.open, last.ms),
            (PhaseName::Tls, true, 29_973.0)
        );
        assert_eq!(tm.phases.len(), 3);
    }

    #[test]
    fn plain_http_is_all_tcp() {
        let mut tr = Trace::new();
        let b = tr.started;
        tr.connect = Some((b, Some(t(b, 5))));
        tr.headers = Some(t(b, 20));
        tr.body_end = Some(t(b, 21));
        let tm = tr.timing(t(b, 21), None);
        assert_eq!(
            tm.phases.iter().map(|p| p.name).collect::<Vec<_>>(),
            vec![PhaseName::Tcp, PhaseName::Wait, PhaseName::Download]
        );
    }
}
