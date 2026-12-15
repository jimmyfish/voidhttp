//! Cookie jars, one per collection (the jar id is the collection id). Requests outside any
//! collection use the default jar `""`, which is never saved. Each collection has three switches:
//! send (attach cookies), store (keep Set-Cookie) and persist (save the jar to disk, per device,
//! in the app data folder, never in the vault).
//!
//! A jar is a `cookie_store::CookieStore` behind a mutex. Pooled reqwest clients hold it through a
//! `ScopedJar`, which applies the send and store switches and saves the file after a Set-Cookie,
//! so redirect hops keep getting cookies too.

use std::{
    collections::HashMap,
    io::ErrorKind,
    path::{Path, PathBuf},
    sync::{Arc, LockResult, Mutex, MutexGuard},
    time::{SystemTime, UNIX_EPOCH},
};

use cookie_store::{
    Cookie, CookieDomain, CookieExpiration, CookieStore, RawCookie, RawCookieParseError,
};
use reqwest::{cookie::CookieStore as Provider, header::HeaderValue};
use serde::{Deserialize, Serialize};
use tauri::State;
use url::Url;

use crate::http::HttpState;

/// Which jar a request uses and what it may do with it.
#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub struct CookieScope {
    pub jar: String,
    pub send: bool,
    pub store: bool,
    pub persist: bool,
}

impl Default for CookieScope {
    /// The default jar: sends and stores, never saved.
    fn default() -> Self {
        Self {
            jar: String::new(),
            send: true,
            store: true,
            persist: false,
        }
    }
}

/// one cookie as the dialog shows it
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CookieRow {
    /// ".shopfront.test" for a domain cookie (sent to subdomains too), "api.shopfront.test" for a host-only one
    pub domain: String,
    pub name: String,
    pub value: String,
    pub path: String,
    /// unix ms; None = session cookie
    pub expires: Option<i64>,
    pub secure: bool,
    pub http_only: bool,
    /// "Lax" | "Strict" | "None"
    pub same_site: Option<String>,
}

/// Names one cookie; `domain` as in `CookieRow` (leading dot = domain cookie).
#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CookieKey {
    pub domain: String,
    pub path: String,
    pub name: String,
}

/// A `CookieStore` behind a mutex, as reqwest's cookie provider: Set-Cookie headers go in through
/// `store_response_cookies`, the Cookie header comes out of `get_request_values`.
#[derive(Default)]
struct StoreMutex(Mutex<CookieStore>);

impl StoreMutex {
    fn lock(&self) -> LockResult<MutexGuard<'_, CookieStore>> {
        self.0.lock()
    }
}

impl Provider for StoreMutex {
    fn set_cookies(&self, cookie_headers: &mut dyn Iterator<Item = &HeaderValue>, url: &Url) {
        let cookies = cookie_headers.filter_map(|val| {
            std::str::from_utf8(val.as_bytes())
                .map_err(RawCookieParseError::from)
                .and_then(RawCookie::parse)
                .map(|c| c.into_owned())
                .ok()
        });
        self.0.lock().unwrap().store_response_cookies(cookies, url);
    }

    fn cookies(&self, url: &Url) -> Option<HeaderValue> {
        let s = self
            .0
            .lock()
            .unwrap()
            .get_request_values(url)
            .map(|(name, value)| format!("{name}={value}"))
            .collect::<Vec<_>>()
            .join("; ");
        if s.is_empty() {
            return None;
        }
        HeaderValue::from_maybe_shared(bytes::Bytes::from(s)).ok()
    }
}

/// One jar: the store the clients share, and the file state.
struct Jar {
    store: Arc<StoreMutex>,
    /// one load or save at a time
    io: Mutex<JarFile>,
}

#[derive(Default)]
struct JarFile {
    /// the file was read into the store (the first touch with persist on)
    loaded: bool,
    /// forget() ran: a client that still holds the jar must not write the file again
    forgotten: bool,
}

impl Jar {
    fn new() -> Self {
        Self {
            store: Arc::new(StoreMutex::default()),
            io: Mutex::new(JarFile::default()),
        }
    }
}

#[derive(Default)]
struct Inner {
    /// where saved jars live; None = nothing is ever written or read
    dir: Option<PathBuf>,
    jars: HashMap<String, Arc<Jar>>,
}

/// every jar, by id; interior Mutex, all methods take &self
#[derive(Default)]
pub struct Jars {
    inner: Mutex<Inner>,
}

/// A jar as one pooled client sees it: Set-Cookie kept only when `store`, cookies sent only when
/// `send`, and the file saved after a Set-Cookie when the scope persists.
pub struct ScopedJar {
    jar: Arc<Jar>,
    send: bool,
    store: bool,
    file: Option<PathBuf>,
}

impl Provider for ScopedJar {
    fn set_cookies(&self, cookie_headers: &mut dyn Iterator<Item = &HeaderValue>, url: &Url) {
        if !self.store {
            return;
        }
        let mut headers = cookie_headers.peekable();
        if headers.peek().is_none() {
            return;
        }
        self.jar.store.set_cookies(&mut headers, url);
        if let Some(file) = &self.file {
            if let Err(e) = save(&self.jar, file) {
                eprintln!("voidHTTP: {e}");
            }
        }
    }

    fn cookies(&self, url: &Url) -> Option<HeaderValue> {
        if !self.send {
            return None;
        }
        self.jar.store.cookies(url)
    }
}

impl Jars {
    /// A set of jars saved in `dir` (tests; the app calls set_dir from setup).
    #[cfg_attr(not(test), allow(dead_code))]
    pub fn with_dir(dir: PathBuf) -> Self {
        let jars = Self::default();
        jars.set_dir(dir);
        jars
    }

    /// Once, from lib.rs setup: `store::local_dir(app)?.join("cookies")`.
    pub fn set_dir(&self, dir: PathBuf) {
        if let Ok(mut inner) = self.inner.lock() {
            inner.dir = Some(dir);
        }
    }

    /// The unexpired cookies of `jar`, by domain, path and name.
    pub fn list(&self, jar: &str, persist: bool) -> Result<Vec<CookieRow>, String> {
        let (jar, _) = self.touch(jar, persist)?;
        let store = jar.store.lock().map_err(|e| e.to_string())?;
        let mut rows: Vec<CookieRow> = store.iter_unexpired().map(row).collect();
        rows.sort_by(|a, b| {
            bare(&a.domain)
                .cmp(bare(&b.domain))
                .then_with(|| a.domain.cmp(&b.domain))
                .then_with(|| a.path.cmp(&b.path))
                .then_with(|| a.name.cmp(&b.name))
        });
        Ok(rows)
    }

    /// Parse `line` (a Set-Cookie line) for `domain`; a Domain attribute in the line wins over `domain`.
    /// `replace`: the cookie being edited, removed first (only after the line was checked, so an error leaves it).
    /// A cookie with the same domain, path and name is replaced, as a server's Set-Cookie would.
    pub fn set(
        &self,
        jar: &str,
        persist: bool,
        domain: &str,
        line: &str,
        replace: Option<&CookieKey>,
    ) -> Result<CookieRow, String> {
        let (raw, url) = parse_line(domain, line)?;
        let cookie = Cookie::try_from_raw_cookie(&raw, &url)
            .map_err(|e| format!("The jar would not keep this cookie: {e}."))?
            .into_owned();
        let out = row(&cookie);
        let (jar, file) = self.touch(jar, persist)?;
        {
            let mut store = jar.store.lock().map_err(|e| e.to_string())?;
            let old = replace.and_then(|k| store.remove(bare(&k.domain), &k.path, &k.name));
            if let Err(e) = store.insert(cookie, &url) {
                // put the edited cookie back: an error changes nothing
                if let Some(old) = old {
                    if let Ok(u) = Url::parse(&format!("https://{}/", String::from(&old.domain))) {
                        let _ = store.insert(old, &u);
                    }
                }
                return Err(format!("The jar would not keep this cookie: {e}."));
            }
        }
        if let Some(file) = file {
            save(&jar, &file)?;
        }
        Ok(out)
    }

    pub fn delete(&self, jar: &str, persist: bool, keys: &[CookieKey]) -> Result<(), String> {
        let (jar, file) = self.touch(jar, persist)?;
        {
            let mut store = jar.store.lock().map_err(|e| e.to_string())?;
            for k in keys {
                store.remove(bare(&k.domain), &k.path, &k.name);
            }
        }
        match file {
            Some(file) => save(&jar, &file),
            None => Ok(()),
        }
    }

    /// Empties the jar, or only the cookies of `domain` (in `CookieRow` notation). None = whole jar.
    pub fn clear(&self, jar: &str, persist: bool, domain: Option<&str>) -> Result<(), String> {
        let (jar, file) = self.touch(jar, persist)?;
        {
            let mut store = jar.store.lock().map_err(|e| e.to_string())?;
            match domain {
                None => store.clear(),
                Some(d) => {
                    let d = d.trim();
                    let keys: Vec<(String, String, String)> = store
                        .iter_any()
                        .filter(|c| row_domain(&c.domain).eq_ignore_ascii_case(d))
                        .map(|c| {
                            let domain = String::from(&c.domain);
                            (domain, String::from(&c.path), c.name().to_string())
                        })
                        .collect();
                    for (domain, path, name) in keys {
                        store.remove(&domain, &path, &name);
                    }
                }
            }
        }
        match file {
            Some(file) => save(&jar, &file),
            None => Ok(()),
        }
    }

    /// on: write the file now; off: delete the file (memory kept)
    pub fn persist(&self, jar: &str, on: bool) -> Result<(), String> {
        if !savable(jar) {
            return Err(format!("The cookie jar “{jar}” cannot be saved."));
        }
        if on {
            let (jar, file) = self.touch(jar, true)?;
            return match file {
                Some(file) => save(&jar, &file),
                None => Ok(()),
            };
        }
        let dir = self.inner.lock().map_err(|e| e.to_string())?.dir.clone();
        let Some(file) = dir.as_deref().and_then(|d| file_in(d, jar)) else {
            return Ok(());
        };
        // under the jar's io lock, so a save in progress finishes first
        let (jar, _) = self.touch(jar, false)?;
        let _io = jar.io.lock().map_err(|e| e.to_string())?;
        remove_file(&file)
    }

    /// drop the jar and its file (collection deleted)
    pub fn forget(&self, jar: &str) -> Result<(), String> {
        let (old, dir) = {
            let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
            (inner.jars.remove(jar), inner.dir.clone())
        };
        let mut io = None;
        if let Some(old) = &old {
            let mut f = old.io.lock().map_err(|e| e.to_string())?;
            f.forgotten = true;
            io = Some(f);
        }
        let result = match dir.as_deref().and_then(|d| file_in(d, jar)) {
            Some(file) => remove_file(&file),
            None => Ok(()),
        };
        drop(io);
        result
    }

    /// what Client::builder().cookie_provider takes: the jar's store, gated by scope.send / scope.store,
    /// saving the file after Set-Cookie when scope.persist
    pub fn provider(&self, scope: &CookieScope) -> Arc<ScopedJar> {
        let (jar, file) = match self.touch(&scope.jar, scope.persist) {
            Ok(t) => t,
            // a poisoned lock: a private jar that is never saved
            Err(_) => (Arc::new(Jar::new()), None),
        };
        Arc::new(ScopedJar {
            jar,
            send: scope.send,
            store: scope.store,
            file,
        })
    }

    /// The jar `id`, created on first use. With `persist`, its file path (when one can be written),
    /// and the file read into the store the first time.
    fn touch(&self, id: &str, persist: bool) -> Result<(Arc<Jar>, Option<PathBuf>), String> {
        let (jar, file) = {
            let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
            let jar = inner
                .jars
                .entry(id.to_string())
                .or_insert_with(|| Arc::new(Jar::new()))
                .clone();
            let file = if persist {
                inner.dir.as_deref().and_then(|d| file_in(d, id))
            } else {
                None
            };
            (jar, file)
        };
        if let Some(file) = &file {
            let mut io = jar.io.lock().map_err(|e| e.to_string())?;
            if !io.loaded {
                load(&jar, file)?;
                io.loaded = true;
            }
        }
        Ok((jar, file))
    }
}

/// Ids that can name a file: `[A-Za-z0-9_-]+`. The default jar "" is never saved.
fn savable(id: &str) -> bool {
    !id.is_empty()
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

fn file_in(dir: &Path, id: &str) -> Option<PathBuf> {
    savable(id).then(|| dir.join(format!("{id}.json")))
}

fn remove_file(file: &Path) -> Result<(), String> {
    match std::fs::remove_file(file) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("cannot delete {file:?}: {e}")),
    }
}

/// Reads `file` into the jar's store, in place (cached clients hold that store). Cookies already in
/// memory win over the file's. A corrupt file is moved aside; a missing one is no error.
fn load(jar: &Jar, file: &Path) -> Result<(), String> {
    let bytes = match std::fs::read(file) {
        Ok(b) => b,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(format!("cannot read {file:?}: {e}")),
    };
    let saved: Vec<Cookie<'static>> = match serde_json::from_slice(&bytes) {
        Ok(c) => c,
        Err(e) => {
            let _ = std::fs::rename(file, file.with_extension("json.corrupt"));
            eprintln!("voidHTTP: {file:?} is corrupt ({e}); moved aside");
            return Ok(());
        }
    };
    let mut store = jar.store.lock().map_err(|e| e.to_string())?;
    let memory: Vec<Cookie<'static>> = store.iter_any().cloned().collect();
    let merged = saved.into_iter().chain(memory).map(Ok::<_, ()>);
    *store = CookieStore::from_cookies(merged, false).unwrap_or_default();
    Ok(())
}

/// Writes every unexpired cookie (session cookies too) to `file`, atomically: temp file + rename.
/// The folder is created private to the user on unix.
fn save(jar: &Jar, file: &Path) -> Result<(), String> {
    let io = jar.io.lock().map_err(|e| e.to_string())?;
    if io.forgotten {
        return Ok(());
    }
    let bytes = {
        let store = jar.store.lock().map_err(|e| e.to_string())?;
        let cookies: Vec<&Cookie<'static>> = store.iter_unexpired().collect();
        serde_json::to_vec(&cookies).map_err(|e| e.to_string())?
    };
    if let Some(dir) = file.parent() {
        if !dir.exists() {
            std::fs::create_dir_all(dir).map_err(|e| format!("cannot create {dir:?}: {e}"))?;
            // Cookies can hold sessions: keep the folder private to the user.
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700));
            }
        }
    }
    let tmp = file.with_extension("json.tmp");
    std::fs::write(&tmp, bytes).map_err(|e| format!("write {tmp:?}: {e}"))?;
    std::fs::rename(&tmp, file).map_err(|e| format!("rename {tmp:?}: {e}"))?;
    drop(io);
    Ok(())
}

/// "api.example.com" for a host-only cookie, ".example.com" for a domain cookie.
fn row_domain(d: &CookieDomain) -> String {
    match d {
        CookieDomain::HostOnly(h) => h.clone(),
        CookieDomain::Suffix(s) => format!(".{s}"),
        CookieDomain::NotPresent | CookieDomain::Empty => String::new(),
    }
}

fn bare(domain: &str) -> &str {
    domain.strip_prefix('.').unwrap_or(domain)
}

fn row(c: &Cookie<'_>) -> CookieRow {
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

const BAD_DOMAIN: &str = "Give a domain such as api.example.com.";

/// Checks a Set-Cookie line typed in the dialog, the way the jar reads one, and returns it parsed
/// with the URL it is stored for: `https://{domain}/`, where a Domain attribute in the line wins
/// over `domain`, and a leading dot on `domain` stands for a Domain attribute.
fn parse_line(domain: &str, line: &str) -> Result<(RawCookie<'static>, Url), String> {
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

#[tauri::command]
pub async fn cookies_list(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
) -> Result<Vec<CookieRow>, String> {
    http.cookies.list(&jar, persist)
}

#[tauri::command]
pub async fn cookies_set(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
    domain: String,
    line: String,
    replace: Option<CookieKey>,
) -> Result<CookieRow, String> {
    http.cookies
        .set(&jar, persist, &domain, &line, replace.as_ref())
}

#[tauri::command]
pub async fn cookies_delete(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
    keys: Vec<CookieKey>,
) -> Result<(), String> {
    http.cookies.delete(&jar, persist, &keys)
}

#[tauri::command]
pub async fn cookies_clear(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
    domain: Option<String>,
) -> Result<(), String> {
    http.cookies.clear(&jar, persist, domain.as_deref())
}

#[tauri::command]
pub async fn cookies_persist(
    http: State<'_, HttpState>,
    jar: String,
    on: bool,
) -> Result<(), String> {
    http.cookies.persist(&jar, on)
}

/// Also drops that jar's pooled clients, which hold its store.
#[tauri::command]
pub async fn cookies_forget(http: State<'_, HttpState>, jar: String) -> Result<(), String> {
    http.cookies.forget(&jar)?;
    http.drop_jar_clients(&jar);
    Ok(())
}

#[cfg(test)]
mod tests;
