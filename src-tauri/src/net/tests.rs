use super::probe::parse_target;
use super::proxy::{parse_proxy, ProxyKind};
use super::*;
use tokio::io::{AsyncReadExt, AsyncWriteExt};

#[test]
fn lists_cover_subdomains() {
    let list = parse_list("*.corp.local, .internal\nexample.com");
    assert!(matches_any(&list, "corp.local"));
    assert!(matches_any(&list, "api.corp.local"));
    assert!(matches_any(&list, "a.b.internal"));
    assert!(matches_any(&list, "EXAMPLE.com."));
    assert!(!matches_any(&list, "notexample.com"));
    assert!(!matches_any(&list, "corp.local.evil.io"));
    assert!(matches_any(&parse_list("*"), "anything.io"));
}

#[test]
fn proxy_addresses() {
    let p = parse_proxy(ProxyKind::Socks5, "127.0.0.1:40000").unwrap();
    assert_eq!(
        (p.host.as_str(), p.port, p.url.as_str()),
        ("127.0.0.1", 40000, "socks5h://127.0.0.1:40000")
    );
    let p = parse_proxy(ProxyKind::Http, "http://bob:s3cret@proxy.lan:3128/").unwrap();
    assert_eq!((p.host.as_str(), p.port), ("proxy.lan", 3128));
    assert_eq!(p.auth, Some(("bob".into(), "s3cret".into())));
    assert_eq!(
        parse_proxy(ProxyKind::Socks5, "warp.lan").unwrap().port,
        1080
    );
    assert!(parse_proxy(ProxyKind::Socks5, "host:notaport").is_err());
    assert!(parse_proxy(ProxyKind::Socks5, "  ").is_err());
}

#[test]
fn targets() {
    assert_eq!(
        parse_target("api.binance.com").unwrap(),
        ("api.binance.com".into(), 443, true)
    );
    assert_eq!(
        parse_target("http://intranet:8080/x").unwrap(),
        ("intranet".into(), 8080, false)
    );
    assert_eq!(
        parse_target("wss://stream.bybit.com/v5").unwrap(),
        ("stream.bybit.com".into(), 443, true)
    );
}

#[tokio::test]
async fn http_connect_tunnel() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let (mut s, _) = listener.accept().await.unwrap();
        let mut buf = vec![0u8; 1024];
        let n = s.read(&mut buf).await.unwrap();
        let req = String::from_utf8_lossy(&buf[..n]).to_string();
        assert!(req.starts_with("CONNECT example.com:443 HTTP/1.1\r\n"));
        assert!(req.contains("Proxy-Authorization: Basic Ym9iOnB3\r\n"));
        s.write_all(b"HTTP/1.1 200 Connection established\r\n\r\nhello")
            .await
            .unwrap();
    });
    let p = parse_proxy(ProxyKind::Http, &format!("bob:pw@{addr}")).unwrap();
    let mut s = p.tunnel("example.com", 443).await.unwrap();
    let mut rest = [0u8; 5];
    s.read_exact(&mut rest).await.unwrap();
    assert_eq!(&rest, b"hello");
}
