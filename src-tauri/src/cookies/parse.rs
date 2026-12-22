//! Parsing and formatting cookies for the cookie jar dialog.

use std::time::{SystemTime, UNIX_EPOCH};

use cookie_store::{Cookie, CookieDomain, CookieExpiration, RawCookie};
use url::Url;

use super::CookieRow;

const BAD_DOMAIN: &str = "Give a domain such as api.example.com.";

/// "api.example.com" for a host-only cookie, ".example.com" for a domain cookie.
pub(super) fn row_domain(d: &CookieDomain) -> String {
    match d {
        CookieDomain::HostOnly(h) => h.clone(),
        CookieDomain::Suffix(s) => format!(".{s}"),
        CookieDomain::NotPresent | CookieDomain::Empty => String::new(),
    }
}

pub(super) fn bare(domain: &str) -> &str {
    domain.strip_prefix('.').unwrap_or(domain)
}

pub(super) fn row(c: &Cookie<'_>) -> CookieRow {
    CookieRow {
        domain: row_domain(&c.domain),
        name: c.name().to_string(),
        value: c.value().to_string(),
        path: String::from(&c.path),
        expires: match &c.expires {
            CookieExpiration::AtUtc(t) => Some((t.unix_timestamp_nanos() / 1_000_000) as i64),
            CookieExpiration::SessionEnd => None,
        },
        secure: c.secure().unwrap_or(false),
        http_only: c.http_only().unwrap_or(false),
        same_site: c.same_site().map(|s| s.to_string()),
    }
}

/// `^\.?[a-z0-9-]+(\.[a-z0-9-]+)*$`, on a trimmed, lowercased domain.
fn domain_ok(d: &str) -> bool {
    let d = bare(d);
    !d.is_empty()
        && d.split('.').all(|label| {
            !label.is_empty()
                && label
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        })
}

/// Checks a Set-Cookie line typed in the dialog, the way the jar reads one, and returns it parsed
/// with the URL it is stored for: `https://{domain}/`, where a Domain attribute in the line wins
/// over `domain`, and a leading dot on `domain` stands for a Domain attribute.
pub(super) fn parse_line(domain: &str, line: &str) -> Result<(RawCookie<'static>, Url), String> {
    let domain = domain.trim().to_lowercase();
    if !domain_ok(&domain) {
        return Err(BAD_DOMAIN.into());
    }
    let mut parts = line.split(';').map(str::trim).filter(|p| !p.is_empty());
    let first = parts
        .next()
        .filter(|p| p.contains('='))
        .ok_or("Start with name=value.")?;
    let name = first.split_once('=').map_or("", |(n, _)| n.trim());
    if name.is_empty()
        || name
            .chars()
            .any(|c| c.is_whitespace() || c == ',' || c == ';')
    {
        return Err("The name is empty or has a space, comma or semicolon.".into());
    }
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64);
    let (mut max_age, mut expires, mut secure, mut none) = (None::<i64>, None::<i64>, false, false);
    let mut attr_domain: Option<String> = None;
    for a in parts {
        let (k, v) = match a.split_once('=') {
            Some((k, v)) => (k.trim(), v.trim()),
            None => (a, ""),
        };
        match k.to_ascii_lowercase().as_str() {
            "path" | "httponly" => {}
            "secure" => secure = true,
            "expires" => {
                let at = RawCookie::parse(format!("x=y; Expires={v}"))
                    .ok()
                    .and_then(|c| c.expires_datetime())
                    .ok_or_else(|| format!("Expires “{v}” is not a date."))?;
                expires = Some(at.unix_timestamp());
            }
            "max-age" => {
                let digits = v.strip_prefix('-').unwrap_or(v);
                if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
                    return Err("Max-Age takes whole seconds.".into());
                }
                // too many digits to fit: far in the future or the past
                let n = v.parse::<i64>().unwrap_or(if v.starts_with('-') {
                    i64::MIN
                } else {
                    i64::MAX
                });
                max_age = Some(n);
            }
            "samesite" => match v.to_ascii_lowercase().as_str() {
                "lax" | "strict" => none = false,
                "none" => none = true,
                _ => return Err("SameSite is Lax, Strict or None.".into()),
            },
            "domain" => {
                let d = v.to_lowercase();
                if !d.is_empty() {
                    if !domain_ok(&d) {
                        return Err(BAD_DOMAIN.into());
                    }
                    attr_domain = Some(bare(&d).to_string());
                }
            }
            _ => return Err(format!("“{a}” is not a cookie attribute.")),
        }
    }
    // Max-Age wins over Expires, as in the jar
    let passed = match (max_age, expires) {
        (Some(n), _) => n <= 0,
        (None, Some(at)) => at <= now,
        (None, None) => false,
    };
    if passed {
        return Err("That date has passed, so the jar would drop the cookie at once.".into());
    }
    if none && !secure {
        return Err("SameSite=None needs Secure.".into());
    }
    let mut raw =
        RawCookie::parse(line.trim().to_string()).map_err(|_| "Start with name=value.")?;
    let host = match attr_domain {
        Some(d) => d,
        None => {
            if domain.starts_with('.') {
                raw.set_domain(bare(&domain).to_string());
            }
            bare(&domain).to_string()
        }
    };
    let url = Url::parse(&format!("https://{host}/")).map_err(|_| BAD_DOMAIN)?;
    Ok((raw, url))
}
