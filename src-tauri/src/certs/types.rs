//! Shared certificate configuration types and TLS crypto provider, factored out so `certs.rs`
//! and `certs/load.rs` form an acyclic dependency graph.

use std::sync::Arc;

use rustls::{
    crypto::CryptoProvider,
    pki_types::{CertificateDer, PrivateKeyDer},
};
use serde::Deserialize;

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
    pub(super) fn score(&self, host: &str, port: u16) -> Option<u8> {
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

#[derive(Debug)]
pub(super) struct Identity {
    pub(super) chain: Vec<CertificateDer<'static>>,
    pub(super) key: PrivateKeyDer<'static>,
}

pub(super) fn provider() -> Arc<CryptoProvider> {
    Arc::new(rustls::crypto::ring::default_provider())
}
