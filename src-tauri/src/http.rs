//! HTTP engine. The webview never touches the network: every request is
//! executed here with reqwest, so there are no CORS limits and no Node/Electron
//! runtime sitting in between.

use std::{
    collections::HashMap,
    path::Path,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use base64::Engine;
use reqwest::{
    header::{HeaderMap, HeaderName, HeaderValue, AUTHORIZATION, CONTENT_TYPE},
    multipart, redirect, Client, Method, StatusCode,
};
use serde::{Deserialize, Serialize};
use tauri::State;
use tokio_util::sync::CancellationToken;

use crate::cookies::{CookieScope, Jars};
use crate::timing::{self, Hop, Timing};

const USER_AGENT: &str = concat!("voidHTTP/", env!("CARGO_PKG_VERSION"));

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct Kv {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MultipartField {
    pub key: String,
    pub value: String,
    pub kind: FieldKind,
}

#[derive(Debug, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum FieldKind {
    /// value is an absolute path
    File,
    /// anything but "file" is sent as text
    #[serde(other)]
    Text,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum RequestBody {
    Text {
        content: String,
    },
    FormUrlEncoded {
        fields: Vec<Kv>,
    },
    Multipart {
        fields: Vec<MultipartField>,
    },
    /// The bytes of a file on disk, as they are. `path` is empty when none was chosen.
    File {
        path: String,
    },
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestOptions {
    #[serde(default = "default_timeout")]
    pub timeout_ms: u64,
    #[serde(default = "default_true")]
    pub follow_redirects: bool,
    #[serde(default)]
    pub insecure: bool,
}

fn default_timeout() -> u64 {
    30_000
}
fn default_true() -> bool {
    true
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequest {
    /// Client-generated id used for cancellation.
    pub id: String,
    pub method: String,
    pub url: String,
    pub headers: Vec<Kv>,
    pub body: Option<RequestBody>,
    pub options: RequestOptions,
    /// Digest, NTLM or AWS Signature: applied here, after the body is known (src/auth.rs)
    #[serde(default)]
    pub auth: Option<crate::auth::EngineAuth>,
    /// the collection's cookie jar and its switches (src/cookies.rs); None = the default jar
    #[serde(default)]
    pub cookies: Option<CookieScope>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponse {
    pub status: u16,
    pub status_text: String,
    pub http_version: String,
    pub url: String,
    pub headers: Vec<Kv>,
    /// UTF-8 text, or base64 when the payload is not valid UTF-8.
    pub body: String,
    pub body_encoding: BodyEncoding,
    pub size: usize,
    /// the same span as `timing.total_ms`, whole milliseconds
    pub elapsed_ms: u64,
    /// where the time went, phase by phase (timing.rs)
    pub timing: Timing,
}

/// How a body crosses to the webview: UTF-8 text as is, anything else as base64.
#[derive(Debug, Serialize, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum BodyEncoding {
    Utf8,
    Base64,
}

impl BodyEncoding {
    /// The bytes as text when they are UTF-8, else as base64.
    pub fn encode(bytes: Vec<u8>) -> (String, Self) {
        match String::from_utf8(bytes) {
            Ok(text) => (text, Self::Utf8),
            Err(e) => (
                base64::engine::general_purpose::STANDARD.encode(e.into_bytes()),
                Self::Base64,
            ),
        }
    }

    /// The bytes a body in this encoding stands for.
    pub fn decode(self, body: String) -> Result<Vec<u8>, String> {
        match self {
            Self::Utf8 => Ok(body.into_bytes()),
            Self::Base64 => base64::engine::general_purpose::STANDARD
                .decode(body.as_bytes())
                .map_err(|e| format!("the response body is not valid base64: {e}")),
        }
    }
}

/// A send that got no response: the message, and how far it got before it failed.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SendError {
    pub message: String,
    /// the person cancelled it; `message` is then "Request cancelled"
    pub cancelled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub timing: Option<Box<Timing>>,
}

impl SendError {
    fn new(message: String) -> Self {
        Self {
            message,
            cancelled: false,
            timing: None,
        }
    }
}

/// How a pooled client behaves; one client per combination (and client certificate).
#[derive(Debug, Hash, Eq, PartialEq, Clone, Copy)]
pub(crate) struct ClientOpts {
    pub follow_redirects: bool,
    pub insecure: bool,
    /// HTTP/1.1 only (NTLM)
    pub http1: bool,
}

/// the options, the id of the client certificate in use, and the cookie jar with its switches
type ClientKey = (ClientOpts, Option<String>, CookieScope);

/// Shared HTTP state: pooled clients, cookie jars and in-flight cancellation tokens.
pub struct HttpState {
    pub(crate) cookies: Jars,
    clients: Mutex<HashMap<ClientKey, Client>>,
    inflight: Mutex<HashMap<String, CancellationToken>>,
}

impl Default for HttpState {
    fn default() -> Self {
        Self {
            cookies: Jars::default(),
            clients: Mutex::new(HashMap::new()),
            inflight: Mutex::new(HashMap::new()),
        }
    }
}

impl HttpState {
    /// Drops the pooled clients after Settings > Network changes; the next send builds new ones.
    pub fn reset_clients(&self) {
        if let Ok(mut clients) = self.clients.lock() {
            clients.clear();
        }
    }

    /// Drops the pooled clients of cookie jar `jar` (its collection was deleted).
    pub(crate) fn drop_jar_clients(&self, jar: &str) {
        if let Ok(mut clients) = self.clients.lock() {
            clients.retain(|(_, _, scope), _| scope.jar != jar);
        }
    }

    /// One pooled client per (follow_redirects, insecure, HTTP/1.1 only, client certificate, cookie scope)
    /// combination so keep-alive connections are reused across sends. TLS comes from Settings > Certificates.
    /// `http1`: NTLM's three messages must share one connection, which HTTP/2 multiplexing would not promise.
    pub(crate) fn client(
        &self,
        opts: ClientOpts,
        url: &reqwest::Url,
        cookies: &CookieScope,
    ) -> Result<Client, String> {
        let ClientOpts {
            follow_redirects,
            insecure,
            http1,
        } = opts;
        let host = url.host_str().unwrap_or_default().trim_matches(['[', ']']);
        let port = url.port_or_known_default().unwrap_or(443);
        let key: ClientKey = (
            opts,
            crate::certs::client_id_for(host, port),
            cookies.clone(),
        );
        let mut clients = self.clients.lock().map_err(|e| e.to_string())?;
        if let Some(c) = clients.get(&key) {
            return Ok(c.clone());
        }
        let mut tls = crate::certs::tls_config(insecure, host, port)?;
        // reqwest leaves ALPN to a preconfigured rustls config
        tls.alpn_protocols = if http1 {
            vec![b"http/1.1".to_vec()]
        } else {
            vec![b"h2".to_vec(), b"http/1.1".to_vec()]
        };
        // rustls' default session cache and no key log, each with a timing stamp (timing.rs)
        tls.resumption = rustls::client::Resumption::store(Arc::new(timing::TimedSessions::new()));
        tls.key_log = Arc::new(timing::TlsVersionLog);
        let policy = if follow_redirects {
            // reqwest's limited(10), plus a timing stamp for each redirect it follows
            redirect::Policy::custom(|attempt| {
                if attempt.previous().len() >= 10 {
                    attempt.error("too many redirects")
                } else {
                    timing::hop(Hop::Redirect);
                    attempt.follow()
                }
            })
        } else {
            redirect::Policy::none()
        };
        let mut builder = Client::builder()
            .user_agent(USER_AGENT)
            .redirect(policy)
            .tls_backend_preconfigured(tls)
            .connector_layer(timing::ConnectLayer)
            .cookie_provider(self.cookies.provider(cookies));
        if http1 {
            builder = builder.http1_only();
        }
        let client = crate::net::current()
            .apply(builder)?
            .build()
            .map_err(|e| format!("failed to build HTTP client: {e}"))?;
        clients.insert(key, client.clone());
        Ok(client)
    }
}

/// Removes the cancellation token when the request finishes, however it ends.
struct InflightGuard<'a> {
    state: &'a HttpState,
    id: String,
}

impl Drop for InflightGuard<'_> {
    fn drop(&mut self) {
        if let Ok(mut map) = self.state.inflight.lock() {
            map.remove(&self.id);
        }
    }
}

#[tauri::command]
pub async fn send_request(
    state: State<'_, HttpState>,
    request: HttpRequest,
) -> Result<HttpResponse, SendError> {
    let token = CancellationToken::new();
    state
        .inflight
        .lock()
        .map_err(|e| SendError::new(e.to_string()))?
        .insert(request.id.clone(), token.clone());
    let _guard = InflightGuard {
        state: &state,
        id: request.id.clone(),
    };
    send(&state, request, &token).await
}

#[tauri::command]
pub fn cancel_request(state: State<'_, HttpState>, id: String) -> Result<(), String> {
    if let Some(token) = state.inflight.lock().map_err(|e| e.to_string())?.get(&id) {
        token.cancel();
    }
    Ok(())
}

/// What came back, before it is timed and encoded for the webview.
struct Received {
    status: StatusCode,
    http_version: String,
    url: String,
    remote: Option<String>,
    headers: Vec<Kv>,
    bytes: Vec<u8>,
}

/// One send, timed. The clock starts after the request is checked and its client picked, and the
/// timing is read once at the end, whether the send got a response, failed or was cancelled.
async fn send(
    state: &HttpState,
    req: HttpRequest,
    cancel: &CancellationToken,
) -> Result<HttpResponse, SendError> {
    let method = Method::from_bytes(req.method.trim().to_uppercase().as_bytes())
        .map_err(|_| SendError::new(format!("Invalid HTTP method: {}", req.method)))?;
    let url = normalize_url(&req.url).map_err(SendError::new)?;
    let opts = ClientOpts {
        follow_redirects: req.options.follow_redirects,
        insecure: req.options.insecure,
        http1: req.auth.as_ref().is_some_and(|a| a.http1_only()),
    };
    let cookies = req.cookies.clone().unwrap_or_default();
    let client = state.client(opts, &url, &cookies).map_err(SendError::new)?;

    let trace = timing::trace();
    let res = tokio::select! {
        res = timing::run(trace.clone(), execute(&client, &req, &method, url)) => res.map_err(|m| (m, false)),
        _ = cancel.cancelled() => Err(("Request cancelled".to_string(), true)),
    };
    let ended = Instant::now();
    let remote = res.as_ref().ok().and_then(|r| r.remote.clone());
    let timing = trace
        .lock()
        .map_err(|e| SendError::new(e.to_string()))?
        .timing(ended, remote);

    let got = match res {
        Ok(got) => got,
        // a failed send keeps the phases it got through; the one it failed in runs to now
        Err((message, cancelled)) => {
            let timing = (!timing.phases.is_empty()).then(|| Box::new(timing));
            return Err(SendError {
                message,
                cancelled,
                timing,
            });
        }
    };
    let size = got.bytes.len();
    let (body, body_encoding) = BodyEncoding::encode(got.bytes);
    Ok(HttpResponse {
        status: got.status.as_u16(),
        status_text: got.status.canonical_reason().unwrap_or("").to_string(),
        http_version: got.http_version,
        url: got.url,
        headers: got.headers,
        body,
        body_encoding,
        size,
        elapsed_ms: timing.total_ms as u64,
        timing,
    })
}

/// The exchange on the wire: the request, the answer to an auth challenge when there is one, the body.
async fn execute(
    client: &Client,
    req: &HttpRequest,
    method: &Method,
    url: reqwest::Url,
) -> Result<Received, String> {
    let auth = req.auth.as_ref();
    let first = send_once(client, req, method, &url, auth.and_then(|a| a.opening())).await?;
    let resp = match auth
        .map(|a| a.answer(&first, method))
        .transpose()?
        .flatten()
    {
        Some(answer) => {
            // the challenge is for where the request ended up (after redirects); answer there
            let at = first.url().clone();
            // read the 401 to its end so the kept-alive connection carries the answer (NTLM)
            drain(first).await;
            timing::hop(Hop::Challenge);
            send_once(client, req, method, &at, Some(answer)).await?
        }
        None => first,
    };

    let status = resp.status();
    let http_version = format!("{:?}", resp.version());
    let final_url = resp.url().to_string();
    let remote = resp.remote_addr().map(|a| a.to_string());
    let headers: Vec<Kv> = resp
        .headers()
        .iter()
        .map(|(k, v)| Kv {
            key: k.to_string(),
            value: String::from_utf8_lossy(v.as_bytes()).into_owned(),
        })
        .collect();

    let bytes = resp.bytes().await.map_err(describe_error)?;
    timing::body_end();
    Ok(Received {
        status,
        http_version,
        url: final_url,
        remote,
        headers,
        bytes: bytes.to_vec(),
    })
}

async fn drain(resp: reqwest::Response) {
    let _ = resp.bytes().await;
}

/// Builds and sends the request once; `authorization` is set by a challenge answer. AWS Signature is
/// applied here, over the body as it will go out.
async fn send_once(
    client: &Client,
    req: &HttpRequest,
    method: &Method,
    url: &reqwest::Url,
    authorization: Option<String>,
) -> Result<reqwest::Response, String> {
    let mut headers = HeaderMap::new();
    for h in req.headers.iter().filter(|h| !h.key.trim().is_empty()) {
        let name = HeaderName::from_bytes(h.key.trim().as_bytes())
            .map_err(|_| format!("Invalid header name: {}", h.key))?;
        let value = HeaderValue::from_str(&h.value)
            .map_err(|_| format!("Invalid value for header {}", h.key))?;
        headers.append(name, value);
    }
    if let Some(a) = authorization {
        headers.insert(
            AUTHORIZATION,
            HeaderValue::from_str(&a).map_err(|_| "Invalid Authorization value".to_string())?,
        );
    }

    let mut builder = client.request(method.clone(), url.clone());

    if let Some(body) = &req.body {
        builder = match body {
            RequestBody::Text { content } => builder.body(content.clone()),
            RequestBody::FormUrlEncoded { fields } => {
                let pairs: Vec<(String, String)> = fields
                    .iter()
                    .map(|f| (f.key.clone(), f.value.clone()))
                    .collect();
                if !headers.contains_key(CONTENT_TYPE) {
                    headers.insert(
                        CONTENT_TYPE,
                        HeaderValue::from_static("application/x-www-form-urlencoded"),
                    );
                }
                let encoded = url_encode_pairs(&pairs);
                builder.body(encoded)
            }
            RequestBody::Multipart { fields } => {
                // reqwest generates the boundary; a user-supplied Content-Type
                // would break it.
                headers.remove(CONTENT_TYPE);
                builder.multipart(build_multipart(fields).await?)
            }
            RequestBody::File { path } => {
                let bytes = read_body_file(path).await?;
                // a fallback: the webview sends the type it saw when the file was picked, but a
                // request saved without one (older, or imported) still goes out typed
                if !headers.contains_key(CONTENT_TYPE) {
                    if let Ok(v) = HeaderValue::from_str(&mime_of(Path::new(path))) {
                        headers.insert(CONTENT_TYPE, v);
                    }
                }
                builder.body(bytes)
            }
        };
    }

    let builder = builder
        .headers(headers)
        .timeout(Duration::from_millis(req.options.timeout_ms.max(1)));

    let mut request = builder.build().map_err(describe_error)?;
    if let Some(auth) = &req.auth {
        auth.sign(&mut request)?;
    }
    let resp = client.execute(request).await.map_err(describe_error)?;
    timing::headers();
    Ok(resp)
}

/// The Content-Type a file's extension says, application/octet-stream when it says nothing.
pub(crate) fn mime_of(path: &Path) -> String {
    mime_guess::from_path(path)
        .first_or_octet_stream()
        .essence_str()
        .to_string()
}

/// Accepts `localhost:3000/x` or `example.com` like Postman does.
fn normalize_url(raw: &str) -> Result<reqwest::Url, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("URL is empty".into());
    }
    let with_scheme = if trimmed.contains("://") {
        trimmed.to_string()
    } else {
        format!("http://{trimmed}")
    };
    reqwest::Url::parse(&with_scheme).map_err(|e| format!("Invalid URL: {e}"))
}

fn url_encode_pairs(pairs: &[(String, String)]) -> String {
    let mut ser = reqwest::Url::parse("http://x/").expect("static url");
    ser.query_pairs_mut().extend_pairs(pairs.iter());
    ser.query().unwrap_or("").to_string()
}

/// A binary body's file, read again on every send (and on each leg of a Digest or NTLM exchange).
async fn read_body_file(path: &str) -> Result<Vec<u8>, String> {
    if path.trim().is_empty() {
        return Err("The body is set to binary but has no file. Choose one in Body, or pick another body type.".into());
    }
    match tokio::fs::metadata(path).await {
        Ok(m) if m.is_file() => {}
        Ok(_) => {
            return Err(format!(
                "The body file {path} is not a file. Choose another one in Body."
            ))
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            return Err(format!(
                "The body file {path} isn't there any more. Choose it again in Body."
            ))
        }
        Err(e) => return Err(format!("Cannot read the body file {path}: {e}")),
    }
    tokio::fs::read(path)
        .await
        .map_err(|e| format!("Cannot read the body file {path}: {e}"))
}

async fn build_multipart(fields: &[MultipartField]) -> Result<multipart::Form, String> {
    let mut form = multipart::Form::new();
    for f in fields {
        if f.kind == FieldKind::File {
            let bytes = tokio::fs::read(&f.value)
                .await
                .map_err(|e| format!("Cannot read file {}: {e}", f.value))?;
            let file_name = Path::new(&f.value)
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| "file".into());
            let part = multipart::Part::bytes(bytes)
                .file_name(file_name)
                .mime_str(&mime_of(Path::new(&f.value)))
                .map_err(|e| e.to_string())?;
            form = form.part(f.key.clone(), part);
        } else {
            form = form.text(f.key.clone(), f.value.clone());
        }
    }
    Ok(form)
}

fn describe_error(e: reqwest::Error) -> String {
    if e.is_timeout() {
        return "Request timed out".into();
    }
    if e.is_connect() {
        return format!("Connection failed: {}", root_cause(&e));
    }
    if e.is_redirect() {
        return format!("Too many redirects: {}", root_cause(&e));
    }
    root_cause(&e)
}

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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::{AwsIn, EngineAuth};
    use crate::timing::PhaseName;

    #[test]
    fn url_without_scheme_defaults_to_http() {
        assert_eq!(
            normalize_url("localhost:3000/x").unwrap().as_str(),
            "http://localhost:3000/x"
        );
        assert_eq!(
            normalize_url(" https://a.b/c?d=1 ").unwrap().as_str(),
            "https://a.b/c?d=1"
        );
        assert!(normalize_url("").is_err());
    }

    /// A one-route HTTP/1.1 server: `answer(request head, connection number)` gives the response head to send.
    async fn serve(
        answer: impl Fn(&str, usize) -> String + Send + Sync + 'static,
    ) -> (String, Arc<std::sync::atomic::AtomicUsize>) {
        use std::sync::atomic::{AtomicUsize, Ordering};
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let conns = Arc::new(AtomicUsize::new(0));
        let answer = Arc::new(answer);
        let counted = conns.clone();
        tokio::spawn(async move {
            while let Ok((mut sock, _)) = listener.accept().await {
                let n = counted.fetch_add(1, Ordering::SeqCst) + 1;
                let answer = answer.clone();
                tokio::spawn(async move {
                    let mut buf = Vec::new();
                    let mut chunk = [0u8; 4096];
                    loop {
                        let Ok(k) = sock.read(&mut chunk).await else {
                            return;
                        };
                        if k == 0 {
                            return;
                        }
                        buf.extend_from_slice(&chunk[..k]);
                        while let Some(end) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                            let head = String::from_utf8_lossy(&buf[..end]).into_owned();
                            buf.drain(..end + 4);
                            let resp = answer(&head, n);
                            if sock.write_all(resp.as_bytes()).await.is_err() {
                                return;
                            }
                        }
                    }
                });
            }
        });
        (format!("http://{addr}/dir/index.html?x=1"), conns)
    }

    fn get(url: &str, auth: Option<EngineAuth>) -> HttpRequest {
        HttpRequest {
            id: "t".into(),
            method: "GET".into(),
            url: url.into(),
            headers: vec![],
            body: None,
            options: RequestOptions {
                timeout_ms: 5_000,
                follow_redirects: true,
                insecure: false,
            },
            auth,
            cookies: None,
        }
    }

    fn header<'a>(head: &'a str, name: &str) -> Option<&'a str> {
        head.lines().find_map(|l| {
            l.split_once(':')
                .filter(|(k, _)| k.eq_ignore_ascii_case(name))
                .map(|(_, v)| v.trim())
        })
    }

    /// Sends the way send_request does, without cancelling.
    async fn timed(state: &HttpState, req: HttpRequest) -> Result<HttpResponse, SendError> {
        send(state, req, &CancellationToken::new()).await
    }

    fn names(res: &HttpResponse) -> Vec<PhaseName> {
        res.timing.phases.iter().map(|p| p.name).collect()
    }

    #[tokio::test]
    async fn timing_fresh_then_reused_connection() {
        let (url, conns) =
            serve(|_, _| "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_string()).await;
        let state = HttpState::default();
        let req = || get(&url, None);
        let first = timed(&state, req()).await.unwrap();
        // an IP address: no DNS; plain http: all of the connect is TCP
        assert_eq!(
            names(&first),
            vec![PhaseName::Tcp, PhaseName::Wait, PhaseName::Download]
        );
        // one measurement: the whole milliseconds of the trace's total
        assert_eq!(first.elapsed_ms, first.timing.total_ms as u64);
        assert!(!first.timing.reused);
        assert!(first
            .timing
            .remote
            .as_deref()
            .is_some_and(|r| r.starts_with("127.0.0.1:")));
        let second = timed(&state, req()).await.unwrap();
        assert_eq!(names(&second), vec![PhaseName::Wait, PhaseName::Download]);
        assert!(second.timing.reused);
        assert_eq!(conns.load(std::sync::atomic::Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn timing_counts_redirects() {
        let (url, _) = serve(|head, _| {
            if head.starts_with("GET /ok ") {
                "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_string()
            } else {
                "HTTP/1.1 302 Found\r\nLocation: /ok\r\nContent-Length: 0\r\n\r\n".to_string()
            }
        })
        .await;
        let res = timed(&HttpState::default(), get(&url, None)).await.unwrap();
        assert_eq!(res.status, 200);
        assert_eq!(res.timing.redirects, 1);
        // the last hop went out on the connection the redirect came over
        assert!(res.timing.reused);
        assert!(res.timing.phases[0].start_ms >= res.timing.before_ms);
    }

    /// Needs the network: `cargo test --lib timing_live -- --ignored`
    #[tokio::test]
    #[ignore]
    async fn timing_live_https() {
        let res = timed(&HttpState::default(), get("https://example.com/", None))
            .await
            .unwrap();
        println!("{:#?}", res.timing);
        assert_eq!(
            names(&res),
            vec![
                PhaseName::Dns,
                PhaseName::Tcp,
                PhaseName::Tls,
                PhaseName::Wait,
                PhaseName::Download
            ]
        );
        assert!(res.timing.tls.is_some());
    }

    #[tokio::test]
    async fn digest_answers_the_challenge() {
        let (url, _) = serve(|head, _| match header(head, "authorization") {
            Some(a) if a.starts_with("Digest ") && a.contains(r#"username="u""#) && a.contains(r#"uri="/dir/index.html?x=1""#) => {
                "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_string()
            }
            _ => "HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Digest realm=\"r\", nonce=\"n1\", qop=\"auth\"\r\nContent-Length: 0\r\n\r\n".to_string(),
        })
        .await;
        let res = timed(
            &HttpState::default(),
            get(
                &url,
                Some(EngineAuth::Digest {
                    username: "u".into(),
                    password: "p".into(),
                }),
            ),
        )
        .await
        .unwrap();
        assert_eq!((res.status, res.body.as_str()), (200, "ok"));
        assert_eq!(res.timing.challenges, 1);
    }

    #[tokio::test]
    async fn ntlm_runs_its_handshake_on_one_connection() {
        // a type 2 message: no target name, challenge 0123456789abcdef, empty target info
        let mut t2 = b"NTLMSSP\0".to_vec();
        t2.extend_from_slice(&2u32.to_le_bytes());
        t2.extend_from_slice(&[0, 0, 0, 0, 48, 0, 0, 0]);
        t2.extend_from_slice(&0x0008_8205u32.to_le_bytes());
        t2.extend_from_slice(&[0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef]);
        t2.extend_from_slice(&[0; 8]);
        t2.extend_from_slice(&[4, 0, 4, 0, 48, 0, 0, 0]);
        t2.extend_from_slice(&[0; 4]);
        let t2 = base64::engine::general_purpose::STANDARD.encode(t2);
        let (url, conns) = serve(move |head, n| match header(head, "authorization") {
            Some(a) if a.starts_with("NTLM TlRMTVNTUAABAAAA") => format!("HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: NTLM {t2}\r\nContent-Length: 0\r\n\r\n"),
            // the answer must come on the connection that got the challenge
            Some(a) if a.starts_with("NTLM TlRMTVNTUAADAAAA") && n == 1 => "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_string(),
            _ => "HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: NTLM\r\nContent-Length: 0\r\n\r\n".to_string(),
        })
        .await;
        let auth = EngineAuth::Ntlm {
            username: "u".into(),
            password: "p".into(),
            domain: "D".into(),
            workstation: String::new(),
        };
        let res = timed(&HttpState::default(), get(&url, Some(auth)))
            .await
            .unwrap();
        assert_eq!((res.status, res.body.as_str()), (200, "ok"));
        assert_eq!(conns.load(std::sync::atomic::Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn aws_signs_headers() {
        let (url, _) = serve(|head, _| {
            let ok = header(head, "authorization").is_some_and(|a| {
                a.starts_with("AWS4-HMAC-SHA256 Credential=AK/")
                    && a.contains(
                        "SignedHeaders=host;x-amz-content-sha256;x-amz-date;x-amz-security-token",
                    )
            }) && header(head, "x-amz-security-token") == Some("st");
            format!(
                "HTTP/1.1 {}\r\nContent-Length: 0\r\n\r\n",
                if ok { "200 OK" } else { "403 Forbidden" }
            )
        })
        .await;
        let auth = EngineAuth::Awsv4 {
            access_key: "AK".into(),
            secret_key: "SK".into(),
            session_token: "st".into(),
            region: "us-east-1".into(),
            service: "execute-api".into(),
            r#in: AwsIn::Header,
        };
        let res = timed(&HttpState::default(), get(&url, Some(auth)))
            .await
            .unwrap();
        assert_eq!(res.status, 200);
    }

    #[tokio::test]
    async fn aws_presigns_in_the_query() {
        let (url, _) = serve(|head, _| {
            let line = head.lines().next().unwrap_or_default();
            let ok = line.contains("X-Amz-Signature=")
                && line.contains("X-Amz-Credential=AK%2F")
                && header(head, "authorization").is_none();
            format!(
                "HTTP/1.1 {}\r\nContent-Length: 0\r\n\r\n",
                if ok { "200 OK" } else { "403 Forbidden" }
            )
        })
        .await;
        let auth = EngineAuth::Awsv4 {
            access_key: "AK".into(),
            secret_key: "SK".into(),
            session_token: String::new(),
            region: "us-east-1".into(),
            service: "s3".into(),
            r#in: AwsIn::Query,
        };
        let res = timed(&HttpState::default(), get(&url, Some(auth)))
            .await
            .unwrap();
        assert_eq!(res.status, 200);
    }

    #[tokio::test]
    async fn a_challenge_without_auth_comes_back_as_is() {
        let (url, conns) = serve(|_, _| "HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Basic realm=\"r\"\r\nContent-Length: 0\r\n\r\n".to_string()).await;
        let res = timed(
            &HttpState::default(),
            get(
                &url,
                Some(EngineAuth::Digest {
                    username: "u".into(),
                    password: "p".into(),
                }),
            ),
        )
        .await
        .unwrap();
        // no Digest challenge to answer: the 401 is the response
        assert_eq!((res.status, res.timing.challenges), (401, 0));
        assert_eq!(conns.load(std::sync::atomic::Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn a_cancelled_send_says_so() {
        // a server that takes the connection and never answers
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}/", listener.local_addr().unwrap());
        tokio::spawn(async move {
            let mut held = vec![];
            while let Ok((sock, _)) = listener.accept().await {
                held.push(sock);
            }
        });
        let cancel = CancellationToken::new();
        let stop = cancel.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(100)).await;
            stop.cancel();
        });
        let err = send(&HttpState::default(), get(&url, None), &cancel)
            .await
            .unwrap_err();
        assert_eq!(
            (err.message.as_str(), err.cancelled),
            ("Request cancelled", true)
        );
        // it got as far as waiting for the answer
        assert_eq!(
            err.timing
                .and_then(|t| t.phases.last().map(|p| (p.name, p.open))),
            Some((PhaseName::Wait, true))
        );
    }

    #[test]
    fn body_encoding_round_trips() {
        let (text, enc) = BodyEncoding::encode(b"ok".to_vec());
        assert_eq!((text.as_str(), enc), ("ok", BodyEncoding::Utf8));
        let (b64, enc) = BodyEncoding::encode(vec![0xff, 0]);
        assert_eq!((b64.as_str(), enc), ("/wA=", BodyEncoding::Base64));
        assert_eq!(enc.decode(b64).unwrap(), vec![0xff, 0]);
        assert_eq!(
            serde_json::to_string(&BodyEncoding::Utf8).unwrap(),
            r#""utf8""#
        );
    }

    #[test]
    fn field_kind_reads_text_and_file() {
        let kind = |k: &str| {
            serde_json::from_str::<MultipartField>(&format!(
                r#"{{"key":"k","value":"v","kind":"{k}"}}"#
            ))
            .unwrap()
            .kind
        };
        assert_eq!(
            (kind("file"), kind("text"), kind("other")),
            (FieldKind::File, FieldKind::Text, FieldKind::Text)
        );
    }

    fn put_file(url: &str, path: &str, headers: Vec<Kv>) -> HttpRequest {
        HttpRequest {
            id: "t".into(),
            method: "PUT".into(),
            url: url.into(),
            headers,
            body: Some(RequestBody::File { path: path.into() }),
            options: RequestOptions {
                timeout_ms: 5_000,
                follow_redirects: true,
                insecure: false,
            },
            auth: None,
            cookies: None,
        }
    }

    #[tokio::test]
    async fn binary_body_sends_the_file_with_its_type() {
        let dir = std::env::temp_dir().join(format!("voidhttp-bin-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("scan.png");
        std::fs::write(&file, [0x89, b'P', b'N', b'G', 0, 1, 2, 3, 0xff]).unwrap();
        let (url, _) = serve(|head, _| {
            let echo = format!(
                "{}|{}",
                header(head, "content-type").unwrap_or("-"),
                header(head, "content-length").unwrap_or("-")
            );
            format!(
                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{echo}",
                echo.len()
            )
        })
        .await;
        let path = file.to_string_lossy().into_owned();
        let res = timed(&HttpState::default(), put_file(&url, &path, vec![]))
            .await
            .unwrap();
        assert_eq!(res.body, "image/png|9");
        // a Content-Type set in Headers wins
        let own = vec![Kv {
            key: "Content-Type".into(),
            value: "application/octet-stream".into(),
        }];
        let res = timed(&HttpState::default(), put_file(&url, &path, own))
            .await
            .unwrap();
        assert_eq!(res.body, "application/octet-stream|9");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn binary_body_without_its_file_is_not_sent() {
        let (url, conns) =
            serve(|_, _| "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n".to_string()).await;
        let gone = std::env::temp_dir()
            .join("voidhttp-no-such-file.bin")
            .to_string_lossy()
            .into_owned();
        let err = timed(&HttpState::default(), put_file(&url, &gone, vec![]))
            .await
            .unwrap_err()
            .message;
        assert!(err.contains("isn't there any more"), "{err}");
        let err = timed(&HttpState::default(), put_file(&url, "", vec![]))
            .await
            .unwrap_err()
            .message;
        assert!(err.contains("has no file"), "{err}");
        assert_eq!(conns.load(std::sync::atomic::Ordering::SeqCst), 0);
    }

    #[test]
    fn form_pairs_are_encoded() {
        let pairs = vec![
            ("a b".to_string(), "c&d=é".to_string()),
            ("x".into(), "".into()),
        ];
        assert_eq!(url_encode_pairs(&pairs), "a+b=c%26d%3D%C3%A9&x=");
    }
}
