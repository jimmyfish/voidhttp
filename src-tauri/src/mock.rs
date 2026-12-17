//! Local mock server. One HTTP/1.1 server per collection: `mock_start` binds the port and
//! answers requests with the collection's saved examples, every answered request goes out as
//! a hit on an IPC channel, `mock_update` swaps routes and settings live, `mock_stop` ends it.

use std::{
    collections::HashMap,
    net::{IpAddr, Ipv4Addr, SocketAddr, UdpSocket},
    sync::{Arc, Mutex, RwLock},
    time::Duration,
};

use serde::{Deserialize, Serialize};
use tauri::{ipc::Channel as IpcChannel, State};
use tokio::{net::TcpListener, sync::oneshot, task::JoinHandle};

use crate::http::{BodyEncoding, Kv};

mod routing;
mod server;

pub(crate) use routing::{choose_example, match_route};
pub(crate) use server::serve;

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
    #[serde(default)]
    pub body_encoding: BodyEncoding,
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
    pub request_body_encoding: BodyEncoding,
    pub response_headers: Vec<Kv>,
    pub response_body: String,
    pub response_body_encoding: BodyEncoding,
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
