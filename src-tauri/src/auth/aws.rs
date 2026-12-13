//! AWS Signature Version 4: signs the request as it goes out, after variables and scripts.
//! In a header (`Authorization: AWS4-HMAC-SHA256 …`) or as a presigned URL (`X-Amz-Signature=…`).

use ring::hmac;

use super::hex;

pub const UNSIGNED: &str = "UNSIGNED-PAYLOAD";

pub struct Creds<'a> {
    pub access_key: &'a str,
    pub secret_key: &'a str,
    pub session_token: &'a str,
    pub region: &'a str,
    pub service: &'a str,
}

/// AWS URI encoding: everything but A-Z a-z 0-9 - _ . ~ is %XX (uppercase).
fn enc(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn sha256_hex(b: &[u8]) -> String {
    hex(ring::digest::digest(&ring::digest::SHA256, b).as_ref())
}

pub fn payload_hash(body: Option<&[u8]>) -> String {
    match body {
        Some(b) => sha256_hex(b),
        None => sha256_hex(b""),
    }
}

/// The path, each segment encoded the AWS way; twice for every service but S3.
fn canonical_uri(url: &url::Url, service: &str) -> String {
    let path = url.path();
    if path.is_empty() {
        return "/".into();
    }
    path.split('/')
        .map(|seg| {
            let raw = percent_decode(seg);
            let once = enc(&raw);
            if service == "s3" {
                once
            } else {
                enc(&once)
            }
        })
        .collect::<Vec<_>>()
        .join("/")
}

fn percent_decode(s: &str) -> String {
    url::form_urlencoded::parse(format!("x={}", s.replace('+', "%2B")).as_bytes())
        .next()
        .map(|(_, v)| v.into_owned())
        .unwrap_or_default()
}

fn canonical_query(pairs: &[(String, String)]) -> String {
    let mut enc_pairs: Vec<(String, String)> =
        pairs.iter().map(|(k, v)| (enc(k), enc(v))).collect();
    enc_pairs.sort();
    enc_pairs
        .into_iter()
        .map(|(k, v)| format!("{k}={v}"))
        .collect::<Vec<_>>()
        .join("&")
}

fn host_of(url: &url::Url) -> String {
    let host = url.host_str().unwrap_or_default();
    match url.port() {
        Some(p) => format!("{host}:{p}"),
        None => host.to_string(),
    }
}

fn signing_key(secret: &str, date: &str, region: &str, service: &str) -> hmac::Key {
    let step =
        |key: &[u8], msg: &str| hmac::sign(&hmac::Key::new(hmac::HMAC_SHA256, key), msg.as_bytes());
    let k = step(format!("AWS4{secret}").as_bytes(), date);
    let k = step(k.as_ref(), region);
    let k = step(k.as_ref(), service);
    let k = step(k.as_ref(), "aws4_request");
    hmac::Key::new(hmac::HMAC_SHA256, k.as_ref())
}

fn signature(c: &Creds, amz_date: &str, canonical: &str) -> (String, String) {
    let date = &amz_date[..8];
    let scope = format!("{date}/{}/{}/aws4_request", c.region, c.service);
    let to_sign = format!(
        "AWS4-HMAC-SHA256\n{amz_date}\n{scope}\n{}",
        sha256_hex(canonical.as_bytes())
    );
    let sig = hmac::sign(
        &signing_key(c.secret_key, date, c.region, c.service),
        to_sign.as_bytes(),
    );
    (hex(sig.as_ref()), scope)
}

/// Header signing. `headers` are the extra ones to sign besides host (lowercase name, value);
/// returns the headers to add: x-amz-date, x-amz-content-sha256, x-amz-security-token, authorization.
pub fn sign_headers(
    c: &Creds,
    method: &str,
    url: &url::Url,
    amz_date: &str,
    payload: &str,
    content_sha_header: bool,
) -> Vec<(String, String)> {
    let mut signed: Vec<(String, String)> = vec![
        ("host".into(), host_of(url)),
        ("x-amz-date".into(), amz_date.into()),
    ];
    if content_sha_header {
        signed.push(("x-amz-content-sha256".into(), payload.into()));
    }
    if !c.session_token.is_empty() {
        signed.push(("x-amz-security-token".into(), c.session_token.into()));
    }
    signed.sort();
    let names = signed
        .iter()
        .map(|(k, _)| k.as_str())
        .collect::<Vec<_>>()
        .join(";");
    let canon_headers: String = signed
        .iter()
        .map(|(k, v)| format!("{k}:{}\n", v.trim()))
        .collect();
    let pairs: Vec<(String, String)> = url
        .query_pairs()
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();
    let canonical = format!(
        "{method}\n{}\n{}\n{canon_headers}\n{names}\n{payload}",
        canonical_uri(url, c.service),
        canonical_query(&pairs)
    );
    let (sig, scope) = signature(c, amz_date, &canonical);
    let auth = format!(
        "AWS4-HMAC-SHA256 Credential={}/{scope}, SignedHeaders={names}, Signature={sig}",
        c.access_key
    );
    let mut out: Vec<(String, String)> = signed.into_iter().filter(|(k, _)| k != "host").collect();
    out.push(("authorization".into(), auth));
    out
}

/// A presigned URL: the signature and its inputs in the query, only `host` signed, payload unsigned.
pub fn presign(c: &Creds, method: &str, url: &url::Url, amz_date: &str, expires: u32) -> url::Url {
    let date = &amz_date[..8];
    let scope = format!("{date}/{}/{}/aws4_request", c.region, c.service);
    let mut pairs: Vec<(String, String)> = url
        .query_pairs()
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();
    pairs.push(("X-Amz-Algorithm".into(), "AWS4-HMAC-SHA256".into()));
    pairs.push((
        "X-Amz-Credential".into(),
        format!("{}/{scope}", c.access_key),
    ));
    pairs.push(("X-Amz-Date".into(), amz_date.into()));
    pairs.push(("X-Amz-Expires".into(), expires.to_string()));
    if !c.session_token.is_empty() {
        pairs.push(("X-Amz-Security-Token".into(), c.session_token.into()));
    }
    pairs.push(("X-Amz-SignedHeaders".into(), "host".into()));
    let canonical = format!(
        "{method}\n{}\n{}\nhost:{}\n\nhost\n{UNSIGNED}",
        canonical_uri(url, c.service),
        canonical_query(&pairs),
        host_of(url)
    );
    let (sig, _) = signature(c, amz_date, &canonical);
    pairs.push(("X-Amz-Signature".into(), sig));
    let mut out = url.clone();
    out.set_query(Some(&canonical_query(&pairs)));
    out
}

/// `YYYYMMDDTHHMMSSZ` for now, UTC.
pub fn amz_now() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64;
    amz_date(secs)
}

fn amz_date(secs: i64) -> String {
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    // civil from days (Howard Hinnant)
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    format!(
        "{y:04}{m:02}{d:02}T{:02}{:02}{:02}Z",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const C: Creds = Creds {
        access_key: "AKIDEXAMPLE",
        secret_key: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
        session_token: "",
        region: "us-east-1",
        service: "service",
    };

    // AWS SigV4 test suite: get-vanilla, get-vanilla-query-order-key-case
    #[test]
    fn aws_test_suite() {
        let url = url::Url::parse("https://example.amazonaws.com/").unwrap();
        let h = sign_headers(
            &C,
            "GET",
            &url,
            "20150830T123600Z",
            &payload_hash(None),
            false,
        );
        let auth = &h.iter().find(|(k, _)| k == "authorization").unwrap().1;
        assert_eq!(auth, "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31");

        let url =
            url::Url::parse("https://example.amazonaws.com/?Param2=value2&Param1=value1").unwrap();
        let h = sign_headers(
            &C,
            "GET",
            &url,
            "20150830T123600Z",
            &payload_hash(None),
            false,
        );
        assert!(h.iter().any(|(k, v)| k == "authorization"
            && v.ends_with(
                "Signature=b97d918cfa904a5beff61c982a1b6f458b799221646efd99d3219ec94cdf2500"
            )));
    }

    #[test]
    fn date_format() {
        assert_eq!(amz_date(1_440_938_160), "20150830T123600Z");
        assert_eq!(amz_date(951_782_400), "20000229T000000Z");
    }

    #[test]
    fn uri_encoding() {
        let url = url::Url::parse("https://h/a b/c%2Fd").unwrap();
        assert_eq!(canonical_uri(&url, "s3"), "/a%20b/c%2Fd");
        assert_eq!(canonical_uri(&url, "execute-api"), "/a%2520b/c%252Fd");
    }

    #[test]
    fn presign_query_is_sorted_and_signed() {
        let url = url::Url::parse("https://example.amazonaws.com/x?b=2").unwrap();
        let out = presign(&C, "GET", &url, "20150830T123600Z", 86_400);
        let q = out.query().unwrap();
        assert!(q.contains(
            "X-Amz-Credential=AKIDEXAMPLE%2F20150830%2Fus-east-1%2Fservice%2Faws4_request"
        ));
        assert!(q.contains("X-Amz-Signature="));
        assert!(q.starts_with("X-Amz-Algorithm") && q.contains("&b=2"));
    }
}
