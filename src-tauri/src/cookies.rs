//! Cookie jars, one per collection (the jar id is the collection id). Requests outside any
//! collection use the default jar `""`, which is never saved. Each collection has three switches:
//! send (attach cookies), store (keep Set-Cookie) and persist (save the jar to disk, per device,
//! in the app data folder, never in the vault).
//!
//! A jar is a `cookie_store::CookieStore` behind a mutex. Pooled reqwest clients hold it through a
//! `ScopedJar`, which applies the send and store switches and saves the file after a Set-Cookie,
//! so redirect hops keep getting cookies too.

mod parse;
mod persist;

use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Arc, LockResult, Mutex, MutexGuard},
};

use cookie_store::{Cookie, CookieStore, RawCookie, RawCookieParseError};
use reqwest::{cookie::CookieStore as Provider, header::HeaderValue};
use serde::{Deserialize, Serialize};
use url::Url;

use parse::{bare, parse_line, row, row_domain};
use persist::{file_in, load, remove_file, savable, save, save_background};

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
        self.0
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .store_response_cookies(cookies, url);
    }

    fn cookies(&self, url: &Url) -> Option<HeaderValue> {
        let s = self
            .0
            .lock()
            .unwrap_or_else(|e| e.into_inner())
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
            save_background(self.jar.clone(), file.clone());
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

    /// Runs `change` on the store of `jar`, then saves the file when the jar persists.
    /// An error from `change` returns before anything is saved.
    fn mutate(
        &self,
        jar: &str,
        persist: bool,
        change: impl FnOnce(&mut CookieStore) -> Result<(), String>,
    ) -> Result<(), String> {
        let (jar, file) = self.touch(jar, persist)?;
        change(&mut *jar.store.lock().map_err(|e| e.to_string())?)?;
        match file {
            Some(file) => save(&jar, &file),
            None => Ok(()),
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
        self.mutate(jar, persist, |store| {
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
            Ok(())
        })?;
        Ok(out)
    }

    pub fn delete(&self, jar: &str, persist: bool, keys: &[CookieKey]) -> Result<(), String> {
        self.mutate(jar, persist, |store| {
            for k in keys {
                store.remove(bare(&k.domain), &k.path, &k.name);
            }
            Ok(())
        })
    }

    /// Empties the jar, or only the cookies of `domain` (in `CookieRow` notation). None = whole jar.
    pub fn clear(&self, jar: &str, persist: bool, domain: Option<&str>) -> Result<(), String> {
        self.mutate(jar, persist, |store| {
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
            Ok(())
        })
    }

    /// on: write the file now; off: delete the file (memory kept)
    pub fn persist(&self, jar: &str, on: bool) -> Result<(), String> {
        if !savable(jar) {
            return Err(format!("The cookie jar “{jar}” cannot be saved."));
        }
        if on {
            return self.mutate(jar, true, |_| Ok(()));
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

#[cfg(test)]
mod tests;
