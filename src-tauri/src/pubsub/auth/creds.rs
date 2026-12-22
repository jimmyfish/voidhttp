//! Local Google credentials files, gcloud config inspection, and service-account JWT signing.

use std::path::PathBuf;

use serde::Serialize;
use serde_json::{json, Value};

use crate::util::{b64url, expand, home};

use super::{AuthReq, TOKEN_URI};

#[derive(Debug, Clone, PartialEq)]
pub struct SaKey {
    pub client_email: String,
    pub private_key: String,
    pub private_key_id: Option<String>,
    pub token_uri: String,
    pub project_id: Option<String>,
}

/// A credentials file, by its `type`.
#[derive(Debug, Clone, PartialEq)]
pub enum Creds {
    ServiceAccount(SaKey),
    User {
        client_id: String,
        client_secret: String,
        refresh_token: String,
        token_uri: String,
        quota_project: Option<String>,
    },
    Impersonated {
        source: Box<Creds>,
        target: String,
        delegates: Vec<String>,
    },
}

pub(super) fn text(v: &Value, k: &str) -> Option<String> {
    v.get(k)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
}

fn need(v: &Value, k: &str) -> Result<String, String> {
    text(v, k).ok_or_else(|| format!("The credentials file has no \"{k}\""))
}

/// Reads a credentials file's JSON. Workload Identity Federation (external_account) is not built yet.
pub fn parse_creds(raw: &str) -> Result<Creds, String> {
    let v: Value =
        serde_json::from_str(raw).map_err(|e| format!("Not a JSON credentials file: {e}"))?;
    parse_value(&v)
}

fn parse_value(v: &Value) -> Result<Creds, String> {
    let Some(kind) = text(v, "type") else {
        return Err("Not a Google credentials file (it has no \"type\")".into());
    };
    match kind.as_str() {
        "service_account" => Ok(Creds::ServiceAccount(SaKey {
            client_email: need(v, "client_email")?,
            private_key: need(v, "private_key")?,
            private_key_id: text(v, "private_key_id"),
            token_uri: text(v, "token_uri").unwrap_or_else(|| TOKEN_URI.into()),
            project_id: text(v, "project_id"),
        })),
        "authorized_user" => Ok(Creds::User {
            client_id: need(v, "client_id")?,
            client_secret: need(v, "client_secret")?,
            refresh_token: need(v, "refresh_token")?,
            token_uri: text(v, "token_uri").unwrap_or_else(|| TOKEN_URI.into()),
            quota_project: text(v, "quota_project_id"),
        }),
        "impersonated_service_account" => {
            let url = need(v, "service_account_impersonation_url")?;
            let target = target_from_url(&url)
                .ok_or_else(|| format!("Can't read the service account from {url}"))?;
            let source = v
                .get("source_credentials")
                .ok_or("The credentials file has no \"source_credentials\"")?;
            let delegates = v
                .get("delegates")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(Value::as_str)
                        .map(String::from)
                        .collect()
                })
                .unwrap_or_default();
            Ok(Creds::Impersonated {
                source: Box::new(parse_value(source)?),
                target,
                delegates,
            })
        }
        "external_account" | "external_account_authorized_user" => {
            Err("Workload Identity Federation is not supported yet".into())
        }
        other => Err(format!("Unknown credentials type \"{other}\"")),
    }
}

/// ".../serviceAccounts/NAME@PROJECT.iam.gserviceaccount.com:generateAccessToken" -> the email
fn target_from_url(url: &str) -> Option<String> {
    let rest = url.split("/serviceAccounts/").nth(1)?;
    let email = rest.split(':').next()?.trim();
    (!email.is_empty()).then(|| email.to_string())
}

// ---------- local files ----------

/// gcloud's own folder: $CLOUDSDK_CONFIG, else %APPDATA%\gcloud on Windows and ~/.config/gcloud elsewhere
fn gcloud_dir() -> Option<PathBuf> {
    if let Some(d) = std::env::var_os("CLOUDSDK_CONFIG").filter(|v| !v.is_empty()) {
        return Some(PathBuf::from(d));
    }
    if cfg!(windows) {
        return std::env::var_os("APPDATA")
            .filter(|v| !v.is_empty())
            .map(|d| PathBuf::from(d).join("gcloud"));
    }
    home().map(|h| h.join(".config").join("gcloud"))
}

/// The ADC file: the path given, $GOOGLE_APPLICATION_CREDENTIALS, or the one gcloud writes.
pub fn adc_path(given: &str) -> Option<PathBuf> {
    if !given.trim().is_empty() {
        return Some(expand(given));
    }
    if let Some(p) = std::env::var_os("GOOGLE_APPLICATION_CREDENTIALS").filter(|v| !v.is_empty()) {
        return Some(PathBuf::from(p));
    }
    gcloud_dir().map(|d| d.join("application_default_credentials.json"))
}

/// The credentials file for key and adc; None for token and emulator.
pub fn file_of(auth: &AuthReq) -> Result<Option<PathBuf>, String> {
    match auth.kind.as_str() {
        "key" if auth.file.trim().is_empty() => Err("Choose a service account key file".into()),
        "key" => Ok(Some(expand(&auth.file))),
        "adc" => adc_path(&auth.file)
            .map(Some)
            .ok_or_else(|| "Can't find the Application Default Credentials file".into()),
        _ => Ok(None),
    }
}

pub fn load(path: &PathBuf) -> Result<Creds, String> {
    let raw = std::fs::read_to_string(path).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound
            && path.ends_with("application_default_credentials.json")
        {
            format!(
                "{} doesn't exist. Run `gcloud auth application-default login` first.",
                path.display()
            )
        } else {
            format!("Can't read {}: {e}", path.display())
        }
    })?;
    parse_creds(&raw)
}

/// `project` under `[core]` in a gcloud configuration file.
pub fn ini_project(raw: &str) -> Option<String> {
    let mut core = false;
    for line in raw.lines() {
        let l = line.trim();
        if l.starts_with('[') {
            core = l.trim_matches(['[', ']']).trim() == "core";
        } else if core {
            if let Some((k, v)) = l.split_once('=') {
                if k.trim() == "project" && !v.trim().is_empty() {
                    return Some(v.trim().to_string());
                }
            }
        }
    }
    None
}

/// The project `gcloud config set project` chose, in the active configuration.
pub fn gcloud_project() -> Option<String> {
    let dir = gcloud_dir()?;
    let name = std::fs::read_to_string(dir.join("active_config"))
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let name = name.unwrap_or_else(|| "default".into());
    ini_project(
        &std::fs::read_to_string(dir.join("configurations").join(format!("config_{name}"))).ok()?,
    )
}

#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct LocalProject {
    pub id: String,
    pub source: &'static str,
}

#[derive(Debug, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Inspect {
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
    pub projects: Vec<LocalProject>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

fn kind_label(c: &Creds) -> &'static str {
    match c {
        Creds::ServiceAccount(_) => "service account",
        Creds::User { .. } => "user login",
        Creds::Impersonated { .. } => "impersonation",
    }
}

/// What the credentials say without going online: who, and which projects they name.
pub fn inspect(auth: &AuthReq) -> Inspect {
    let mut out = Inspect::default();
    let source = if auth.kind == "key" {
        "key file"
    } else {
        "ADC file"
    };
    match file_of(auth).and_then(|p| p.map(|p| load(&p)).transpose()) {
        Ok(Some(c)) => {
            out.kind = kind_label(&c).into();
            match &c {
                Creds::ServiceAccount(k) => {
                    out.email = Some(k.client_email.clone());
                    if let Some(p) = &k.project_id {
                        out.projects.push(LocalProject {
                            id: p.clone(),
                            source,
                        });
                    }
                }
                Creds::User { quota_project, .. } => {
                    if let Some(p) = quota_project {
                        out.projects.push(LocalProject {
                            id: p.clone(),
                            source,
                        });
                    }
                }
                Creds::Impersonated { target, .. } => out.email = Some(target.clone()),
            }
        }
        Ok(None) => {}
        Err(e) => out.error = Some(e),
    }
    let imp = auth.impersonate.trim();
    if !imp.is_empty() && matches!(auth.kind.as_str(), "key" | "adc") {
        out.kind = "impersonation".into();
        out.email = Some(imp.to_string());
    }
    if let Some(p) = gcloud_project() {
        if !out.projects.iter().any(|x| x.id == p) {
            out.projects.push(LocalProject {
                id: p,
                source: "gcloud config",
            });
        }
    }
    out
}

/// The quota project to bill user-login calls to (x-goog-user-project). Resource Manager refuses
/// a user login without one.
pub fn quota_project(auth: &AuthReq) -> Option<String> {
    if auth.kind != "adc" {
        return None;
    }
    match load(&adc_path(&auth.file)?).ok()? {
        Creds::User { quota_project, .. } => quota_project,
        _ => None,
    }
}

/// Who the credentials are without asking Google: a service account's email or the impersonated one.
pub fn identity(auth: &AuthReq) -> Option<String> {
    let imp = auth.impersonate.trim();
    if !imp.is_empty() && matches!(auth.kind.as_str(), "key" | "adc") {
        return Some(imp.to_string());
    }
    match load(&file_of(auth).ok()??).ok()? {
        Creds::ServiceAccount(k) => Some(k.client_email),
        Creds::Impersonated { target, .. } => Some(target),
        Creds::User { .. } => None,
    }
}

// ---------- signing ----------

/// The signed assertion a service account trades for a token (RFC 7523).
pub fn jwt(key: &SaKey, scope: &str, now: u64) -> Result<String, String> {
    let mut header = json!({ "alg": "RS256", "typ": "JWT" });
    if let Some(kid) = &key.private_key_id {
        header["kid"] = json!(kid);
    }
    let claims = json!({ "iss": key.client_email, "scope": scope, "aud": key.token_uri, "iat": now, "exp": now + 3600 });
    let input = format!(
        "{}.{}",
        b64url(header.to_string().as_bytes()),
        b64url(claims.to_string().as_bytes())
    );
    let sig = crate::auth::jwt::pem_sign("RS256", &key.private_key, input.as_bytes())?;
    Ok(format!("{input}.{}", b64url(&sig)))
}
