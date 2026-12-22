//! Local persistence. Plain JSON files — no account, no cloud sync, no telemetry.
//! The frontend owns the schema; Rust only reads/writes the documents atomically.
//!
//! Two folders:
//! - the vault: workspace, history and stored responses. Copy this one folder to move everything
//!   to another device.
//!   - macOS and Linux: `$XDG_CONFIG_HOME/voidhttp` when that is set and absolute, else `~/.config/voidhttp`.
//!   - Windows: `%APPDATA%\voidhttp` (Roaming AppData).
//! - the app data dir: per-device session state (open tabs, layout) and write-only backups.
//!   Tauri's per-OS folder: `~/Library/Application Support/io.github.jimmyfish.voidhttp` on macOS,
//!   `%APPDATA%\io.github.jimmyfish.voidhttp` on Windows, `~/.local/share/io.github.jimmyfish.voidhttp` on Linux.
//!
//! Debug builds (`bun tauri dev`) use the same two folders as release builds, unless `CONFIG_DIR` is
//! set, in the environment or in the repo's `.env`. Then `CONFIG_DIR` is the vault folder itself and
//! the local folder is `dev/` inside the app data dir, so development never touches real data.

use std::ffi::OsString;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::fsutil::{private_dir, write_atomic, write_atomic_blocking};
use crate::util::{abs_var, expand_in, home_in, is_absolute, Os, HOST};

/// Portable documents, kept in the vault. `activity` is Home's count of requests sent per day, kept apart from
/// history because history keeps only its latest entries.
const VAULT_DOCS: &[&str] = &["workspace", "history", "activity"];
/// Per-device documents, kept in the app data dir.
const LOCAL_DOCS: &[&str] = &["session", "tokens"];
/// Write-only documents (never loaded back): the v1 data kept once before the projects migration.
const WRITE_ONLY: &[&str] = &["backup-v1"];
/// Written to the app data dir once the old data was copied into the vault (or found nothing to copy).
const MIGRATED_MARKER: &str = ".vault-migrated";
/// The vault's folder name inside the config dir (see `vault_root`).
const VAULT_NAME: &str = "voidhttp";
/// Debug builds only: names the vault folder to use in place of the real one.
const DEV_CONFIG_VAR: &str = "CONFIG_DIR";

/// The value of `key` in the text of a `.env` file: `KEY=value` lines, `export ` allowed, `#` comments,
/// one pair of matching quotes stripped. The last line that sets it wins. None when unset or empty.
pub(crate) fn env_file_value(text: &str, key: &str) -> Option<String> {
    let mut found = None;
    for line in text.lines() {
        let line = line.trim();
        let line = line.strip_prefix("export ").unwrap_or(line);
        let Some((k, v)) = line.split_once('=') else {
            continue;
        };
        if line.starts_with('#') || k.trim() != key {
            continue;
        }
        let v = v.trim();
        let v = [('"', '"'), ('\'', '\'')]
            .iter()
            .find_map(|&(a, b)| v.strip_prefix(a).and_then(|r| r.strip_suffix(b)))
            .unwrap_or(v);
        found = (!v.is_empty()).then(|| v.to_string());
    }
    found
}

/// The dev vault folder from `CONFIG_DIR` (`~` expanded): the environment first, else `env_file`
/// (the repo's `.env` text). None when unset, or when not absolute by `os`'s rules.
pub(crate) fn dev_config_dir_in(
    os: Os,
    env: impl Fn(&str) -> Option<OsString>,
    env_file: Option<&str>,
) -> Option<PathBuf> {
    let raw = env(DEV_CONFIG_VAR)
        .map(|v| v.to_string_lossy().trim().to_string())
        .filter(|v| !v.is_empty())
        .or_else(|| env_file.and_then(|t| env_file_value(t, DEV_CONFIG_VAR)))?;
    let dir = expand_in(os, &raw, env);
    is_absolute(os, &dir.to_string_lossy()).then_some(dir)
}

/// Debug builds: `CONFIG_DIR` from the environment or the repo's `.env`, read once. Always None in
/// release builds, which never read `.env`.
fn dev_config_dir() -> Option<&'static PathBuf> {
    static DIR: std::sync::OnceLock<Option<PathBuf>> = std::sync::OnceLock::new();
    DIR.get_or_init(|| {
        if !cfg!(debug_assertions) {
            return None;
        }
        let file = Path::new(env!("CARGO_MANIFEST_DIR")).join("../.env");
        let text = std::fs::read_to_string(file).ok();
        let dir = dev_config_dir_in(HOST, |k| std::env::var_os(k), text.as_deref());
        let set = std::env::var_os(DEV_CONFIG_VAR).is_some()
            || text.is_some_and(|t| env_file_value(&t, DEV_CONFIG_VAR).is_some());
        if dir.is_none() && set {
            eprintln!(
                "voidHTTP: {DEV_CONFIG_VAR} is not an absolute path, using the real data folders"
            );
        }
        dir
    })
    .as_ref()
}

pub(crate) fn local_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let mut dir = app_data_dir(app)?;
    if dev_config_dir().is_some() {
        dir = dir.join("dev");
    }
    std::fs::create_dir_all(&dir).map_err(|e| format!("cannot create {dir:?}: {e}"))?;
    Ok(dir)
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("cannot resolve app data dir: {e}"))
}

/// The app data folder's name up to 0.1.10, when the bundle id was `dev.voidhttp.app`.
const OLD_APP_DATA: &str = "dev.voidhttp.app";

/// One time, at startup: renames the app data folder of the old bundle id to the current one,
/// so session, tokens and backups carry over. Runs before any command can create the new folder.
/// Does nothing when the new folder already exists or the old one does not.
pub(crate) fn move_old_app_data(app: &AppHandle) {
    let Ok(dir) = app_data_dir(app) else { return };
    let Some(old) = dir.parent().map(|p| p.join(OLD_APP_DATA)) else {
        return;
    };
    if old == dir || dir.exists() || !old.is_dir() {
        return;
    }
    if let Err(e) = std::fs::rename(&old, &dir) {
        eprintln!("voidHTTP: cannot move {old:?} to {dir:?}: {e}");
    }
}

/// The folder that holds the vault folder (VAULT_NAME) on `os`, read through `env` (pure, testable on any host).
/// Windows: %APPDATA% (must be absolute). macOS and Linux: $XDG_CONFIG_HOME when set and absolute, else $HOME/.config
/// (this keeps today's macOS behaviour exactly). Err with a plain message when nothing usable is set.
pub(crate) fn vault_root(
    os: Os,
    env: impl Fn(&str) -> Option<OsString>,
) -> Result<PathBuf, String> {
    match os {
        Os::Windows => abs_var(os, &env, "APPDATA").ok_or_else(|| {
            "cannot find the AppData folder (APPDATA is not set to an absolute path)".into()
        }),
        Os::Mac | Os::Linux => match abs_var(os, &env, "XDG_CONFIG_HOME") {
            Some(xdg) => Ok(xdg),
            None => home_in(os, &env).map(|h| h.join(".config")).ok_or_else(|| {
                "cannot find the home folder (HOME is not set to an absolute path)".into()
            }),
        },
    }
}

/// The vault folder, created (private to the user on unix) the first time. `_app` stays in the
/// signature so callers need not change; the folder comes from the environment (`vault_root`), or
/// from `CONFIG_DIR` in a debug build.
pub(crate) fn vault_dir(_app: &AppHandle) -> Result<PathBuf, String> {
    let dir = match dev_config_dir() {
        Some(d) => d.clone(),
        None => vault_root(HOST, |k| std::env::var_os(k))?.join(VAULT_NAME),
    };
    // Requests and variables can hold tokens: keep the folder private to the user.
    private_dir(&dir)?;
    Ok(dir)
}

fn doc_path(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let dir = if VAULT_DOCS.contains(&name) {
        vault_dir(app)?
    } else if LOCAL_DOCS.contains(&name) || WRITE_ONLY.contains(&name) {
        local_dir(app)?
    } else {
        return Err(format!("unknown document: {name}"));
    };
    Ok(dir.join(format!("{name}.json")))
}

/// Copies `from` to `to` through a temp file, so a crash never leaves a half file.
fn copy_atomic(from: &Path, to: &Path) -> Result<(), String> {
    let bytes = std::fs::read(from).map_err(|e| format!("copy {from:?}: {e}"))?;
    write_atomic_blocking(to, &bytes)
}

/// One time: copies workspace, history and responses from the app data dir into the vault.
/// The originals stay where they were, as a backup. Only fills what the vault is missing,
/// and never touches a vault that already has a workspace (brought from another device).
fn migrate_to_vault(app: &AppHandle) -> Result<(), String> {
    let local = local_dir(app)?;
    let marker = local.join(MIGRATED_MARKER);
    if marker.exists() {
        return Ok(());
    }
    let vault = vault_dir(app)?;
    if !vault.join("workspace.json").exists() {
        let old_responses = local.join("responses");
        if old_responses.is_dir() {
            let new_responses = vault.join("responses");
            std::fs::create_dir_all(&new_responses)
                .map_err(|e| format!("cannot create {new_responses:?}: {e}"))?;
            for entry in std::fs::read_dir(&old_responses)
                .map_err(|e| format!("read {old_responses:?}: {e}"))?
            {
                let entry = entry.map_err(|e| e.to_string())?;
                let name = entry.file_name();
                let to = new_responses.join(&name);
                if name.to_string_lossy().ends_with(".json") && !to.exists() {
                    copy_atomic(&entry.path(), &to)?;
                }
            }
        }
        // workspace last: its presence is what marks the vault as filled.
        for name in ["history.json", "workspace.json"] {
            let (from, to) = (local.join(name), vault.join(name));
            if from.exists() && !to.exists() {
                copy_atomic(&from, &to)?;
            }
        }
    }
    std::fs::write(&marker, vault.to_string_lossy().as_bytes())
        .map_err(|e| format!("write {marker:?}: {e}"))
}

#[derive(Debug, Serialize)]
pub struct LoadedState {
    pub workspace: Value,
    pub history: Value,
    pub activity: Value,
    pub session: Value,
    pub tokens: Value,
}

/// Returns `{ workspace, history, activity, session, tokens }`, each `null` when absent or corrupt.
/// Fails when a file exists but cannot be read (permissions, a cloud-offloaded file), so the
/// frontend never mistakes real data for a fresh install and saves an empty state over it.
#[tauri::command]
pub async fn load_state(app: AppHandle) -> Result<LoadedState, String> {
    let app_for_migrate = app.clone();
    tokio::task::spawn_blocking(move || migrate_to_vault(&app_for_migrate))
        .await
        .map_err(|e| format!("vault migration failed: {e}"))??;

    let names = ["workspace", "history", "activity", "session", "tokens"];
    let reads = names.into_iter().map(|name| {
        let app = app.clone();
        async move {
            let path = doc_path(&app, name)?;
            match tokio::fs::read(&path).await {
                Ok(bytes) => match serde_json::from_slice(&bytes) {
                    Ok(v) => Ok(v),
                    Err(e) => {
                        // Keep the corrupt file for manual recovery instead of overwriting it.
                        let _ = tokio::fs::rename(&path, path.with_extension("json.corrupt")).await;
                        eprintln!("voidHTTP: {name}.json is corrupt ({e}); moved aside");
                        Ok(Value::Null)
                    }
                },
                Err(e) if e.kind() == ErrorKind::NotFound => Ok(Value::Null),
                Err(e) => Err(format!("cannot read {path:?}: {e}")),
            }
        }
    });
    let mut values = futures_util::future::try_join_all(reads).await?.into_iter();
    Ok(LoadedState {
        workspace: values.next().unwrap_or(Value::Null),
        history: values.next().unwrap_or(Value::Null),
        activity: values.next().unwrap_or(Value::Null),
        session: values.next().unwrap_or(Value::Null),
        tokens: values.next().unwrap_or(Value::Null),
    })
}

/// Writes atomically: temp file + rename, so a crash never leaves a half file.
#[tauri::command]
pub async fn save_state(app: AppHandle, name: String, data: Value) -> Result<(), String> {
    let path = doc_path(&app, &name)?;
    let bytes = serde_json::to_vec_pretty(&data).map_err(|e| e.to_string())?;
    write_atomic(&path, bytes).await
}

// ---------- responses kept with history: one file per history entry ----------

fn responses_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = vault_dir(app)?.join("responses");
    std::fs::create_dir_all(&dir).map_err(|e| format!("cannot create {dir:?}: {e}"))?;
    Ok(dir)
}

/// History entry ids are uuids (or base36 on old webviews): nothing that can leave the folder.
fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn response_path(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    if !valid_id(id) {
        return Err(format!("invalid response id: {id}"));
    }
    Ok(responses_dir(app)?.join(format!("{id}.json")))
}

/// Writes the response of history entry `id`, atomically like `save_state`.
#[tauri::command]
pub async fn save_response(app: AppHandle, id: String, data: Value) -> Result<(), String> {
    let path = response_path(&app, &id)?;
    let bytes = serde_json::to_vec(&data).map_err(|e| e.to_string())?;
    write_atomic(&path, bytes).await
}

/// The stored response of history entry `id`, or `null` when there is none.
#[tauri::command]
pub async fn load_response(app: AppHandle, id: String) -> Result<Value, String> {
    let path = response_path(&app, &id)?;
    match tokio::fs::read(&path).await {
        Ok(bytes) => Ok(serde_json::from_slice(&bytes).unwrap_or(Value::Null)),
        Err(_) => Ok(Value::Null),
    }
}

/// How long a temp file may be a save still in flight before a prune removes it.
const TMP_GRACE: Duration = Duration::from_secs(60);

/// Whether `entry` was last modified longer than `age` ago (false when that cannot be read).
async fn older_than(entry: &tokio::fs::DirEntry, age: Duration) -> bool {
    let Ok(modified) = entry.metadata().await.and_then(|m| m.modified()) else {
        return false;
    };
    modified.elapsed().is_ok_and(|e| e > age)
}

/// Deletes every stored response whose id is not in `keep` (entries that fell off the limit,
/// were deleted, or belonged to a cleared history or a deleted project). Returns how many went.
#[tauri::command]
pub async fn prune_responses(app: AppHandle, keep: Vec<String>) -> Result<u32, String> {
    let dir = responses_dir(&app)?;
    let keep: std::collections::HashSet<String> = keep.into_iter().collect();
    let mut removed = 0;
    let mut entries = tokio::fs::read_dir(&dir)
        .await
        .map_err(|e| format!("read {dir:?}: {e}"))?;
    while let Some(entry) = entries.next_entry().await.map_err(|e| e.to_string())? {
        let name = entry.file_name().to_string_lossy().into_owned();
        let stale = match name.strip_suffix(".json") {
            Some(id) => !keep.contains(id),
            // a temp file left by a write that failed or crashed; a young one may be a save in flight
            None => name.ends_with(".tmp") && older_than(&entry, TMP_GRACE).await,
        };
        if stale && tokio::fs::remove_file(entry.path()).await.is_ok() {
            removed += 1;
        }
    }
    Ok(removed)
}

#[cfg(test)]
mod tests {
    use super::{valid_id, LOCAL_DOCS, VAULT_DOCS};

    #[test]
    fn activity_is_loaded_and_travels_with_the_vault() {
        assert!(VAULT_DOCS.contains(&"activity"));
        assert!(!LOCAL_DOCS.contains(&"activity"));
    }

    #[test]
    fn response_ids_cannot_escape_the_folder() {
        assert!(valid_id("3f2b9c1e-8a7d-4c1b-9f0e-1a2b3c4d5e6f"));
        assert!(valid_id("lq3k9x0abc"));
        assert!(!valid_id(""));
        assert!(!valid_id("../workspace"));
        assert!(!valid_id("a/b"));
        assert!(!valid_id("a.json"));
        assert!(!valid_id(&"a".repeat(65)));
    }
}
