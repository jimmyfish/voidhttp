//! Pooled `reqwest::Client` cache, cookie jars, and in-flight cancellation registry.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};

use reqwest::{redirect, Client};
use tokio_util::sync::CancellationToken;

use super::types::ClientOpts;
use crate::common::USER_AGENT;
use crate::cookies::{CookieScope, Jars};
use crate::session::Registry;
use crate::timing::{self, Hop};

/// the options, the id of the client certificate in use, the cookie jar with its switches, and the
/// settings generation (`net::generation`) the client was built with
type ClientKey = (ClientOpts, Option<String>, CookieScope, u64);

/// Shared HTTP state: pooled clients, cookie jars and in-flight cancellation tokens.
pub struct HttpState {
    pub(crate) cookies: Arc<Jars>,
    clients: Mutex<HashMap<ClientKey, Client>>,
    pub(super) inflight: Registry<CancellationToken>,
}

impl Default for HttpState {
    fn default() -> Self {
        Self {
            cookies: Arc::new(Jars::default()),
            clients: Mutex::new(HashMap::new()),
            inflight: Registry::default(),
        }
    }
}

impl HttpState {
    /// Drops the pooled clients of cookie jar `jar` (its collection was deleted).
    pub(crate) fn drop_jar_clients(&self, jar: &str) {
        if let Ok(mut clients) = self.clients.lock() {
            clients.retain(|(_, _, scope, _), _| scope.jar != jar);
        }
    }

    /// One pooled client per (follow_redirects, insecure, HTTP/1.1 only, client certificate, cookie scope)
    /// combination so keep-alive connections are reused across sends. TLS comes from Settings > Certificates.
    /// `http1`: NTLM's three messages must share one connection, which HTTP/2 multiplexing would not promise.
    pub(crate) async fn client(
        &self,
        opts: ClientOpts,
        url: &reqwest::Url,
        cookies: &CookieScope,
    ) -> Result<Client, String> {
        let ClientOpts {
            follow_redirects,
            insecure,
            http1,
        } = opts;
        let host = url
            .host_str()
            .unwrap_or_default()
            .trim_matches(['[', ']'])
            .to_string();
        let port = url.port_or_known_default().unwrap_or(443);
        let generation = crate::net::generation();
        let key: ClientKey = (
            opts,
            crate::certs::client_id_for(&host, port),
            cookies.clone(),
            generation,
        );
        {
            let clients = self.clients.lock().map_err(|e| e.to_string())?;
            if let Some(c) = clients.get(&key) {
                return Ok(c.clone());
            }
        }
        // Build TLS config and load the cookie jar off the async worker thread and outside the
        // client-pool mutex so slow keychain/file I/O never stalls other requests.
        let cookies_arc = self.cookies.clone();
        let cookie_scope = cookies.clone();
        let (mut tls, cookie_provider) = tokio::task::spawn_blocking(move || {
            let tls = crate::certs::tls_config(insecure, &host, port)?;
            let provider = cookies_arc.provider(&cookie_scope);
            Ok::<_, String>((tls, provider))
        })
        .await
        .map_err(|e| format!("failed to build HTTP client: {e}"))??;

        // reqwest leaves ALPN to a preconfigured rustls config
        tls.alpn_protocols = if http1 {
            vec![b"http/1.1".to_vec()]
        } else {
            vec![b"h2".to_vec(), b"http/1.1".to_vec()]
        };
        // rustls' default session cache and no key log, each with a timing stamp (timing.rs)
        tls.resumption = rustls::client::Resumption::store(Arc::new(timing::TimedSessions::new()));
        tls.key_log = Arc::new(timing::TlsVersionLog);
        let policy = if follow_redirects {
            // reqwest's limited(10), plus a timing stamp for each redirect it follows
            redirect::Policy::custom(|attempt| {
                if attempt.previous().len() >= 10 {
                    attempt.error("too many redirects")
                } else {
                    timing::hop(Hop::Redirect);
                    attempt.follow()
                }
            })
        } else {
            redirect::Policy::none()
        };
        let mut builder = Client::builder()
            .user_agent(USER_AGENT)
            .redirect(policy)
            .tls_backend_preconfigured(tls)
            .connector_layer(timing::ConnectLayer)
            .cookie_provider(cookie_provider);
        if http1 {
            builder = builder.http1_only();
        }
        let client = crate::net::current()
            .apply(builder)?
            .build()
            .map_err(|e| format!("failed to build HTTP client: {e}"))?;

        let mut clients = self.clients.lock().map_err(|e| e.to_string())?;
        if let Some(existing) = clients.get(&key) {
            return Ok(existing.clone());
        }
        // clients of older settings are never asked for again
        clients.retain(|k, _| k.3 == generation);
        clients.insert(key, client.clone());
        Ok(client)
    }
}
