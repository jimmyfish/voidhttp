//! Connections to brokers: options from the request, opening a link, and why one failed.

use super::*;

// ---------- connections ----------

pub(super) trait Io: AsyncRead + AsyncWrite + Send + Unpin {}
impl<T: AsyncRead + AsyncWrite + Send + Unpin> Io for T {}

pub(super) type Conn = Arc<Messenger<Box<dyn Io>>>;
/// A leader, its connection, and the partitions (with their positions) one fetch asks it for.
pub(super) type FetchJob = (i32, Option<Conn>, Vec<(i32, i64)>);

/// Everything a broker connection needs, from the request and Settings.
pub(super) struct Opts {
    pub(super) client_id: Arc<str>,
    pub(super) sasl: Option<(String, String, String)>,
    pub(super) tls: bool,
    pub(super) insecure: bool,
    pub(super) acks: i16,
    pub(super) compression: RecordBatchCompression,
    pub(super) timeout: Duration,
}

impl Opts {
    pub(super) fn from(r: &KafkaRequest) -> Result<Self, String> {
        let mech = r.sasl.trim().to_ascii_lowercase();
        let sasl = match mech.as_str() {
            "" | "none" => None,
            "plain" | "scram-sha-256" | "scram-sha-512" => {
                Some((mech, r.username.clone(), r.password.clone()))
            }
            other => return Err(format!("Unknown SASL mechanism: {other}")),
        };
        let compression = match r.compression.as_str() {
            "gzip" => RecordBatchCompression::Gzip,
            "lz4" => RecordBatchCompression::Lz4,
            "snappy" => RecordBatchCompression::Snappy,
            "zstd" => RecordBatchCompression::Zstd,
            _ => RecordBatchCompression::NoCompression,
        };
        let id = r.client_id.trim();
        Ok(Self {
            client_id: Arc::from(if id.is_empty() { "voidhttp" } else { id }),
            sasl,
            tls: r.tls,
            insecure: r.insecure,
            acks: match r.acks {
                0 => 0,
                1 => 1,
                _ => -1,
            },
            compression,
            timeout: if r.timeout_ms > 0 {
                Duration::from_millis(r.timeout_ms)
            } else {
                DEFAULT_TIMEOUT
            },
        })
    }

    pub(super) fn sasl_label(&self) -> Option<String> {
        self.sasl.as_ref().map(|(m, _, _)| m.to_ascii_uppercase())
    }

    fn sasl_config(&self) -> Option<SaslConfig> {
        let (m, u, p) = self.sasl.as_ref()?;
        let c = Credentials::new(u.clone(), p.clone());
        Some(match m.as_str() {
            "plain" => SaslConfig::Plain(c),
            "scram-sha-256" => SaslConfig::ScramSha256(c),
            _ => SaslConfig::ScramSha512(c),
        })
    }
}

/// Why a connection to one broker failed, and at which step.
pub(super) struct Failure {
    pub(super) stage: &'static str,
    pub(super) broker: Option<String>,
    pub(super) message: String,
    pub(super) hint: Option<String>,
    pub(super) topics: Vec<String>,
}

impl Failure {
    pub(super) fn new(
        stage: &'static str,
        broker: Option<String>,
        message: impl Into<String>,
        hint: Option<String>,
    ) -> Self {
        Self {
            stage,
            broker,
            message: message.into(),
            hint,
            topics: Vec::new(),
        }
    }

    pub(super) fn event(self, started: Instant) -> KafkaEvent {
        KafkaEvent::Failed {
            stage: self.stage,
            broker: self.broker,
            message: self.message,
            hint: self.hint,
            topics: self.topics,
            elapsed_ms: started.elapsed().as_millis() as u64,
        }
    }
}

/// One broker connection: TCP through Settings > Network, TLS with Settings > Certificates,
/// the API version handshake, then the SASL login.
pub(super) async fn open(opts: &Opts, host: &str, port: u16) -> Result<Conn, Failure> {
    let addr = format!("{host}:{port}");
    let step = |stage: &'static str, e: String| {
        Failure::new(
            stage,
            Some(addr.clone()),
            e.clone(),
            hint_for(stage, &e, opts, host),
        )
    };
    let within = |what: &str| format!("Timed out after {} ms {what}", opts.timeout.as_millis());

    let tcp = tokio::time::timeout(opts.timeout, crate::net::current().connect(host, port))
        .await
        .map_err(|_| step("connect", within("connecting")))?
        .map_err(|e| step("connect", e.to_string()))?;
    let _ = tcp.set_nodelay(true);
    let io: Box<dyn Io> = if opts.tls {
        let config =
            crate::certs::tls_config(opts.insecure, host, port).map_err(|e| step("tls", e))?;
        let name =
            rustls::pki_types::ServerName::try_from(host.trim_matches(['[', ']']).to_string())
                .map_err(|e| step("tls", e.to_string()))?;
        let tls = tokio::time::timeout(
            opts.timeout,
            tokio_rustls::TlsConnector::from(Arc::new(config)).connect(name, tcp),
        )
        .await
        .map_err(|_| step("tls", within("in the TLS handshake")))?
        .map_err(|e| step("tls", e.to_string()))?;
        Box::new(tls)
    } else {
        Box::new(tcp)
    };

    let mut m = Messenger::new(io, MAX_FRAME, opts.client_id.clone());
    tokio::time::timeout(opts.timeout, m.sync_versions())
        .await
        .map_err(|_| step("connect", within("waiting for the broker to answer")))?
        .map_err(|e| step("connect", e.to_string()))?;
    if let Some(sasl) = opts.sasl_config() {
        tokio::time::timeout(opts.timeout, m.do_sasl(sasl))
            .await
            .map_err(|_| step("sasl", within("in the SASL login")))?
            .map_err(|e| step("sasl", e.to_string()))?;
    }
    Ok(Arc::new(m))
}

/// What to do about a failure, in plain words.
fn hint_for(stage: &str, e: &str, opts: &Opts, host: &str) -> Option<String> {
    let lower = e.to_ascii_lowercase();
    match stage {
        "tls" => {
            if lower.contains("corrupt")
                || lower.contains("invalidcontenttype")
                || lower.contains("record overflow")
            {
                Some("The broker doesn't speak TLS on this port. Turn TLS off in Auth, or use the broker's TLS port.".into())
            } else {
                crate::certs::tls_hint(e).map(str::to_string)
            }
        }
        "sasl" => Some(if e.contains("SaslAuthenticationFailed") {
            "The connection worked; the username or password did not.".into()
        } else if lower.contains("unsupported sasl mechanism")
            || e.contains("UnsupportedSaslMechanism")
        {
            format!(
                "The broker doesn't offer {}. Pick the mechanism the cluster uses in Auth.",
                opts.sasl_label().unwrap_or_default()
            )
        } else if e.contains("IllegalSaslState") {
            "The broker isn't set up for SASL on this port. Set the mechanism to None in Auth, or use the SASL port.".into()
        } else {
            "The SASL login did not finish. Check the mechanism, username and password in Auth."
                .into()
        }),
        _ => {
            if lower.contains("refused") {
                Some("Nothing is listening there. Check the host and port of the broker.".into())
            } else if lower.contains("not found")
                || lower.contains("nodename")
                || lower.contains("no address")
                || lower.contains("failed to lookup")
            {
                Some(if host.contains('.') {
                    "The name doesn't resolve from this Mac. Intranet hosts need the VPN, or add the domain to Settings › Network › Always use system DNS for.".into()
                } else {
                    "The name doesn't resolve from this Mac. A name like this is often a Docker container name.".into()
                })
            } else if !opts.tls
                && (lower.contains("eof")
                    || lower.contains("reset")
                    || lower.contains("too large")
                    || lower.contains("poisoned"))
            {
                Some("The broker closed the connection. It may want TLS or a SASL login: check Auth.".into())
            } else if opts.tls
                && (lower.contains("eof") || lower.contains("reset"))
                && opts.sasl.is_none()
            {
                Some(
                    "The broker closed the connection. It may want a SASL login: check Auth."
                        .into(),
                )
            } else {
                None
            }
        }
    }
}

/// host:port list from what was typed. A missing port means 9092.
pub(super) fn parse_brokers(raw: &str) -> Result<Vec<(String, u16)>, String> {
    let mut out = Vec::new();
    for part in raw
        .split([',', ' ', '\n', '\t', ';'])
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let part = part
            .trim_start_matches("kafka://")
            .trim_start_matches("PLAINTEXT://")
            .trim_start_matches("SSL://")
            .trim_end_matches('/');
        let (host, port) = if let Some(rest) = part.strip_prefix('[') {
            // [v6]:port
            let (h, p) = rest
                .split_once(']')
                .ok_or_else(|| format!("Bad broker address: {part}"))?;
            (h.to_string(), p.trim_start_matches(':'))
        } else {
            match part.rsplit_once(':') {
                Some((h, p)) if !h.contains(':') => (h.to_string(), p),
                _ => (part.to_string(), ""),
            }
        };
        let port = if port.is_empty() {
            9092
        } else {
            port.parse::<u16>()
                .map_err(|_| format!("Bad port in broker address: {part}"))?
        };
        if host.is_empty() {
            return Err(format!("Bad broker address: {part}"));
        }
        out.push((host, port));
    }
    if out.is_empty() {
        return Err("Enter at least one broker, host:port".into());
    }
    Ok(out)
}
