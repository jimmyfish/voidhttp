use std::{
    convert::Infallible,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, RwLock,
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use base64::Engine;
use bytes::Bytes;
use http::{header, HeaderMap, HeaderName, HeaderValue, Method, Request, Response, StatusCode};
use http_body_util::{BodyExt, Full};
use hyper::{body::Incoming, server::conn::http1, service::service_fn};
use hyper_util::rt::TokioIo;
use tokio::{net::TcpListener, sync::oneshot};

use super::routing::operation_name;
use super::{
    choose_example, match_route, MockExample, MockHit, MockOutcome, Shared, EXAMPLE_HEADER,
    INJECTED, MAX_LOGGED_BODY,
};
use crate::http::{BodyEncoding, Kv};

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

/// What the matched route says to answer, worked out under the lock and sent after the wait.
struct Planned {
    outcome: MockOutcome,
    route_id: Option<String>,
    /// the name of the example served
    example: Option<String>,
    by_header: bool,
    response: Response<Bytes>,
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
    let origin = parts
        .headers
        .get(header::ORIGIN)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);

    // a browser's preflight is answered and not logged: it isn't the request the user sent
    if shared.read().is_ok_and(|s| s.settings.cors)
        && parts.method == Method::OPTIONS
        && parts
            .headers
            .contains_key(header::ACCESS_CONTROL_REQUEST_METHOD)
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

    // settings and routes from one read, so the answer never mixes an update with what it replaced
    let (settings, planned) = {
        let fallback = Shared::default();
        let read = shared.read();
        let s = read.as_deref().unwrap_or(&fallback);
        let planned = plan(s, &method, parts.uri.path(), operation.as_deref(), by_name);
        (s.settings.clone(), planned)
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

    let Planned {
        outcome,
        route_id,
        example: example_name,
        by_header,
        mut response,
    } = planned;

    if settings.cors {
        let h = response.headers_mut();
        h.insert(
            header::ACCESS_CONTROL_ALLOW_ORIGIN,
            allow_origin(origin.as_deref()),
        );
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
) -> Planned {
    let error = |outcome, route_id, response| Planned {
        outcome,
        route_id,
        example: None,
        by_header: false,
        response,
    };
    let Some(route) = match_route(&shared.routes, method, path, operation) else {
        return error(
            MockOutcome::Miss,
            None,
            json_error(404, &no_route(method, path)),
        );
    };
    let route_id = Some(route.id.clone());
    if !route.enabled {
        return error(
            MockOutcome::Off,
            route_id,
            json_error(404, &no_route(method, path)),
        );
    }
    let rate = shared.settings.error_rate;
    if rate > 0.0 && fastrand::f64() * 100.0 < rate {
        let status = shared.settings.error_status;
        return error(MockOutcome::Inject, route_id, json_error(status, INJECTED));
    }
    match choose_example(route, by_name) {
        Some((example, by_header)) => Planned {
            outcome: MockOutcome::Ok,
            route_id,
            example: Some(example.name.clone()),
            by_header,
            response: from_example(example),
        },
        None => error(
            MockOutcome::Noex,
            route_id,
            json_error(501, &format!("{} has no example to serve", route.name)),
        ),
    }
}

fn no_route(method: &str, path: &str) -> String {
    format!("No mock route for {method} {path}")
}

/// Hyper sets these itself from the body it sends; a saved example's values would lie.
fn skipped_header(name: &str) -> bool {
    [
        "content-length",
        "transfer-encoding",
        "connection",
        "content-encoding",
    ]
    .iter()
    .any(|h| name.eq_ignore_ascii_case(h))
}

fn from_example(example: &MockExample) -> Response<Bytes> {
    let body = if example.body_encoding == BodyEncoding::Base64 {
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
    *response.status_mut() =
        StatusCode::from_u16(status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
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
    h.insert(
        header::ACCESS_CONTROL_MAX_AGE,
        HeaderValue::from_static("86400"),
    );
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
fn logged_body(body: &[u8]) -> (String, BodyEncoding) {
    let cut = &body[..body.len().min(MAX_LOGGED_BODY)];
    match std::str::from_utf8(cut) {
        Ok(text) => (text.to_string(), BodyEncoding::Utf8),
        Err(e) if e.error_len().is_none() && cut.len() < body.len() => (
            String::from_utf8_lossy(&cut[..e.valid_up_to()]).into_owned(),
            BodyEncoding::Utf8,
        ),
        Err(_) => (
            base64::engine::general_purpose::STANDARD.encode(cut),
            BodyEncoding::Base64,
        ),
    }
}
