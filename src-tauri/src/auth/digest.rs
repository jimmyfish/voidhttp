//! HTTP Digest (RFC 7616, and RFC 2617's MD5): the answer to a server's `WWW-Authenticate: Digest` challenge.

use md5::{Digest as _, Md5};

use super::{challenge_params, hex, random};

/// Picks the Digest challenge among a response's `WWW-Authenticate` values, preferring SHA-256 over MD5.
pub fn pick<'a>(values: impl Iterator<Item = &'a str>) -> Option<&'a str> {
    let digests: Vec<&str> = values
        .filter_map(|v| {
            let t = v.trim_start();
            (t.len() > 7 && t[..7].eq_ignore_ascii_case("digest ")).then(|| &t[7..])
        })
        .collect();
    digests
        .iter()
        .find(|c| {
            challenge_params(c)
                .iter()
                .any(|(k, v)| k == "algorithm" && v.to_ascii_uppercase().starts_with("SHA-256"))
        })
        .or(digests.first())
        .copied()
}

fn h(alg_sha256: bool, s: &str) -> String {
    if alg_sha256 {
        hex(ring::digest::digest(&ring::digest::SHA256, s.as_bytes()).as_ref())
    } else {
        hex(&Md5::digest(s.as_bytes()))
    }
}

/// The `Authorization` value answering `challenge` (the part after "Digest ") for `method` on `uri`
/// (path and query, as on the request line). `cnonce` is random unless given (tests).
pub fn answer(
    challenge: &str,
    username: &str,
    password: &str,
    method: &str,
    uri: &str,
    cnonce: Option<&str>,
) -> Result<String, String> {
    let p = challenge_params(challenge);
    let get = |k: &str| p.iter().find(|(key, _)| key == k).map(|(_, v)| v.as_str());
    let realm = get("realm").unwrap_or("");
    let nonce = get("nonce").ok_or("The server's Digest challenge has no nonce")?;
    let algorithm = get("algorithm").unwrap_or("MD5");
    let alg = algorithm.to_ascii_uppercase();
    let sha = alg.starts_with("SHA-256");
    if !(sha || alg.starts_with("MD5")) {
        return Err(format!(
            "The server asks for Digest {algorithm}; voidHTTP answers MD5 and SHA-256"
        ));
    }
    let sess = alg.ends_with("-SESS");
    // qop: "auth" when offered; "auth-int" alone would need the body hashed, which no server we know insists on
    let qops: Vec<&str> = get("qop")
        .map(|q| q.split(',').map(str::trim).collect())
        .unwrap_or_default();
    let qop = if qops.is_empty() {
        None
    } else if qops.contains(&"auth") {
        Some("auth")
    } else {
        return Err(format!(
            "The server asks for Digest qop={}; voidHTTP answers qop=auth",
            qops.join(",")
        ));
    };
    let cnonce = cnonce
        .map(str::to_string)
        .unwrap_or_else(|| hex(&random(8)));
    let nc = "00000001";

    let mut ha1 = h(sha, &format!("{username}:{realm}:{password}"));
    if sess {
        ha1 = h(sha, &format!("{ha1}:{nonce}:{cnonce}"));
    }
    let ha2 = h(sha, &format!("{method}:{uri}"));
    let response = match qop {
        Some(q) => h(sha, &format!("{ha1}:{nonce}:{nc}:{cnonce}:{q}:{ha2}")),
        None => h(sha, &format!("{ha1}:{nonce}:{ha2}")),
    };

    let q = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
    let mut out = format!(
        r#"Digest username="{}", realm="{}", nonce="{}", uri="{}", algorithm={algorithm}, response="{response}""#,
        q(username),
        q(realm),
        q(nonce),
        q(uri)
    );
    if let Some(qop) = qop {
        out.push_str(&format!(r#", qop={qop}, nc={nc}, cnonce="{cnonce}""#));
    }
    if let Some(opaque) = get("opaque") {
        out.push_str(&format!(r#", opaque="{}""#, q(opaque)));
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    // RFC 2617 section 3.5
    #[test]
    fn rfc2617_example() {
        let ch = r#"realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41""#;
        let a = answer(
            ch,
            "Mufasa",
            "Circle Of Life",
            "GET",
            "/dir/index.html",
            Some("0a4f113b"),
        )
        .unwrap();
        assert!(
            a.contains(r#"response="6629fae49393a05397450978507c4ef1""#),
            "{a}"
        );
        assert!(a.contains("qop=auth, nc=00000001"));
        assert!(a.contains(r#"opaque="5ccc069c403ebaf9f0171e9517f40e41""#));
    }

    // RFC 7616 section 3.9.1, SHA-256
    #[test]
    fn rfc7616_sha256_example() {
        let ch = r#"realm="http-auth@example.org", qop="auth, auth-int", algorithm=SHA-256, nonce="7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v", opaque="FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS""#;
        let a = answer(
            ch,
            "Mufasa",
            "Circle of Life",
            "GET",
            "/dir/index.html",
            Some("f2/wE4q74E6zIJEtWaHKaf5wv/H5QzzpXusqGemxURZJ"),
        )
        .unwrap();
        assert!(
            a.contains(
                r#"response="753927fa0e85d155564e2e272a28d1802ca10daf4496794697cf8db5856cb6c1""#
            ),
            "{a}"
        );
    }

    #[test]
    fn prefers_sha256_challenge() {
        let vals = [
            r#"Digest realm="r", nonce="n", algorithm=MD5"#,
            r#"Digest realm="r", nonce="n", algorithm=SHA-256"#,
            "Basic realm=\"x\"",
        ];
        assert!(pick(vals.iter().copied()).unwrap().contains("SHA-256"));
        assert!(pick(["Bearer"].iter().copied()).is_none());
    }
}
