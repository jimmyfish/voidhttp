use std::{
    sync::{Arc, Mutex, RwLock},
    time::{Duration, Instant},
};

use serde_json::{json, Value};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    sync::oneshot,
    task::JoinHandle,
    time::timeout,
};

use super::*;

// ---------- fixtures (built from JSON so they follow the camelCase wire shape) ----------

fn example(id: &str, name: &str, status: u16, body: &str) -> Value {
    json!({
        "id": id,
        "name": name,
        "status": status,
        "statusText": "OK",
        "headers": [{ "key": "content-type", "value": "application/json" }],
        "body": body,
        "bodyEncoding": "utf8",
    })
}

fn route_json(id: &str, method: &str, path: &str, examples: Vec<Value>) -> Value {
    json!({
        "id": id,
        "name": id,
        "folder": "",
        "requestMethod": method,
        "method": method,
        "path": path,
        "enabled": true,
        "pick": 0,
        "examples": examples,
    })
}

fn route(id: &str, method: &str, path: &str) -> MockRoute {
    serde_json::from_value(route_json(id, method, path, vec![])).unwrap()
}

fn from(v: Value) -> MockRoute {
    serde_json::from_value(v).unwrap()
}

fn gql_route(id: &str, operation: &str) -> MockRoute {
    let mut v = route_json(id, "POST", "/graphql", vec![]);
    v["requestMethod"] = json!("GQL");
    v["operation"] = json!(operation);
    from(v)
}

fn settings(v: Value) -> MockSettings {
    let mut base = json!({ "cors": true, "latencyMinMs": 0, "latencyMaxMs": 0, "errorRate": 0.0, "errorStatus": 500 });
    for (k, val) in v.as_object().unwrap() {
        base[k] = val.clone();
    }
    serde_json::from_value(base).unwrap()
}

fn matched<'a>(
    routes: &'a [MockRoute],
    method: &str,
    path: &str,
    op: Option<&str>,
) -> Option<&'a str> {
    match_route(routes, method, path, op).map(|r| r.id.as_str())
}

// ---------- match_route ----------

#[test]
fn static_segments_beat_params_whatever_the_order() {
    let routes = vec![
        route("byId", "GET", "/users/:id"),
        route("me", "GET", "/users/me"),
    ];
    assert_eq!(matched(&routes, "GET", "/users/me", None), Some("me"));
    assert_eq!(matched(&routes, "GET", "/users/42", None), Some("byId"));
}

#[test]
fn equal_static_counts_fall_back_to_route_order() {
    let routes = vec![
        route("first", "GET", "/a/:x"),
        route("second", "GET", "/a/:y"),
    ];
    assert_eq!(matched(&routes, "GET", "/a/1", None), Some("first"));
}

#[test]
fn method_is_case_insensitive_and_must_match() {
    let routes = vec![route("list", "GET", "/users")];
    assert_eq!(matched(&routes, "get", "/users", None), Some("list"));
    assert_eq!(matched(&routes, "POST", "/users", None), None);
}

#[test]
fn query_and_one_trailing_slash_are_ignored() {
    let routes = vec![route("byId", "GET", "/users/:id")];
    assert_eq!(
        matched(&routes, "GET", "/users/42?expand=1&x=2", None),
        Some("byId")
    );
    assert_eq!(matched(&routes, "GET", "/users/42/", None), Some("byId"));
    assert_eq!(
        matched(&routes, "GET", "/users/42/?x=1", None),
        Some("byId")
    );
}

#[test]
fn segment_count_must_match() {
    let routes = vec![route("byId", "GET", "/users/:id")];
    assert_eq!(matched(&routes, "GET", "/users", None), None);
    assert_eq!(matched(&routes, "GET", "/users/42/orders", None), None);
    assert_eq!(matched(&routes, "GET", "/", None), None);
}

#[test]
fn root_path_matches_root_route() {
    let routes = vec![route("root", "GET", "/")];
    assert_eq!(matched(&routes, "GET", "/", None), Some("root"));
    assert_eq!(matched(&routes, "GET", "/?x=1", None), Some("root"));
}

#[test]
fn graphql_routes_are_told_apart_by_operation_name() {
    let routes = vec![gql_route("me", "Me"), gql_route("ticks", "Ticks")];
    assert_eq!(
        matched(&routes, "POST", "/graphql", Some("Ticks")),
        Some("ticks")
    );
    assert_eq!(matched(&routes, "POST", "/graphql", Some("Me")), Some("me"));
    assert_eq!(matched(&routes, "POST", "/graphql", Some("Other")), None);
    // two routes on POST /graphql: no operationName can't pick one
    assert_eq!(matched(&routes, "POST", "/graphql", None), None);
}

#[test]
fn a_single_graphql_route_answers_without_operation_name() {
    let routes = vec![gql_route("me", "Me")];
    assert_eq!(matched(&routes, "POST", "/graphql", None), Some("me"));
    assert_eq!(matched(&routes, "POST", "/graphql", Some("Other")), None);
}

#[test]
fn disabled_routes_are_still_returned() {
    let mut v = route_json("off", "GET", "/off", vec![]);
    v["enabled"] = json!(false);
    let routes = vec![from(v)];
    let r = match_route(&routes, "GET", "/off", None).expect("disabled route matched");
    assert!(!r.enabled);
}

#[test]
fn no_routes_match_nothing() {
    assert!(match_route(&[], "GET", "/x", None).is_none());
}

// ---------- choose_example ----------

fn two_examples(pick: usize) -> MockRoute {
    let mut v = route_json(
        "r",
        "GET",
        "/r",
        vec![
            example("e1", "Found", 200, "{}"),
            example("e2", "Not Found", 404, "{}"),
        ],
    );
    v["pick"] = json!(pick);
    from(v)
}

#[test]
fn choose_example_takes_the_pick() {
    let r = two_examples(1);
    let (ex, by_header) = choose_example(&r, None).unwrap();
    assert_eq!(ex.name, "Not Found");
    assert!(!by_header);
    let r = two_examples(0);
    assert_eq!(choose_example(&r, None).unwrap().0.name, "Found");
}

#[test]
fn choose_example_by_header_name_case_insensitive() {
    let r = two_examples(0);
    let (ex, by_header) = choose_example(&r, Some("not found")).unwrap();
    assert_eq!(ex.name, "Not Found");
    assert!(by_header);
    let (ex, by_header) = choose_example(&r, Some("FOUND")).unwrap();
    assert_eq!(ex.name, "Found");
    assert!(by_header);
}

#[test]
fn choose_example_unknown_header_falls_back_to_pick() {
    let r = two_examples(1);
    let (ex, by_header) = choose_example(&r, Some("Nope")).unwrap();
    assert_eq!(ex.name, "Not Found");
    assert!(!by_header);
}

#[test]
fn choose_example_without_examples_is_none() {
    let r = route("r", "GET", "/r");
    assert!(choose_example(&r, None).is_none());
    assert!(choose_example(&r, Some("Found")).is_none());
}

// ---------- serve(), end to end over a real socket ----------

struct Server {
    port: u16,
    hits: Arc<Mutex<Vec<Value>>>,
    shared: Arc<RwLock<Shared>>,
    stop: Option<oneshot::Sender<()>>,
    task: JoinHandle<()>,
}

impl Server {
    /// Hits seen so far, as JSON (camelCase), once `n` of them arrived.
    async fn hits(&self, n: usize) -> Vec<Value> {
        let end = Instant::now() + Duration::from_secs(3);
        loop {
            let got = self.hits.lock().unwrap().clone();
            if got.len() >= n || Instant::now() > end {
                return got;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    }
}

async fn start(settings: MockSettings, routes: Vec<MockRoute>) -> Server {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let shared = Arc::new(RwLock::new(Shared { settings, routes }));
    let hits: Arc<Mutex<Vec<Value>>> = Arc::default();
    let sink = hits.clone();
    let on_hit: Arc<dyn Fn(MockHit) + Send + Sync> =
        Arc::new(move |h: MockHit| sink.lock().unwrap().push(serde_json::to_value(h).unwrap()));
    let (tx, rx) = oneshot::channel();
    let task = tokio::spawn(serve(listener, shared.clone(), on_hit, rx));
    Server {
        port,
        hits,
        shared,
        stop: Some(tx),
        task,
    }
}

struct Reply {
    status: u16,
    headers: Vec<(String, String)>,
    body: Vec<u8>,
}

impl Reply {
    fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.as_str())
    }
    fn text(&self) -> String {
        String::from_utf8_lossy(&self.body).into_owned()
    }
}

/// One HTTP/1.1 request on a fresh connection (Connection: close), read to the end.
async fn request(
    port: u16,
    method: &str,
    path: &str,
    headers: &[(&str, &str)],
    body: &[u8],
) -> Reply {
    let mut s = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
    let mut head = format!("{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\nContent-Length: {}\r\n", body.len());
    for (k, v) in headers {
        head.push_str(&format!("{k}: {v}\r\n"));
    }
    head.push_str("\r\n");
    s.write_all(head.as_bytes()).await.unwrap();
    s.write_all(body).await.unwrap();
    let mut raw = Vec::new();
    timeout(Duration::from_secs(5), s.read_to_end(&mut raw))
        .await
        .expect("reply in time")
        .unwrap();
    parse(&raw)
}

fn parse(raw: &[u8]) -> Reply {
    let split = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .expect("a full head");
    let head = String::from_utf8_lossy(&raw[..split]).into_owned();
    let mut lines = head.split("\r\n");
    let status = lines
        .next()
        .unwrap()
        .split(' ')
        .nth(1)
        .unwrap()
        .parse()
        .unwrap();
    let headers: Vec<(String, String)> = lines
        .filter_map(|l| l.split_once(':'))
        .map(|(k, v)| (k.trim().to_ascii_lowercase(), v.trim().to_string()))
        .collect();
    let rest = &raw[split + 4..];
    let chunked = headers
        .iter()
        .any(|(k, v)| k == "transfer-encoding" && v.to_ascii_lowercase().contains("chunked"));
    let body = if chunked {
        dechunk(rest)
    } else {
        rest.to_vec()
    };
    Reply {
        status,
        headers,
        body,
    }
}

fn dechunk(mut b: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    while let Some(eol) = b.windows(2).position(|w| w == b"\r\n") {
        let size_line = String::from_utf8_lossy(&b[..eol]);
        let size =
            usize::from_str_radix(size_line.split(';').next().unwrap().trim(), 16).unwrap_or(0);
        if size == 0 {
            break;
        }
        b = &b[eol + 2..];
        out.extend_from_slice(&b[..size]);
        b = &b[size + 2..];
    }
    out
}

fn users_route() -> MockRoute {
    let mut found = example("e1", "Found", 200, r#"{"id":42}"#);
    found["headers"] = json!([
        { "key": "content-type", "value": "application/json" },
        { "key": "x-trace", "value": "abc" },
        // never replayed: the server frames the body itself
        { "key": "content-length", "value": "999" },
        { "key": "transfer-encoding", "value": "chunked" },
        { "key": "connection", "value": "keep-alive" },
        { "key": "content-encoding", "value": "gzip" },
    ]);
    let mut gone = example("e2", "Not Found", 404, r#"{"error":"gone"}"#);
    gone["statusText"] = json!("Not Found");
    from(route_json("users", "GET", "/users/:id", vec![found, gone]))
}

#[tokio::test]
async fn ok_answers_with_the_picked_example() {
    let srv = start(settings(json!({})), vec![users_route()]).await;
    let r = request(srv.port, "GET", "/users/42?x=1", &[], b"").await;
    assert_eq!(r.status, 200);
    assert_eq!(r.text(), r#"{"id":42}"#);
    assert_eq!(r.header("content-type"), Some("application/json"));
    assert_eq!(r.header("x-trace"), Some("abc"));
    assert_ne!(r.header("content-length"), Some("999"));
    assert_ne!(r.header("content-encoding"), Some("gzip"));

    let hits = srv.hits(1).await;
    assert_eq!(hits.len(), 1);
    let h = &hits[0];
    assert_eq!(h["seq"], 1);
    assert_eq!(h["outcome"], "ok");
    assert_eq!(h["routeId"], "users");
    assert_eq!(h["example"], "Found");
    assert_eq!(h["byHeader"], false);
    assert_eq!(h["status"], 200);
    assert_eq!(h["method"], "GET");
    assert_eq!(h["path"], "/users/42?x=1");
    assert_eq!(h["responseBody"], r#"{"id":42}"#);
}

#[tokio::test]
async fn x_mock_example_picks_another_example() {
    let srv = start(settings(json!({})), vec![users_route()]).await;
    let r = request(
        srv.port,
        "GET",
        "/users/1",
        &[("X-Mock-Example", "not found")],
        b"",
    )
    .await;
    assert_eq!(r.status, 404);
    assert_eq!(r.text(), r#"{"error":"gone"}"#);
    let h = &srv.hits(1).await[0];
    assert_eq!(h["outcome"], "ok");
    assert_eq!(h["example"], "Not Found");
    assert_eq!(h["byHeader"], true);
}

#[tokio::test]
async fn no_route_is_a_404_miss() {
    let srv = start(settings(json!({})), vec![users_route()]).await;
    let r = request(srv.port, "GET", "/nothing/here", &[], b"").await;
    assert_eq!(r.status, 404);
    let body: Value = serde_json::from_slice(&r.body).unwrap();
    assert_eq!(body["error"], "No mock route for GET /nothing/here");
    let h = &srv.hits(1).await[0];
    assert_eq!(h["outcome"], "miss");
    assert!(h.get("routeId").is_none_or(Value::is_null));
}

#[tokio::test]
async fn a_disabled_route_is_a_404_off() {
    let mut route = users_route();
    route.enabled = false;
    let srv = start(settings(json!({})), vec![route]).await;
    let r = request(srv.port, "GET", "/users/1", &[], b"").await;
    assert_eq!(r.status, 404);
    let h = &srv.hits(1).await[0];
    assert_eq!(h["outcome"], "off");
    assert_eq!(h["routeId"], "users");
}

#[tokio::test]
async fn a_route_without_examples_is_a_501_noex() {
    let mut v = route_json("empty", "GET", "/empty", vec![]);
    v["name"] = json!("Empty one");
    let srv = start(settings(json!({})), vec![from(v)]).await;
    let r = request(srv.port, "GET", "/empty", &[], b"").await;
    assert_eq!(r.status, 501);
    let body: Value = serde_json::from_slice(&r.body).unwrap();
    assert_eq!(body["error"], "Empty one has no example to serve");
    let h = &srv.hits(1).await[0];
    assert_eq!(h["outcome"], "noex");
    assert_eq!(h["routeId"], "empty");
}

#[tokio::test]
async fn error_rate_100_injects_the_error_status() {
    let srv = start(
        settings(json!({ "errorRate": 100.0, "errorStatus": 503 })),
        vec![users_route()],
    )
    .await;
    let r = request(srv.port, "GET", "/users/1", &[], b"").await;
    assert_eq!(r.status, 503);
    let body: Value = serde_json::from_slice(&r.body).unwrap();
    assert_eq!(body["error"], "Injected by the voidHTTP mock");
    let h = &srv.hits(1).await[0];
    assert_eq!(h["outcome"], "inject");
    assert_eq!(h["status"], 503);
}

#[tokio::test]
async fn latency_waits_between_min_and_max() {
    let srv = start(
        settings(json!({ "latencyMinMs": 150, "latencyMaxMs": 200 })),
        vec![users_route()],
    )
    .await;
    let t = Instant::now();
    let r = request(srv.port, "GET", "/users/1", &[], b"").await;
    let took = t.elapsed();
    assert_eq!(r.status, 200);
    assert!(
        took >= Duration::from_millis(145),
        "answered after {took:?}"
    );
    assert!(
        took < Duration::from_millis(1500),
        "answered after {took:?}"
    );
    let elapsed = srv.hits(1).await[0]["elapsedMs"].as_f64().unwrap();
    assert!(elapsed >= 145.0, "elapsedMs {elapsed}");
}

#[tokio::test]
async fn cors_preflight_is_204_and_not_a_hit() {
    let srv = start(settings(json!({})), vec![users_route()]).await;
    let r = request(
        srv.port,
        "OPTIONS",
        "/users/1",
        &[
            ("Origin", "http://app.test"),
            ("Access-Control-Request-Method", "GET"),
            (
                "Access-Control-Request-Headers",
                "x-mock-example, authorization",
            ),
        ],
        b"",
    )
    .await;
    assert_eq!(r.status, 204);
    assert_eq!(
        r.header("access-control-allow-origin"),
        Some("http://app.test")
    );
    assert!(r.header("access-control-allow-methods").is_some());
    let allow_headers = r
        .header("access-control-allow-headers")
        .unwrap_or_default()
        .to_ascii_lowercase();
    assert!(allow_headers.contains("x-mock-example"), "{allow_headers}");
    assert!(r.header("access-control-max-age").is_some());

    // a real request after it: only that one is logged, and it carries the CORS headers
    let r = request(
        srv.port,
        "GET",
        "/users/1",
        &[("Origin", "http://app.test")],
        b"",
    )
    .await;
    assert_eq!(r.status, 200);
    assert!(r.header("access-control-allow-origin").is_some());
    assert_eq!(r.header("access-control-expose-headers"), Some("*"));
    let hits = srv.hits(1).await;
    tokio::time::sleep(Duration::from_millis(50)).await;
    assert_eq!(srv.hits.lock().unwrap().len(), 1);
    assert_eq!(hits[0]["method"], "GET");
    assert_eq!(hits[0]["seq"], 1);
}

#[tokio::test]
async fn misses_carry_allow_origin_too() {
    let srv = start(settings(json!({})), vec![]).await;
    let r = request(srv.port, "GET", "/x", &[("Origin", "http://app.test")], b"").await;
    assert_eq!(r.status, 404);
    assert!(r.header("access-control-allow-origin").is_some());
}

#[tokio::test]
async fn cors_off_adds_no_allow_origin() {
    let srv = start(settings(json!({ "cors": false })), vec![users_route()]).await;
    let r = request(
        srv.port,
        "GET",
        "/users/1",
        &[("Origin", "http://app.test")],
        b"",
    )
    .await;
    assert_eq!(r.status, 200);
    assert!(r.header("access-control-allow-origin").is_none());
}

#[tokio::test]
async fn a_base64_example_goes_out_as_bytes() {
    let mut ex = example("bin", "Binary", 200, "AAEC/w==");
    ex["bodyEncoding"] = json!("base64");
    ex["headers"] = json!([{ "key": "content-type", "value": "application/octet-stream" }]);
    let srv = start(
        settings(json!({})),
        vec![from(route_json("bin", "GET", "/bin", vec![ex]))],
    )
    .await;
    let r = request(srv.port, "GET", "/bin", &[], b"").await;
    assert_eq!(r.status, 200);
    assert_eq!(r.body, vec![0u8, 1, 2, 255]);
    let h = &srv.hits(1).await[0];
    assert_eq!(h["responseBodyEncoding"], "base64");
}

#[tokio::test]
async fn graphql_is_served_by_the_body_operation_name() {
    let mut me = route_json(
        "me",
        "POST",
        "/graphql",
        vec![example("e1", "Me", 200, r#"{"data":{"me":{"id":1}}}"#)],
    );
    me["operation"] = json!("Me");
    let mut ticks = route_json(
        "ticks",
        "POST",
        "/graphql",
        vec![example("e2", "Ticks", 200, r#"{"data":{"tick":1}}"#)],
    );
    ticks["operation"] = json!("Ticks");
    let srv = start(settings(json!({})), vec![from(me), from(ticks)]).await;
    let body = br#"{"query":"query Ticks { tick }","operationName":"Ticks"}"#;
    let r = request(
        srv.port,
        "POST",
        "/graphql",
        &[("Content-Type", "application/json")],
        body,
    )
    .await;
    assert_eq!(r.status, 200);
    assert_eq!(r.text(), r#"{"data":{"tick":1}}"#);
    let h = &srv.hits(1).await[0];
    assert_eq!(h["routeId"], "ticks");
    assert_eq!(h["requestBody"], String::from_utf8_lossy(body).as_ref());
}

#[tokio::test]
async fn hit_seq_counts_up_from_one() {
    let srv = start(settings(json!({})), vec![users_route()]).await;
    request(srv.port, "GET", "/users/1", &[], b"").await;
    request(srv.port, "GET", "/missing", &[], b"").await;
    request(srv.port, "GET", "/users/2", &[], b"").await;
    let hits = srv.hits(3).await;
    let mut seqs: Vec<u64> = hits.iter().map(|h| h["seq"].as_u64().unwrap()).collect();
    seqs.sort();
    assert_eq!(seqs, vec![1, 2, 3]);
}

#[tokio::test]
async fn settings_and_routes_swap_live() {
    let srv = start(settings(json!({})), vec![]).await;
    assert_eq!(
        request(srv.port, "GET", "/users/1", &[], b"").await.status,
        404
    );
    srv.shared.write().unwrap().routes = vec![users_route()];
    assert_eq!(
        request(srv.port, "GET", "/users/1", &[], b"").await.status,
        200
    );
    srv.shared.write().unwrap().settings =
        settings(json!({ "errorRate": 100.0, "errorStatus": 502 }));
    assert_eq!(
        request(srv.port, "GET", "/users/1", &[], b"").await.status,
        502
    );
}

#[tokio::test]
async fn shutdown_stops_accepting() {
    let mut srv = start(settings(json!({})), vec![users_route()]).await;
    assert_eq!(
        request(srv.port, "GET", "/users/1", &[], b"").await.status,
        200
    );
    srv.stop.take().unwrap().send(()).unwrap();
    timeout(Duration::from_secs(3), &mut srv.task)
        .await
        .expect("serve returns after shutdown")
        .unwrap();
    assert!(TcpStream::connect(("127.0.0.1", srv.port)).await.is_err());
}
