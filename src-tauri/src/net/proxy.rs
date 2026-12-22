//! SOCKS5 and HTTP CONNECT proxy parsing and tunneling.

use std::io;

use base64::Engine;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
};
use tokio_socks::tcp::Socks5Stream;

const MAX_CONNECT_HEAD: usize = 8 * 1024;

#[derive(Clone, Copy, PartialEq)]
pub(super) enum ProxyKind {
    Socks5,
    Http,
}

pub struct Proxy {
    pub(super) kind: ProxyKind,
    pub(super) host: String,
    pub(super) port: u16,
    pub(super) auth: Option<(String, String)>,
    /// as typed, for reqwest: socks5h://… lets the proxy look up names, so blocked DNS never matters
    pub(super) url: String,
}

impl Proxy {
    pub(super) fn kind_label(&self) -> &'static str {
        match self.kind {
            ProxyKind::Socks5 => "SOCKS5",
            ProxyKind::Http => "HTTP",
        }
    }

    /// Opens a tunnel to host:port through the proxy. The proxy looks the name up itself.
    pub async fn tunnel(&self, host: &str, port: u16) -> io::Result<TcpStream> {
        let host = host.trim_start_matches('[').trim_end_matches(']');
        let stream = TcpStream::connect((self.host.as_str(), self.port))
            .await
            .map_err(|e| {
                io::Error::new(
                    e.kind(),
                    format!(
                        "{} proxy at {}:{} is not reachable: {e}",
                        self.kind_label(),
                        self.host,
                        self.port
                    ),
                )
            })?;
        let _ = stream.set_nodelay(true);
        match self.kind {
            ProxyKind::Socks5 => {
                let target = (host, port);
                let res = match &self.auth {
                    Some((user, pass)) => {
                        Socks5Stream::connect_with_password_and_socket(stream, target, user, pass)
                            .await
                    }
                    None => Socks5Stream::connect_with_socket(stream, target).await,
                };
                res.map(Socks5Stream::into_inner)
                    .map_err(|e| io::Error::other(format!("SOCKS5 proxy: {e}")))
            }
            ProxyKind::Http => http_connect(stream, host, port, self.auth.as_ref()).await,
        }
    }
}

/// HTTP CONNECT: ask the proxy for a raw tunnel, read its answer head using `peek` + `read_exact`
/// so no tunnel payload bytes after `\r\n\r\n` are consumed, and keep the socket.
async fn http_connect(
    mut stream: TcpStream,
    host: &str,
    port: u16,
    auth: Option<&(String, String)>,
) -> io::Result<TcpStream> {
    let authority = if host.contains(':') {
        format!("[{host}]:{port}")
    } else {
        format!("{host}:{port}")
    };
    let auth = auth
        .map(|(u, p)| {
            format!(
                "Proxy-Authorization: Basic {}\r\n",
                base64::engine::general_purpose::STANDARD.encode(format!("{u}:{p}"))
            )
        })
        .unwrap_or_default();
    stream
        .write_all(
            format!("CONNECT {authority} HTTP/1.1\r\nHost: {authority}\r\n{auth}\r\n").as_bytes(),
        )
        .await?;

    let mut head = Vec::with_capacity(256);
    let mut buf = [0u8; 4096];
    loop {
        let n = stream.peek(&mut buf).await?;
        if n == 0 {
            return Err(io::Error::new(
                io::ErrorKind::UnexpectedEof,
                "HTTP proxy closed the connection during CONNECT",
            ));
        }
        // Include up to 3 trailing bytes of `head` so a `\r\n\r\n` split across packets is found.
        let tail_start = head.len().saturating_sub(3);
        let tail_len = head.len() - tail_start;
        let mut combined = Vec::with_capacity(tail_len + n);
        combined.extend_from_slice(&head[tail_start..]);
        combined.extend_from_slice(&buf[..n]);
        if let Some(pos) = combined.windows(4).position(|w| w == b"\r\n\r\n") {
            let need = pos + 4 - tail_len;
            if head.len() + need > MAX_CONNECT_HEAD {
                return Err(io::Error::other(
                    "HTTP proxy sent an oversized answer to CONNECT",
                ));
            }
            let start = head.len();
            head.resize(start + need, 0);
            stream.read_exact(&mut head[start..]).await?;
            break;
        }
        if head.len() + n > MAX_CONNECT_HEAD {
            return Err(io::Error::other(
                "HTTP proxy sent an oversized answer to CONNECT",
            ));
        }
        let start = head.len();
        head.resize(start + n, 0);
        stream.read_exact(&mut head[start..]).await?;
    }

    let text = String::from_utf8_lossy(&head);
    let status = text.lines().next().unwrap_or("").trim();
    if status.split_whitespace().nth(1) == Some("200") {
        Ok(stream)
    } else {
        Err(io::Error::other(format!(
            "HTTP proxy refused the tunnel: {status}"
        )))
    }
}

/// "host:port" or "user:pass@host:port"; a bare host gets the usual port of its kind.
pub(super) fn parse_proxy(kind: ProxyKind, raw: &str) -> Result<Proxy, String> {
    let raw = raw.trim();
    let raw = raw
        .split_once("://")
        .map_or(raw, |(_, rest)| rest)
        .trim_end_matches('/');
    if raw.is_empty() {
        return Err("enter the proxy address".into());
    }
    let (auth, hostport) = match raw.rsplit_once('@') {
        Some((userinfo, hp)) => {
            let (u, p) = userinfo.split_once(':').unwrap_or((userinfo, ""));
            (Some((u.to_string(), p.to_string())), hp)
        }
        None => (None, raw),
    };
    let default_port = if kind == ProxyKind::Socks5 {
        1080
    } else {
        8080
    };
    let (host, port) = match hostport.rsplit_once(':') {
        Some((h, p)) if !h.ends_with(':') && !p.contains(']') => (
            h.to_string(),
            p.parse::<u16>()
                .map_err(|_| format!("\"{p}\" is not a port"))?,
        ),
        _ => (hostport.to_string(), default_port),
    };
    let host = host
        .trim_start_matches('[')
        .trim_end_matches(']')
        .to_string();
    if host.is_empty() {
        return Err("the proxy address has no host".into());
    }
    let scheme = if kind == ProxyKind::Socks5 {
        "socks5h"
    } else {
        "http"
    };
    let url = format!("{scheme}://{raw}");
    Ok(Proxy {
        kind,
        host,
        port,
        auth,
        url,
    })
}
