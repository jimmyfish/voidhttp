use std::sync::Arc;

use base64::Engine;

use super::*;
use crate::auth::{AwsIn, EngineAuth};
use crate::timing::PhaseName;

#[test]
fn url_without_scheme_defaults_to_http() {
    assert_eq!(
        normalize_url("localhost:3000/x").unwrap().as_str(),
        "http://localhost:3000/x"
    );
    assert_eq!(
        normalize_url(" https://a.b/c?d=1 ").unwrap().as_str(),
        "https://a.b/c?d=1"
    );
    assert!(normalize_url("").is_err());
}

/// A one-route HTTP/1.1 server: `answer(request head, connection number)` gives the response head to send.
async fn serve(
    answer: impl Fn(&str, usize) -> String + Send + Sync + 'static,
) -> (String, Arc<std::sync::atomic::AtomicUsize>) {
    use std::sync::atomic::{AtomicUsize, Ordering};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let conns = Arc::new(AtomicUsize::new(0));
    let answer = Arc::new(answer);
    let counted = conns.clone();
    tokio::spawn(async move {
        while let Ok((mut sock, _)) = listener.accept().await {
            let n = counted.fetch_add(1, Ordering::SeqCst) + 1;
            let answer = answer.clone();
            tokio::spawn(async move {
                let mut buf = Vec::new();
                let mut chunk = [0u8; 4096];
                loop {
                    let Ok(k) = sock.read(&mut chunk).await else {
                        return;
                    };
                    if k == 0 {
                        return;
                    }
                    buf.extend_from_slice(&chunk[..k]);
                    while let Some(end) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                        let head = String::from_utf8_lossy(&buf[..end]).into_owned();
                        buf.drain(..end + 4);
                        let resp = answer(&head, n);
                        if sock.write_all(resp.as_bytes()).await.is_err() {
                            return;
                        }
                    }
                }
            });
        }
    });
    (format!("http://{addr}/dir/index.html?x=1"), conns)
}

fn get(url: &str, auth: Option<EngineAuth>) -> HttpRequest {
    HttpRequest {
        id: "t".into(),
        method: "GET".into(),
        url: url.into(),
        headers: vec![],
        body: None,
        options: RequestOptions {
            timeout_ms: 5_000,
            follow_redirects: true,
            insecure: false,
        },
        auth,
        cookies: None,
    }
}

fn header<'a>(head: &'a str, name: &str) -> Option<&'a str> {
    head.lines().find_map(|l| {
        l.split_once(':')
            .filter(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.trim())
    })
}

/// Sends the way send_request does, without cancelling.
async fn timed(state: &HttpState, req: HttpRequest) -> Result<HttpResponse, SendError> {
    send(state, req, &CancellationToken::new()).await
}

fn names(res: &HttpResponse) -> Vec<PhaseName> {
    res.timing.phases.iter().map(|p| p.name).collect()
}

#[tokio::test]
async fn timing_fresh_then_reused_connection() {
    let (url, conns) =
        serve(|_, _| "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_string()).await;
    let state = HttpState::default();
    let req = || get(&url, None);
    let first = timed(&state, req()).await.unwrap();
    // an IP address: no DNS; plain http: all of the connect is TCP
    assert_eq!(
        names(&first),
        vec![PhaseName::Tcp, PhaseName::Wait, PhaseName::Download]
    );
    // one measurement: the whole milliseconds of the trace's total
    assert_eq!(first.elapsed_ms, first.timing.total_ms as u64);
    assert!(!first.timing.reused);
    assert!(first
        .timing
        .remote
        .as_deref()
        .is_some_and(|r| r.starts_with("127.0.0.1:")));
    let second = timed(&state, req()).await.unwrap();
    assert_eq!(names(&second), vec![PhaseName::Wait, PhaseName::Download]);
    assert!(second.timing.reused);
    assert_eq!(conns.load(std::sync::atomic::Ordering::SeqCst), 1);
}

#[tokio::test]
async fn timing_counts_redirects() {
    let (url, _) = serve(|head, _| {
        if head.starts_with("GET /ok ") {
            "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_string()
        } else {
            "HTTP/1.1 302 Found\r\nLocation: /ok\r\nContent-Length: 0\r\n\r\n".to_string()
        }
    })
    .await;
    let res = timed(&HttpState::default(), get(&url, None)).await.unwrap();
    assert_eq!(res.status, 200);
    assert_eq!(res.timing.redirects, 1);
    // the last hop went out on the connection the redirect came over
    assert!(res.timing.reused);
    assert!(res.timing.phases[0].start_ms >= res.timing.before_ms);
}

/// Needs the network: `cargo test --lib timing_live -- --ignored`
#[tokio::test]
#[ignore]
async fn timing_live_https() {
    let res = timed(&HttpState::default(), get("https://example.com/", None))
        .await
        .unwrap();
    println!("{:#?}", res.timing);
    assert_eq!(
        names(&res),
        vec![
            PhaseName::Dns,
            PhaseName::Tcp,
            PhaseName::Tls,
            PhaseName::Wait,
            PhaseName::Download
        ]
    );
    assert!(res.timing.tls.is_some());
}

#[tokio::test]
async fn digest_answers_the_challenge() {
    let (url, _) = serve(|head, _| match header(head, "authorization") {
        Some(a) if a.starts_with("Digest ") && a.contains(r#"username="u""#) && a.contains(r#"uri="/dir/index.html?x=1""#) => {
            "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_string()
        }
        _ => "HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Digest realm=\"r\", nonce=\"n1\", qop=\"auth\"\r\nContent-Length: 0\r\n\r\n".to_string(),
    })
    .await;
    let res = timed(
        &HttpState::default(),
        get(
            &url,
            Some(EngineAuth::Digest {
                username: "u".into(),
                password: "p".into(),
            }),
        ),
    )
    .await
    .unwrap();
    assert_eq!((res.status, res.body.as_str()), (200, "ok"));
    assert_eq!(res.timing.challenges, 1);
}

#[tokio::test]
async fn ntlm_runs_its_handshake_on_one_connection() {
    // a type 2 message: no target name, challenge 0123456789abcdef, empty target info
    let mut t2 = b"NTLMSSP\0".to_vec();
    t2.extend_from_slice(&2u32.to_le_bytes());
    t2.extend_from_slice(&[0, 0, 0, 0, 48, 0, 0, 0]);
    t2.extend_from_slice(&0x0008_8205u32.to_le_bytes());
    t2.extend_from_slice(&[0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef]);
    t2.extend_from_slice(&[0; 8]);
    t2.extend_from_slice(&[4, 0, 4, 0, 48, 0, 0, 0]);
    t2.extend_from_slice(&[0; 4]);
    let t2 = base64::engine::general_purpose::STANDARD.encode(t2);
    let (url, conns) = serve(move |head, n| match header(head, "authorization") {
        Some(a) if a.starts_with("NTLM TlRMTVNTUAABAAAA") => format!(
            "HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: NTLM {t2}\r\nContent-Length: 0\r\n\r\n"
        ),
        // the answer must come on the connection that got the challenge
        Some(a) if a.starts_with("NTLM TlRMTVNTUAADAAAA") && n == 1 => {
            "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok".to_string()
        }
        _ => "HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: NTLM\r\nContent-Length: 0\r\n\r\n"
            .to_string(),
    })
    .await;
    let auth = EngineAuth::Ntlm {
        username: "u".into(),
        password: "p".into(),
        domain: "D".into(),
        workstation: String::new(),
    };
    let res = timed(&HttpState::default(), get(&url, Some(auth)))
        .await
        .unwrap();
    assert_eq!((res.status, res.body.as_str()), (200, "ok"));
    assert_eq!(conns.load(std::sync::atomic::Ordering::SeqCst), 1);
}

#[tokio::test]
async fn aws_signs_headers() {
    let (url, _) = serve(|head, _| {
        let ok = header(head, "authorization").is_some_and(|a| {
            a.starts_with("AWS4-HMAC-SHA256 Credential=AK/")
                && a.contains(
                    "SignedHeaders=host;x-amz-content-sha256;x-amz-date;x-amz-security-token",
                )
        }) && header(head, "x-amz-security-token") == Some("st");
        format!(
            "HTTP/1.1 {}\r\nContent-Length: 0\r\n\r\n",
            if ok { "200 OK" } else { "403 Forbidden" }
        )
    })
    .await;
    let auth = EngineAuth::Awsv4 {
        access_key: "AK".into(),
        secret_key: "SK".into(),
        session_token: "st".into(),
        region: "us-east-1".into(),
        service: "execute-api".into(),
        r#in: AwsIn::Header,
    };
    let res = timed(&HttpState::default(), get(&url, Some(auth)))
        .await
        .unwrap();
    assert_eq!(res.status, 200);
}

#[tokio::test]
async fn aws_presigns_in_the_query() {
    let (url, _) = serve(|head, _| {
        let line = head.lines().next().unwrap_or_default();
        let ok = line.contains("X-Amz-Signature=")
            && line.contains("X-Amz-Credential=AK%2F")
            && header(head, "authorization").is_none();
        format!(
            "HTTP/1.1 {}\r\nContent-Length: 0\r\n\r\n",
            if ok { "200 OK" } else { "403 Forbidden" }
        )
    })
    .await;
    let auth = EngineAuth::Awsv4 {
        access_key: "AK".into(),
        secret_key: "SK".into(),
        session_token: String::new(),
        region: "us-east-1".into(),
        service: "s3".into(),
        r#in: AwsIn::Query,
    };
    let res = timed(&HttpState::default(), get(&url, Some(auth)))
        .await
        .unwrap();
    assert_eq!(res.status, 200);
}

#[tokio::test]
async fn a_challenge_without_auth_comes_back_as_is() {
    let (url, conns) = serve(|_, _| "HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Basic realm=\"r\"\r\nContent-Length: 0\r\n\r\n".to_string()).await;
    let res = timed(
        &HttpState::default(),
        get(
            &url,
            Some(EngineAuth::Digest {
                username: "u".into(),
                password: "p".into(),
            }),
        ),
    )
    .await
    .unwrap();
    // no Digest challenge to answer: the 401 is the response
    assert_eq!((res.status, res.timing.challenges), (401, 0));
    assert_eq!(conns.load(std::sync::atomic::Ordering::SeqCst), 1);
}

#[tokio::test]
async fn a_cancelled_send_says_so() {
    // a server that takes the connection and never answers
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}/", listener.local_addr().unwrap());
    tokio::spawn(async move {
        let mut held = vec![];
        while let Ok((sock, _)) = listener.accept().await {
            held.push(sock);
        }
    });
    let cancel = CancellationToken::new();
    let stop = cancel.clone();
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(100)).await;
        stop.cancel();
    });
    let err = send(&HttpState::default(), get(&url, None), &cancel)
        .await
        .unwrap_err();
    assert_eq!(
        (err.message.as_str(), err.cancelled),
        ("Request cancelled", true)
    );
    // it got as far as waiting for the answer
    assert_eq!(
        err.timing
            .and_then(|t| t.phases.last().map(|p| (p.name, p.open))),
        Some((PhaseName::Wait, true))
    );
}

#[test]
fn body_encoding_round_trips() {
    let (text, enc) = BodyEncoding::encode(b"ok".to_vec());
    assert_eq!((text.as_str(), enc), ("ok", BodyEncoding::Utf8));
    let (b64, enc) = BodyEncoding::encode(vec![0xff, 0]);
    assert_eq!((b64.as_str(), enc), ("/wA=", BodyEncoding::Base64));
    assert_eq!(enc.decode(b64).unwrap(), vec![0xff, 0]);
    assert_eq!(
        serde_json::to_string(&BodyEncoding::Utf8).unwrap(),
        r#""utf8""#
    );
}

#[test]
fn field_kind_reads_text_and_file() {
    let kind = |k: &str| {
        serde_json::from_str::<MultipartField>(&format!(
            r#"{{"key":"k","value":"v","kind":"{k}"}}"#
        ))
        .unwrap()
        .kind
    };
    assert_eq!(
        (kind("file"), kind("text"), kind("other")),
        (FieldKind::File, FieldKind::Text, FieldKind::Text)
    );
}

fn put_file(url: &str, path: &str, headers: Vec<Kv>) -> HttpRequest {
    HttpRequest {
        id: "t".into(),
        method: "PUT".into(),
        url: url.into(),
        headers,
        body: Some(RequestBody::File { path: path.into() }),
        options: RequestOptions {
            timeout_ms: 5_000,
            follow_redirects: true,
            insecure: false,
        },
        auth: None,
        cookies: None,
    }
}

#[tokio::test]
async fn binary_body_sends_the_file_with_its_type() {
    let dir = std::env::temp_dir().join(format!("voidhttp-bin-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("scan.png");
    std::fs::write(&file, [0x89, b'P', b'N', b'G', 0, 1, 2, 3, 0xff]).unwrap();
    let (url, _) = serve(|head, _| {
        let echo = format!(
            "{}|{}",
            header(head, "content-type").unwrap_or("-"),
            header(head, "content-length").unwrap_or("-")
        );
        format!(
            "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{echo}",
            echo.len()
        )
    })
    .await;
    let path = file.to_string_lossy().into_owned();
    let res = timed(&HttpState::default(), put_file(&url, &path, vec![]))
        .await
        .unwrap();
    assert_eq!(res.body, "image/png|9");
    // a Content-Type set in Headers wins
    let own = vec![Kv {
        key: "Content-Type".into(),
        value: "application/octet-stream".into(),
    }];
    let res = timed(&HttpState::default(), put_file(&url, &path, own))
        .await
        .unwrap();
    assert_eq!(res.body, "application/octet-stream|9");
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn binary_body_without_its_file_is_not_sent() {
    let (url, conns) =
        serve(|_, _| "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n".to_string()).await;
    let gone = std::env::temp_dir()
        .join("voidhttp-no-such-file.bin")
        .to_string_lossy()
        .into_owned();
    let err = timed(&HttpState::default(), put_file(&url, &gone, vec![]))
        .await
        .unwrap_err()
        .message;
    assert!(err.contains("isn't there any more"), "{err}");
    let err = timed(&HttpState::default(), put_file(&url, "", vec![]))
        .await
        .unwrap_err()
        .message;
    assert!(err.contains("has no file"), "{err}");
    assert_eq!(conns.load(std::sync::atomic::Ordering::SeqCst), 0);
}

#[test]
fn form_pairs_are_encoded() {
    let pairs = vec![
        ("a b".to_string(), "c&d=é".to_string()),
        ("x".into(), "".into()),
    ];
    assert_eq!(url_encode_pairs(&pairs), "a+b=c%26d%3D%C3%A9&x=");
}
