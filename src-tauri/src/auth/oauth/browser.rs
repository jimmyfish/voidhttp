//! The browser grants (authorization code, implicit): the sign-in page, PKCE, and the loopback
//! listener that catches the callback.

use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpListener,
};

use super::{
    parse_url,
    token::{push_opt, token_request},
    Grant, OAuthArgs, OAuthOut, OAuthState, TokenOut,
};
use crate::{http::HttpState, util::b64url};

/// How long the callback listener waits for the browser.
const SIGN_IN_WAIT: Duration = Duration::from_secs(5 * 60);

/// The PKCE verifier and its S256 challenge.
pub(super) fn pkce_pair() -> (String, String) {
    let verifier = b64url(&crate::auth::random(32));
    let challenge =
        b64url(ring::digest::digest(&ring::digest::SHA256, verifier.as_bytes()).as_ref());
    (verifier, challenge)
}

/// The loopback address to listen on for a callback URL: http, 127.0.0.1 / localhost / [::1], a port.
pub(super) fn callback_bind(cb: &url::Url) -> Result<(String, u16), String> {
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

pub(super) fn authorize_url(
    a: &OAuthArgs,
    state: &str,
    challenge: Option<&str>,
) -> Result<String, String> {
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

pub(super) async fn browser_grant(
    app: &AppHandle,
    http: &HttpState,
    oauth: &OAuthState,
    a: &OAuthArgs,
    started: Instant,
) -> Result<OAuthOut, String> {
    let cb = parse_url(&a.callback_url, "Callback URL")?;
    let (host, port) = callback_bind(&cb)?;
    let state = crate::auth::hex(&crate::auth::random(16));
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
