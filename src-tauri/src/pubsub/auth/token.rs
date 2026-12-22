//! Access-token exchange, IAM impersonation, tokeninfo lookup and in-memory token caching.

use std::{
    collections::HashMap,
    path::Path,
    sync::{Mutex, OnceLock},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use serde_json::{json, Value};

use crate::pubsub::client::{google_error, Clients};

use super::{
    creds::{file_of, jwt, load, text, Creds},
    AuthError, AuthReq, IAM_CREDENTIALS, MARGIN, SCOPE,
};

#[derive(Clone)]
struct Cached {
    token: String,
    until: Instant,
}

fn cache() -> &'static Mutex<HashMap<String, Cached>> {
    static C: OnceLock<Mutex<HashMap<String, Cached>>> = OnceLock::new();
    C.get_or_init(Default::default)
}

/// One cache slot per file (and its last change) and impersonation target.
fn cache_key(auth: &AuthReq, path: &Path) -> String {
    let mtime = std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis());
    format!(
        "{}|{}|{:?}|{}",
        auth.kind,
        path.display(),
        mtime,
        auth.impersonate.trim()
    )
}

/// The token to send, or None for the emulator.
pub async fn access_token(clients: &Clients, auth: &AuthReq) -> Result<Option<String>, AuthError> {
    match auth.kind.as_str() {
        "emulator" => return Ok(None),
        "token" => {
            let t = auth.token.trim();
            let t = t.strip_prefix("Bearer ").unwrap_or(t).trim();
            if t.is_empty() {
                return Err("Paste an access token".to_string().into());
            }
            return Ok(Some(t.to_string()));
        }
        "key" | "adc" => {}
        other => return Err(format!("Unknown sign-in kind \"{other}\"").into()),
    }
    let path = file_of(auth)?.ok_or("No credentials file".to_string())?;
    let key = tokio::task::spawn_blocking({
        let auth = auth.clone();
        let path = path.clone();
        move || cache_key(&auth, &path)
    })
    .await
    .map_err(|e| AuthError::from(e.to_string()))?;
    if let Some(c) = cache().lock().ok().and_then(|m| m.get(&key).cloned()) {
        if c.until > Instant::now() + MARGIN {
            return Ok(Some(c.token));
        }
    }
    let creds = tokio::task::spawn_blocking(move || load(&path))
        .await
        .map_err(|e| AuthError::from(e.to_string()))??;
    let (mut token, mut life) = fetch(clients, &creds).await.map_err(|m| AuthError {
        hint: refused_hint(&creds, &m),
        message: m,
    })?;
    let imp = auth.impersonate.trim();
    if !imp.is_empty() {
        (token, life) = impersonate(clients, &token, imp, &[])
            .await
            .map_err(|m| AuthError {
                hint: m
                    .contains("PERMISSION_DENIED")
                    .then(|| format!("Your account needs Service Account Token Creator on {imp}.")),
                message: m,
            })?;
    }
    if let Ok(mut m) = cache().lock() {
        let now = Instant::now();
        m.retain(|_, c| c.until > now);
        m.insert(
            key,
            Cached {
                token: token.clone(),
                until: now + life,
            },
        );
    }
    Ok(Some(token))
}

fn refused_hint(creds: &Creds, msg: &str) -> Option<String> {
    if msg.contains("invalid_grant") {
        return Some(match creds {
            Creds::ServiceAccount(_) => "Google refused the key. It was most likely deleted or disabled in IAM. Make a new key, or sign in with Application Default and act as the service account.".into(),
            _ => "The gcloud login has expired or was revoked. Run `gcloud auth application-default login` again.".into(),
        });
    }
    if msg.contains("invalid_client") {
        return Some("The credentials file's client is not valid. Run `gcloud auth application-default login` again.".into());
    }
    None
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn form(pairs: &[(&str, &str)]) -> String {
    let mut s = url::form_urlencoded::Serializer::new(String::new());
    for (k, v) in pairs {
        s.append_pair(k, v);
    }
    s.finish()
}

/// A token and how long it lives. Boxed because impersonation fetches its source the same way.
type Fetch<'a> = std::pin::Pin<
    Box<dyn std::future::Future<Output = Result<(String, Duration), String>> + Send + 'a>,
>;

/// A token from the credentials themselves, and how long it lives.
fn fetch<'a>(clients: &'a Clients, creds: &'a Creds) -> Fetch<'a> {
    Box::pin(async move {
        match creds {
            Creds::ServiceAccount(k) => {
                let assertion = jwt(k, SCOPE, now_secs())?;
                let body = form(&[
                    ("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer"),
                    ("assertion", &assertion),
                ]);
                token_post(clients, &k.token_uri, body).await
            }
            Creds::User {
                client_id,
                client_secret,
                refresh_token,
                token_uri,
                ..
            } => {
                let body = form(&[
                    ("grant_type", "refresh_token"),
                    ("client_id", client_id),
                    ("client_secret", client_secret),
                    ("refresh_token", refresh_token),
                ]);
                token_post(clients, token_uri, body).await
            }
            Creds::Impersonated {
                source,
                target,
                delegates,
            } => {
                let (t, _) = fetch(clients, source).await?;
                impersonate(clients, &t, target, delegates).await
            }
        }
    })
}

/// POSTs a token request; `{access_token, expires_in}` back, or `{error, error_description}`.
async fn token_post(
    clients: &Clients,
    uri: &str,
    body: String,
) -> Result<(String, Duration), String> {
    let res = clients
        .get(uri)?
        .post(uri)
        .header(
            reqwest::header::CONTENT_TYPE,
            "application/x-www-form-urlencoded",
        )
        .body(body)
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .map_err(|e| {
            format!(
                "Couldn't reach {}: {}",
                host_of(uri),
                crate::http::root_cause(&e)
            )
        })?;
    let status = res.status().as_u16();
    let bytes = res.bytes().await.map_err(|e| e.to_string())?;
    if status >= 400 {
        return Err(google_error(status, &bytes));
    }
    let v: Value =
        serde_json::from_slice(&bytes).map_err(|e| format!("The token answer is not JSON: {e}"))?;
    let token = text(&v, "access_token").ok_or("The token answer has no access_token")?;
    let life = v.get("expires_in").and_then(Value::as_u64).unwrap_or(3600);
    Ok((token, Duration::from_secs(life)))
}

/// Trades `source` for a token of `target` (IAM Credentials generateAccessToken).
async fn impersonate(
    clients: &Clients,
    source: &str,
    target: &str,
    delegates: &[String],
) -> Result<(String, Duration), String> {
    let url = format!("{IAM_CREDENTIALS}/{target}:generateAccessToken");
    let mut body = json!({ "scope": [SCOPE], "lifetime": "3600s" });
    if !delegates.is_empty() {
        let d: Vec<String> = delegates
            .iter()
            .map(|d| {
                if d.starts_with("projects/") {
                    d.clone()
                } else {
                    format!("projects/-/serviceAccounts/{d}")
                }
            })
            .collect();
        body["delegates"] = json!(d);
    }
    let res = clients
        .get(&url)?
        .post(&url)
        .bearer_auth(source)
        .header(reqwest::header::CONTENT_TYPE, "application/json")
        .body(body.to_string())
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .map_err(|e| {
            format!(
                "Couldn't reach iamcredentials.googleapis.com: {}",
                crate::http::root_cause(&e)
            )
        })?;
    let status = res.status().as_u16();
    let bytes = res.bytes().await.map_err(|e| e.to_string())?;
    if status >= 400 {
        return Err(google_error(status, &bytes));
    }
    let v: Value = serde_json::from_slice(&bytes)
        .map_err(|e| format!("The impersonation answer is not JSON: {e}"))?;
    let token = text(&v, "accessToken").ok_or("The impersonation answer has no accessToken")?;
    Ok((token, Duration::from_secs(3600)))
}

/// The email behind a token, if Google says (needs the email scope; gcloud logins have it).
pub async fn token_email(clients: &Clients, token: &str) -> Option<String> {
    let url = format!("https://oauth2.googleapis.com/tokeninfo?access_token={token}");
    let res = clients
        .get(&url)
        .ok()?
        .get(&url)
        .timeout(Duration::from_secs(5))
        .send()
        .await
        .ok()?;
    if !res.status().is_success() {
        return None;
    }
    let v: Value = serde_json::from_slice(&res.bytes().await.ok()?).ok()?;
    text(&v, "email")
}

fn host_of(uri: &str) -> String {
    url::Url::parse(uri)
        .ok()
        .and_then(|u| u.host_str().map(String::from))
        .unwrap_or_else(|| uri.to_string())
}
