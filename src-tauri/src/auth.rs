//! Auth types that need more than a header the webview can write: Digest and NTLM answer a
//! 401 challenge, AWS Signature v4 signs the request as it goes out, JWT Bearer signs a token
//! with a secret or key, and OAuth 2.0 runs a grant (with a loopback callback for the browser).
//! Bearer, Basic, API key and a token already in hand stay in the webview (src/lib/http.ts).

pub mod aws;
pub mod digest;
pub mod jwt;
pub mod ntlm;
pub mod oauth;

use reqwest::{
    header::{HeaderName, HeaderValue, WWW_AUTHENTICATE},
    Method, StatusCode,
};
use serde::Deserialize;

/// The auth the HTTP engine applies itself, with variables already filled in.
#[derive(Debug, Deserialize, Clone)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum EngineAuth {
    Digest {
        username: String,
        password: String,
    },
    #[serde(rename_all = "camelCase")]
    Ntlm {
        username: String,
        password: String,
        #[serde(default)]
        domain: String,
        #[serde(default)]
        workstation: String,
    },
    #[serde(rename_all = "camelCase")]
    Awsv4 {
        access_key: String,
        secret_key: String,
        #[serde(default)]
        session_token: String,
        region: String,
        service: String,
        #[serde(default)]
        r#in: AwsIn,
    },
}

/// Where AWS Signature goes. Anything but "query" (an empty or missing value included) is the header.
#[derive(Debug, Deserialize, Clone, Copy, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum AwsIn {
    /// a presigned URL
    Query,
    /// `Authorization: AWS4-HMAC-SHA256 …`
    #[default]
    #[serde(other)]
    Header,
}

impl EngineAuth {
    /// NTLM's three messages must share one connection, which HTTP/2 multiplexing would not promise.
    pub fn http1_only(&self) -> bool {
        matches!(self, Self::Ntlm { .. })
    }

    /// The `Authorization` the first request goes out with: NTLM opens with its negotiate message,
    /// the others send the request as it is and answer a challenge, or sign it on the way.
    pub fn opening(&self) -> Option<String> {
        match self {
            Self::Ntlm { .. } => Some(format!("NTLM {}", ntlm::negotiate())),
            Self::Digest { .. } | Self::Awsv4 { .. } => None,
        }
    }

    /// The `Authorization` answering the challenge in a 401 response; None when there is nothing
    /// to answer (another status, no challenge of this scheme, or a scheme that doesn't answer).
    pub fn answer(
        &self,
        resp: &reqwest::Response,
        method: &Method,
    ) -> Result<Option<String>, String> {
        if resp.status() != StatusCode::UNAUTHORIZED {
            return Ok(None);
        }
        let values: Vec<String> = resp
            .headers()
            .get_all(WWW_AUTHENTICATE)
            .iter()
            .map(|v| String::from_utf8_lossy(v.as_bytes()).into_owned())
            .collect();
        let values = || values.iter().map(String::as_str);
        match self {
            Self::Digest { username, password } => {
                let Some(ch) = digest::pick(values()) else {
                    return Ok(None);
                };
                // the challenge is for where the request ended up (after redirects); answer there
                let at = resp.url();
                let uri = match at.query() {
                    Some(q) => format!("{}?{q}", at.path()),
                    None => at.path().to_string(),
                };
                digest::answer(ch, username, password, method.as_str(), &uri, None).map(Some)
            }
            Self::Ntlm {
                username,
                password,
                domain,
                workstation,
            } => {
                let Some(ch) = ntlm::pick(values()) else {
                    return Ok(None);
                };
                let answer = ntlm::authenticate(ch, username, password, domain, workstation)?;
                Ok(Some(format!("NTLM {answer}")))
            }
            Self::Awsv4 { .. } => Ok(None),
        }
    }

    /// Signs the built request, over the body as it will go out: AWS Signature only.
    pub fn sign(&self, request: &mut reqwest::Request) -> Result<(), String> {
        let Self::Awsv4 {
            access_key,
            secret_key,
            session_token,
            region,
            service,
            r#in,
        } = self
        else {
            return Ok(());
        };
        let creds = aws::Creds {
            access_key,
            secret_key,
            session_token,
            region,
            service,
        };
        let date = aws::amz_now();
        let method = request.method().as_str().to_string();
        if *r#in == AwsIn::Query {
            *request.url_mut() = aws::presign(&creds, &method, request.url(), &date, 86_400);
            return Ok(());
        }
        // a streamed body (form-data) can't be hashed before it goes
        let payload = match request.body() {
            Some(b) => match b.as_bytes() {
                Some(bytes) => aws::payload_hash(Some(bytes)),
                None => aws::UNSIGNED.to_string(),
            },
            None => aws::payload_hash(None),
        };
        for (k, v) in aws::sign_headers(&creds, &method, request.url(), &date, &payload, true) {
            let name = HeaderName::from_bytes(k.as_bytes()).map_err(|e| e.to_string())?;
            let value = HeaderValue::from_str(&v).map_err(|_| format!("Invalid value for {k}"))?;
            request.headers_mut().insert(name, value);
        }
        Ok(())
    }
}

/// Lowercase hex.
pub(crate) fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// `n` random bytes from the system's secure source.
pub(crate) fn random(n: usize) -> Vec<u8> {
    use ring::rand::SecureRandom;
    let mut out = vec![0u8; n];
    ring::rand::SystemRandom::new()
        .fill(&mut out)
        .expect("system random");
    out
}

/// The parameters of a `WWW-Authenticate` challenge: `Digest realm="a", nonce="b", qop="auth"`.
/// Keys are lowercased; quoted values may hold commas and escaped quotes.
pub(crate) fn challenge_params(s: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let b = s.as_bytes();
    let mut i = 0;
    while i < b.len() {
        while i < b.len() && (b[i] == b',' || b[i].is_ascii_whitespace()) {
            i += 1;
        }
        let ks = i;
        while i < b.len() && b[i] != b'=' && b[i] != b',' {
            i += 1;
        }
        let key = s[ks..i].trim().to_ascii_lowercase();
        if i >= b.len() || b[i] != b'=' {
            continue;
        }
        i += 1;
        while i < b.len() && b[i].is_ascii_whitespace() {
            i += 1;
        }
        let mut val = String::new();
        if i < b.len() && b[i] == b'"' {
            i += 1;
            while i < b.len() && b[i] != b'"' {
                if b[i] == b'\\' && i + 1 < b.len() {
                    i += 1;
                }
                val.push(b[i] as char);
                i += 1;
            }
            i += 1;
        } else {
            let vs = i;
            while i < b.len() && b[i] != b',' {
                i += 1;
            }
            val = s[vs..i].trim().to_string();
        }
        if !key.is_empty() {
            out.push((key, val));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn challenge_params_read_quoted_and_bare_values() {
        let p = challenge_params(
            r#"realm="a, b", nonce="x\"y", qop="auth,auth-int", algorithm=MD5, stale=FALSE"#,
        );
        assert_eq!(p[0], ("realm".into(), "a, b".into()));
        assert_eq!(p[1], ("nonce".into(), "x\"y".into()));
        assert_eq!(p[2], ("qop".into(), "auth,auth-int".into()));
        assert_eq!(p[3], ("algorithm".into(), "MD5".into()));
        assert_eq!(p[4], ("stale".into(), "FALSE".into()));
    }

    #[test]
    fn aws_in_is_the_header_unless_query() {
        let aws = |extra: &str| -> AwsIn {
            let json = format!(
                r#"{{"type":"awsv4","accessKey":"a","secretKey":"s","region":"r","service":"x"{extra}}}"#
            );
            match serde_json::from_str::<EngineAuth>(&json).unwrap() {
                EngineAuth::Awsv4 { r#in, .. } => r#in,
                _ => unreachable!(),
            }
        };
        assert_eq!(aws(""), AwsIn::Header);
        assert_eq!(aws(r#","in":"""#), AwsIn::Header);
        assert_eq!(aws(r#","in":"header""#), AwsIn::Header);
        assert_eq!(aws(r#","in":"query""#), AwsIn::Query);
    }

    #[test]
    fn only_ntlm_opens_and_needs_http1() {
        let digest = EngineAuth::Digest {
            username: "u".into(),
            password: "p".into(),
        };
        let ntlm = EngineAuth::Ntlm {
            username: "u".into(),
            password: "p".into(),
            domain: String::new(),
            workstation: String::new(),
        };
        assert_eq!(digest.opening(), None);
        assert!(!digest.http1_only());
        assert!(ntlm
            .opening()
            .is_some_and(|o| o.starts_with("NTLM TlRMTVNTUAABAAAA")));
        assert!(ntlm.http1_only());
    }
}
