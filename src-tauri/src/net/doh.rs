//! DNS over HTTPS (DoH) providers, custom DoH bootstrapping, and system DNS fallback.

use std::{
    io,
    net::{IpAddr, Ipv4Addr, SocketAddr},
    time::Duration,
};

use hickory_resolver::{
    config::{NameServerConfig, NameServerConfigGroup, ResolverConfig},
    name_server::TokioConnectionProvider,
    proto::xfer::Protocol,
    TokioResolver,
};
use tokio::time::timeout;

use super::NetConfig;

struct Provider {
    id: &'static str,
    label: &'static str,
    ips: [IpAddr; 2],
    tls_name: &'static str,
}

const PROVIDERS: &[Provider] = &[
    Provider {
        id: "cloudflare",
        label: "Cloudflare",
        ips: [v4(1, 1, 1, 1), v4(1, 0, 0, 1)],
        tls_name: "cloudflare-dns.com",
    },
    Provider {
        id: "google",
        label: "Google",
        ips: [v4(8, 8, 8, 8), v4(8, 8, 4, 4)],
        tls_name: "dns.google",
    },
    Provider {
        id: "quad9",
        label: "Quad9",
        ips: [v4(9, 9, 9, 9), v4(149, 112, 112, 112)],
        tls_name: "dns.quad9.net",
    },
    Provider {
        id: "adguard",
        label: "AdGuard",
        ips: [v4(94, 140, 14, 14), v4(94, 140, 15, 15)],
        tls_name: "dns.adguard-dns.com",
    },
];

const fn v4(a: u8, b: u8, c: u8, d: u8) -> IpAddr {
    IpAddr::V4(Ipv4Addr::new(a, b, c, d))
}

pub(super) async fn doh_resolver(cfg: &NetConfig) -> Result<(TokioResolver, String), String> {
    let (group, label) = if cfg.provider == "custom" {
        custom_group(&cfg.doh_url).await?
    } else {
        let p = PROVIDERS
            .iter()
            .find(|p| p.id == cfg.provider)
            .unwrap_or(&PROVIDERS[0]);
        (
            NameServerConfigGroup::from_ips_https(&p.ips, 443, p.tls_name.to_string(), true),
            p.label.to_string(),
        )
    };
    let mut builder = TokioResolver::builder_with_config(
        ResolverConfig::from_parts(None, vec![], group),
        TokioConnectionProvider::default(),
    );
    let opts = builder.options_mut();
    opts.timeout = Duration::from_secs(4);
    opts.attempts = 1;
    opts.cache_size = 256;
    Ok((builder.build(), label))
}

/// A custom DoH URL: its host is looked up once, over Cloudflare's DoH so a blocked provider name
/// still resolves, then over the system resolver.
async fn custom_group(raw: &str) -> Result<(NameServerConfigGroup, String), String> {
    let raw = raw.trim();
    if raw.is_empty() {
        return Err("enter the server URL".into());
    }
    let url = reqwest::Url::parse(raw).map_err(|e| format!("invalid server URL ({e})"))?;
    if url.scheme() != "https" {
        return Err("the server URL must start with https://".into());
    }
    let host = url
        .host_str()
        .ok_or("the server URL has no host")?
        .trim_start_matches('[')
        .trim_end_matches(']')
        .to_string();
    let port = url.port().unwrap_or(443);
    let path = match url.path() {
        "" | "/" => "/dns-query".to_string(),
        p => match url.query() {
            Some(q) => format!("{p}?{q}"),
            None => p.to_string(),
        },
    };
    let ips = match host.parse::<IpAddr>() {
        Ok(ip) => vec![ip],
        Err(_) => bootstrap(&host)
            .await
            .map_err(|e| format!("cannot find {host}: {e}"))?,
    };
    let servers: Vec<NameServerConfig> = ips
        .into_iter()
        .take(4)
        .map(|ip| {
            let mut ns = NameServerConfig::new(SocketAddr::new(ip, port), Protocol::Https);
            ns.tls_dns_name = Some(host.clone());
            ns.http_endpoint = Some(path.clone());
            ns
        })
        .collect();
    Ok((NameServerConfigGroup::from(servers), host))
}

async fn bootstrap(host: &str) -> io::Result<Vec<IpAddr>> {
    let p = &PROVIDERS[0];
    let group = NameServerConfigGroup::from_ips_https(&p.ips, 443, p.tls_name.to_string(), true);
    let resolver = TokioResolver::builder_with_config(
        ResolverConfig::from_parts(None, vec![], group),
        TokioConnectionProvider::default(),
    )
    .build();
    if let Ok(Ok(found)) = timeout(
        Duration::from_secs(5),
        resolver.lookup_ip(format!("{host}.")),
    )
    .await
    {
        let ips: Vec<IpAddr> = found.iter().collect();
        if !ips.is_empty() {
            return Ok(ips);
        }
    }
    system_lookup(host).await
}

pub(super) async fn system_lookup(host: &str) -> io::Result<Vec<IpAddr>> {
    let mut ips: Vec<IpAddr> = tokio::net::lookup_host((host, 0))
        .await?
        .map(|a| a.ip())
        .collect();
    ips.dedup();
    if ips.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            format!("no address for {host}"),
        ));
    }
    Ok(ips)
}
