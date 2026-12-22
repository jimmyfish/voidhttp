//! Settings > Network: secure DNS (DNS over HTTPS), an optional proxy, and the connection check.
//!
//! One configuration for the whole app. HTTP (reqwest), WebSocket and gRPC all look up hostnames
//! and open connections through here, so the switches in Settings apply to every kind of request.
//! Everything is off by default: hostnames go to the system resolver and connections are direct.

mod doh;
pub mod probe;
mod proxy;

use std::{
    io,
    net::{IpAddr, SocketAddr},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, LazyLock, RwLock,
    },
    time::Duration,
};

use hickory_resolver::TokioResolver;
use serde::Deserialize;
use tokio::{net::TcpStream, time::timeout};

use doh::{doh_resolver, system_lookup};
pub use proxy::Proxy;
use proxy::{parse_proxy, ProxyKind};

/// Hosts that never go through the proxy, whatever the skip list says: a local dev server
/// should not be sent out through WARP.
const ALWAYS_DIRECT: &[&str] = &["localhost", "127.0.0.1", "::1"];
const HAPPY_EYEBALLS_DELAY: Duration = Duration::from_millis(250);
const CONNECT_ATTEMPT_TIMEOUT: Duration = Duration::from_secs(5);

// ---------- configuration (camelCase from the webview) ----------

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct NetConfig {
    /// Look up hostnames over HTTPS instead of the system resolver.
    pub secure_dns: bool,
    /// cloudflare | google | quad9 | adguard | custom
    pub provider: String,
    /// The DoH endpoint when provider is custom, e.g. https://dns.example.com/dns-query
    pub doh_url: String,
    /// When secure DNS has no answer, ask the system resolver (intranet names on a VPN).
    pub fallback: bool,
    /// Domains that always use the system resolver, comma separated; each covers its subdomains.
    pub system_domains: String,
    /// "" (none) | socks5 | http
    pub proxy: String,
    /// host:port, optionally user:pass@host:port
    pub proxy_addr: String,
    /// Hosts reached directly, comma separated; each covers its subdomains.
    pub proxy_skip: String,
}

impl Default for NetConfig {
    fn default() -> Self {
        Self {
            secure_dns: false,
            provider: "cloudflare".into(),
            doh_url: String::new(),
            fallback: true,
            system_domains: String::new(),
            proxy: String::new(),
            proxy_addr: String::new(),
            proxy_skip: String::new(),
        }
    }
}

// ---------- the live network setup ----------

pub struct Net {
    /// the DoH resolver and its name for messages ("Cloudflare")
    doh: Option<(TokioResolver, String)>,
    fallback: bool,
    system: Vec<String>,
    proxy: Option<Proxy>,
    skip: Vec<String>,
}

static NET: LazyLock<RwLock<Arc<Net>>> = LazyLock::new(|| RwLock::new(Arc::new(Net::direct())));

/// Counts the changes to Settings > Network and Settings > Certificates (a passphrase too).
/// Pooled clients are kept by it, so a client built before a change is never used after it.
static GENERATION: AtomicU64 = AtomicU64::new(0);

/// The settings generation in force: part of every pooled client's key.
pub(crate) fn generation() -> u64 {
    GENERATION.load(Ordering::SeqCst)
}

/// Called after the new settings are in place, so a client keyed by the new generation uses them.
pub(crate) fn settings_changed() {
    GENERATION.fetch_add(1, Ordering::SeqCst);
}

/// The setup in force right now. A send keeps the one it started with.
pub fn current() -> Arc<Net> {
    match NET.read() {
        Ok(g) => g.clone(),
        Err(poisoned) => poisoned.into_inner().clone(),
    }
}

impl Net {
    fn direct() -> Self {
        Self {
            doh: None,
            fallback: true,
            system: Vec::new(),
            proxy: None,
            skip: Vec::new(),
        }
    }

    /// Builds the setup. A problem with one part (a bad custom URL, a bad proxy address) leaves
    /// that part off and comes back as a message for Settings; the rest still applies.
    async fn build(cfg: &NetConfig) -> (Self, Vec<String>) {
        let mut problems = Vec::new();
        let mut net = Self::direct();
        net.fallback = cfg.fallback;
        net.system = parse_list(&cfg.system_domains);
        net.skip = parse_list(&cfg.proxy_skip);
        net.skip.extend(ALWAYS_DIRECT.iter().map(|s| s.to_string()));

        if cfg.secure_dns {
            match doh_resolver(cfg).await {
                Ok(r) => net.doh = Some(r),
                Err(e) => problems.push(format!("Secure DNS is off: {e}")),
            }
        }
        let kind = match cfg.proxy.as_str() {
            "socks5" => Some(ProxyKind::Socks5),
            "http" => Some(ProxyKind::Http),
            _ => None,
        };
        if let Some(kind) = kind {
            match parse_proxy(kind, &cfg.proxy_addr) {
                Ok(p) => net.proxy = Some(p),
                Err(e) => problems.push(format!("Proxy is off: {e}")),
            }
        }
        (net, problems)
    }

    /// The proxy a connection to `host` goes through, if any.
    pub fn proxy_for(&self, host: &str) -> Option<&Proxy> {
        self.proxy
            .as_ref()
            .filter(|_| !matches_any(&self.skip, host))
    }

    pub fn secure_dns(&self) -> bool {
        self.doh.is_some()
    }

    /// Looks a hostname up the way Settings says, and names where the answer came from.
    pub async fn lookup(&self, host: &str) -> io::Result<(Vec<IpAddr>, String)> {
        let bare = host.trim_start_matches('[').trim_end_matches(']');
        if let Ok(ip) = bare.parse::<IpAddr>() {
            return Ok((vec![ip], "IP address".into()));
        }
        let Some((doh, label)) = &self.doh else {
            return system_lookup(host)
                .await
                .map(|ips| (ips, "system DNS".into()));
        };
        // single-label names (intranet short names), localhost and listed domains stay on system DNS
        if !host.contains('.')
            || host.eq_ignore_ascii_case("localhost")
            || matches_any(&self.system, host)
        {
            return system_lookup(host)
                .await
                .map(|ips| (ips, "system DNS".into()));
        }
        let fqdn = format!("{}.", host.trim_end_matches('.'));
        let why = match doh.lookup_ip(fqdn).await {
            Ok(found) => {
                let ips: Vec<IpAddr> = found.iter().collect();
                if !ips.is_empty() {
                    return Ok((ips, format!("{label} over HTTPS")));
                }
                "no address".to_string()
            }
            Err(e) => e.to_string(),
        };
        if self.fallback {
            return system_lookup(host)
                .await
                .map(|ips| (ips, "system DNS, after secure DNS had no answer".into()));
        }
        Err(io::Error::new(
            io::ErrorKind::NotFound,
            format!("Secure DNS ({label}) could not find {host}: {why}"),
        ))
    }

    /// A TCP connection to host:port: through the proxy when one applies, else to the looked-up address.
    pub async fn connect(&self, host: &str, port: u16) -> io::Result<TcpStream> {
        if let Some(p) = self.proxy_for(host) {
            return p.tunnel(host, port).await;
        }
        // stamps a gRPC call's DNS time (`timing.rs`); outside a trace, as for WebSocket or MQTT,
        // these do nothing
        crate::timing::dns_start();
        let (ips, source) = self.lookup(host).await?;
        crate::timing::dns_end(&source);
        connect_any(&ips, port).await
    }

    /// Hands our lookup and the proxy to a reqwest client. The lookup goes in even with secure DNS
    /// off (it is then the system resolver, as reqwest's own would be) so a send's DNS time is known.
    pub fn apply(
        self: &Arc<Self>,
        mut builder: reqwest::ClientBuilder,
    ) -> Result<reqwest::ClientBuilder, String> {
        builder = builder.dns_resolver(Arc::new(Resolve(self.clone())));
        if let Some(p) = &self.proxy {
            let proxy = reqwest::Proxy::all(&p.url)
                .map_err(|e| format!("Invalid proxy address: {e}"))?
                .no_proxy(reqwest::NoProxy::from_string(&self.skip.join(",")));
            builder = builder.proxy(proxy);
        }
        Ok(builder)
    }
}

/// reqwest's hook into `Net::lookup`; it also stamps the send's DNS time (`timing.rs`).
struct Resolve(Arc<Net>);

impl reqwest::dns::Resolve for Resolve {
    fn resolve(&self, name: reqwest::dns::Name) -> reqwest::dns::Resolving {
        let net = self.0.clone();
        let host = name.as_str().to_string();
        Box::pin(async move {
            crate::timing::dns_start();
            let (ips, source) = net.lookup(&host).await?;
            crate::timing::dns_end(&source);
            let addrs: reqwest::dns::Addrs =
                Box::new(ips.into_iter().map(|ip| SocketAddr::new(ip, 0)));
            Ok(addrs)
        })
    }
}

/// Tries addresses with a 250 ms staggered head-start (Happy Eyeballs) so a blackholed address
/// does not stall the connection for 5 s before the next address is attempted.
pub(super) async fn connect_any(ips: &[IpAddr], port: u16) -> io::Result<TcpStream> {
    if ips.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            "no address to connect to",
        ));
    }
    if ips.len() == 1 {
        let s = TcpStream::connect((ips[0], port)).await?;
        let _ = s.set_nodelay(true);
        return Ok(s);
    }
    let mut set = tokio::task::JoinSet::new();
    let mut iter = ips.iter().copied();
    let mut last = None;

    let spawn_one = |set: &mut tokio::task::JoinSet<io::Result<TcpStream>>, ip: IpAddr| {
        set.spawn(async move {
            match timeout(CONNECT_ATTEMPT_TIMEOUT, TcpStream::connect((ip, port))).await {
                Ok(res) => res,
                Err(_) => Err(io::Error::new(
                    io::ErrorKind::TimedOut,
                    format!("{ip}:{port} did not answer"),
                )),
            }
        });
    };

    if let Some(first) = iter.next() {
        spawn_one(&mut set, first);
    }
    let mut next_delay = std::pin::pin!(tokio::time::sleep(HAPPY_EYEBALLS_DELAY));
    let mut has_more = true;

    loop {
        if set.is_empty() {
            if let Some(ip) = iter.next() {
                spawn_one(&mut set, ip);
                next_delay
                    .as_mut()
                    .reset(tokio::time::Instant::now() + HAPPY_EYEBALLS_DELAY);
            } else {
                break;
            }
        }
        tokio::select! {
            res = set.join_next() => match res {
                Some(Ok(Ok(s))) => {
                    set.abort_all();
                    let _ = s.set_nodelay(true);
                    return Ok(s);
                }
                Some(Ok(Err(e))) => {
                    last = Some(e);
                    // An attempt failed immediately: start the next address right away.
                    if let Some(ip) = iter.next() {
                        spawn_one(&mut set, ip);
                        next_delay
                            .as_mut()
                            .reset(tokio::time::Instant::now() + HAPPY_EYEBALLS_DELAY);
                    } else {
                        has_more = false;
                    }
                }
                Some(Err(e)) => {
                    last = Some(io::Error::other(e.to_string()));
                }
                None => break,
            },
            _ = &mut next_delay, if has_more => {
                if let Some(ip) = iter.next() {
                    spawn_one(&mut set, ip);
                    next_delay
                        .as_mut()
                        .reset(tokio::time::Instant::now() + HAPPY_EYEBALLS_DELAY);
                } else {
                    has_more = false;
                }
            }
        }
    }
    Err(last.unwrap_or_else(|| io::Error::new(io::ErrorKind::NotFound, "no address to connect to")))
}

/// Comma, space or newline separated domains; "*.corp.local", ".corp.local" and "corp.local" are the same entry.
fn parse_list(s: &str) -> Vec<String> {
    s.split([',', ' ', '\n', ';'])
        .map(|e| {
            e.trim()
                .trim_start_matches("*.")
                .trim_start_matches('.')
                .to_ascii_lowercase()
        })
        .filter(|e| !e.is_empty())
        .collect()
}

/// An entry covers itself and its subdomains; "*" covers everything.
fn matches_any(list: &[String], host: &str) -> bool {
    let h = host
        .trim_start_matches('[')
        .trim_end_matches(']')
        .trim_end_matches('.')
        .to_ascii_lowercase();
    list.iter().any(|d| {
        d == "*"
            || h == *d
            || (h.len() > d.len()
                && h.ends_with(d.as_str())
                && h.as_bytes()[h.len() - d.len() - 1] == b'.')
    })
}

// ---------- commands ----------

/// Applies Settings > Network. Pooled clients are left behind so the next send uses it.
/// Ok holds the parts that could not be turned on, as messages for Settings (empty: all good).
#[tauri::command]
pub async fn net_configure(config: NetConfig) -> Result<Vec<String>, String> {
    let (net, problems) = Net::build(&config).await;
    *NET.write().map_err(|e| e.to_string())? = Arc::new(net);
    settings_changed();
    Ok(problems)
}

#[cfg(test)]
mod tests;

#[cfg(test)]
mod live {
    use super::*;

    /// Needs the internet: cargo test net::live -- --ignored
    #[tokio::test]
    #[ignore]
    async fn secure_dns_and_check() {
        let cfg = NetConfig {
            secure_dns: true,
            ..NetConfig::default()
        };
        let (net, problems) = Net::build(&cfg).await;
        assert!(problems.is_empty(), "{problems:?}");
        let (ips, source) = net.lookup("example.com").await.unwrap();
        assert!(!ips.is_empty());
        assert_eq!(source, "Cloudflare over HTTPS");
        *NET.write().unwrap() = Arc::new(net);
        let check = probe::net_test("api.binance.com".into()).await.unwrap();
        println!("{check:#?}");
        let custom = NetConfig {
            secure_dns: true,
            provider: "custom".into(),
            doh_url: "https://dns.google/dns-query".into(),
            ..NetConfig::default()
        };
        let (net, problems) = Net::build(&custom).await;
        assert!(problems.is_empty(), "{problems:?}");
        assert_eq!(
            net.lookup("example.com").await.unwrap().1,
            "dns.google over HTTPS"
        );
    }
}
