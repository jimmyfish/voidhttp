//! Settings > Certificates: CA certificates trusted on top of the public roots (dev servers with a
//! self-signed or company certificate) and client certificates for mutual TLS, picked by host and port.
//!
//! One TLS setup for the whole app: HTTP (reqwest), WebSocket, gRPC and the connection check all
//! build their rustls config here. Files are referenced by path and never copied into the workspace.
//! CA files are read when the settings are applied; a client certificate and its key are read the
//! first time a request to its host needs them. Passphrases live in the OS secret store (macOS Keychain,
//! Windows Credential Manager, or the Secret Service keyring on Linux).

use std::{
    collections::HashMap,
    sync::{Arc, LazyLock, Mutex, RwLock},
};

use rustls::{
    client::WebPkiServerVerifier,
    crypto::CryptoProvider,
    pki_types::{CertificateDer, PrivateKeyDer},
    ClientConfig, RootCertStore,
};
use serde::Deserialize;

mod keychain;
mod load;
mod verify;

use load::{info, key_error, load_identity, read_certs, FileInfo};
pub use verify::tls_hint;
use verify::{AddedCertVerifier, NoVerify};

// ---------- configuration (camelCase from the webview) ----------

#[derive(Debug, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CertConfig {
    /// Trust the CA files below on top of the public CAs.
    pub ca_enabled: bool,
    /// PEM (or DER) files holding one or more certificates.
    pub ca_files: Vec<String>,
    pub clients: Vec<ClientCert>,
}

#[derive(Debug, Deserialize, Clone, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct ClientCert {
    /// Stable id; also the account of the passphrase in the OS secret store.
    pub id: String,
    /// api.example.com, or *.example.com for its subdomains.
    pub host: String,
    /// None: any port.
    pub port: Option<u16>,
    pub format: CertFormat,
    pub cert: String,
    /// Empty: the key is in the certificate file.
    pub key: String,
    pub pfx: String,
}

/// How a client certificate is stored.
#[derive(Debug, Deserialize, Clone, Copy, Default, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum CertFormat {
    /// "pem": certificate + key files
    #[default]
    Pem,
    /// "pfx": one PKCS#12 file
    Pfx,
}

impl ClientCert {
    /// How well this entry fits host:port; None when it does not apply.
    /// An exact host beats a wildcard, and a set port beats any port.
    fn score(&self, host: &str, port: u16) -> Option<u8> {
        if self.port.is_some_and(|p| p != port) {
            return None;
        }
        let pat = self.host.trim().trim_end_matches('.').to_ascii_lowercase();
        let host = host.trim_end_matches('.').to_ascii_lowercase();
        let host_score = if !pat.is_empty() && pat == host {
            2
        } else if pat
            .strip_prefix("*.")
            .is_some_and(|base| !base.is_empty() && host.ends_with(&format!(".{base}")))
        {
            1
        } else {
            return None;
        };
        Some(host_score * 2 + u8::from(self.port.is_some()))
    }
}

// ---------- the setup in force ----------

#[derive(Debug)]
struct Identity {
    chain: Vec<CertificateDer<'static>>,
    key: PrivateKeyDer<'static>,
}

struct Certs {
    roots: Arc<RootCertStore>,
    /// The CA files' certificates as read, for a server that uses one of them as its own certificate.
    pinned: Arc<Vec<CertificateDer<'static>>>,
    clients: Vec<ClientCert>,
    /// Client certificates read so far, by id. Cleared when the settings or a passphrase change.
    loaded: Mutex<HashMap<String, Arc<Identity>>>,
}

static CERTS: LazyLock<RwLock<Arc<Certs>>> =
    LazyLock::new(|| RwLock::new(Arc::new(Certs::build(&CertConfig::default()))));

fn current() -> Arc<Certs> {
    match CERTS.read() {
        Ok(g) => g.clone(),
        Err(poisoned) => poisoned.into_inner().clone(),
    }
}

fn provider() -> Arc<CryptoProvider> {
    Arc::new(rustls::crypto::ring::default_provider())
}

impl Certs {
    fn build(config: &CertConfig) -> Self {
        let mut roots = RootCertStore {
            roots: webpki_roots::TLS_SERVER_ROOTS.to_vec(),
        };
        let mut pinned = Vec::new();
        if config.ca_enabled {
            for path in &config.ca_files {
                // a file that can't be used is reported on its row in Settings (certs_inspect_ca)
                if let Ok(certs) = read_certs(path) {
                    pinned.extend(certs.iter().cloned());
                    roots.add_parsable_certificates(certs);
                }
            }
        }
        Self {
            roots: Arc::new(roots),
            pinned: Arc::new(pinned),
            clients: config.clients.clone(),
            loaded: Mutex::new(HashMap::new()),
        }
    }

    fn client_for(&self, host: &str, port: u16) -> Option<&ClientCert> {
        let mut best: Option<(&ClientCert, u8)> = None;
        for c in &self.clients {
            if let Some(s) = c.score(host, port) {
                if best.is_none_or(|(_, b)| s > b) {
                    best = Some((c, s));
                }
            }
        }
        best.map(|(c, _)| c)
    }

    fn identity(&self, c: &ClientCert) -> Result<Arc<Identity>, String> {
        if let Some(id) = self.loaded.lock().map_err(|e| e.to_string())?.get(&c.id) {
            return Ok(id.clone());
        }
        let id = Arc::new(load_identity(c, keychain::get(&c.id)?.as_deref())?);
        self.loaded
            .lock()
            .map_err(|e| e.to_string())?
            .insert(c.id.clone(), id.clone());
        Ok(id)
    }
}

/// The client certificate entry used for host:port, if any. HTTP keeps one pooled client per entry.
pub fn client_id_for(host: &str, port: u16) -> Option<String> {
    current().client_for(host, port).map(|c| c.id.clone())
}

/// rustls config for a connection to host:port: the public CAs plus Settings > Certificates
/// (or no checks at all with Skip TLS verification), and the matching client certificate.
pub fn tls_config(insecure: bool, host: &str, port: u16) -> Result<ClientConfig, String> {
    let certs = current();
    let provider = provider();
    let builder = ClientConfig::builder_with_provider(provider.clone())
        .with_safe_default_protocol_versions()
        .map_err(|e| format!("TLS setup failed: {e}"))?;
    let builder = if insecure {
        builder
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(NoVerify(provider)))
    } else if certs.pinned.is_empty() {
        builder.with_root_certificates(certs.roots.clone())
    } else {
        let inner = WebPkiServerVerifier::builder_with_provider(certs.roots.clone(), provider)
            .build()
            .map_err(|e| format!("TLS setup failed: {e}"))?;
        builder
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(AddedCertVerifier {
                inner,
                pinned: certs.pinned.clone(),
            }))
    };
    let Some(client) = certs.client_for(host, port) else {
        return Ok(builder.with_no_client_auth());
    };
    let label = client_label(client);
    let id = certs
        .identity(client)
        .map_err(|e| format!("Client certificate for {label}: {e}"))?;
    builder
        .with_client_auth_cert(id.chain.clone(), id.key.clone_key())
        .map_err(|e| format!("Client certificate for {label}: {}", key_error(&e)))
}

fn client_label(c: &ClientCert) -> String {
    match c.port {
        Some(p) => format!("{}:{p}", c.host.trim()),
        None => c.host.trim().to_string(),
    }
}

// ---------- commands ----------

/// Applies Settings > Certificates. Pooled clients are left behind so the next send uses it.
#[tauri::command]
pub fn certs_configure(config: CertConfig) -> Result<(), String> {
    let certs = Certs::build(&config);
    *CERTS.write().map_err(|e| e.to_string())? = Arc::new(certs);
    crate::net::settings_changed();
    Ok(())
}

/// What a CA file holds, for its row in Settings.
#[tauri::command]
pub async fn certs_inspect_ca(path: String) -> FileInfo {
    info(read_certs(&path))
}

/// Reads a client certificate the way a request would (saved passphrase included) and
/// reports its certificate, or why it can't be used.
#[tauri::command]
pub async fn certs_inspect_client(client: ClientCert) -> FileInfo {
    let loaded = keychain::get(&client.id).and_then(|pass| load_identity(&client, pass.as_deref()));
    info(loaded.map(|id| id.chain.into_iter().take(1).collect()))
}

/// Saves (Some) or forgets (None or empty) the passphrase of a client certificate.
#[tauri::command]
pub fn certs_set_passphrase(id: String, passphrase: Option<String>) -> Result<(), String> {
    match passphrase.as_deref().filter(|p| !p.is_empty()) {
        Some(p) => keychain::set(&id, p)?,
        None => keychain::delete(&id)?,
    }
    if let Ok(mut loaded) = current().loaded.lock() {
        loaded.remove(&id);
    }
    crate::net::settings_changed();
    Ok(())
}

#[tauri::command]
pub fn certs_has_passphrase(id: String) -> Result<bool, String> {
    Ok(keychain::get(&id)?.is_some())
}

#[cfg(test)]
mod tests;
