//! The connection: the address as typed, TLS, Settings > Network and Certificates.

use super::*;

// ---------- connection ----------

/// host:port and whether to use TLS. A scheme in the address wins over the TLS switch.
pub(super) fn parse_address(address: &str, tls: bool) -> Result<(String, bool), String> {
    let raw = address.trim();
    if raw.is_empty() {
        return Err("Server address is empty".into());
    }
    let (rest, tls) = if let Some(r) = raw.strip_prefix("https://") {
        (r, true)
    } else if let Some(r) = raw.strip_prefix("http://") {
        (r, false)
    } else if let Some(r) = raw.strip_prefix("grpc://") {
        (r, tls)
    } else {
        (raw, tls)
    };
    let authority = rest.split('/').next().unwrap_or("").trim();
    if authority.is_empty() {
        return Err("Server address has no host".into());
    }
    // a port is needed; IPv6 literals keep their brackets
    let has_port = match authority.rfind(']') {
        Some(end) => authority[end..].contains(':'),
        None => authority.contains(':'),
    };
    let authority = if has_port {
        authority.to_string()
    } else {
        format!("{authority}:{}", if tls { 443 } else { 80 })
    };
    Ok((authority, tls))
}

pub(super) async fn connect(target: &Target) -> Result<Channel, String> {
    let (authority, tls) = parse_address(&target.address, target.tls)?;
    let uri = format!("{}://{authority}", if tls { "https" } else { "http" });
    let endpoint = Endpoint::from_shared(uri)
        .map_err(|e| format!("Invalid server address: {e}"))?
        .user_agent(USER_AGENT)
        .map_err(|e| e.to_string())?
        .connect_timeout(Duration::from_secs(10))
        .tcp_nodelay(true);

    // the TCP connection comes from Settings > Network (secure DNS, proxy); rustls and h2 go on top
    let tcp = tower::service_fn(|uri: http::Uri| async move {
        let host = uri
            .host()
            .ok_or_else(|| std::io::Error::other("the address has no host"))?
            .to_string();
        let port = uri
            .port_u16()
            .unwrap_or(if uri.scheme_str() == Some("https") {
                443
            } else {
                80
            });
        let stream = crate::net::current().connect(&host, port).await?;
        Ok::<_, std::io::Error>(hyper_util::rt::TokioIo::new(stream))
    });
    let host = authority
        .rsplit_once(':')
        .map_or(authority.as_str(), |(h, _)| h)
        .trim_matches(['[', ']']);
    let port = authority
        .rsplit_once(':')
        .and_then(|(_, p)| p.parse().ok())
        .unwrap_or(if tls { 443 } else { 80 });
    let tls_config = crate::certs::tls_config(target.insecure, host, port)?;
    let connector = hyper_rustls::HttpsConnectorBuilder::new()
        .with_tls_config(tls_config)
        .https_or_http()
        .enable_http2()
        .wrap_connector(tcp);

    endpoint
        .connect_with_connector(connector)
        .await
        .map_err(|e| format!("Connection failed: {}", root_cause(&e)))
}
