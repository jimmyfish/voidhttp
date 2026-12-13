//! Cookie jar tests: the `Jars` API the dialog calls, the `ScopedJar` a request client holds, and the jar files.
//! Hosts are under `.test` and every value is a dummy. Files go to a fresh folder under the system temp dir.

use super::*;
use reqwest::header::HeaderValue;
use reqwest::Url;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const API: &str = "api.shopfront.test";
const AUTH: &str = "auth.shopfront.test";
const SHOP: &str = ".shopfront.test";

/// 2099-10-21T07:28:00Z in unix ms.
const FAR_MS: i64 = 4_096_250_880_000;
const FAR: &str = "Wed, 21 Oct 2099 07:28:00 GMT";

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64
}

fn key(domain: &str, path: &str, name: &str) -> CookieKey {
    CookieKey {
        domain: domain.into(),
        path: path.into(),
        name: name.into(),
    }
}

fn scope(jar: &str, send: bool, store: bool) -> CookieScope {
    CookieScope {
        jar: jar.into(),
        send,
        store,
        persist: false,
    }
}

/// The one listed cookie called `name`; fails when there is none or more than one.
fn row(rows: &[CookieRow], name: &str) -> CookieRow {
    let found: Vec<_> = rows.iter().filter(|r| r.name == name).collect();
    assert_eq!(
        found.len(),
        1,
        "expected one cookie named {name}, got {rows:?}"
    );
    found[0].clone()
}

fn names(rows: &[CookieRow]) -> Vec<String> {
    let mut n: Vec<_> = rows.iter().map(|r| r.name.clone()).collect();
    n.sort();
    n
}

/// The Cookie header the scoped jar would send to `url`, "" when it sends none.
fn sent(p: &ScopedJar, url: &str) -> String {
    p.cookies(&Url::parse(url).unwrap())
        .map(|h| h.to_str().unwrap().to_string())
        .unwrap_or_default()
}

/// Feeds one Set-Cookie header to the scoped jar as if `url` had answered with it.
fn receive(p: &ScopedJar, url: &str, set_cookie: &'static str) {
    let h = HeaderValue::from_static(set_cookie);
    p.set_cookies(&mut std::iter::once(&h), &Url::parse(url).unwrap());
}

/// The error text of a `set` that must fail.
fn set_err(j: &Jars, domain: &str, line: &str) -> String {
    j.set("col_err", false, domain, line, None).expect_err(line)
}

/// A fresh, empty temp folder (not created yet: the jar must create it), removed when dropped.
struct TempDir(PathBuf);

impl TempDir {
    fn new(name: &str) -> Self {
        let base =
            std::env::temp_dir().join(format!("voidhttp-cookies-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        TempDir(base)
    }
    /// The folder handed to the jars, one level down, as lib.rs does with `local_dir/cookies`.
    fn dir(&self) -> PathBuf {
        self.0.join("cookies")
    }
    fn file(&self, jar: &str) -> PathBuf {
        self.dir().join(format!("{jar}.json"))
    }
    /// Every file anywhere under the temp folder.
    fn files(&self) -> Vec<PathBuf> {
        fn walk(p: &Path, out: &mut Vec<PathBuf>) {
            let Ok(rd) = std::fs::read_dir(p) else { return };
            for e in rd.flatten() {
                let p = e.path();
                if p.is_dir() {
                    walk(&p, out)
                } else {
                    out.push(p)
                }
            }
        }
        let mut out = Vec::new();
        walk(&self.0, &mut out);
        out
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

// ---------------------------------------------------------------- set + list

/// The default scope is the jar "" that sends and stores but is never saved.
#[test]
fn default_scope_is_the_unsaved_default_jar() {
    assert_eq!(
        CookieScope::default(),
        CookieScope {
            jar: String::new(),
            send: true,
            store: true,
            persist: false
        }
    );
}

/// A cookie set for a bare host is host-only: listed under that host, with its path and flags, and no expiry.
#[test]
fn set_host_only_session_cookie_round_trips() {
    let j = Jars::default();
    let set = j
        .set(
            "col_1",
            false,
            API,
            "sid=abc123; Path=/v1; Secure; HttpOnly; SameSite=Lax",
            None,
        )
        .unwrap();
    let want = CookieRow {
        domain: API.into(),
        name: "sid".into(),
        value: "abc123".into(),
        path: "/v1".into(),
        expires: None,
        secure: true,
        http_only: true,
        same_site: Some("Lax".into()),
    };
    assert_eq!(set, want);
    assert_eq!(j.list("col_1", false).unwrap(), vec![want]);
}

/// A leading dot in the domain makes a domain cookie, listed with the dot.
#[test]
fn set_dotted_domain_makes_a_domain_cookie() {
    let j = Jars::default();
    let set = j
        .set("col_1", false, SHOP, "theme=dark; Path=/", None)
        .unwrap();
    assert_eq!(set.domain, SHOP);
    assert_eq!(row(&j.list("col_1", false).unwrap(), "theme").domain, SHOP);
}

/// Without Secure, HttpOnly or SameSite the flags are off and SameSite is None.
#[test]
fn set_without_flags_lists_them_off() {
    let j = Jars::default();
    let r = j.set("col_1", false, API, "lang=en; Path=/", None).unwrap();
    assert!(!r.secure);
    assert!(!r.http_only);
    assert_eq!(r.same_site, None);
}

/// SameSite comes back in its canonical spelling, Strict and None included.
#[test]
fn set_keeps_same_site_strict_and_none() {
    let j = Jars::default();
    let strict = j
        .set("col_1", false, API, "a=1; Path=/; SameSite=Strict", None)
        .unwrap();
    let none = j
        .set(
            "col_1",
            false,
            API,
            "b=1; Path=/; Secure; SameSite=None",
            None,
        )
        .unwrap();
    assert_eq!(strict.same_site.as_deref(), Some("Strict"));
    assert_eq!(none.same_site.as_deref(), Some("None"));
}

/// An Expires date is listed as that instant in unix ms.
#[test]
fn set_with_expires_lists_unix_ms() {
    let j = Jars::default();
    let line = format!("promo=spring; Path=/; Expires={FAR}");
    let r = j.set("col_1", false, API, &line, None).unwrap();
    assert_eq!(r.expires, Some(FAR_MS));
    assert_eq!(
        row(&j.list("col_1", false).unwrap(), "promo").expires,
        Some(FAR_MS)
    );
}

/// A Max-Age is listed as now plus that many seconds.
#[test]
fn set_with_max_age_lists_now_plus_seconds() {
    let j = Jars::default();
    let before = now_ms();
    let r = j
        .set("col_1", false, API, "cart=c-42; Path=/; Max-Age=3600", None)
        .unwrap();
    let at = r.expires.expect("Max-Age gives an expiry");
    assert!(
        at >= before + 3_600_000 - 2_000 && at <= now_ms() + 3_600_000 + 2_000,
        "{at}"
    );
}

/// Setting a cookie with the same domain, path and name replaces it, as a server's Set-Cookie would.
#[test]
fn set_same_domain_path_name_replaces() {
    let j = Jars::default();
    j.set("col_1", false, API, "sid=old; Path=/", None).unwrap();
    j.set("col_1", false, API, "sid=new; Path=/", None).unwrap();
    let rows = j.list("col_1", false).unwrap();
    assert_eq!(rows.len(), 1, "{rows:?}");
    assert_eq!(rows[0].value, "new");
}

/// The same name on another path or another domain is a separate cookie.
#[test]
fn set_other_path_or_domain_is_another_cookie() {
    let j = Jars::default();
    j.set("col_1", false, API, "sid=a; Path=/", None).unwrap();
    j.set("col_1", false, API, "sid=b; Path=/v1", None).unwrap();
    j.set("col_1", false, AUTH, "sid=c; Path=/", None).unwrap();
    assert_eq!(j.list("col_1", false).unwrap().len(), 3);
}

/// `replace` removes the edited cookie first, so renaming leaves only the new name.
#[test]
fn set_with_replace_renames() {
    let j = Jars::default();
    j.set("col_1", false, API, "sid=abc; Path=/", None).unwrap();
    j.set(
        "col_1",
        false,
        API,
        "token=abc; Path=/",
        Some(&key(API, "/", "sid")),
    )
    .unwrap();
    assert_eq!(names(&j.list("col_1", false).unwrap()), vec!["token"]);
}

/// `replace` also covers moving a cookie to another path: the old one is gone.
#[test]
fn set_with_replace_moves_path() {
    let j = Jars::default();
    j.set("col_1", false, API, "sid=abc; Path=/", None).unwrap();
    j.set(
        "col_1",
        false,
        API,
        "sid=abc; Path=/v2",
        Some(&key(API, "/", "sid")),
    )
    .unwrap();
    let rows = j.list("col_1", false).unwrap();
    assert_eq!(rows.len(), 1, "{rows:?}");
    assert_eq!(rows[0].path, "/v2");
}

/// An invalid line with `replace` fails before anything changes: the edited cookie stays as it was.
#[test]
fn invalid_line_with_replace_leaves_original() {
    let j = Jars::default();
    j.set("col_1", false, API, "sid=abc; Path=/", None).unwrap();
    let err = j
        .set("col_1", false, API, "sid", Some(&key(API, "/", "sid")))
        .unwrap_err();
    assert_eq!(err, "Start with name=value.");
    let rows = j.list("col_1", false).unwrap();
    assert_eq!(rows.len(), 1, "{rows:?}");
    assert_eq!(
        (rows[0].name.as_str(), rows[0].value.as_str()),
        ("sid", "abc")
    );
}

/// A bad domain with `replace` also leaves the edited cookie in place.
#[test]
fn bad_domain_with_replace_leaves_original() {
    let j = Jars::default();
    j.set("col_1", false, API, "sid=abc; Path=/", None).unwrap();
    assert!(j
        .set(
            "col_1",
            false,
            "not a host",
            "sid=x; Path=/",
            Some(&key(API, "/", "sid"))
        )
        .is_err());
    assert_eq!(row(&j.list("col_1", false).unwrap(), "sid").value, "abc");
}

/// A Domain attribute in the line wins over the domain argument.
#[test]
fn domain_attribute_overrides_domain_argument() {
    let j = Jars::default();
    let r = j
        .set(
            "col_1",
            false,
            AUTH,
            "sso=on; Path=/; Domain=shopfront.test",
            None,
        )
        .unwrap();
    assert_eq!(r.domain, SHOP);
    assert_eq!(row(&j.list("col_1", false).unwrap(), "sso").domain, SHOP);
}

// ---------------------------------------------------------------- errors (exact text)

/// A line without `=` before the first `;` has no name=value pair.
#[test]
fn err_no_name_value() {
    assert_eq!(
        set_err(&Jars::default(), API, "sid"),
        "Start with name=value."
    );
}

/// An empty name is refused.
#[test]
fn err_empty_name() {
    assert_eq!(
        set_err(&Jars::default(), API, "=abc; Path=/"),
        "The name is empty or has a space, comma or semicolon."
    );
}

/// A name with a space is refused with the same text.
#[test]
fn err_name_with_space() {
    assert_eq!(
        set_err(&Jars::default(), API, "my sid=abc; Path=/"),
        "The name is empty or has a space, comma or semicolon."
    );
}

/// A name with a comma is refused with the same text.
#[test]
fn err_name_with_comma() {
    assert_eq!(
        set_err(&Jars::default(), API, "a,b=abc; Path=/"),
        "The name is empty or has a space, comma or semicolon."
    );
}

/// An Expires value that is not a date quotes the value as typed.
#[test]
fn err_expires_not_a_date() {
    assert_eq!(
        set_err(&Jars::default(), API, "sid=abc; Expires=next week"),
        "Expires “next week” is not a date."
    );
}

/// A fractional Max-Age is refused.
#[test]
fn err_max_age_not_whole() {
    assert_eq!(
        set_err(&Jars::default(), API, "sid=abc; Max-Age=1.5"),
        "Max-Age takes whole seconds."
    );
}

/// A Max-Age that is not a number is refused with the same text.
#[test]
fn err_max_age_not_a_number() {
    assert_eq!(
        set_err(&Jars::default(), API, "sid=abc; Max-Age=soon"),
        "Max-Age takes whole seconds."
    );
}

/// An unknown SameSite value is refused.
#[test]
fn err_same_site_unknown() {
    assert_eq!(
        set_err(&Jars::default(), API, "sid=abc; SameSite=Loose"),
        "SameSite is Lax, Strict or None."
    );
}

/// An unknown attribute is quoted whole, as typed and trimmed.
#[test]
fn err_unknown_attribute() {
    assert_eq!(
        set_err(&Jars::default(), API, "sid=abc;  Colour=blue  ; Path=/"),
        "“Colour=blue” is not a cookie attribute."
    );
}

/// Attribute names are case-insensitive: lowercase ones are accepted.
#[test]
fn attributes_are_case_insensitive() {
    let r = Jars::default()
        .set(
            "col_1",
            false,
            API,
            "sid=abc; path=/v1; secure; httponly; samesite=Strict",
            None,
        )
        .unwrap();
    assert_eq!(r.path, "/v1");
    assert!(r.secure && r.http_only);
    assert_eq!(r.same_site.as_deref(), Some("Strict"));
}

/// An Expires in the past would be dropped at once, so it is refused.
#[test]
fn err_expires_in_the_past() {
    assert_eq!(
        set_err(
            &Jars::default(),
            API,
            "sid=abc; Expires=Thu, 01 Jan 2004 00:00:00 GMT"
        ),
        "That date has passed, so the jar would drop the cookie at once."
    );
}

/// SameSite=None without Secure is refused.
#[test]
fn err_same_site_none_without_secure() {
    assert_eq!(
        set_err(&Jars::default(), API, "sid=abc; SameSite=None"),
        "SameSite=None needs Secure."
    );
}

/// A domain with a space is refused.
#[test]
fn err_bad_domain() {
    assert_eq!(
        set_err(&Jars::default(), "api shopfront", "sid=abc; Path=/"),
        "Give a domain such as api.example.com."
    );
}

/// An empty domain is refused with the same text.
#[test]
fn err_empty_domain() {
    assert_eq!(
        set_err(&Jars::default(), "  ", "sid=abc; Path=/"),
        "Give a domain such as api.example.com."
    );
}

/// A URL is not a domain.
#[test]
fn err_url_as_domain() {
    assert_eq!(
        set_err(
            &Jars::default(),
            "https://api.shopfront.test",
            "sid=abc; Path=/"
        ),
        "Give a domain such as api.example.com."
    );
}

/// The domain is trimmed and lowercased; `localhost` is a valid domain.
#[test]
fn domain_is_trimmed_lowercased_and_localhost_ok() {
    let j = Jars::default();
    assert_eq!(
        j.set("col_1", false, "  API.ShopFront.test ", "a=1; Path=/", None)
            .unwrap()
            .domain,
        API
    );
    assert_eq!(
        j.set("col_1", false, "localhost", "b=1; Path=/", None)
            .unwrap()
            .domain,
        "localhost"
    );
}

/// A failed set leaves the jar empty.
#[test]
fn failed_set_stores_nothing() {
    let j = Jars::default();
    let _ = set_err(&j, API, "sid=abc; Colour=blue");
    assert!(j.list("col_err", false).unwrap().is_empty());
}

// ---------------------------------------------------------------- delete + clear

/// `delete` removes exactly the cookies named by the keys.
#[test]
fn delete_by_keys() {
    let j = Jars::default();
    j.set("col_1", false, API, "a=1; Path=/", None).unwrap();
    j.set("col_1", false, API, "b=1; Path=/", None).unwrap();
    j.set("col_1", false, SHOP, "c=1; Path=/", None).unwrap();
    j.delete("col_1", false, &[key(API, "/", "a"), key(SHOP, "/", "c")])
        .unwrap();
    assert_eq!(names(&j.list("col_1", false).unwrap()), vec!["b"]);
}

/// `delete` with a key that matches nothing is not an error and changes nothing.
#[test]
fn delete_unknown_key_is_harmless() {
    let j = Jars::default();
    j.set("col_1", false, API, "a=1; Path=/", None).unwrap();
    j.delete("col_1", false, &[key(AUTH, "/", "a")]).unwrap();
    assert_eq!(j.list("col_1", false).unwrap().len(), 1);
}

/// `clear` with no domain empties the whole jar.
#[test]
fn clear_whole_jar() {
    let j = Jars::default();
    j.set("col_1", false, API, "a=1; Path=/", None).unwrap();
    j.set("col_1", false, AUTH, "b=1; Path=/", None).unwrap();
    j.set("col_1", false, SHOP, "c=1; Path=/", None).unwrap();
    j.clear("col_1", false, None).unwrap();
    assert!(j.list("col_1", false).unwrap().is_empty());
}

/// `clear` with a domain (in list notation) removes only that domain's cookies.
#[test]
fn clear_one_domain_only() {
    let j = Jars::default();
    j.set("col_1", false, API, "a=1; Path=/", None).unwrap();
    j.set("col_1", false, API, "a2=1; Path=/v1", None).unwrap();
    j.set("col_1", false, AUTH, "b=1; Path=/", None).unwrap();
    j.set("col_1", false, SHOP, "c=1; Path=/", None).unwrap();
    j.clear("col_1", false, Some(API)).unwrap();
    assert_eq!(names(&j.list("col_1", false).unwrap()), vec!["b", "c"]);
}

/// Clearing the dotted domain removes the domain cookies but not the host-only ones under it.
#[test]
fn clear_dotted_domain_keeps_host_only() {
    let j = Jars::default();
    j.set("col_1", false, API, "a=1; Path=/", None).unwrap();
    j.set("col_1", false, SHOP, "c=1; Path=/", None).unwrap();
    j.clear("col_1", false, Some(SHOP)).unwrap();
    assert_eq!(names(&j.list("col_1", false).unwrap()), vec!["a"]);
}

// ---------------------------------------------------------------- separate jars

/// A cookie set in jar "a" is not listed in jar "b" nor in the default jar.
#[test]
fn jars_are_separate() {
    let j = Jars::default();
    j.set("a", false, API, "sid=abc; Path=/", None).unwrap();
    assert_eq!(j.list("a", false).unwrap().len(), 1);
    assert!(j.list("b", false).unwrap().is_empty());
    assert!(j.list("", false).unwrap().is_empty());
}

/// Clearing one jar leaves another untouched.
#[test]
fn clear_touches_one_jar_only() {
    let j = Jars::default();
    j.set("a", false, API, "sid=1; Path=/", None).unwrap();
    j.set("b", false, API, "sid=2; Path=/", None).unwrap();
    j.clear("a", false, None).unwrap();
    assert_eq!(row(&j.list("b", false).unwrap(), "sid").value, "2");
}

// ---------------------------------------------------------------- ScopedJar

/// With send off, the client gets no Cookie header even though a cookie matches.
#[test]
fn scoped_send_off_sends_nothing() {
    let j = Jars::default();
    j.set("a", false, API, "sid=abc; Path=/", None).unwrap();
    let p = j.provider(&scope("a", false, true));
    assert!(p
        .cookies(&Url::parse("https://api.shopfront.test/v1").unwrap())
        .is_none());
}

/// With send on, the same jar sends the matching cookie.
#[test]
fn scoped_send_on_sends_hand_set_cookie() {
    let j = Jars::default();
    j.set("a", false, API, "sid=abc; Path=/", None).unwrap();
    let p = j.provider(&scope("a", true, true));
    assert_eq!(sent(&p, "https://api.shopfront.test/v1"), "sid=abc");
}

/// With store off, a Set-Cookie is not kept.
#[test]
fn scoped_store_off_keeps_nothing() {
    let j = Jars::default();
    let p = j.provider(&scope("a", true, false));
    receive(&p, "https://api.shopfront.test/login", "sid=abc; Path=/");
    assert!(j.list("a", false).unwrap().is_empty());
    assert_eq!(sent(&p, "https://api.shopfront.test/"), "");
}

/// With both on, a Set-Cookie is listed and sent back to matching URLs only.
#[test]
fn scoped_store_and_send_round_trip() {
    let j = Jars::default();
    let p = j.provider(&scope("a", true, true));
    receive(
        &p,
        "https://api.shopfront.test/v1/login",
        "sid=abc; Path=/v1; HttpOnly",
    );

    let r = row(&j.list("a", false).unwrap(), "sid");
    assert_eq!(
        (r.domain.as_str(), r.path.as_str(), r.value.as_str()),
        (API, "/v1", "abc")
    );
    assert!(r.http_only);

    assert_eq!(sent(&p, "https://api.shopfront.test/v1/cart"), "sid=abc");
    assert_eq!(
        sent(&p, "https://auth.shopfront.test/v1/cart"),
        "",
        "another host"
    );
    assert_eq!(
        sent(&p, "https://api.shopfront.test/v2/cart"),
        "",
        "another path"
    );
}

/// A stored cookie is not sent through a provider of another jar.
#[test]
fn scoped_providers_use_their_own_jar() {
    let j = Jars::default();
    receive(
        &j.provider(&scope("a", true, true)),
        "https://api.shopfront.test/",
        "sid=abc; Path=/",
    );
    assert_eq!(
        sent(
            &j.provider(&scope("b", true, true)),
            "https://api.shopfront.test/"
        ),
        ""
    );
    assert!(j.list("b", false).unwrap().is_empty());
}

/// A domain cookie set by hand reaches every subdomain; a host-only one stays on its host.
#[test]
fn scoped_domain_cookie_reaches_subdomains() {
    let j = Jars::default();
    j.set("a", false, SHOP, "theme=dark; Path=/", None).unwrap();
    j.set("a", false, API, "sid=abc; Path=/", None).unwrap();
    let p = j.provider(&scope("a", true, true));
    assert_eq!(sent(&p, "https://auth.shopfront.test/"), "theme=dark");
    let api = sent(&p, "https://api.shopfront.test/");
    assert!(
        api.contains("theme=dark") && api.contains("sid=abc"),
        "{api}"
    );
}

/// A provider made before a cookie is set by hand still sees it: the jar's store is shared, not copied.
#[test]
fn scoped_provider_sees_later_hand_edits() {
    let j = Jars::default();
    let p = j.provider(&scope("a", true, true));
    j.set("a", false, API, "sid=abc; Path=/", None).unwrap();
    assert_eq!(sent(&p, "https://api.shopfront.test/"), "sid=abc");
    j.clear("a", false, None).unwrap();
    assert_eq!(sent(&p, "https://api.shopfront.test/"), "");
}

// ---------------------------------------------------------------- persistence

/// `persist(jar, true)` writes `{dir}/{jar}.json`.
#[test]
fn persist_on_writes_the_jar_file() {
    let t = TempDir::new("persist-on");
    let j = Jars::with_dir(t.dir());
    j.set("col_1", false, API, "sid=abc; Path=/", None).unwrap();
    j.persist("col_1", true).unwrap();
    assert!(t.file("col_1").is_file(), "{:?}", t.files());
}

/// A fresh `Jars` on the same folder loads the file back on first touch, session cookies included.
#[test]
fn persisted_jar_loads_back_with_session_cookies() {
    let t = TempDir::new("reload");
    {
        let j = Jars::with_dir(t.dir());
        j.set("col_1", false, API, "sid=abc; Path=/v1; HttpOnly", None)
            .unwrap();
        j.set(
            "col_1",
            false,
            SHOP,
            &format!("promo=spring; Path=/; Expires={FAR}"),
            None,
        )
        .unwrap();
        j.persist("col_1", true).unwrap();
    }
    let j = Jars::with_dir(t.dir());
    let rows = j.list("col_1", true).unwrap();
    assert_eq!(names(&rows), vec!["promo", "sid"]);
    let sid = row(&rows, "sid");
    assert_eq!(
        (sid.domain.as_str(), sid.path.as_str(), sid.expires),
        (API, "/v1", None)
    );
    assert!(sid.http_only);
    let promo = row(&rows, "promo");
    assert_eq!((promo.domain.as_str(), promo.expires), (SHOP, Some(FAR_MS)));
}

/// With persist on, every change is saved: a set with `persist: true` writes the file without `persist()`.
#[test]
fn change_with_persist_saves() {
    let t = TempDir::new("autosave");
    {
        let j = Jars::with_dir(t.dir());
        j.set("col_1", true, API, "sid=abc; Path=/", None).unwrap();
        assert!(t.file("col_1").is_file());
        j.delete("col_1", true, &[key(API, "/", "sid")]).unwrap();
        j.set("col_1", true, API, "token=xyz; Path=/", None)
            .unwrap();
    }
    assert_eq!(
        names(&Jars::with_dir(t.dir()).list("col_1", true).unwrap()),
        vec!["token"]
    );
}

/// A Set-Cookie through a persisting scope is saved too.
#[test]
fn scoped_persist_saves_set_cookie() {
    let t = TempDir::new("scoped");
    {
        let j = Jars::with_dir(t.dir());
        let p = j.provider(&CookieScope {
            jar: "col_1".into(),
            send: true,
            store: true,
            persist: true,
        });
        receive(&p, "https://api.shopfront.test/login", "sid=abc; Path=/");
    }
    assert_eq!(
        names(&Jars::with_dir(t.dir()).list("col_1", true).unwrap()),
        vec!["sid"]
    );
}

/// Loading fills the jar the existing provider already holds, so a cached client sees the saved cookies.
#[test]
fn load_fills_the_store_a_provider_holds() {
    let t = TempDir::new("same-arc");
    {
        let j = Jars::with_dir(t.dir());
        j.set("col_1", true, API, "sid=abc; Path=/", None).unwrap();
    }
    let j = Jars::with_dir(t.dir());
    let p = j.provider(&scope("col_1", true, true));
    j.list("col_1", true).unwrap();
    assert_eq!(sent(&p, "https://api.shopfront.test/"), "sid=abc");
}

/// Without persist the file is neither read nor written.
#[test]
fn no_persist_neither_reads_nor_writes() {
    let t = TempDir::new("no-persist");
    {
        let j = Jars::with_dir(t.dir());
        j.set("col_1", true, API, "sid=abc; Path=/", None).unwrap();
    }
    let j = Jars::with_dir(t.dir());
    assert!(
        j.list("col_1", false).unwrap().is_empty(),
        "not loaded without persist"
    );
    j.set("col_2", false, API, "sid=abc; Path=/", None).unwrap();
    assert!(!t.file("col_2").exists());
}

/// `persist(jar, false)` deletes the file but keeps the cookies in memory.
#[test]
fn persist_off_deletes_the_file_keeps_memory() {
    let t = TempDir::new("persist-off");
    let j = Jars::with_dir(t.dir());
    j.set("col_1", true, API, "sid=abc; Path=/", None).unwrap();
    assert!(t.file("col_1").is_file());
    j.persist("col_1", false).unwrap();
    assert!(!t.file("col_1").exists());
    assert_eq!(names(&j.list("col_1", false).unwrap()), vec!["sid"]);
}

/// `persist(jar, false)` with no file is not an error.
#[test]
fn persist_off_without_file_is_ok() {
    let t = TempDir::new("persist-off-none");
    Jars::with_dir(t.dir()).persist("col_1", false).unwrap();
    assert!(t.files().is_empty());
}

/// The default jar "" is never written, whatever the flags say.
#[test]
fn default_jar_is_never_written() {
    let t = TempDir::new("default-jar");
    let j = Jars::with_dir(t.dir());
    let _ = j.set("", true, API, "sid=abc; Path=/", None);
    let _ = j.persist("", true);
    assert!(t.files().is_empty(), "{:?}", t.files());
}

/// A jar id with a slash or `..` is refused by `persist` and never written, inside or outside the folder.
#[test]
fn unsafe_jar_ids_are_never_written() {
    let t = TempDir::new("unsafe-ids");
    let j = Jars::with_dir(t.dir());
    for id in ["../escape", "a/b", "..", "a..b", "col 1"] {
        let _ = j.set(id, true, API, "sid=abc; Path=/", None);
        assert!(j.persist(id, true).is_err(), "persist({id:?}) must fail");
    }
    assert!(t.files().is_empty(), "{:?}", t.files());
    assert!(!t.0.join("escape.json").exists());
}

/// `forget` drops the jar's cookies and its file.
#[test]
fn forget_drops_jar_and_file() {
    let t = TempDir::new("forget");
    let j = Jars::with_dir(t.dir());
    j.set("col_1", true, API, "sid=abc; Path=/", None).unwrap();
    j.set("col_2", true, API, "sid=keep; Path=/", None).unwrap();
    j.forget("col_1").unwrap();
    assert!(!t.file("col_1").exists());
    assert!(j.list("col_1", true).unwrap().is_empty());
    assert!(t.file("col_2").is_file(), "other jars keep their file");
    assert_eq!(names(&j.list("col_2", true).unwrap()), vec!["sid"]);
}

/// `forget` on a jar that never existed is not an error.
#[test]
fn forget_unknown_jar_is_ok() {
    let t = TempDir::new("forget-unknown");
    Jars::with_dir(t.dir()).forget("col_none").unwrap();
}

/// `set_dir` on a default `Jars` turns on saving into that folder.
#[test]
fn set_dir_enables_saving() {
    let t = TempDir::new("set-dir");
    let j = Jars::default();
    j.set_dir(t.dir());
    j.set("col_1", true, API, "sid=abc; Path=/", None).unwrap();
    assert!(t.file("col_1").is_file());
}

/// With no folder (`Jars::default()`), persisting works in memory and writes no file anywhere we can see.
#[test]
fn no_dir_never_writes() {
    let id = format!("nodir_{}", std::process::id());
    let j = Jars::default();
    j.set(&id, true, API, "sid=abc; Path=/", None).unwrap();
    let _ = j.persist(&id, true);
    assert_eq!(names(&j.list(&id, true).unwrap()), vec!["sid"]);
    let file = format!("{id}.json");
    assert!(!Path::new(&file).exists());
    assert!(!std::env::temp_dir().join(&file).exists());
    assert!(!std::env::temp_dir().join("cookies").join(&file).exists());
}
