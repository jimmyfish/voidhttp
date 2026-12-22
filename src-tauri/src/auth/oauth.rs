//! OAuth 2.0 grants (RFC 6749, PKCE RFC 7636): authorization code (with or without PKCE), implicit,
//! client credentials, password, and refresh. The browser grants come back to a loopback listener on
//! the callback URL that only runs while the user signs in.

mod browser;
mod token;
mod types;

use std::time::Instant;

use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;
use tokio_util::sync::CancellationToken;

use crate::http::HttpState;
use crate::session::Registry;

use browser::browser_grant;
use token::{push_opt, token_request};
pub use types::{Grant, OAuthArgs, OAuthOut};
#[cfg(test)]
pub(crate) use types::{ClientAuth, Failed, TokenOut};

/// Grants in flight: their cancel token and, for browser grants, the sign-in page.
#[derive(Default)]
pub struct OAuthState {
    pending: Registry<(CancellationToken, Option<String>)>,
}

#[tauri::command]
pub async fn oauth2_token(
    app: AppHandle,
    http: State<'_, HttpState>,
    oauth: State<'_, OAuthState>,
    args: OAuthArgs,
) -> Result<OAuthOut, String> {
    let cancel = CancellationToken::new();
    let (prev, guard) = oauth
        .pending
        .insert(args.id.clone(), (cancel.clone(), None))?;
    if let Some((old_cancel, _)) = prev {
        old_cancel.cancel();
    }
    tokio::select! {
        out = run(&app, &http, &args, |page| {
            guard.update(|(_, url)| *url = Some(page));
        }) => out,
        _ = cancel.cancelled() => Ok(OAuthOut::Cancelled),
    }
}

#[tauri::command]
pub fn oauth2_cancel(oauth: State<'_, OAuthState>, id: String) -> Result<(), String> {
    oauth.pending.with(&id, |(c, _)| c.cancel())?;
    Ok(())
}

/// Opens the sign-in page of a browser grant in flight again (the tab was closed).
#[tauri::command]
pub fn oauth2_reopen(
    app: AppHandle,
    oauth: State<'_, OAuthState>,
    id: String,
) -> Result<(), String> {
    let url = oauth.pending.with(&id, |(_, u)| u.clone())?.flatten();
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
    a: &OAuthArgs,
    on_page: impl FnOnce(String) + Send,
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
            browser_grant(app, http, a, started, on_page).await
        }
    }
}

#[cfg(test)]
mod tests;
