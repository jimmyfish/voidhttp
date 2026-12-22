//! HTTP engine. The webview never touches the network: every request is
//! executed here with reqwest, so there are no CORS limits and no Node/Electron
//! runtime sitting in between.

mod client;
pub mod cookie_commands;
mod types;

use std::{
    path::Path,
    time::{Duration, Instant},
};

use reqwest::{
    header::{HeaderMap, HeaderName, HeaderValue, AUTHORIZATION, CONTENT_TYPE},
    multipart, Client, Method, StatusCode,
};
use tauri::State;
use tokio_util::sync::CancellationToken;

pub use crate::common::Kv;
pub(crate) use crate::common::{mime_of, root_cause, USER_AGENT};
use crate::common::header_list;
use crate::timing::{self, Hop};

pub use client::HttpState;
pub(crate) use types::ClientOpts;
pub use types::{
    BodyEncoding, FieldKind, HttpRequest, HttpResponse, MultipartField, RequestBody, SendError,
};
#[cfg(test)]
pub(crate) use types::RequestOptions;

#[tauri::command]
pub async fn send_request(
    state: State<'_, HttpState>,
    request: HttpRequest,
) -> Result<HttpResponse, SendError> {
    let token = CancellationToken::new();
    let (prev, _guard) = state
        .inflight
        .insert(request.id.clone(), token.clone())
        .map_err(SendError::new)?;
    if let Some(old) = prev {
        old.cancel();
    }
    send(&state, request, &token).await
}

#[tauri::command]
pub fn cancel_request(state: State<'_, HttpState>, id: String) -> Result<(), String> {
    state.inflight.with(&id, CancellationToken::cancel)?;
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
    let client = state
        .client(opts, &url, &cookies)
        .await
        .map_err(SendError::new)?;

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
    let headers = header_list(resp.headers());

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

#[cfg(test)]
mod tests;
