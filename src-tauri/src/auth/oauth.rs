//! OAuth 2.0 grants (RFC 6749, PKCE RFC 7636): authorization code (with or without PKCE), implicit,
//! client credentials, password, and refresh. The browser grants come back to a loopback listener on
//! the callback URL that only runs while the user signs in.

use std::{
    collections::HashMap,
    sync::Mutex,
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpListener,
};
use tokio_util::sync::CancellationToken;

use crate::{
    cookies::CookieScope,
    http::{ClientOpts, HttpState},
    util::b64url,
};

/// How long the callback listener waits for the browser.
const SIGN_IN_WAIT: Duration = Duration::from_secs(5 * 60);
const TOKEN_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct OAuthArgs {
    /// client-made id, for Cancel and Open again
    pub id: String,
    pub grant: Grant,
    pub auth_url: String,
    pub token_url: String,
    pub client_id: String,
    pub client_secret: String,
    pub scope: String,
    pub callback_url: String,
    pub pkce: bool,
    pub username: String,
    pub password: String,
    pub client_auth: ClientAuth,
    pub audience: String,
    pub resource: String,
    pub refresh_token: String,
    pub insecure: bool,
}

#[derive(Debug, Deserialize, Default, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Grant {
    #[default]
    AuthorizationCode,
    Implicit,
    ClientCredentials,
    Password,
    RefreshToken,
}

/// How the client authenticates at the token URL.
#[derive(Debug, Deserialize, Default, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ClientAuth {
    /// client_id and client_secret in the form
    Body,
    /// HTTP Basic; anything but "body" is this
    #[default]
    #[serde(other)]
    Header,
}

#[derive(Debug, Serialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TokenOut {
    pub access_token: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub token_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub refresh_token: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expires_in: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scope: Option<String>,
}

#[derive(Debug, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Failed {
    /// the OAuth error code (`invalid_client`), or a short plain reason
    pub error: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<u16>,
    /// the token URL's answer, cut to 4 KB
    #[serde(skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
    pub elapsed_ms: u64,
}

/// How a grant ended: `{"outcome": "token", "accessToken": …}`, `{"outcome": "failed", "error": …}`
/// or `{"outcome": "cancelled"}`. A grant that could not start at all (a bad URL) is an `Err`.
#[derive(Debug, Serialize)]
#[serde(tag = "outcome", rename_all = "camelCase")]
pub enum OAuthOut {
    Token(TokenOut),
    Failed(Failed),
    Cancelled,
}

impl OAuthOut {
    fn fail(error: impl Into<String>, description: Option<String>, started: Instant) -> Self {
        Self::Failed(Failed {
            error: error.into(),
            description,
            elapsed_ms: started.elapsed().as_millis() as u64,
            ..Default::default()
        })
    }
}

/// Grants in flight: their cancel token and, for browser grants, the sign-in page.
#[derive(Default)]
pub struct OAuthState {
    pending: Mutex<HashMap<String, (CancellationToken, Option<String>)>>,
}

struct PendingGuard<'a> {
    state: &'a OAuthState,
    id: String,
}

impl Drop for PendingGuard<'_> {
    fn drop(&mut self) {
        if let Ok(mut m) = self.state.pending.lock() {
            m.remove(&self.id);
        }
    }
}

#[tauri::command]
pub async fn oauth2_token(
    app: AppHandle,
    http: State<'_, HttpState>,
    oauth: State<'_, OAuthState>,
    args: OAuthArgs,
) -> Result<OAuthOut, String> {
    let cancel = CancellationToken::new();
    oauth
        .pending
        .lock()
        .map_err(|e| e.to_string())?
        .insert(args.id.clone(), (cancel.clone(), None));
    let _guard = PendingGuard {
        state: &oauth,
        id: args.id.clone(),
    };
    tokio::select! {
        out = run(&app, &http, &oauth, &args) => out,
        _ = cancel.cancelled() => Ok(OAuthOut::Cancelled),
    }
}

#[tauri::command]
pub fn oauth2_cancel(oauth: State<'_, OAuthState>, id: String) -> Result<(), String> {
    if let Some((c, _)) = oauth.pending.lock().map_err(|e| e.to_string())?.get(&id) {
        c.cancel();
    }
    Ok(())
}

/// Opens the sign-in page of a browser grant in flight again (the tab was closed).
#[tauri::command]
pub fn oauth2_reopen(
    app: AppHandle,
    oauth: State<'_, OAuthState>,
    id: String,
) -> Result<(), String> {
    let url = oauth
        .pending
        .lock()
        .map_err(|e| e.to_string())?
        .get(&id)
        .and_then(|(_, u)| u.clone());
    match url {
        Some(u) => app
            .opener()
            .open_url(u, None::<&str>)
            .map_err(|e| e.to_string()),
        None => Err("No sign-in is waiting".into()),
    }
}

async fn run(
    app: &AppHandle,
    http: &HttpState,
    oauth: &OAuthState,
    a: &OAuthArgs,
) -> Result<OAuthOut, String> {
    let started = Instant::now();
    match a.grant {
        Grant::ClientCredentials => {
            let mut form = vec![("grant_type", "client_credentials".to_string())];
            push_opt(&mut form, "scope", &a.scope);
            push_opt(&mut form, "audience", &a.audience);
            push_opt(&mut form, "resource", &a.resource);
            token_request(http, a, form, started).await
        }
        Grant::Password => {
            let mut form = vec![
                ("grant_type", "password".to_string()),
                ("username", a.username.clone()),
                ("password", a.password.clone()),
            ];
            push_opt(&mut form, "scope", &a.scope);
            push_opt(&mut form, "audience", &a.audience);
            push_opt(&mut form, "resource", &a.resource);
            token_request(http, a, form, started).await
        }
        Grant::RefreshToken => {
            if a.refresh_token.is_empty() {
                return Ok(OAuthOut::fail(
                    "no_refresh_token",
                    Some("There is no refresh token to use".into()),
                    started,
                ));
            }
            let mut form = vec![
                ("grant_type", "refresh_token".to_string()),
                ("refresh_token", a.refresh_token.clone()),
            ];
            push_opt(&mut form, "scope", &a.scope);
            token_request(http, a, form, started).await
        }
        Grant::AuthorizationCode | Grant::Implicit => {
            browser_grant(app, http, oauth, a, started).await
        }
    }
}

fn push_opt(form: &mut Vec<(&'static str, String)>, k: &'static str, v: &str) {
    if !v.trim().is_empty() {
        form.push((k, v.trim().to_string()));
    }
}

fn form_encode(pairs: &[(&str, String)]) -> String {
    url::form_urlencoded::Serializer::new(String::new())
        .extend_pairs(pairs.iter().map(|(k, v)| (*k, v.as_str())))
        .finish()
}

/// Posts a token request; the client authenticates in a Basic header or in the body.
async fn token_request(
    http: &HttpState,
    a: &OAuthArgs,
    mut form: Vec<(&'static str, String)>,
    started: Instant,
) -> Result<OAuthOut, String> {
    let url = parse_url(&a.token_url, "Token URL")?;
    let client = http.client(
        ClientOpts {
            follow_redirects: true,
            insecure: a.insecure,
            http1: false,
        },
        &url,
        &CookieScope::default(),
    )?;
    let mut req = client
        .post(url)
        .header("Accept", "application/json")
        .header("Content-Type", "application/x-www-form-urlencoded")
        .timeout(TOKEN_TIMEOUT);
    let in_header = a.client_auth == ClientAuth::Header && !a.client_secret.is_empty();
    if in_header {
        let enc = |s: &str| url::form_urlencoded::byte_serialize(s.as_bytes()).collect::<String>();
        let basic = base64::Engine::encode(
            &base64::engine::general_purpose::STANDARD,
            format!("{}:{}", enc(&a.client_id), enc(&a.client_secret)),
        );
        req = req.header("Authorization", format!("Basic {basic}"));
    } else {
        push_opt(&mut form, "client_id", &a.client_id);
        push_opt(&mut form, "client_secret", &a.client_secret);
    }
    let resp = match req.body(form_encode(&form)).send().await {
        Ok(r) => r,
        Err(e) => {
            return Ok(OAuthOut::fail(
                "request_failed",
                Some(format!(
                    "The token URL could not be reached: {}",
                    crate::http::root_cause(&e)
                )),
                started,
            ))
        }
    };
    let status = resp.status();
    let text = match resp.text().await {
        Ok(t) => t,
        Err(e) => {
            return Ok(OAuthOut::fail(
                "request_failed",
                Some(format!(
                    "The token URL's answer could not be read: {}",
                    crate::http::root_cause(&e)
                )),
                started,
            ))
        }
    };
    Ok(read_token_response(status.as_u16(), &text, started))
}

fn read_token_response(status: u16, text: &str, started: Instant) -> OAuthOut {
    let elapsed_ms = started.elapsed().as_millis() as u64;
    // JSON, or form-encoded from servers that ignore Accept (GitHub's old endpoint)
    let v: Value = serde_json::from_str(text).unwrap_or_else(|_| {
        Value::Object(
            url::form_urlencoded::parse(text.as_bytes())
                .map(|(k, v)| (k.into_owned(), Value::String(v.into_owned())))
                .collect(),
        )
    });
    let s = |k: &str| {
        v.get(k).and_then(|x| {
            x.as_str()
                .map(str::to_string)
                .or_else(|| x.as_u64().map(|n| n.to_string()))
        })
    };
    let body = Some(text.chars().take(4096).collect::<String>());
    if (200..300).contains(&status) {
        if let Some(access_token) = s("access_token").filter(|t| !t.is_empty()) {
            return OAuthOut::Token(TokenOut {
                access_token,
                token_type: s("token_type"),
                refresh_token: s("refresh_token").filter(|t| !t.is_empty()),
                expires_in: s("expires_in").and_then(|e| e.parse().ok()),
                scope: s("scope"),
            });
        }
    }
    let error = s("error").unwrap_or_else(|| {
        if (200..300).contains(&status) {
            "no_access_token".into()
        } else {
            format!("HTTP {status}")
        }
    });
    let description = s("error_description").or_else(|| {
        ((200..300).contains(&status) && s("error").is_none())
            .then(|| "The answer has no access_token".into())
    });
    OAuthOut::Failed(Failed {
        error,
        description,
        status: Some(status),
        body,
        elapsed_ms,
    })
}

fn parse_url(raw: &str, what: &str) -> Result<url::Url, String> {
    let t = raw.trim();
    if t.is_empty() {
        return Err(format!("Enter the {what}"));
    }
    url::Url::parse(t).map_err(|e| format!("The {what} is not a valid URL: {e}"))
}

/// The PKCE verifier and its S256 challenge.
fn pkce_pair() -> (String, String) {
    let verifier = b64url(&super::random(32));
    let challenge =
        b64url(ring::digest::digest(&ring::digest::SHA256, verifier.as_bytes()).as_ref());
    (verifier, challenge)
}

/// The loopback address to listen on for a callback URL: http, 127.0.0.1 / localhost / [::1], a port.
fn callback_bind(cb: &url::Url) -> Result<(String, u16), String> {
    if cb.scheme() != "http" {
        return Err(
            "The callback URL must be http://127.0.0.1:<port>/… so voidHTTP can catch it".into(),
        );
    }
    let host = match cb.host_str().unwrap_or_default() {
        "127.0.0.1" | "localhost" => "127.0.0.1",
        "[::1]" | "::1" => "::1",
        _ => {
            return Err(
                "The callback URL must point at this computer (127.0.0.1 or localhost)".into(),
            )
        }
    };
    let port = cb
        .port()
        .ok_or("Give the callback URL a port, like http://127.0.0.1:53682/callback")?;
    Ok((host.to_string(), port))
}

fn authorize_url(a: &OAuthArgs, state: &str, challenge: Option<&str>) -> Result<String, String> {
    let mut u = parse_url(&a.auth_url, "Auth URL")?;
    {
        let mut q = u.query_pairs_mut();
        q.append_pair(
            "response_type",
            if a.grant == Grant::Implicit {
                "token"
            } else {
                "code"
            },
        );
        q.append_pair("client_id", &a.client_id);
        q.append_pair("redirect_uri", a.callback_url.trim());
        if !a.scope.trim().is_empty() {
            q.append_pair("scope", a.scope.trim());
        }
        q.append_pair("state", state);
        if let Some(c) = challenge {
            q.append_pair("code_challenge", c);
            q.append_pair("code_challenge_method", "S256");
        }
        if !a.audience.trim().is_empty() {
            q.append_pair("audience", a.audience.trim());
        }
        if !a.resource.trim().is_empty() {
            q.append_pair("resource", a.resource.trim());
        }
    }
    Ok(u.into())
}

async fn browser_grant(
    app: &AppHandle,
    http: &HttpState,
    oauth: &OAuthState,
    a: &OAuthArgs,
    started: Instant,
) -> Result<OAuthOut, String> {
    let cb = parse_url(&a.callback_url, "Callback URL")?;
    let (host, port) = callback_bind(&cb)?;
    let state = super::hex(&super::random(16));
    let pkce = (a.grant == Grant::AuthorizationCode && a.pkce).then(pkce_pair);
    let page = authorize_url(a, &state, pkce.as_ref().map(|(_, c)| c.as_str()))?;
    let listener = TcpListener::bind((host.as_str(), port)).await.map_err(|e| {
        if e.kind() == std::io::ErrorKind::AddrInUse {
            format!("Port {port} is in use by another program. Pick another port in the Callback URL (and register it with the provider)")
        } else {
            format!("Cannot listen on the callback URL: {e}")
        }
    })?;
    if let Ok(mut m) = oauth.pending.lock() {
        if let Some(p) = m.get_mut(&a.id) {
            p.1 = Some(page.clone());
        }
    }
    app.opener()
        .open_url(page, None::<&str>)
        .map_err(|e| format!("Cannot open the browser: {e}"))?;

    let deadline = tokio::time::Instant::now() + SIGN_IN_WAIT;
    let params = loop {
        let (mut sock, _) = tokio::select! {
            r = listener.accept() => r.map_err(|e| e.to_string())?,
            _ = tokio::time::sleep_until(deadline) => return Ok(OAuthOut::fail("timed_out", Some("Nobody signed in within 5 minutes".into()), started)),
        };
        let Some((path, query)) = read_request_line(&mut sock).await else {
            continue;
        };
        if path != cb.path() {
            respond(
                &mut sock,
                404,
                "Not found",
                "This is voidHTTP's sign-in listener.",
            )
            .await;
            continue;
        }
        let params: HashMap<String, String> = url::form_urlencoded::parse(query.as_bytes())
            .into_owned()
            .collect();
        // the implicit grant puts the answer in the URL fragment, which never reaches a server:
        // a small page sends it back as a query
        if a.grant == Grant::Implicit
            && !params.contains_key("access_token")
            && !params.contains_key("error")
        {
            respond_html(&mut sock, 200, FRAGMENT_PAGE).await;
            continue;
        }
        if let Some(err) = params.get("error") {
            respond(
                &mut sock,
                200,
                "Sign-in failed",
                "voidHTTP got an error from the provider. You can close this tab.",
            )
            .await;
            return Ok(OAuthOut::fail(
                err.clone(),
                params.get("error_description").cloned(),
                started,
            ));
        }
        if params.get("state").map(String::as_str) != Some(state.as_str()) {
            respond(
                &mut sock,
                400,
                "Sign-in refused",
                "The answer did not match the sign-in voidHTTP started. Try again from voidHTTP.",
            )
            .await;
            return Ok(OAuthOut::fail(
                "state_mismatch",
                Some("The callback's state did not match: start the sign-in again".into()),
                started,
            ));
        }
        respond(
            &mut sock,
            200,
            "Signed in",
            "You can close this tab and go back to voidHTTP.",
        )
        .await;
        break params;
    };
    drop(listener);

    if a.grant == Grant::Implicit {
        let token = params.get("access_token").cloned().unwrap_or_default();
        return Ok(OAuthOut::Token(TokenOut {
            access_token: token,
            token_type: params.get("token_type").cloned(),
            refresh_token: None,
            expires_in: params.get("expires_in").and_then(|e| e.parse().ok()),
            scope: params.get("scope").cloned(),
        }));
    }
    let Some(code) = params.get("code").cloned() else {
        return Ok(OAuthOut::fail(
            "no_code",
            Some("The provider sent no authorization code".into()),
            started,
        ));
    };
    let mut form = vec![
        ("grant_type", "authorization_code".to_string()),
        ("code", code),
        ("redirect_uri", a.callback_url.trim().to_string()),
    ];
    if let Some((verifier, _)) = pkce {
        form.push(("code_verifier", verifier));
    }
    // a public client (no secret) names itself in the body
    if a.client_secret.is_empty() {
        push_opt(&mut form, "client_id", &a.client_id);
    }
    token_request(http, a, form, started).await
}

/// "GET /callback?code=x HTTP/1.1" -> ("/callback", "code=x"); reads the head only, up to 16 KB.
async fn read_request_line(sock: &mut tokio::net::TcpStream) -> Option<(String, String)> {
    let mut buf = Vec::with_capacity(1024);
    let mut chunk = [0u8; 2048];
    loop {
        let n = tokio::time::timeout(Duration::from_secs(10), sock.read(&mut chunk))
            .await
            .ok()?
            .ok()?;
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&chunk[..n]);
        if buf.windows(4).any(|w| w == b"\r\n\r\n") || buf.len() > 16 * 1024 {
            break;
        }
    }
    let head = String::from_utf8_lossy(&buf);
    let target = head.lines().next()?.split_whitespace().nth(1)?.to_string();
    let (path, query) = target.split_once('?').unwrap_or((&target, ""));
    Some((path.to_string(), query.to_string()))
}

async fn respond(sock: &mut tokio::net::TcpStream, status: u16, title: &str, text: &str) {
    let html = format!(
        "<!doctype html><meta charset=utf-8><title>{title}</title><body style=\"font:15px -apple-system,system-ui,sans-serif;display:grid;place-items:center;height:90vh;margin:0;color:#1f2937\"><div style=\"text-align:center\"><h1 style=\"font-size:20px;margin:0 0 8px\">{title}</h1><p style=\"margin:0;color:#6b7280\">{text}</p></div>"
    );
    respond_html(sock, status, &html).await;
}

async fn respond_html(sock: &mut tokio::net::TcpStream, status: u16, html: &str) {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        _ => "Not Found",
    };
    let head = format!("HTTP/1.1 {status} {reason}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", html.len());
    let _ = sock.write_all(head.as_bytes()).await;
    let _ = sock.write_all(html.as_bytes()).await;
    let _ = sock.shutdown().await;
}

const FRAGMENT_PAGE: &str = "<!doctype html><meta charset=utf-8><title>Signing in</title><script>var h=location.hash.slice(1);location.replace(location.pathname+'?'+(h||'error=no_token&error_description=The+provider+sent+no+token'));</script>";

#[cfg(test)]
mod tests {
    use super::*;

    impl OAuthOut {
        fn token(self) -> Option<TokenOut> {
            match self {
                Self::Token(t) => Some(t),
                _ => None,
            }
        }
        fn failed(self) -> Option<Failed> {
            match self {
                Self::Failed(f) => Some(f),
                _ => None,
            }
        }
    }

    #[test]
    fn token_response_json_and_form() {
        let t = Instant::now();
        let ok = read_token_response(
            200,
            r#"{"access_token":"a1","token_type":"Bearer","expires_in":"3600","refresh_token":"r1","scope":"x y"}"#,
            t,
        );
        assert_eq!(
            ok.token(),
            Some(TokenOut {
                access_token: "a1".into(),
                token_type: Some("Bearer".into()),
                refresh_token: Some("r1".into()),
                expires_in: Some(3600),
                scope: Some("x y".into())
            })
        );
        let form = read_token_response(200, "access_token=gho_1&scope=repo&token_type=bearer", t);
        assert_eq!(form.token().unwrap().access_token, "gho_1");
        let bad = read_token_response(
            401,
            r#"{"error":"invalid_client","error_description":"Client authentication failed"}"#,
            t,
        );
        let f = bad.failed().unwrap();
        assert_eq!((f.error.as_str(), f.status), ("invalid_client", Some(401)));
        assert_eq!(
            f.description.as_deref(),
            Some("Client authentication failed")
        );
        let html = read_token_response(500, "<html>oops</html>", t)
            .failed()
            .unwrap();
        assert_eq!(html.error, "HTTP 500");
        let empty = read_token_response(200, "{}", t).failed().unwrap();
        assert_eq!(empty.error, "no_access_token");
    }

    #[test]
    fn outcome_is_tagged_on_the_wire() {
        let t = Instant::now();
        let ok =
            serde_json::to_value(read_token_response(200, r#"{"access_token":"a1"}"#, t)).unwrap();
        assert_eq!(
            ok,
            serde_json::json!({ "outcome": "token", "accessToken": "a1" })
        );
        let bad = serde_json::to_value(OAuthOut::fail("timed_out", None, t)).unwrap();
        assert_eq!(
            (bad["outcome"].as_str(), bad["error"].as_str()),
            (Some("failed"), Some("timed_out"))
        );
        assert_eq!(
            serde_json::to_value(OAuthOut::Cancelled).unwrap(),
            serde_json::json!({ "outcome": "cancelled" })
        );
    }

    #[test]
    fn grant_and_client_auth_read_their_wire_names() {
        let args: OAuthArgs =
            serde_json::from_str(r#"{"grant":"refresh_token","clientAuth":"body"}"#).unwrap();
        assert_eq!(
            (args.grant, args.client_auth),
            (Grant::RefreshToken, ClientAuth::Body)
        );
        let args: OAuthArgs =
            serde_json::from_str(r#"{"grant":"client_credentials","clientAuth":"header"}"#)
                .unwrap();
        assert_eq!(
            (args.grant, args.client_auth),
            (Grant::ClientCredentials, ClientAuth::Header)
        );
        // an empty or unknown client auth is the header, as before
        let args: OAuthArgs =
            serde_json::from_str(r#"{"grant":"implicit","clientAuth":""}"#).unwrap();
        assert_eq!(
            (args.grant, args.client_auth),
            (Grant::Implicit, ClientAuth::Header)
        );
    }

    /// client credentials against a local token URL: Basic client auth, form body, JSON answer
    #[tokio::test]
    async fn client_credentials_round_trip() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(async move {
            let (mut sock, _) = listener.accept().await.unwrap();
            let mut buf = vec![0u8; 8192];
            let mut got = String::new();
            while !got.contains("grant_type=") {
                let n = sock.read(&mut buf).await.unwrap();
                got.push_str(&String::from_utf8_lossy(&buf[..n]));
            }
            // "c1:s 1" form-encoded, then base64
            let ok = got.contains("authorization: Basic YzE6cysx")
                && got.contains("grant_type=client_credentials&scope=a+b");
            let body = if ok {
                r#"{"access_token":"tok","expires_in":60}"#
            } else {
                r#"{"error":"invalid_client"}"#
            };
            let status = if ok { "200 OK" } else { "401 Unauthorized" };
            let resp = format!("HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}", body.len());
            sock.write_all(resp.as_bytes()).await.unwrap();
        });
        let a = OAuthArgs {
            grant: Grant::ClientCredentials,
            token_url: format!("http://{addr}/token"),
            client_id: "c1".into(),
            client_secret: "s 1".into(),
            scope: "a b".into(),
            ..Default::default()
        };
        let form = vec![
            ("grant_type", "client_credentials".to_string()),
            ("scope", "a b".to_string()),
        ];
        let out = token_request(&HttpState::default(), &a, form, Instant::now())
            .await
            .unwrap();
        assert_eq!(
            out.token().map(|t| (t.access_token, t.expires_in)),
            Some(("tok".to_string(), Some(60)))
        );
    }

    #[test]
    fn pkce_challenge_is_s256_of_verifier() {
        let (v, c) = pkce_pair();
        assert_eq!(v.len(), 43);
        assert_eq!(
            c,
            b64url(ring::digest::digest(&ring::digest::SHA256, v.as_bytes()).as_ref())
        );
    }

    #[test]
    fn callback_must_be_loopback_with_port() {
        let u = |s: &str| url::Url::parse(s).unwrap();
        assert_eq!(
            callback_bind(&u("http://127.0.0.1:53682/callback")).unwrap(),
            ("127.0.0.1".into(), 53682)
        );
        assert_eq!(
            callback_bind(&u("http://localhost:8080/cb")).unwrap(),
            ("127.0.0.1".into(), 8080)
        );
        assert!(callback_bind(&u("https://127.0.0.1:1/cb")).is_err());
        assert!(callback_bind(&u("http://example.com:1/cb")).is_err());
        assert!(callback_bind(&u("http://127.0.0.1/cb")).is_err());
    }

    #[test]
    fn authorize_url_carries_pkce_and_extras() {
        let a = OAuthArgs {
            grant: Grant::AuthorizationCode,
            auth_url: "https://sso.test/authorize?prompt=login".into(),
            client_id: "c1".into(),
            callback_url: "http://127.0.0.1:53682/callback".into(),
            scope: "a b".into(),
            audience: "api".into(),
            ..Default::default()
        };
        let u = authorize_url(&a, "st", Some("ch")).unwrap();
        assert!(u.starts_with("https://sso.test/authorize?prompt=login&response_type=code&client_id=c1&redirect_uri=http%3A%2F%2F127.0.0.1%3A53682%2Fcallback&scope=a+b&state=st&code_challenge=ch&code_challenge_method=S256&audience=api"), "{u}");
    }
}
