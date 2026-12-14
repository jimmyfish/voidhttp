//! Local mock server. One HTTP/1.1 server per collection: `mock_start` binds the port and
//! answers requests with the collection's saved examples, every answered request goes out as
//! a hit on an IPC channel, `mock_update` swaps routes and settings live, `mock_stop` ends it.

use std::{
    collections::HashMap,
    convert::Infallible,
    net::{IpAddr, Ipv4Addr, SocketAddr, UdpSocket},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex, RwLock,
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use base64::Engine;
use bytes::Bytes;
use http::{header, HeaderMap, HeaderName, HeaderValue, Method, Request, Response, StatusCode};
use http_body_util::{BodyExt, Full};
use hyper::{body::Incoming, server::conn::http1, service::service_fn};
use hyper_util::rt::TokioIo;
use serde::{Deserialize, Serialize};
use tauri::{ipc::Channel as IpcChannel, State};
use tokio::{net::TcpListener, sync::oneshot, task::JoinHandle};

use crate::http::Kv;

#[cfg(test)]
mod tests;

/// The log shows bodies, it doesn't keep them whole.
const MAX_LOGGED_BODY: usize = 256 * 1024;
/// How long a stop waits for the server task before it lets go of it.
const STOP_GRACE: Duration = Duration::from_secs(2);
const INJECTED: &str = "Injected by the voidHTTP mock";
/// Picks another example of the matched route by name.
const EXAMPLE_HEADER: &str = "x-mock-example";

// ---------- wire types (camelCase to the webview) ----------

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MockSettings {
    pub cors: bool,
    pub latency_min_ms: u64,
    pub latency_max_ms: u64,
    /// percent, 0 to 100
    pub error_rate: f64,
    pub error_status: u16,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MockExample {
    pub id: String,
    #[serde(default)]
    pub name: String,
    pub status: u16,
    #[serde(default)]
    pub status_text: String,
    #[serde(default)]
    pub headers: Vec<Kv>,
    #[serde(default)]
    pub body: String,
    /// "utf8" or "base64"
    #[serde(default)]
    pub body_encoding: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MockRoute {
    /// request node id
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub folder: String,
    /// the request's own method ("GQL", …), only for display
    #[serde(default)]
    pub request_method: String,
    /// the method matched on the wire ("POST" for GraphQL)
    pub method: String,
    /// e.g. "/v1/customers/:customerId"
    pub path: String,
    /// GraphQL: the operation name the body must carry
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub operation: Option<String>,
    #[serde(default)]
    pub enabled: bool,
    /// index into `examples` of the one it answers with
    #[serde(default)]
    pub pick: usize,
    #[serde(default)]
    pub examples: Vec<MockExample>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MockOutcome {
    #[default]
    Ok,
    Miss,
    Off,
    Noex,
    Inject,
}

impl MockOutcome {
    pub fn as_str(self) -> &'static str {
        match self {
            MockOutcome::Ok => "ok",
            MockOutcome::Miss => "miss",
            MockOutcome::Off => "off",
            MockOutcome::Noex => "noex",
            MockOutcome::Inject => "inject",
        }
    }
}

// so a test can write `hit.outcome == "ok"` as well as `MockOutcome::Ok`
impl PartialEq<str> for MockOutcome {
    fn eq(&self, other: &str) -> bool {
        self.as_str() == other
    }
}

impl PartialEq<&str> for MockOutcome {
    fn eq(&self, other: &&str) -> bool {
        self.as_str() == *other
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MockHit {
    /// 1-based, per server start
    pub seq: u64,
    /// epoch ms when the request came in
    pub at: u64,
    pub method: String,
    /// with the query string
    pub path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub route_id: Option<String>,
    pub outcome: MockOutcome,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub example: Option<String>,
    pub by_header: bool,
    pub status: u16,
    pub status_text: String,
    /// latency included
    pub elapsed_ms: u64,
    pub request_headers: Vec<Kv>,
    pub request_body: String,
    pub request_body_encoding: String,
    pub response_headers: Vec<Kv>,
    pub response_body: String,
    pub response_body_encoding: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MockStartArgs {
    /// collection id
    pub id: String,
    pub port: u16,
    #[serde(default)]
    pub lan: bool,
    pub settings: MockSettings,
    #[serde(default)]
    pub routes: Vec<MockRoute>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MockStarted {
    pub url: String,
    pub port: u16,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum MockEvent {
    Hit { hit: Box<MockHit> },
    Stopped { error: Option<String> },
}

// ---------- state ----------

/// What a running server reads on every request; mock_update swaps it in place.
#[derive(Clone, Debug, Default)]
pub(crate) struct Shared {
    pub settings: MockSettings,
    pub routes: Vec<MockRoute>,
}

struct Running {
    shared: Arc<RwLock<Shared>>,
    shutdown: oneshot::Sender<()>,
    task: JoinHandle<()>,
    on_event: IpcChannel<MockEvent>,
}

impl Running {
    /// Shuts the listener and waits (briefly) until the port is free again.
    async fn stop(self) -> IpcChannel<MockEvent> {
        let _ = self.shutdown.send(());
        let _ = tokio::time::timeout(STOP_GRACE, self.task).await;
        self.on_event
    }
}

/// Running servers by collection id.
#[derive(Default)]
pub struct MockState {
    servers: Mutex<HashMap<String, Running>>,
}

impl MockState {
    fn take(&self, id: &str) -> Option<Running> {
        self.servers.lock().ok()?.remove(id)
    }
}

// ---------- commands ----------

/// Starts a collection's server; one already running for it is stopped first.
/// Err "port_in_use: …" when something else listens on the port.
#[tauri::command]
pub async fn mock_start(
    state: State<'_, MockState>,
    args: MockStartArgs,
    on_event: IpcChannel<MockEvent>,
) -> Result<MockStarted, String> {
    // a restart is not a stop: the old channel hears nothing, the new one takes over
    if let Some(old) = state.take(&args.id) {
        old.stop().await;
    }

    let host = if args.lan {
        IpAddr::V4(Ipv4Addr::UNSPECIFIED)
    } else {
        IpAddr::V4(Ipv4Addr::LOCALHOST)
    };
    let listener = TcpListener::bind(SocketAddr::new(host, args.port))
        .await
        .map_err(|e| match e.kind() {
            std::io::ErrorKind::AddrInUse => {
                format!("port_in_use: Port {} is in use", args.port)
            }
            _ => format!("Could not listen on port {}: {e}", args.port),
        })?;
    let port = listener.local_addr().map(|a| a.port()).unwrap_or(args.port);
    let shown = if args.lan {
        lan_ip()
    } else {
        IpAddr::V4(Ipv4Addr::LOCALHOST)
    };

    let shared = Arc::new(RwLock::new(Shared {
        settings: args.settings,
        routes: args.routes,
    }));
    let hits = on_event.clone();
    let on_hit: Arc<dyn Fn(MockHit) + Send + Sync> = Arc::new(move |hit| {
        let _ = hits.send(MockEvent::Hit { hit: Box::new(hit) });
    });
    let (shutdown, shutdown_rx) = oneshot::channel();
    let task = tokio::spawn(serve(listener, shared.clone(), on_hit, shutdown_rx));

    if let Ok(mut servers) = state.servers.lock() {
        servers.insert(
            args.id,
            Running {
                shared,
                shutdown,
                task,
                on_event,
            },
        );
    }
    Ok(MockStarted {
        url: format!("http://{shown}:{port}"),
        port,
    })
}

/// Swaps a running server's settings and routes; the next request already sees them.
/// A server that isn't running is not an error: a late update can race a stop.
#[tauri::command]
pub async fn mock_update(
    state: State<'_, MockState>,
    id: String,
    settings: MockSettings,
    routes: Vec<MockRoute>,
) -> Result<(), String> {
    let shared = match state.servers.lock() {
        Ok(servers) => servers.get(&id).map(|r| r.shared.clone()),
        Err(e) => return Err(e.to_string()),
    };
    if let Some(shared) = shared {
        let mut shared = shared.write().map_err(|e| e.to_string())?;
        shared.settings = settings;
        shared.routes = routes;
    }
    Ok(())
}

#[tauri::command]
pub async fn mock_stop(state: State<'_, MockState>, id: String) -> Result<(), String> {
    if let Some(running) = state.take(&id) {
        let on_event = running.stop().await;
        let _ = on_event.send(MockEvent::Stopped { error: None });
    }
    Ok(())
}

/// The address other devices reach this one on: the interface a route out would use.
/// Connecting a UDP socket sends nothing; it only picks the interface.
fn lan_ip() -> IpAddr {
    UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))
        .and_then(|s| {
            s.connect((Ipv4Addr::new(8, 8, 8, 8), 80))?;
            s.local_addr()
        })
        .map(|a| a.ip())
        .ok()
        .filter(|ip| !ip.is_unspecified() && !ip.is_loopback())
        .unwrap_or(IpAddr::V4(Ipv4Addr::LOCALHOST))
}

// ---------- matching ----------

/// Path segments without the query and one trailing slash; "/" has none.
fn segments(path: &str) -> Vec<&str> {
    let path = path.split(['?', '#']).next().unwrap_or("");
    let path = path.strip_prefix('/').unwrap_or(path);
    let path = path.strip_suffix('/').unwrap_or(path);
    if path.is_empty() {
        Vec::new()
    } else {
        path.split('/').collect()
    }
}

/// How many static segments matched, or None when the path doesn't fit the route.
fn path_score(route: &[&str], request: &[&str]) -> Option<usize> {
    if route.len() != request.len() {
        return None;
    }
    let mut score = 0;
    for (r, q) in route.iter().zip(request) {
        if r.len() > 1 && r.starts_with(':') {
            if q.is_empty() {
                return None;
            }
        } else if r == q {
            score += 1;
        } else {
            return None;
        }
    }
    Some(score)
}

/// The route a request goes to: most static segments wins, then the earlier route.
/// Disabled routes are returned too, so the caller can tell "off" from "miss".
pub(crate) fn match_route<'a>(
    routes: &'a [MockRoute],
    method: &str,
    path: &str,
    operation: Option<&str>,
) -> Option<&'a MockRoute> {
    let request = segments(path);
    let mut best: Option<(&MockRoute, usize)> = None;
    for route in routes {
        if !route.method.eq_ignore_ascii_case(method) {
            continue;
        }
        let own = segments(&route.path);
        let Some(score) = path_score(&own, &request) else {
            continue;
        };
        if let Some(op) = route.operation.as_deref() {
            let fits = match operation {
                Some(sent) => sent == op,
                // no operationName: only when nothing else shares this method and path
                None => {
                    routes
                        .iter()
                        .filter(|r| {
                            r.method.eq_ignore_ascii_case(&route.method)
                                && segments(&r.path) == own
                        })
                        .count()
                        == 1
                }
            };
            if !fits {
                continue;
            }
        }
        if best.is_none_or(|(_, s)| score > s) {
            best = Some((route, score));
        }
    }
    best.map(|(r, _)| r)
}

/// The example a route answers with: the one the header names (case-insensitive), else its pick,
/// else the first. The bool is true when the header chose it.
pub(crate) fn choose_example<'a>(
    route: &'a MockRoute,
    header: Option<&str>,
) -> Option<(&'a MockExample, bool)> {
    if let Some(name) = header.map(str::trim).filter(|n| !n.is_empty()) {
        if let Some(ex) = route
            .examples
            .iter()
            .find(|e| e.name.trim().eq_ignore_ascii_case(name))
        {
            return Some((ex, true));
        }
    }
    route
        .examples
        .get(route.pick)
        .or_else(|| route.examples.first())
        .map(|e| (e, false))
}

/// GraphQL operationName from a JSON body, or from the query string of a GET.
fn operation_name(body: &[u8], query: Option<&str>) -> Option<String> {
    if let Ok(serde_json::Value::Object(map)) = serde_json::from_slice::<serde_json::Value>(body) {
        if let Some(serde_json::Value::String(op)) = map.get("operationName") {
            if !op.is_empty() {
                return Some(op.clone());
            }
        }
    }
    query?
        .split('&')
        .filter_map(|kv| kv.split_once('='))
        .find(|(k, _)| *k == "operationName")
        .map(|(_, v)| v.to_string())
        .filter(|v| !v.is_empty())
}

// ---------- serving ----------

/// Accepts connections until `shutdown` fires (or its sender is dropped), then drops the
/// listener and every open connection, so the port is free when this returns.
pub(crate) async fn serve(
    listener: TcpListener,
    shared: Arc<RwLock<Shared>>,
    on_hit: Arc<dyn Fn(MockHit) + Send + Sync>,
    mut shutdown: oneshot::Receiver<()>,
) {
    let seq = Arc::new(AtomicU64::new(0));
    let mut conns = tokio::task::JoinSet::new();
    loop {
        while conns.try_join_next().is_some() {}
        let stream = tokio::select! {
            _ = &mut shutdown => break,
            res = listener.accept() => match res {
                Ok((stream, _)) => stream,
                // out of file descriptors and the like: wait a little instead of spinning
                Err(_) => {
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    continue;
                }
            },
        };
        let _ = stream.set_nodelay(true);
        let (shared, on_hit, seq) = (shared.clone(), on_hit.clone(), seq.clone());
        conns.spawn(async move {
            let service = service_fn(move |req| {
                let (shared, on_hit, seq) = (shared.clone(), on_hit.clone(), seq.clone());
                async move { Ok::<_, Infallible>(answer(req, &shared, &on_hit, &seq).await) }
            });
            let _ = http1::Builder::new()
                .keep_alive(true)
                .serve_connection(TokioIo::new(stream), service)
                .await;
        });
    }
    conns.abort_all();
    drop(listener);
}

/// What the matched route says to do, worked out under the lock and carried out after it.
enum Plan {
    Example {
        route_id: String,
        example: MockExample,
        by_header: bool,
    },
    Inject {
        route_id: String,
        status: u16,
    },
    NoExample {
        route_id: String,
        name: String,
    },
    Off {
        route_id: String,
    },
    Miss,
}

async fn answer(
    req: Request<Incoming>,
    shared: &RwLock<Shared>,
    on_hit: &Arc<dyn Fn(MockHit) + Send + Sync>,
    seq: &AtomicU64,
) -> Response<Full<Bytes>> {
    let started = Instant::now();
    let at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let (parts, body) = req.into_parts();
    let method = parts.method.as_str().to_string();
    let path = parts
        .uri
        .path_and_query()
        .map(|pq| pq.as_str().to_string())
        .unwrap_or_else(|| "/".into());
    let settings = match shared.read() {
        Ok(s) => s.settings.clone(),
        Err(_) => MockSettings::default(),
    };
    let origin = parts
        .headers
        .get(header::ORIGIN)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);

    // a browser's preflight is answered and not logged: it isn't the request the user sent
    if settings.cors
        && parts.method == Method::OPTIONS
        && parts.headers.contains_key(header::ACCESS_CONTROL_REQUEST_METHOD)
    {
        return preflight(&parts.headers, origin.as_deref());
    }

    let body = body
        .collect()
        .await
        .map(|b| b.to_bytes())
        .unwrap_or_default();
    let operation = operation_name(&body, parts.uri.query());
    let by_name = parts
        .headers
        .get(EXAMPLE_HEADER)
        .and_then(|v| v.to_str().ok());

    let plan = match shared.read() {
        Ok(s) => plan(&s, &method, parts.uri.path(), operation.as_deref(), by_name),
        Err(_) => Plan::Miss,
    };

    // every answer waits first, so the client sees it as a real server's latency
    let (lo, hi) = if settings.latency_min_ms <= settings.latency_max_ms {
        (settings.latency_min_ms, settings.latency_max_ms)
    } else {
        (settings.latency_max_ms, settings.latency_min_ms)
    };
    let wait = if hi > lo { fastrand::u64(lo..=hi) } else { lo };
    if wait > 0 {
        tokio::time::sleep(Duration::from_millis(wait)).await;
    }

    let (outcome, route_id, example_name, by_header, mut response) = match plan {
        Plan::Example {
            route_id,
            example,
            by_header,
        } => {
            let response = from_example(&example);
            (MockOutcome::Ok, Some(route_id), Some(example.name), by_header, response)
        }
        Plan::Inject { route_id, status } => (
            MockOutcome::Inject,
            Some(route_id),
            None,
            false,
            json_error(status, INJECTED),
        ),
        Plan::NoExample { route_id, name } => (
            MockOutcome::Noex,
            Some(route_id),
            None,
            false,
            json_error(501, &format!("{name} has no example to serve")),
        ),
        Plan::Off { route_id } => (
            MockOutcome::Off,
            Some(route_id),
            None,
            false,
            json_error(404, &no_route(&method, parts.uri.path())),
        ),
        Plan::Miss => (
            MockOutcome::Miss,
            None,
            None,
            false,
            json_error(404, &no_route(&method, parts.uri.path())),
        ),
    };

    if settings.cors {
        let h = response.headers_mut();
        h.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, allow_origin(origin.as_deref()));
        h.insert(
            header::ACCESS_CONTROL_EXPOSE_HEADERS,
            HeaderValue::from_static("*"),
        );
        if origin.is_some() {
            h.append(header::VARY, HeaderValue::from_static("Origin"));
        }
    }

    let status = response.status();
    let status_text = response
        .extensions()
        .get::<hyper::ext::ReasonPhrase>()
        .map(|r| String::from_utf8_lossy(r.as_bytes()).into_owned())
        .unwrap_or_else(|| status.canonical_reason().unwrap_or("").to_string());
    let (request_body, request_body_encoding) = logged_body(&body);
    let (response_body, response_body_encoding) = logged_body(response.body());
    on_hit(MockHit {
        seq: seq.fetch_add(1, Ordering::Relaxed) + 1,
        at,
        method,
        path,
        route_id,
        outcome,
        example: example_name,
        by_header,
        status: status.as_u16(),
        status_text,
        elapsed_ms: started.elapsed().as_millis() as u64,
        request_headers: header_list(&parts.headers),
        request_body,
        request_body_encoding,
        response_headers: header_list(response.headers()),
        response_body,
        response_body_encoding,
    });
    response.map(Full::new)
}

fn plan(
    shared: &Shared,
    method: &str,
    path: &str,
    operation: Option<&str>,
    by_name: Option<&str>,
) -> Plan {
    let Some(route) = match_route(&shared.routes, method, path, operation) else {
        return Plan::Miss;
    };
    let route_id = route.id.clone();
    if !route.enabled {
        return Plan::Off { route_id };
    }
    let rate = shared.settings.error_rate;
    if rate > 0.0 && fastrand::f64() * 100.0 < rate {
        return Plan::Inject {
            route_id,
            status: shared.settings.error_status,
        };
    }
    match choose_example(route, by_name) {
        Some((example, by_header)) => Plan::Example {
            route_id,
            example: example.clone(),
            by_header,
        },
        None => Plan::NoExample {
            route_id,
            name: route.name.clone(),
        },
    }
}

fn no_route(method: &str, path: &str) -> String {
    format!("No mock route for {method} {path}")
}

/// Hyper sets these itself from the body it sends; a saved example's values would lie.
fn skipped_header(name: &str) -> bool {
    ["content-length", "transfer-encoding", "connection", "content-encoding"]
        .iter()
        .any(|h| name.eq_ignore_ascii_case(h))
}

fn from_example(example: &MockExample) -> Response<Bytes> {
    let body = if example.body_encoding == "base64" {
        base64::engine::general_purpose::STANDARD
            .decode(example.body.trim())
            .unwrap_or_else(|_| example.body.clone().into_bytes())
    } else {
        example.body.clone().into_bytes()
    };
    let mut response = Response::new(Bytes::from(body));
    *response.status_mut() =
        StatusCode::from_u16(example.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    // the saved status text goes on the wire when it differs from the standard one
    let text = example.status_text.trim();
    if !text.is_empty() && Some(text) != response.status().canonical_reason() {
        if let Ok(reason) = hyper::ext::ReasonPhrase::try_from(text.as_bytes().to_vec()) {
            response.extensions_mut().insert(reason);
        }
    }
    let headers = response.headers_mut();
    for kv in &example.headers {
        if skipped_header(&kv.key) {
            continue;
        }
        if let (Ok(name), Ok(value)) = (
            HeaderName::from_bytes(kv.key.trim().as_bytes()),
            HeaderValue::from_str(&kv.value),
        ) {
            headers.append(name, value);
        }
    }
    response
}

fn json_error(status: u16, message: &str) -> Response<Bytes> {
    let body = serde_json::json!({ "error": message }).to_string();
    let mut response = Response::new(Bytes::from(body));
    *response.status_mut() = StatusCode::from_u16(status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json"),
    );
    response
}

fn allow_origin(origin: Option<&str>) -> HeaderValue {
    origin
        .and_then(|o| HeaderValue::from_str(o).ok())
        .unwrap_or_else(|| HeaderValue::from_static("*"))
}

fn preflight(request: &HeaderMap, origin: Option<&str>) -> Response<Full<Bytes>> {
    let mut response = Response::new(Full::new(Bytes::new()));
    *response.status_mut() = StatusCode::NO_CONTENT;
    let h = response.headers_mut();
    h.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, allow_origin(origin));
    h.insert(
        header::ACCESS_CONTROL_ALLOW_METHODS,
        HeaderValue::from_static("GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS"),
    );
    h.insert(
        header::ACCESS_CONTROL_ALLOW_HEADERS,
        request
            .get(header::ACCESS_CONTROL_REQUEST_HEADERS)
            .cloned()
            .unwrap_or_else(|| HeaderValue::from_static("*")),
    );
    h.insert(header::ACCESS_CONTROL_MAX_AGE, HeaderValue::from_static("86400"));
    if origin.is_some() {
        h.insert(header::VARY, HeaderValue::from_static("Origin"));
    }
    response
}

fn header_list(headers: &HeaderMap) -> Vec<Kv> {
    headers
        .iter()
        .map(|(k, v)| Kv {
            key: k.as_str().to_string(),
            value: String::from_utf8_lossy(v.as_bytes()).into_owned(),
        })
        .collect()
}

/// A body for the log, cut to MAX_LOGGED_BODY: text when it is UTF-8 (a character split by the
/// cut is dropped), base64 otherwise.
fn logged_body(body: &[u8]) -> (String, String) {
    let cut = &body[..body.len().min(MAX_LOGGED_BODY)];
    match std::str::from_utf8(cut) {
        Ok(text) => (text.to_string(), "utf8".into()),
        Err(e) if e.error_len().is_none() && cut.len() < body.len() => (
            String::from_utf8_lossy(&cut[..e.valid_up_to()]).into_owned(),
            "utf8".into(),
        ),
        Err(_) => (
            base64::engine::general_purpose::STANDARD.encode(cut),
            "base64".into(),
        ),
    }
}
