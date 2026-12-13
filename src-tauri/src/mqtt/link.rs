//! The link to the broker: TCP, TLS, WebSocket, and why opening one failed.

use super::*;

// ---------- the link: TCP, TLS, WebSocket ----------

pub(super) trait Io: AsyncRead + AsyncWrite + Send + Unpin {}
impl<T: AsyncRead + AsyncWrite + Send + Unpin> Io for T {}

pub(super) enum Link {
    Stream(Box<dyn Io>),
    Ws(Box<tokio_tungstenite::WebSocketStream<Box<dyn Io>>>),
}

impl Link {
    /// Waits for more bytes and adds them to `buf`. Ok(false) when the broker closed the link.
    /// Safe to cancel: a read that hasn't finished took nothing.
    pub(super) async fn read(&mut self, buf: &mut Vec<u8>) -> io::Result<bool> {
        match self {
            Link::Stream(s) => {
                let mut chunk = [0u8; 16 * 1024];
                let n = s.read(&mut chunk).await?;
                buf.extend_from_slice(&chunk[..n]);
                Ok(n > 0)
            }
            Link::Ws(ws) => {
                loop {
                    match ws.next().await {
                        None | Some(Ok(WsFrame::Close(_))) => return Ok(false),
                        Some(Ok(WsFrame::Binary(b))) => {
                            buf.extend_from_slice(&b);
                            return Ok(true);
                        }
                        Some(Ok(WsFrame::Text(_))) => return Err(io::Error::other(
                            "the broker sent a text frame; MQTT over WebSocket uses binary frames",
                        )),
                        Some(Ok(_)) => continue,
                        Some(Err(e)) => return Err(io::Error::other(e.to_string())),
                    }
                }
            }
        }
    }

    pub(super) async fn write(&mut self, bytes: Vec<u8>) -> io::Result<()> {
        match self {
            Link::Stream(s) => {
                s.write_all(&bytes).await?;
                s.flush().await
            }
            Link::Ws(ws) => ws
                .send(WsFrame::Binary(bytes.into()))
                .await
                .map_err(|e| io::Error::other(e.to_string())),
        }
    }

    pub(super) async fn shutdown(&mut self) {
        match self {
            Link::Stream(s) => {
                let _ = s.shutdown().await;
            }
            Link::Ws(ws) => {
                let _ = tokio_tungstenite::WebSocketStream::close(ws, None).await;
            }
        }
    }
}

/// Why the connection never got to the broker's yes.
#[derive(Debug)]
pub(super) struct Failure {
    pub(super) stage: &'static str,
    pub(super) message: String,
    pub(super) hint: Option<String>,
    pub(super) code: Option<u8>,
}

impl Failure {
    pub(super) fn new(stage: &'static str, message: impl Into<String>) -> Self {
        Self {
            stage,
            message: message.into(),
            hint: None,
            code: None,
        }
    }
}

/// TCP through Settings > Network, TLS with Settings > Certificates, then the WebSocket upgrade.
pub(super) async fn open_link(t: &Target, opts: &Opts) -> Result<(Link, Option<String>), Failure> {
    let within = |what: &str| format!("Timed out after {} ms {what}", opts.timeout.as_millis());
    let net = crate::net::current();
    // the address the name resolved to, for the Connection tab (not when a proxy resolves it)
    let ip = if net.proxy_for(&t.host).is_none() {
        net.lookup(&t.host)
            .await
            .ok()
            .and_then(|(ips, _)| ips.first().map(|i| i.to_string()))
    } else {
        None
    };
    let tcp = tokio::time::timeout(opts.timeout, net.connect(&t.host, t.port))
        .await
        .map_err(|_| Failure::new("connect", within("connecting")))?
        .map_err(|e| Failure::new("connect", e.to_string()))?;
    let _ = tcp.set_nodelay(true);
    let io: Box<dyn Io> = if t.tls {
        let config = crate::certs::tls_config(opts.insecure, &t.host, t.port)
            .map_err(|e| Failure::new("tls", e))?;
        let name = rustls::pki_types::ServerName::try_from(t.host.clone())
            .map_err(|e| Failure::new("tls", e.to_string()))?;
        let tls = tokio::time::timeout(
            opts.timeout,
            tokio_rustls::TlsConnector::from(std::sync::Arc::new(config)).connect(name, tcp),
        )
        .await
        .map_err(|_| Failure::new("tls", within("in the TLS handshake")))?
        .map_err(|e| Failure::new("tls", e.to_string()))?;
        Box::new(tls)
    } else {
        Box::new(tcp)
    };
    if !t.ws {
        return Ok((Link::Stream(io), ip));
    }
    let url = format!(
        "{}://{}{}",
        if t.tls { "wss" } else { "ws" },
        t.addr(),
        t.path
    );
    let mut req = url
        .as_str()
        .into_client_request()
        .map_err(|e| Failure::new("ws", e.to_string()))?;
    req.headers_mut().insert(
        "Sec-WebSocket-Protocol",
        tungstenite::http::HeaderValue::from_static("mqtt"),
    );
    // frames as big as the packets CONNECT says we take
    let config = tungstenite::protocol::WebSocketConfig::default()
        .max_frame_size(Some(MAX_IN + 16))
        .max_message_size(Some(MAX_IN + 16));
    let (ws, _) = tokio::time::timeout(
        opts.timeout,
        tokio_tungstenite::client_async_with_config(req, io, Some(config)),
    )
    .await
    .map_err(|_| Failure::new("ws", within("in the WebSocket upgrade")))?
    .map_err(|e| match e {
        tungstenite::Error::Http(res) => Failure::new(
            "ws",
            format!("The server answered the upgrade with HTTP {}", res.status()),
        ),
        other => Failure::new("ws", other.to_string()),
    })?;
    Ok((Link::Ws(Box::new(ws)), ip))
}

/// What to do about a failure, in plain words.
pub(super) fn hint_for(f: &Failure, t: &Target, opts: &Opts) -> Option<String> {
    let lower = f.message.to_ascii_lowercase();
    let v5 = opts.version == Version::V5;
    match f.stage {
        "connect" => {
            if lower.contains("refused") {
                Some(format!(
                    "Nothing is listening on port {}. MQTT usually listens on 1883, MQTT over TLS on 8883, WebSocket on 8083 or 9001.",
                    t.port
                ))
            } else if lower.contains("not found")
                || lower.contains("nodename")
                || lower.contains("no address")
                || lower.contains("failed to lookup")
            {
                Some(if t.host.contains('.') {
                    "The name doesn't resolve from this Mac. Intranet hosts need the VPN, or add the domain to Settings › Network › Always use system DNS for.".into()
                } else {
                    "The name doesn't resolve from this Mac. A name like this is often a Docker container name.".into()
                })
            } else {
                None
            }
        }
        "tls" => {
            if lower.contains("corrupt")
                || lower.contains("invalidcontenttype")
                || lower.contains("record overflow")
                || lower.contains("eof")
            {
                Some(format!("The broker doesn't speak TLS on port {}. Use {} for this port, or the broker's TLS port.", t.port, if t.ws { "ws://" } else { "mqtt://" }))
            } else {
                crate::certs::tls_hint(&f.message).map(str::to_string)
            }
        }
        "ws" => {
            if lower.contains("subprotocol") {
                Some("The server didn't agree to speak MQTT over this WebSocket. Check the path: brokers usually serve it at /mqtt.".into())
            } else if lower.contains("http 404") {
                Some(format!(
                    "No WebSocket endpoint at {}. Many brokers use /mqtt.",
                    t.path
                ))
            } else if lower.contains("http ") {
                Some("The server answered with plain HTTP. Check the port and path of the broker's WebSocket listener.".into())
            } else if lower.contains("invalidcontenttype") || lower.contains("corrupt") {
                Some("This port doesn't speak WebSocket. For a plain MQTT port use mqtt:// or mqtts://.".into())
            } else {
                None
            }
        }
        "mqtt" => Some(if lower.contains("closed") {
            if v5 {
                "The broker hung up before answering. It may only speak MQTT 3.1.1 (switch the version in Settings), or want TLS (mqtts://).".into()
            } else if !t.ws {
                "The broker hung up before answering. It may want TLS (mqtts://), or this may be a WebSocket port (ws://).".into()
            } else {
                "The broker hung up before answering. Check the version in Settings and the WebSocket path.".into()
            }
        } else if lower.contains("timed out") {
            "The port took the connection but never answered as an MQTT broker. Check the port, and TLS (mqtts://) or WebSocket (ws://).".into()
        } else {
            "This doesn't look like an MQTT broker. If it's a WebSocket port, use ws:// or wss://; if it wants TLS, mqtts://.".into()
        }),
        "refused" => {
            let c = f.code.unwrap_or(0);
            Some(match (v5, c) {
                (true, 0x84) | (false, 1) | (true, 0x01) => {
                    if v5 {
                        "The broker doesn't speak MQTT 5. Set the version to 3.1.1 in Settings.".into()
                    } else {
                        "The broker refused MQTT 3.1.1. Try 5.0 in Settings.".into()
                    }
                }
                (true, 0x85) | (false, 2) => "The broker didn't accept the client ID. Leave Client ID empty in Settings for a random one, or use one the broker allows.".into(),
                (true, 0x86) | (false, 4) => "The connection worked; the username or password did not. Check them in Auth.".into(),
                // Mosquitto answers a wrong password with Not authorized, so this one covers both
                (true, 0x87) | (false, 5) => "The broker said no to this login: the username or password is wrong, or this user may not connect. Check Auth.".into(),
                (true, 0x8C) => "The broker wants enhanced authentication (MQTT 5 AUTH), which voidHTTP doesn't do yet.".into(),
                (true, 0x8A) => "The broker banned this client.".into(),
                (true, 0x88) | (true, 0x89) | (false, 3) => "The broker is up but not taking connections now. Try again later.".into(),
                (true, 0x9C) | (true, 0x9D) => "The broker sent you to another server (see the message).".into(),
                (true, 0x9F) => "Too many connections in a short time. Wait a moment and connect again.".into(),
                _ => return None,
            })
        }
        _ => None,
    }
}
