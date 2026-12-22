//! Google credentials for Pub/Sub: a service account key (a JWT signed here with ring, traded for a
//! token), Application Default Credentials (user login, service account or impersonation file),
//! impersonation on top of either through IAM Credentials, a pasted access token, or none for the
//! emulator. Tokens are kept process wide until five minutes before they expire, so a reconnect or
//! a project list doesn't sign in again.

mod creds;
mod token;

use std::time::Duration;

use serde::Deserialize;

pub use creds::{identity, inspect, quota_project, Inspect};
#[cfg(test)]
pub(crate) use creds::{ini_project, jwt, parse_creds, Creds, LocalProject, SaKey};
pub use token::{access_token, token_email};

pub const SCOPE: &str = "https://www.googleapis.com/auth/cloud-platform";
pub(super) const TOKEN_URI: &str = "https://oauth2.googleapis.com/token";
pub(super) const IAM_CREDENTIALS: &str =
    "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts";
/// A token this close to expiry is fetched again.
pub(super) const MARGIN: Duration = Duration::from_secs(300);

/// How the request signs in, as the Auth tab sets it.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthReq {
    /// "key", "adc", "token" or "emulator"
    #[serde(default)]
    pub kind: String,
    /// key: the key file; adc: the credentials file, empty for the default one
    #[serde(default)]
    pub file: String,
    /// a service account to work as, for key and adc
    #[serde(default)]
    pub impersonate: String,
    #[serde(default)]
    pub token: String,
    #[serde(default)]
    pub emulator_host: String,
}

impl AuthReq {
    pub fn emulator(&self) -> bool {
        self.kind == "emulator"
    }
}

/// Sign-in failed: the message, and whether the key itself was refused (for the hint).
#[derive(Debug, Clone)]
pub struct AuthError {
    pub message: String,
    pub hint: Option<String>,
}

impl From<String> for AuthError {
    fn from(message: String) -> Self {
        Self {
            message,
            hint: None,
        }
    }
}
