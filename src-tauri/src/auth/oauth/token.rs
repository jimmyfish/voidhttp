//! The token URL: posting a grant's form with client auth, and reading the answer.

use std::time::{Duration, Instant};

use serde_json::Value;

use super::types::{parse_url, ClientAuth, Failed, OAuthArgs, OAuthOut, TokenOut};
use crate::{
    cookies::CookieScope,
    http::{ClientOpts, HttpState},
};

const TOKEN_TIMEOUT: Duration = Duration::from_secs(30);

pub(super) fn push_opt(form: &mut Vec<(&'static str, String)>, k: &'static str, v: &str) {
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
pub(super) async fn token_request(
    http: &HttpState,
    a: &OAuthArgs,
    mut form: Vec<(&'static str, String)>,
    started: Instant,
) -> Result<OAuthOut, String> {
    let url = parse_url(&a.token_url, "Token URL")?;
    let client = http
        .client(
            ClientOpts {
                follow_redirects: true,
                insecure: a.insecure,
                http1: false,
            },
            &url,
            &CookieScope::default(),
        )
        .await?;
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
                    crate::common::root_cause(&e)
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
                    crate::common::root_cause(&e)
                )),
                started,
            ))
        }
    };
    Ok(read_token_response(status.as_u16(), &text, started))
}

pub(super) fn read_token_response(status: u16, text: &str, started: Instant) -> OAuthOut {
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
