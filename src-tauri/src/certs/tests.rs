use std::fs;

use rustls::pki_types::{PrivateKeyDer, PrivatePkcs8KeyDer, ServerName};

use super::load::*;
use super::*;

fn entry(host: &str, port: Option<u16>) -> ClientCert {
    ClientCert {
        id: host.into(),
        host: host.into(),
        port,
        format: CertFormat::Pem,
        ..Default::default()
    }
}

#[test]
fn host_matching_prefers_exact_host_and_set_port() {
    let certs = Certs {
        roots: Arc::new(RootCertStore::empty()),
        pinned: Arc::default(),
        clients: vec![
            entry("*.dev.local", None),
            entry("api.dev.local", None),
            entry("api.dev.local", Some(8443)),
        ],
        loaded: Mutex::new(HashMap::new()),
    };
    let pick = |h: &str, p: u16| certs.client_for(h, p).map(|c| (c.host.clone(), c.port));
    assert_eq!(
        pick("api.dev.local", 8443),
        Some(("api.dev.local".into(), Some(8443)))
    );
    assert_eq!(
        pick("API.dev.local", 443),
        Some(("api.dev.local".into(), None))
    );
    assert_eq!(
        pick("web.dev.local", 443),
        Some(("*.dev.local".into(), None))
    );
    assert_eq!(pick("dev.local", 443), None);
    assert_eq!(pick("evil-dev.local", 443), None);
    assert_eq!(pick("example.com", 443), None);
}

#[test]
fn a_private_key_is_not_taken_for_a_ca() {
    let key = b"-----BEGIN PRIVATE KEY-----\nMC4CAQAwBQYDK2VwBCIEIHZ8\n-----END PRIVATE KEY-----\n";
    assert_eq!(certs_in(key).unwrap_err(), NOT_A_CERT_KEY);
    let enc = b"-----BEGIN ENCRYPTED PRIVATE KEY-----\nAAAA\n-----END ENCRYPTED PRIVATE KEY-----\n";
    assert_eq!(certs_in(enc).unwrap_err(), NOT_A_CERT_KEY);
    assert_eq!(certs_in(b"hello").unwrap_err(), NO_CERT);
}

#[test]
fn tls_failures_point_to_settings() {
    assert!(tls_hint("invalid peer certificate: UnknownIssuer")
        .unwrap()
        .contains("Add that CA"));
    assert!(tls_hint("received fatal alert: CertificateRequired")
        .unwrap()
        .contains("client certificate"));
    assert_eq!(tls_hint("connection refused"), None);
}

/// A dev CA, a localhost server certificate and a client certificate, all signed by the CA.
struct Pki {
    ca_pem: String,
    server_chain: Vec<CertificateDer<'static>>,
    server_key: PrivateKeyDer<'static>,
    client_pem: String,
    client_key_pem: String,
    client_der: CertificateDer<'static>,
    client_key_der: Vec<u8>,
}

fn pki() -> Pki {
    use rcgen::{BasicConstraints, CertificateParams, DnType, IsCa, Issuer, KeyPair};
    let mut ca_params = CertificateParams::new(Vec::<String>::new()).unwrap();
    ca_params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    ca_params
        .distinguished_name
        .push(DnType::CommonName, "voidHTTP Test CA");
    let ca_key = KeyPair::generate().unwrap();
    let ca = ca_params.self_signed(&ca_key).unwrap();
    let issuer = Issuer::new(ca_params, &ca_key);

    let server_key = KeyPair::generate().unwrap();
    let server = CertificateParams::new(vec!["localhost".to_string()])
        .unwrap()
        .signed_by(&server_key, &issuer)
        .unwrap();

    let mut client_params = CertificateParams::new(Vec::<String>::new()).unwrap();
    client_params
        .distinguished_name
        .push(DnType::CommonName, "amarbank-dev");
    let client_key = KeyPair::generate().unwrap();
    let client = client_params.signed_by(&client_key, &issuer).unwrap();

    Pki {
        ca_pem: ca.pem(),
        server_chain: vec![server.der().clone()],
        server_key: PrivatePkcs8KeyDer::from(server_key.serialize_der()).into(),
        client_pem: client.pem(),
        client_key_pem: client_key.serialize_pem(),
        client_der: client.der().clone(),
        client_key_der: client_key.serialize_der(),
    }
}

/// One TLS connection to a localhost server that requires a client certificate from the test CA.
/// Ok holds the client certificate's common name as the server saw it.
async fn handshake(pki: &Pki) -> Result<String, String> {
    use rustls::server::WebPkiClientVerifier;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    let mut roots = RootCertStore::empty();
    roots.add_parsable_certificates(certs_in(pki.ca_pem.as_bytes()).unwrap());
    let verifier = WebPkiClientVerifier::builder_with_provider(Arc::new(roots), provider())
        .build()
        .unwrap();
    let server = rustls::ServerConfig::builder_with_provider(provider())
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_client_cert_verifier(verifier)
        .with_single_cert(pki.server_chain.clone(), pki.server_key.clone_key())
        .unwrap();
    let acceptor = tokio_rustls::TlsAcceptor::from(Arc::new(server));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let serve = tokio::spawn(async move {
        let (tcp, _) = listener.accept().await.unwrap();
        let mut tls = acceptor.accept(tcp).await.map_err(|e| e.to_string())?;
        let peer = tls
            .get_ref()
            .1
            .peer_certificates()
            .and_then(|c| c.first())
            .and_then(summarize)
            .map(|s| s.name);
        tls.write_all(b"ok").await.map_err(|e| e.to_string())?;
        tls.shutdown().await.ok();
        peer.ok_or_else(|| "no client certificate".to_string())
    });

    let client = async {
        let config = tls_config(false, "localhost", port)?;
        let tcp = tokio::net::TcpStream::connect(("127.0.0.1", port))
            .await
            .map_err(|e| e.to_string())?;
        let name = ServerName::try_from("localhost").unwrap();
        let mut tls = tokio_rustls::TlsConnector::from(Arc::new(config))
            .connect(name, tcp)
            .await
            .map_err(|e| e.to_string())?;
        let mut buf = Vec::new();
        tls.read_to_end(&mut buf).await.map_err(|e| e.to_string())?;
        Ok::<_, String>(buf)
    };
    let client = client.await;
    if client.is_err() && !serve.is_finished() {
        // the client may have failed before connecting; the server would wait forever
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
        serve.abort();
    }
    let served = serve
        .await
        .unwrap_or_else(|_| Err("never connected".into()));
    match (client, served) {
        (Ok(buf), Ok(name)) if buf == b"ok" => Ok(name),
        (Err(e), _) => Err(format!("client: {e}")),
        (_, Err(e)) => Err(format!("server: {e}")),
        (Ok(_), Ok(_)) => Err("no reply".into()),
    }
}

fn configure(config: &CertConfig) {
    *CERTS.write().unwrap() = Arc::new(Certs::build(config));
}

#[tokio::test]
async fn a_dev_ca_and_a_client_certificate_reach_a_mutual_tls_server() {
    let pki = pki();
    let dir = std::env::temp_dir().join(format!("voidhttp-certs-{}", std::process::id()));
    fs::create_dir_all(&dir).unwrap();
    let file = |name: &str, body: &str| {
        let p = dir.join(name);
        fs::write(&p, body).unwrap();
        p.to_string_lossy().into_owned()
    };
    let ca = file("rootCA.pem", &pki.ca_pem);
    let crt = file("client.crt", &pki.client_pem);
    let key = file("client.key", &pki.client_key_pem);
    let both = file(
        "client-both.pem",
        &format!("{}{}", pki.client_pem, pki.client_key_pem),
    );
    let entry = |cert: &str, key: &str| ClientCert {
        id: "voidhttp-test-no-keychain-item".into(),
        host: "localhost".into(),
        port: None,
        format: CertFormat::Pem,
        cert: cert.into(),
        key: key.into(),
        pfx: String::new(),
    };

    // the public CAs alone don't know the dev CA
    configure(&CertConfig::default());
    let err = handshake(&pki).await.unwrap_err();
    assert!(err.contains("UnknownIssuer"), "{err}");

    // the CA file switched off: still unknown
    configure(&CertConfig {
        ca_enabled: false,
        ca_files: vec![ca.clone()],
        clients: vec![],
    });
    assert!(handshake(&pki).await.unwrap_err().contains("UnknownIssuer"));

    // CA trusted, but no client certificate: the server refuses
    configure(&CertConfig {
        ca_enabled: true,
        ca_files: vec![ca.clone()],
        clients: vec![],
    });
    assert!(handshake(&pki).await.is_err());

    // CA trusted and a client certificate for localhost, key in its own file or in the same one
    for (c, k) in [(crt.as_str(), key.as_str()), (both.as_str(), "")] {
        configure(&CertConfig {
            ca_enabled: true,
            ca_files: vec![ca.clone()],
            clients: vec![entry(c, k)],
        });
        assert_eq!(handshake(&pki).await, Ok("amarbank-dev".into()));
    }

    // a key that belongs to another certificate
    let other = file(
        "other.key",
        &rcgen::KeyPair::generate().unwrap().serialize_pem(),
    );
    configure(&CertConfig {
        ca_enabled: true,
        ca_files: vec![ca.clone()],
        clients: vec![entry(&crt, &other)],
    });
    let err = handshake(&pki).await.unwrap_err();
    assert!(err.contains("does not match"), "{err}");

    configure(&CertConfig::default());
    let _ = fs::remove_dir_all(&dir);
}

/// One TLS connection to a localhost server using `chain`, no client certificate asked.
async fn plain_handshake(
    chain: Vec<CertificateDer<'static>>,
    key: PrivateKeyDer<'static>,
) -> Result<(), String> {
    let server = rustls::ServerConfig::builder_with_provider(provider())
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_no_client_auth()
        .with_single_cert(chain, key)
        .unwrap();
    let acceptor = tokio_rustls::TlsAcceptor::from(Arc::new(server));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let serve = tokio::spawn(async move {
        let (tcp, _) = listener.accept().await.unwrap();
        let _ = acceptor.accept(tcp).await;
    });
    let config = tls_config(false, "localhost", port)?;
    let tcp = tokio::net::TcpStream::connect(("127.0.0.1", port))
        .await
        .map_err(|e| e.to_string())?;
    let name = ServerName::try_from("localhost").unwrap();
    let result = tokio_rustls::TlsConnector::from(Arc::new(config))
        .connect(name, tcp)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string());
    serve.abort();
    result
}

/// What `openssl req -x509 -subj /CN=<cn> [-addext subjectAltName=DNS:<san>]` makes: one
/// self-signed certificate that also says CA:TRUE, used by the server directly. Connects to
/// localhost before and after adding the certificate.
async fn self_signed_case(cn: &str, san: Option<&str>) -> (Result<(), String>, Result<(), String>) {
    use rcgen::{BasicConstraints, CertificateParams, DnType, IsCa, KeyPair};
    let mut params =
        CertificateParams::new(san.map(String::from).into_iter().collect::<Vec<_>>()).unwrap();
    params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    params.distinguished_name.push(DnType::CommonName, cn);
    let key = KeyPair::generate().unwrap();
    let cert = params.self_signed(&key).unwrap();
    let path = std::env::temp_dir().join(format!(
        "voidhttp-selfsigned-{}-{cn}.pem",
        std::process::id()
    ));
    fs::write(&path, cert.pem()).unwrap();
    let chain = vec![cert.der().clone()];
    let server_key = || PrivateKeyDer::from(PrivatePkcs8KeyDer::from(key.serialize_der()));

    configure(&CertConfig::default());
    let before = plain_handshake(chain.clone(), server_key()).await;
    configure(&CertConfig {
        ca_enabled: true,
        ca_files: vec![path.to_string_lossy().into()],
        clients: vec![],
    });
    let after = plain_handshake(chain, server_key()).await;
    configure(&CertConfig::default());
    let _ = fs::remove_file(&path);
    (before, after)
}

#[tokio::test]
async fn an_openssl_self_signed_server_certificate_is_trusted_once_added() {
    // with a subject alternative name
    let (before, after) = self_signed_case("localhost", Some("localhost")).await;
    assert!(tls_hint(&before.unwrap_err()).is_some_and(|h| h.contains("Add that CA")));
    assert_eq!(after, Ok(()));

    // common name only
    let (before, after) = self_signed_case("localhost", None).await;
    assert!(tls_hint(&before.unwrap_err()).is_some_and(|h| h.contains("Add that CA")));
    assert_eq!(after, Ok(()));

    // added, but made for another host
    let (_, after) = self_signed_case("api.other.dev", None).await;
    let err = after.unwrap_err();
    assert!(err.contains("not valid for name"), "{err}");
    let (_, after) = self_signed_case("localhost", Some("api.other.dev")).await;
    let err = after.unwrap_err();
    assert!(err.contains("not valid for name"), "{err}");
}

#[test]
fn a_pfx_opens_with_its_passphrase_only() {
    let pki = pki();
    let chain = p12_keystore::PrivateKeyChain::new(
        p12_keystore::LocalKeyId(vec![1]),
        p12_keystore::PrivateKey::from_der(&pki.client_key_der).unwrap(),
        [p12_keystore::Certificate::from_der(&pki.client_der).unwrap()],
    );
    let mut store = p12_keystore::KeyStore::new();
    store.add_entry(
        "client",
        p12_keystore::KeyStoreEntry::PrivateKeyChain(chain),
    );
    let pfx = store.writer("s3cret").write().unwrap();
    let path = std::env::temp_dir().join(format!("voidhttp-pfx-{}.p12", std::process::id()));
    fs::write(&path, pfx).unwrap();
    let entry = ClientCert {
        id: "t".into(),
        host: "localhost".into(),
        format: CertFormat::Pfx,
        pfx: path.to_string_lossy().into(),
        ..Default::default()
    };

    let id = load_identity(&entry, Some("s3cret")).unwrap();
    assert_eq!(summarize(&id.chain[0]).unwrap().name, "amarbank-dev");
    assert!(load_identity(&entry, Some("wrong"))
        .unwrap_err()
        .starts_with("Wrong passphrase"));
    assert!(load_identity(&entry, None)
        .unwrap_err()
        .contains("need a passphrase"));
    let _ = fs::remove_file(&path);
}

#[test]
fn ca_file_info_names_the_certificate() {
    let pki = pki();
    let info = info(certs_in(pki.ca_pem.as_bytes()));
    assert_eq!(info.error, None);
    let c = &info.certs[0];
    assert_eq!(c.name, "voidHTTP Test CA");
    assert!(c.is_ca && c.self_signed);
}
