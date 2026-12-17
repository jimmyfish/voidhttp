//! OAuth 2.0 grants (RFC 6749, PKCE RFC 7636): authorization code (with or without PKCE), implicit,
//! client credentials, password, and refresh. The browser grants come back to a loopback listener on
//! the callback URL that only runs while the user signs in.

mod browser;
mod token;

use std::{collections::HashMap, sync::Mutex, time::Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;
use tokio_util::sync::CancellationToken;

use crate::http::HttpState;

use browser::browser_grant;
use token::{push_opt, token_request};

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

fn parse_url(raw: &str, what: &str) -> Result<url::Url, String> {
    let t = raw.trim();
    if t.is_empty() {
        return Err(format!("Enter the {what}"));
    }
    url::Url::parse(t).map_err(|e| format!("The {what} is not a valid URL: {e}"))
}

#[cfg(test)]
mod tests;
