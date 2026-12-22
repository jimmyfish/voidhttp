//! Shared OAuth 2.0 wire types and URL validation, factored out so `oauth.rs`, `browser.rs`,
//! and `token.rs` have no circular imports.

use std::time::Instant;

use serde::{Deserialize, Serialize};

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
    pub(super) fn fail(
        error: impl Into<String>,
        description: Option<String>,
        started: Instant,
    ) -> Self {
        Self::Failed(Failed {
            error: error.into(),
            description,
            elapsed_ms: started.elapsed().as_millis() as u64,
            ..Default::default()
        })
    }
}

pub(super) fn parse_url(raw: &str, what: &str) -> Result<url::Url, String> {
    let t = raw.trim();
    if t.is_empty() {
        return Err(format!("Enter the {what}"));
    }
    url::Url::parse(t).map_err(|e| format!("The {what} is not a valid URL: {e}"))
}
