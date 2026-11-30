//! Auth types that need more than a header the webview can write: Digest and NTLM answer a
//! 401 challenge, AWS Signature v4 signs the request as it goes out, JWT Bearer signs a token
//! with a secret or key, and OAuth 2.0 runs a grant (with a loopback callback for the browser).
//! Bearer, Basic, API key and a token already in hand stay in the webview (src/lib/http.ts).

pub mod aws;
pub mod digest;
pub mod jwt;
pub mod ntlm;
pub mod oauth;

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
        /// "header" or "query" (a presigned URL)
        #[serde(default)]
        r#in: String,
    },
}

/// Lowercase hex.
pub(crate) fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// `n` random bytes from the system's secure source.
pub(crate) fn random(n: usize) -> Vec<u8> {
    use ring::rand::SecureRandom;
    let mut out = vec![0u8; n];
    ring::rand::SystemRandom::new().fill(&mut out).expect("system random");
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
        let p = challenge_params(r#"realm="a, b", nonce="x\"y", qop="auth,auth-int", algorithm=MD5, stale=FALSE"#);
        assert_eq!(p[0], ("realm".into(), "a, b".into()));
        assert_eq!(p[1], ("nonce".into(), "x\"y".into()));
        assert_eq!(p[2], ("qop".into(), "auth,auth-int".into()));
        assert_eq!(p[3], ("algorithm".into(), "MD5".into()));
        assert_eq!(p[4], ("stale".into(), "FALSE".into()));
    }
}
