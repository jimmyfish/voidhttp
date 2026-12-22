//! Settings > Network > Check a host: step-by-step DNS, TCP/proxy connect, and TLS probe.

use std::{
    io,
    sync::Arc,
    time::{Duration, Instant},
};

use serde::Serialize;
use tokio::time::timeout;

use super::{connect_any, current};

const STEP_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetStep {
    pub name: &'static str,
    pub ok: bool,
    pub detail: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetCheck {
    pub ok: bool,
    pub ms: u64,
    pub steps: Vec<NetStep>,
    /// what to try next, when a step failed
    pub hint: Option<String>,
}

/// Settings > Network > Check a host: look up, connect and (for https) finish a TLS handshake with
/// the settings in force, reporting each step, so a block can be told apart from a typo.
#[tauri::command]
pub async fn net_test(host: String) -> Result<NetCheck, String> {
    let (host, port, tls) = parse_target(&host)?;
    let net = current();
    let started = Instant::now();
    let mut steps = Vec::new();
    let done = |steps: Vec<NetStep>, hint: Option<&str>| NetCheck {
        ok: hint.is_none(),
        ms: started.elapsed().as_millis() as u64,
        steps,
        hint: hint.map(str::to_string),
    };

    let stream = if let Some(p) = net.proxy_for(&host) {
        steps.push(NetStep {
            name: "DNS",
            ok: true,
            detail: "looked up by the proxy".into(),
        });
        let Some((s, took)) = step(&mut steps, "Connect", p.tunnel(&host, port)).await else {
            return Ok(done(steps, Some("Check that the proxy is running. For Cloudflare WARP: warp-cli mode proxy, then warp-cli connect.")));
        };
        steps.push(NetStep {
            name: "Connect",
            ok: true,
            detail: format!(
                "{host}:{port} · via {} {}:{} · {took} ms",
                p.kind_label(),
                p.host,
                p.port,
            ),
        });
        s
    } else {
        let Some(((ips, source), took)) = step(&mut steps, "DNS", net.lookup(&host)).await else {
            return Ok(done(
                steps,
                Some("Check the hostname. If it is right, try another secure DNS provider."),
            ));
        };
        let more = if ips.len() > 1 {
            format!(" (+{})", ips.len() - 1)
        } else {
            String::new()
        };
        steps.push(NetStep {
            name: "DNS",
            ok: true,
            detail: format!("{}{more} · {source} · {took} ms", ips[0]),
        });
        let Some((s, took)) = step(&mut steps, "Connect", connect_any(&ips, port)).await else {
            let hint = if net.secure_dns() {
                "The address can't be reached from this network. Try the proxy."
            } else {
                "Your ISP's DNS may point this site somewhere else. Turn on secure DNS."
            };
            return Ok(done(steps, Some(hint)));
        };
        let peer = s
            .peer_addr()
            .map(|a| a.to_string())
            .unwrap_or_else(|_| format!("{}:{port}", ips[0]));
        steps.push(NetStep {
            name: "Connect",
            ok: true,
            detail: format!("{peer} · direct · {took} ms"),
        });
        s
    };

    if !tls {
        return Ok(done(steps, None));
    }
    let t = Instant::now();
    let name = rustls::pki_types::ServerName::try_from(host.clone())
        .map_err(|e| format!("Invalid hostname: {e}"))?;
    let host_for_tls = host.clone();
    let tls_cfg = tokio::task::spawn_blocking(move || crate::certs::tls_config(false, &host_for_tls, port))
        .await
        .map_err(|e| format!("TLS setup failed: {e}"))??;
    let connector = tokio_rustls::TlsConnector::from(Arc::new(tls_cfg));
    let proxied = net.proxy_for(&host).is_some();
    match timeout(STEP_TIMEOUT, connector.connect(name, stream)).await {
        Ok(Ok(conn)) => {
            let version = match conn.get_ref().1.protocol_version() {
                Some(rustls::ProtocolVersion::TLSv1_3) => "TLS 1.3",
                Some(rustls::ProtocolVersion::TLSv1_2) => "TLS 1.2",
                _ => "TLS",
            };
            steps.push(NetStep {
                name: "TLS",
                ok: true,
                detail: format!(
                    "{version} · certificate valid for {host} · {} ms",
                    t.elapsed().as_millis()
                ),
            });
            Ok(done(steps, None))
        }
        Ok(Err(e)) => {
            let cert = e
                .get_ref()
                .and_then(|inner| inner.downcast_ref::<rustls::Error>())
                .is_some_and(|r| matches!(r, rustls::Error::InvalidCertificate(_)));
            let (detail, hint) = if cert {
                (
                    format!("certificate rejected: {e}"),
                    if net.secure_dns() || proxied {
                        "The server's certificate is not valid for this name."
                    } else {
                        "Something on the network answered in the site's place. Turn on secure DNS."
                    },
                )
            } else if matches!(
                e.kind(),
                io::ErrorKind::ConnectionReset
                    | io::ErrorKind::UnexpectedEof
                    | io::ErrorKind::BrokenPipe
            ) {
                (
                    "connection reset after ClientHello".to_string(),
                    if proxied {
                        "The proxy closed the connection during TLS."
                    } else {
                        "Your network blocks this site by name, which secure DNS can't get around. Turn on the proxy and run WARP in proxy mode."
                    },
                )
            } else {
                (e.to_string(), "The TLS handshake failed.")
            };
            steps.push(NetStep {
                name: "TLS",
                ok: false,
                detail,
            });
            Ok(done(steps, Some(hint)))
        }
        Err(_) => {
            steps.push(NetStep {
                name: "TLS",
                ok: false,
                detail: format!(
                    "no answer to ClientHello within {} s",
                    STEP_TIMEOUT.as_secs()
                ),
            });
            let hint = if proxied {
                "The proxy did not finish the TLS handshake."
            } else {
                "Your network may block this site by name. Turn on the proxy and run WARP in proxy mode."
            };
            Ok(done(steps, Some(hint)))
        }
    }
}

/// One step of the check, given STEP_TIMEOUT: its value and how many ms it took, or None with
/// the failed step pushed to `steps`.
async fn step<T>(
    steps: &mut Vec<NetStep>,
    name: &'static str,
    work: impl std::future::Future<Output = io::Result<T>>,
) -> Option<(T, u128)> {
    let t = Instant::now();
    let detail = match timeout(STEP_TIMEOUT, work).await {
        Ok(Ok(v)) => return Some((v, t.elapsed().as_millis())),
        Ok(Err(e)) => e.to_string(),
        Err(_) => format!("no answer within {} s", STEP_TIMEOUT.as_secs()),
    };
    steps.push(NetStep {
        name,
        ok: false,
        detail,
    });
    None
}

/// "api.example.com", "api.example.com:8443" or a full URL; TLS unless the scheme is http or ws.
pub(super) fn parse_target(raw: &str) -> Result<(String, u16, bool), String> {
    let raw = raw.trim();
    if raw.is_empty() {
        return Err("Enter a host to check".into());
    }
    let with_scheme = if raw.contains("://") {
        raw.to_string()
    } else {
        format!("https://{raw}")
    };
    let url = reqwest::Url::parse(&with_scheme).map_err(|e| format!("Invalid host: {e}"))?;
    let tls = !matches!(url.scheme(), "http" | "ws");
    let host = url
        .host_str()
        .ok_or("Invalid host")?
        .trim_start_matches('[')
        .trim_end_matches(']')
        .to_string();
    let port = url.port().unwrap_or(if tls { 443 } else { 80 });
    Ok((host, port, tls))
}
