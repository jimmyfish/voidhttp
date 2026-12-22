//! Reading certificate and key files, and what Settings shows for each.

use std::fs;

use rustls::{
    pki_types::{
        pem::{PemObject, SectionKind},
        CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer,
    },
    sign::CertifiedKey,
};
use serde::Serialize;

use super::types::{provider, CertFormat, ClientCert, Identity};

// ---------- reading files ----------

pub(super) const NOT_A_CERT_KEY: &str =
    "This is a private key, not a certificate. Add the server's certificate or its CA's.";
pub(super) const NO_CERT: &str =
    "No certificate in this file. Expected PEM with BEGIN CERTIFICATE.";
const MAX_FILE: u64 = 1024 * 1024;

fn read_file(path: &str) -> Result<Vec<u8>, String> {
    let name = file_name(path);
    let meta = fs::metadata(path).map_err(|e| format!("{name}: {}", io_reason(&e)))?;
    if meta.len() > MAX_FILE {
        return Err(format!("{name} is too large to be a certificate or key"));
    }
    fs::read(path).map_err(|e| format!("{name}: {}", io_reason(&e)))
}

fn io_reason(e: &std::io::Error) -> String {
    match e.kind() {
        std::io::ErrorKind::NotFound => "file not found".into(),
        std::io::ErrorKind::PermissionDenied => "permission denied".into(),
        _ => e.to_string(),
    }
}

fn file_name(path: &str) -> &str {
    path.rsplit(['/', '\\']).next().unwrap_or(path)
}

fn is_pem(bytes: &[u8]) -> bool {
    bytes.windows(11).any(|w| w == b"-----BEGIN ")
}

/// The certificates in a PEM bundle or a single DER file.
pub(super) fn read_certs(path: &str) -> Result<Vec<CertificateDer<'static>>, String> {
    certs_in(&read_file(path)?)
}

pub(super) fn certs_in(bytes: &[u8]) -> Result<Vec<CertificateDer<'static>>, String> {
    if !is_pem(bytes) {
        return match x509_parser::parse_x509_certificate(bytes) {
            Ok(_) => Ok(vec![CertificateDer::from(bytes.to_vec())]),
            Err(_) => Err(NO_CERT.into()),
        };
    }
    let mut certs = Vec::new();
    let mut key = false;
    for section in <(SectionKind, Vec<u8>)>::pem_slice_iter(bytes) {
        match section {
            Ok((SectionKind::Certificate, der)) => certs.push(CertificateDer::from(der)),
            Ok((
                SectionKind::PrivateKey | SectionKind::RsaPrivateKey | SectionKind::EcPrivateKey,
                _,
            )) => key = true,
            Ok(_) => {}
            Err(e) => return Err(format!("Not a valid PEM file: {e}")),
        }
    }
    if certs.is_empty() {
        let encrypted_key = bytes.windows(21).any(|w| w == b"ENCRYPTED PRIVATE KEY");
        return Err(if key || encrypted_key {
            NOT_A_CERT_KEY
        } else {
            NO_CERT
        }
        .into());
    }
    Ok(certs)
}

/// The private key in a PEM or DER file, decrypting an encrypted PKCS#8 key with the passphrase.
fn key_in(bytes: &[u8], passphrase: Option<&str>) -> Result<PrivateKeyDer<'static>, String> {
    if is_pem(bytes) {
        let text = String::from_utf8_lossy(bytes);
        if text.contains("Proc-Type: 4,ENCRYPTED") {
            return Err("This key uses the old OpenSSL encryption. Convert it with: openssl pkcs8 -topk8 -in key.pem -out key-pkcs8.pem".into());
        }
        if let Some(start) = text.find("-----BEGIN ENCRYPTED PRIVATE KEY-----") {
            let end_tag = "-----END ENCRYPTED PRIVATE KEY-----";
            let end = text[start..]
                .find(end_tag)
                .map(|i| start + i + end_tag.len())
                .ok_or("The encrypted key is cut short")?;
            let (_, der) = pkcs8::der::pem::decode_vec(text[start..end].as_bytes())
                .map_err(|e| format!("Not a valid encrypted key: {e}"))?;
            let pass = passphrase
                .filter(|p| !p.is_empty())
                .ok_or("The key is encrypted. Enter its passphrase.")?;
            let info = pkcs8::EncryptedPrivateKeyInfoRef::try_from(der.as_slice())
                .map_err(|e| format!("Not a valid encrypted key: {e}"))?;
            let doc = info
                .decrypt(pass)
                .map_err(|_| "Wrong passphrase for the key")?;
            return Ok(PrivatePkcs8KeyDer::from(doc.as_bytes().to_vec()).into());
        }
        return PrivateKeyDer::from_pem_slice(bytes)
            .map_err(|_| "No private key in this file".to_string());
    }
    PrivateKeyDer::try_from(bytes.to_vec()).map_err(|_| "No private key in this file".to_string())
}

pub(super) fn load_identity(c: &ClientCert, passphrase: Option<&str>) -> Result<Identity, String> {
    let (chain, key) = if c.format == CertFormat::Pfx {
        let path = c.pfx.trim();
        if path.is_empty() {
            return Err("No PFX file chosen".into());
        }
        let data = read_file(path)?;
        let store = p12_keystore::KeyStore::from_pkcs12(
            &data,
            passphrase.unwrap_or_default(),
            p12_keystore::Pkcs12ImportPolicy::Strict,
        )
        .map_err(|e| {
            if passphrase.is_none_or(str::is_empty) {
                format!("Could not open the PFX file. Does it need a passphrase? ({e})")
            } else {
                format!("Wrong passphrase, or not a PFX file ({e})")
            }
        })?;
        let (_, kc) = store
            .private_key_chain()
            .ok_or("The PFX file holds no private key with a certificate")?;
        let chain: Vec<_> = kc
            .certs()
            .iter()
            .map(|c| CertificateDer::from(c.as_der().to_vec()))
            .collect();
        (
            chain,
            PrivatePkcs8KeyDer::from(kc.key().as_der().to_vec()).into(),
        )
    } else {
        let cert_path = c.cert.trim();
        if cert_path.is_empty() {
            return Err("No certificate file chosen".into());
        }
        let cert_bytes = read_file(cert_path)?;
        let chain = certs_in(&cert_bytes).map_err(|e| {
            if e == NOT_A_CERT_KEY {
                "The certificate file holds only a key".into()
            } else {
                e
            }
        })?;
        let key_path = c.key.trim();
        let key = if key_path.is_empty() {
            key_in(&cert_bytes, passphrase)
                .map_err(|_| "Choose the private key file".to_string())?
        } else {
            key_in(&read_file(key_path)?, passphrase)?
        };
        (chain, key)
    };
    if chain.is_empty() {
        return Err("No certificate found".into());
    }
    CertifiedKey::from_der(chain.clone(), key.clone_key(), &provider())
        .map_err(|e| key_error(&e))?;
    Ok(Identity { chain, key })
}

pub(super) fn key_error(e: &rustls::Error) -> String {
    match e {
        rustls::Error::InconsistentKeys(_) => {
            "The private key does not match the certificate".into()
        }
        rustls::Error::General(m) if m.contains("key") => format!("Unsupported private key: {m}"),
        other => other.to_string(),
    }
}

// ---------- what Settings shows on each row ----------

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CertSummary {
    /// Common name, else organisation, else the whole subject.
    pub name: String,
    /// Unix seconds.
    pub not_after: i64,
    pub self_signed: bool,
    pub is_ca: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileInfo {
    pub certs: Vec<CertSummary>,
    pub error: Option<String>,
}

pub(super) fn summarize(der: &CertificateDer<'_>) -> Option<CertSummary> {
    let (_, cert) = x509_parser::parse_x509_certificate(der).ok()?;
    let subject = cert.subject();
    let name = subject
        .iter_common_name()
        .chain(subject.iter_organization())
        .find_map(|a| a.as_str().ok().map(str::to_string))
        .unwrap_or_else(|| subject.to_string());
    Some(CertSummary {
        name,
        not_after: cert.validity().not_after.timestamp(),
        self_signed: subject.as_raw() == cert.issuer().as_raw(),
        is_ca: cert.is_ca(),
    })
}

pub(super) fn info(result: Result<Vec<CertificateDer<'static>>, String>) -> FileInfo {
    match result {
        Ok(certs) => FileInfo {
            certs: certs.iter().filter_map(summarize).collect(),
            error: None,
        },
        Err(e) => FileInfo {
            certs: vec![],
            error: Some(e),
        },
    }
}
