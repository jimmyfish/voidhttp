//! Safe file writes shared by the vault, the cookie jars and exports.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

/// A fresh, unguessable name beside `name` in `dir`, for a write that is renamed into place.
/// The counter keeps two writes in the same instant apart.
pub(crate) fn tmp_sibling(dir: &Path, name: &str) -> PathBuf {
    static SEQ: AtomicU64 = AtomicU64::new(0);
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let seq = SEQ.fetch_add(1, Ordering::Relaxed);
    dir.join(format!(
        ".{name}.{}-{nonce:x}-{seq:x}.tmp",
        std::process::id()
    ))
}

/// Writes next to the target first, then renames, so a failed write never leaves half a file.
/// Each write gets its own temp file, so two saves of the same file never write into one temp.
pub(crate) fn write_atomic_blocking(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let shown = path.display();
    let name = path
        .file_name()
        .ok_or_else(|| format!("{shown} is not a file path"))?
        .to_string_lossy()
        .into_owned();
    // a fresh, unguessable name, created only if nothing is there: a symlink planted at a predictable
    // temp name (from a cloned repo or an unzipped download) would otherwise send the write elsewhere
    let tmp = tmp_sibling(path.parent().unwrap_or(Path::new("")), &name);
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&tmp)
        .map_err(|e| format!("cannot write {shown}: {e}"))?;
    let written = file.write_all(bytes).and_then(|()| file.flush());
    drop(file);
    if let Err(e) = written.and_then(|()| std::fs::rename(&tmp, path)) {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!("cannot write {shown}: {e}"));
    }
    Ok(())
}

/// `write_atomic_blocking` off the async runtime's threads.
pub(crate) async fn write_atomic(path: &Path, bytes: Vec<u8>) -> Result<(), String> {
    let path = path.to_path_buf();
    tokio::task::spawn_blocking(move || write_atomic_blocking(&path, &bytes))
        .await
        .map_err(|e| e.to_string())?
}

/// Creates `dir` (and its parents) when missing, private to the user on unix: what is kept there
/// (requests, variables, cookies) can hold tokens and sessions.
pub(crate) fn private_dir(dir: &Path) -> Result<(), String> {
    if dir.exists() {
        return Ok(());
    }
    std::fs::create_dir_all(dir).map_err(|e| format!("cannot create {dir:?}: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700));
    }
    Ok(())
}

#[cfg(test)]
mod tests;
