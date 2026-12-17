use tokio::net::TcpListener;

use super::*;
use super::{
    browser::{authorize_url, callback_bind, pkce_pair},
    token::read_token_response,
};
use crate::util::b64url;

impl OAuthOut {
    fn token(self) -> Option<TokenOut> {
        match self {
            Self::Token(t) => Some(t),
            _ => None,
        }
    }
    fn failed(self) -> Option<Failed> {
        match self {
            Self::Failed(f) => Some(f),
            _ => None,
        }
    }
}

#[test]
fn token_response_json_and_form() {
    let t = Instant::now();
    let ok = read_token_response(
        200,
        r#"{"access_token":"a1","token_type":"Bearer","expires_in":"3600","refresh_token":"r1","scope":"x y"}"#,
        t,
    );
    assert_eq!(
        ok.token(),
        Some(TokenOut {
            access_token: "a1".into(),
            token_type: Some("Bearer".into()),
            refresh_token: Some("r1".into()),
            expires_in: Some(3600),
            scope: Some("x y".into())
        })
    );
    let form = read_token_response(200, "access_token=gho_1&scope=repo&token_type=bearer", t);
    assert_eq!(form.token().unwrap().access_token, "gho_1");
    let bad = read_token_response(
        401,
        r#"{"error":"invalid_client","error_description":"Client authentication failed"}"#,
        t,
    );
    let f = bad.failed().unwrap();
    assert_eq!((f.error.as_str(), f.status), ("invalid_client", Some(401)));
    assert_eq!(
        f.description.as_deref(),
        Some("Client authentication failed")
    );
    let html = read_token_response(500, "<html>oops</html>", t)
        .failed()
        .unwrap();
    assert_eq!(html.error, "HTTP 500");
    let empty = read_token_response(200, "{}", t).failed().unwrap();
    assert_eq!(empty.error, "no_access_token");
}

#[test]
fn outcome_is_tagged_on_the_wire() {
    let t = Instant::now();
    let ok = serde_json::to_value(read_token_response(200, r#"{"access_token":"a1"}"#, t)).unwrap();
    assert_eq!(
        ok,
        serde_json::json!({ "outcome": "token", "accessToken": "a1" })
    );
    let bad = serde_json::to_value(OAuthOut::fail("timed_out", None, t)).unwrap();
    assert_eq!(
        (bad["outcome"].as_str(), bad["error"].as_str()),
        (Some("failed"), Some("timed_out"))
    );
    assert_eq!(
        serde_json::to_value(OAuthOut::Cancelled).unwrap(),
        serde_json::json!({ "outcome": "cancelled" })
    );
}

#[test]
fn grant_and_client_auth_read_their_wire_names() {
    let args: OAuthArgs =
        serde_json::from_str(r#"{"grant":"refresh_token","clientAuth":"body"}"#).unwrap();
    assert_eq!(
        (args.grant, args.client_auth),
        (Grant::RefreshToken, ClientAuth::Body)
    );
    let args: OAuthArgs =
        serde_json::from_str(r#"{"grant":"client_credentials","clientAuth":"header"}"#).unwrap();
    assert_eq!(
        (args.grant, args.client_auth),
        (Grant::ClientCredentials, ClientAuth::Header)
    );
    // an empty or unknown client auth is the header, as before
    let args: OAuthArgs = serde_json::from_str(r#"{"grant":"implicit","clientAuth":""}"#).unwrap();
    assert_eq!(
        (args.grant, args.client_auth),
        (Grant::Implicit, ClientAuth::Header)
    );
}

/// client credentials against a local token URL: Basic client auth, form body, JSON answer
#[tokio::test]
async fn client_credentials_round_trip() {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let (mut sock, _) = listener.accept().await.unwrap();
        let mut buf = vec![0u8; 8192];
        let mut got = String::new();
        while !got.contains("grant_type=") {
            let n = sock.read(&mut buf).await.unwrap();
            got.push_str(&String::from_utf8_lossy(&buf[..n]));
        }
        // "c1:s 1" form-encoded, then base64
        let ok = got.contains("authorization: Basic YzE6cysx")
            && got.contains("grant_type=client_credentials&scope=a+b");
        let body = if ok {
            r#"{"access_token":"tok","expires_in":60}"#
        } else {
            r#"{"error":"invalid_client"}"#
        };
        let status = if ok { "200 OK" } else { "401 Unauthorized" };
        let resp = format!("HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}", body.len());
        sock.write_all(resp.as_bytes()).await.unwrap();
    });
    let a = OAuthArgs {
        grant: Grant::ClientCredentials,
        token_url: format!("http://{addr}/token"),
        client_id: "c1".into(),
        client_secret: "s 1".into(),
        scope: "a b".into(),
        ..Default::default()
    };
    let form = vec![
        ("grant_type", "client_credentials".to_string()),
        ("scope", "a b".to_string()),
    ];
    let out = token_request(&HttpState::default(), &a, form, Instant::now())
        .await
        .unwrap();
    assert_eq!(
        out.token().map(|t| (t.access_token, t.expires_in)),
        Some(("tok".to_string(), Some(60)))
    );
}

#[test]
fn pkce_challenge_is_s256_of_verifier() {
    let (v, c) = pkce_pair();
    assert_eq!(v.len(), 43);
    assert_eq!(
        c,
        b64url(ring::digest::digest(&ring::digest::SHA256, v.as_bytes()).as_ref())
    );
}

#[test]
fn callback_must_be_loopback_with_port() {
    let u = |s: &str| url::Url::parse(s).unwrap();
    assert_eq!(
        callback_bind(&u("http://127.0.0.1:53682/callback")).unwrap(),
        ("127.0.0.1".into(), 53682)
    );
    assert_eq!(
        callback_bind(&u("http://localhost:8080/cb")).unwrap(),
        ("127.0.0.1".into(), 8080)
    );
    assert!(callback_bind(&u("https://127.0.0.1:1/cb")).is_err());
    assert!(callback_bind(&u("http://example.com:1/cb")).is_err());
    assert!(callback_bind(&u("http://127.0.0.1/cb")).is_err());
}

#[test]
fn authorize_url_carries_pkce_and_extras() {
    let a = OAuthArgs {
        grant: Grant::AuthorizationCode,
        auth_url: "https://sso.test/authorize?prompt=login".into(),
        client_id: "c1".into(),
        callback_url: "http://127.0.0.1:53682/callback".into(),
        scope: "a b".into(),
        audience: "api".into(),
        ..Default::default()
    };
    let u = authorize_url(&a, "st", Some("ch")).unwrap();
    assert!(u.starts_with("https://sso.test/authorize?prompt=login&response_type=code&client_id=c1&redirect_uri=http%3A%2F%2F127.0.0.1%3A53682%2Fcallback&scope=a+b&state=st&code_challenge=ch&code_challenge_method=S256&audience=api"), "{u}");
}
