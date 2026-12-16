//! Server certificate checks: the added CA files (with the self-signed dev server allowance), Skip TLS
//! verification, and the hint a TLS error gets.

use std::sync::Arc;

use rustls::{
    client::{
        danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier},
        verify_server_name, WebPkiServerVerifier,
    },
    crypto::CryptoProvider,
    pki_types::{CertificateDer, ServerName, UnixTime},
    server::ParsedCertificate,
    DigitallySignedStruct, SignatureScheme,
};

/// The normal checks against the public CAs and the CA files, plus the allowance Postman and browsers
/// make for a self-signed dev server: when the server's certificate is exactly one of the added files,
/// it is trusted even if it calls itself a CA (plain `openssl req -x509`) or names its host only in
/// the common name. Its dates and host are still checked, and the handshake still proves the server
/// holds its key.
#[derive(Debug)]
pub(super) struct AddedCertVerifier {
    pub(super) inner: Arc<WebPkiServerVerifier>,
    pub(super) pinned: Arc<Vec<CertificateDer<'static>>>,
}

impl ServerCertVerifier for AddedCertVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        intermediates: &[CertificateDer<'_>],
        server_name: &ServerName<'_>,
        ocsp: &[u8],
        now: UnixTime,
    ) -> Result<ServerCertVerified, rustls::Error> {
        let err =
            match self
                .inner
                .verify_server_cert(end_entity, intermediates, server_name, ocsp, now)
            {
                Ok(v) => return Ok(v),
                Err(e) => e,
            };
        if !self
            .pinned
            .iter()
            .any(|c| c.as_ref() == end_entity.as_ref())
        {
            return Err(err);
        }
        added_cert_fits(end_entity, server_name, now)?;
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        self.inner.verify_tls12_signature(message, cert, dss)
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        self.inner.verify_tls13_signature(message, cert, dss)
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.inner.supported_verify_schemes()
    }
}

/// Dates and host of a server certificate that is one of the added CA files. The host comes from the
/// subject alternative names, or from the common name when the certificate has none (old openssl
/// commands make those; Postman accepts them).
fn added_cert_fits(
    der: &CertificateDer<'_>,
    server_name: &ServerName<'_>,
    now: UnixTime,
) -> Result<(), rustls::Error> {
    use rustls::{CertificateError, Error::InvalidCertificate};
    let (_, cert) = x509_parser::parse_x509_certificate(der)
        .map_err(|_| InvalidCertificate(CertificateError::BadEncoding))?;
    let now = now.as_secs() as i64;
    let validity = cert.validity();
    if now < validity.not_before.timestamp() {
        return Err(InvalidCertificate(CertificateError::NotValidYet));
    }
    if now > validity.not_after.timestamp() {
        return Err(InvalidCertificate(CertificateError::Expired));
    }
    let name_err = match verify_server_name(&ParsedCertificate::try_from(der)?, server_name) {
        Ok(()) => return Ok(()),
        Err(e) => e,
    };
    let has_san = matches!(cert.subject_alternative_name(), Ok(Some(_)));
    let host = match server_name {
        ServerName::DnsName(d) => d.as_ref().trim_end_matches('.').to_ascii_lowercase(),
        _ => return Err(name_err),
    };
    let cn_matches = cert
        .subject()
        .iter_common_name()
        .filter_map(|cn| cn.as_str().ok())
        .any(|cn| cn.trim_end_matches('.').eq_ignore_ascii_case(&host));
    if !has_san && cn_matches {
        Ok(())
    } else {
        Err(name_err)
    }
}

/// "Skip TLS verification" from Settings: accepts any certificate, still checks signatures.
#[derive(Debug)]
pub(super) struct NoVerify(pub(super) Arc<CryptoProvider>);

impl ServerCertVerifier for NoVerify {
    fn verify_server_cert(
        &self,
        _end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, rustls::Error> {
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls12_signature(
            message,
            cert,
            dss,
            &self.0.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls13_signature(
            message,
            cert,
            dss,
            &self.0.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.0.signature_verification_algorithms.supported_schemes()
    }
}

/// What to do about a TLS failure, added to the error a request shows.
pub fn tls_hint(error: &str) -> Option<&'static str> {
    if error.contains("UnknownIssuer") || error.contains("CaUsedAsEndEntity") {
        Some("The server's certificate is self-signed or from a CA voidHTTP doesn't know. Add that CA in Settings > Certificates.")
    } else if error.contains("CertificateRequired")
        || error.contains("HandshakeFailure") && error.contains("alert")
    {
        Some("The server may want a client certificate. Add one for this host in Settings > Certificates.")
    } else {
        None
    }
}
