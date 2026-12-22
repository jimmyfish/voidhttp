//! Raw broker connections for MQTT and Kafka: TCP through Settings > Network, TLS with
//! Settings > Certificates, and the failure hints both share.

use std::{sync::Arc, time::Duration};

use tokio::io::{AsyncRead, AsyncWrite};

pub(crate) trait Io: AsyncRead + AsyncWrite + Send + Unpin {}
impl<T: AsyncRead + AsyncWrite + Send + Unpin> Io for T {}

/// Why a dial failed: `stage` is "connect" or "tls".
#[derive(Debug)]
pub(crate) struct DialError {
    pub stage: &'static str,
    pub message: String,
}

/// TCP, then TLS when `tls` is Some(insecure). Each step gets `timeout`.
pub(crate) async fn dial(
    host: &str,
    port: u16,
    tls: Option<bool>,
    timeout: Duration,
) -> Result<Box<dyn Io>, DialError> {
    let fail = |stage: &'static str, message: String| DialError { stage, message };
    let within = |what: &str| format!("Timed out after {} ms {what}", timeout.as_millis());
    let tcp = tokio::time::timeout(timeout, crate::net::current().connect(host, port))
        .await
        .map_err(|_| fail("connect", within("connecting")))?
        .map_err(|e| fail("connect", e.to_string()))?;
    let _ = tcp.set_nodelay(true);
    let Some(insecure) = tls else {
        return Ok(Box::new(tcp));
    };
    let config = crate::certs::tls_config(insecure, host, port).map_err(|e| fail("tls", e))?;
    let name = rustls::pki_types::ServerName::try_from(host.trim_matches(['[', ']']).to_string())
        .map_err(|e| fail("tls", e.to_string()))?;
    let stream = tokio::time::timeout(
        timeout,
        tokio_rustls::TlsConnector::from(Arc::new(config)).connect(name, tcp),
    )
    .await
    .map_err(|_| fail("tls", within("in the TLS handshake")))?
    .map_err(|e| fail("tls", e.to_string()))?;
    Ok(Box::new(stream))
}

/// The hint for a name that didn't resolve, when the error (`lower`, lowercased) says so.
pub(crate) fn dial_hint(lower: &str, host: &str) -> Option<String> {
    if !(lower.contains("not found")
        || lower.contains("nodename")
        || lower.contains("no address")
        || lower.contains("failed to lookup"))
    {
        return None;
    }
    Some(if host.contains('.') {
        "The name doesn't resolve from this computer. Intranet hosts need the VPN, or add the domain to Settings › Network › Always use system DNS for.".into()
    } else {
        "The name doesn't resolve from this computer. A name like this is often a Docker container name."
            .into()
    })
}

/// A TLS failure (lowercase) that means the port speaks something else.
pub(crate) fn not_tls(lower: &str) -> bool {
    lower.contains("corrupt")
        || lower.contains("invalidcontenttype")
        || lower.contains("record overflow")
}
