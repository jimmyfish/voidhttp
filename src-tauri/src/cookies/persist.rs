//! Persistence for cookie jars: loading, atomic saving, and background disk writes from async
//! reqwest callbacks.

use std::{
    io::ErrorKind,
    path::{Path, PathBuf},
    sync::Arc,
};

use cookie_store::{Cookie, CookieStore};

use super::Jar;
use crate::fsutil::{private_dir, write_atomic_blocking};

/// Ids that can name a file: `[A-Za-z0-9_-]+`. The default jar "" is never saved.
pub(super) fn savable(id: &str) -> bool {
    !id.is_empty()
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

pub(super) fn file_in(dir: &Path, id: &str) -> Option<PathBuf> {
    savable(id).then(|| dir.join(format!("{id}.json")))
}

pub(super) fn remove_file(file: &Path) -> Result<(), String> {
    match std::fs::remove_file(file) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("cannot delete {file:?}: {e}")),
    }
}

/// Reads `file` into the jar's store, in place (cached clients hold that store). Cookies already in
/// memory win over the file's. A corrupt file is moved aside; a missing one is no error.
pub(super) fn load(jar: &Jar, file: &Path) -> Result<(), String> {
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
pub(super) fn save(jar: &Jar, file: &Path) -> Result<(), String> {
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
        // Cookies can hold sessions: keep the folder private to the user.
        private_dir(dir)?;
    }
    write_atomic_blocking(file, &bytes)?;
    drop(io);
    Ok(())
}

/// Offloads saving to a Tokio blocking thread when called inside an async runtime (reqwest's
/// `CookieStore::set_cookies`), falling back to a direct save in synchronous unit tests.
pub(super) fn save_background(jar: Arc<Jar>, file: PathBuf) {
    if let Ok(handle) = tokio::runtime::Handle::try_current() {
        handle.spawn_blocking(move || {
            if let Err(e) = save(&jar, &file) {
                eprintln!("voidHTTP: {e}");
            }
        });
    } else if let Err(e) = save(&jar, &file) {
        eprintln!("voidHTTP: {e}");
    }
}
