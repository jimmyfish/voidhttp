//! Plain text files for import and export: read a file the person picked or dropped
//! (and files an OpenAPI `$ref` points to beside it), write the export where they chose to save it.

use std::path::{Path, PathBuf};

use crate::fsutil::{tmp_sibling, write_atomic};
use crate::http::BodyEncoding;

/// Larger files are refused before they are read: a HAR with bodies can be big, but not this big.
const MAX_READ: u64 = 64 * 1024 * 1024;

#[tauri::command]
pub async fn read_text_file(path: String) -> Result<String, String> {
    let meta = tokio::fs::metadata(&path)
        .await
        .map_err(|e| format!("cannot read {path}: {e}"))?;
    if !meta.is_file() {
        return Err(format!("{path} is not a file"));
    }
    if meta.len() > MAX_READ {
        return Err(format!("{path} is larger than 64 MB"));
    }
    read_utf8(Path::new(&path), &path).await
}

/// The text of the file at `path`, named `shown` in errors.
async fn read_utf8(path: &Path, shown: &str) -> Result<String, String> {
    let bytes = tokio::fs::read(path)
        .await
        .map_err(|e| format!("cannot read {shown}: {e}"))?;
    String::from_utf8(bytes).map_err(|_| format!("{shown} is not UTF-8 text"))
}

/// voidHTTP's own data (the vault and the app data folder), which no import may read.
fn own_data_dirs(app: &tauri::AppHandle) -> Vec<PathBuf> {
    use tauri::Manager;
    let mut own = vec![];
    if let Ok(d) = crate::store::vault_dir(app) {
        own.push(d);
    }
    if let Ok(d) = app.path().app_data_dir() {
        own.push(d);
    }
    own
}

/// A file named by an OpenAPI `$ref`: read only when it resolves, symlinks followed, to the spec's
/// folder or below it. The webview's own check compares paths as text, which a symlink gets past.
/// Only spec files (.json, .yaml, .yml) outside hidden folders and outside voidHTTP's own data are read:
/// a spec saved in Downloads or the home folder must not reach a HAR capture, `.config`, or the vault.
#[tauri::command]
pub async fn read_ref_file(
    app: tauri::AppHandle,
    spec: String,
    path: String,
) -> Result<String, String> {
    read_ref(&spec, &path, &own_data_dirs(&app)).await
}

async fn read_ref(spec: &str, path: &str, own: &[PathBuf]) -> Result<String, String> {
    let dir = Path::new(spec)
        .parent()
        .ok_or_else(|| format!("{spec} has no folder"))?;
    let dir = tokio::fs::canonicalize(dir)
        .await
        .map_err(|e| format!("cannot read {path}: {e}"))?;
    let real = tokio::fs::canonicalize(path)
        .await
        .map_err(|e| format!("cannot read {path}: {e}"))?;
    let Ok(inside) = real.strip_prefix(&dir) else {
        return Err(format!("{path} is outside the spec's folder"));
    };
    if inside
        .components()
        .any(|c| c.as_os_str().to_string_lossy().starts_with('.'))
    {
        return Err(format!("{path} is in a hidden folder"));
    }
    let ext = real.extension().map(|e| e.to_string_lossy().to_lowercase());
    if !matches!(ext.as_deref(), Some("json" | "yaml" | "yml")) {
        return Err(format!("{path} is not a .json, .yaml or .yml file"));
    }
    for d in own {
        if tokio::fs::canonicalize(d)
            .await
            .is_ok_and(|d| real.starts_with(d))
        {
            return Err(format!("{path} is voidHTTP's own data"));
        }
    }
    read_text_file(real.to_string_lossy().into_owned()).await
}

/// Writes next to the target first, then renames, so a failed write never leaves half a file.
#[tauri::command]
pub async fn write_text_file(path: String, contents: String) -> Result<(), String> {
    write_atomic(Path::new(&path), contents.into_bytes()).await
}

/// A response body saved where the person chose in the save panel: the bytes as they came, so a body
/// that is not UTF-8 arrives as base64 and is decoded here.
#[tauri::command]
pub async fn write_response_file(
    path: String,
    body: String,
    encoding: BodyEncoding,
) -> Result<(), String> {
    write_atomic(Path::new(&path), encoding.decode(body)?).await
}

// ---------- Bruno collection folders ----------

/// One file of a collection folder, by its path inside the folder (`/` between parts).
#[derive(serde::Serialize, serde::Deserialize, Debug)]
pub struct FolderFile {
    pub path: String,
    pub text: String,
}

/// More `.bru` and `.json` files than any real collection holds.
const MAX_FOLDER_FILES: usize = 5000;
/// All files of one folder together: the same limit as one file.
const MAX_FOLDER_BYTES: u64 = MAX_READ;
/// Folders inside folders, at most this deep.
const MAX_FOLDER_DEPTH: usize = 16;

/// Whether a dropped path is a folder (a Bruno collection) rather than a file.
#[tauri::command]
pub async fn path_is_dir(path: String) -> bool {
    tokio::fs::metadata(&path).await.is_ok_and(|m| m.is_dir())
}

/// The `.bru` and `.json` files of a Bruno collection folder the person picked or dropped.
/// Nothing outside the folder is read: symlinks are not followed (files or folders), hidden folders
/// and `node_modules` are skipped, and voidHTTP's own data is never read, even when it sits below.
#[tauri::command]
pub async fn read_bruno_folder(
    app: tauri::AppHandle,
    path: String,
) -> Result<Vec<FolderFile>, String> {
    read_folder(&path, &own_data_dirs(&app)).await
}

async fn read_folder(path: &str, own: &[PathBuf]) -> Result<Vec<FolderFile>, String> {
    let root = tokio::fs::canonicalize(path)
        .await
        .map_err(|e| format!("cannot read {path}: {e}"))?;
    let meta = tokio::fs::metadata(&root)
        .await
        .map_err(|e| format!("cannot read {path}: {e}"))?;
    if !meta.is_dir() {
        return Err(format!("{path} is not a folder"));
    }
    let mut own_real = vec![];
    for d in own {
        if let Ok(d) = tokio::fs::canonicalize(d).await {
            if root.starts_with(&d) {
                return Err(format!("{path} is voidHTTP's own data"));
            }
            own_real.push(d);
        }
    }
    let mut out = vec![];
    let mut total: u64 = 0;
    let mut stack = vec![(root.clone(), String::new(), 0usize)];
    while let Some((dir, rel, depth)) = stack.pop() {
        let mut entries = tokio::fs::read_dir(&dir)
            .await
            .map_err(|e| format!("cannot read {}: {e}", dir.display()))?;
        let mut found = vec![];
        while let Some(entry) = entries
            .next_entry()
            .await
            .map_err(|e| format!("cannot read {}: {e}", dir.display()))?
        {
            found.push(entry);
        }
        found.sort_by_key(|e| e.file_name());
        for entry in found {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') || name == "node_modules" {
                continue;
            }
            // the entry itself, not what a symlink points at: a link is never followed
            let Ok(kind) = entry.file_type().await else {
                continue;
            };
            if kind.is_symlink() {
                continue;
            }
            let rel_path = if rel.is_empty() {
                name.clone()
            } else {
                format!("{rel}/{name}")
            };
            let real = entry.path();
            if own_real.iter().any(|d| real.starts_with(d)) {
                continue;
            }
            if kind.is_dir() {
                if depth < MAX_FOLDER_DEPTH {
                    stack.push((real, rel_path, depth + 1));
                }
                continue;
            }
            if !kind.is_file() {
                continue;
            }
            let ext = real.extension().map(|e| e.to_string_lossy().to_lowercase());
            if !matches!(ext.as_deref(), Some("bru" | "json")) {
                continue;
            }
            // the folder may have changed since the listing: the file must still resolve inside it
            let resolved = tokio::fs::canonicalize(&real)
                .await
                .map_err(|e| format!("cannot read {rel_path}: {e}"))?;
            if !resolved.starts_with(&root) || resolved != real {
                continue;
            }
            if out.len() >= MAX_FOLDER_FILES {
                return Err(format!(
                    "{path} holds more than {MAX_FOLDER_FILES} .bru and .json files"
                ));
            }
            let len = entry.metadata().await.map(|m| m.len()).unwrap_or(0);
            total += len;
            if total > MAX_FOLDER_BYTES {
                return Err(format!("the files in {path} are larger than 64 MB in all"));
            }
            let text = read_utf8(&resolved, &rel_path).await?;
            out.push(FolderFile {
                path: rel_path,
                text,
            });
        }
    }
    out.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(out)
}

/// More files than any export writes.
const MAX_WRITE_FILES: usize = 20000;

/// One part of a path inside the new folder: a plain name, nothing that climbs out or hides.
fn plain_part(p: &str) -> bool {
    !p.is_empty() && p != "." && p != ".." && !p.starts_with('.') && !p.contains(['/', '\\', '\0'])
}

/// Writes a Bruno collection as a NEW folder `name` inside `parent`. A folder already there is used
/// only when it is empty. Everything is written into a fresh hidden folder beside it first, then renamed
/// into place, so a failed export leaves nothing half-written, and a planted symlink is never followed.
#[tauri::command]
pub async fn write_bruno_folder(
    parent: String,
    name: String,
    files: Vec<FolderFile>,
) -> Result<String, String> {
    if !plain_part(&name) {
        return Err(format!("“{name}” is not a folder name"));
    }
    if files.len() > MAX_WRITE_FILES {
        return Err(format!("more than {MAX_WRITE_FILES} files"));
    }
    for f in &files {
        if !f.path.split('/').all(plain_part) {
            return Err(format!("{} is not a path inside the folder", f.path));
        }
    }
    let base = tokio::fs::canonicalize(&parent)
        .await
        .map_err(|e| format!("cannot write to {parent}: {e}"))?;
    if !tokio::fs::metadata(&base).await.is_ok_and(|m| m.is_dir()) {
        return Err(format!("{parent} is not a folder"));
    }
    let target = base.join(&name);
    let mut replace_empty = false;
    if let Ok(meta) = tokio::fs::symlink_metadata(&target).await {
        if !meta.is_dir() {
            return Err(format!(
                "{name} already exists in that folder and is not a folder"
            ));
        }
        let mut entries = tokio::fs::read_dir(&target)
            .await
            .map_err(|e| format!("cannot read {}: {e}", target.display()))?;
        let empty = entries
            .next_entry()
            .await
            .map_err(|e| format!("cannot read {}: {e}", target.display()))?
            .is_none();
        if !empty {
            return Err(format!(
                "{name} already exists in that folder and is not empty"
            ));
        }
        replace_empty = true;
    }
    let tmp = tmp_sibling(&base, &name);
    // create_dir, not create_dir_all: it fails if anything (a planted link included) is already there
    tokio::fs::create_dir(&tmp)
        .await
        .map_err(|e| format!("cannot write {}: {e}", target.display()))?;
    let written = async {
        use tokio::io::AsyncWriteExt;
        for f in &files {
            let mut dir = tmp.clone();
            let parts: Vec<&str> = f.path.split('/').collect();
            for part in &parts[..parts.len() - 1] {
                dir.push(part);
                match tokio::fs::symlink_metadata(&dir).await {
                    Ok(m) if m.is_dir() => {}
                    Ok(_) => return Err(format!("{} is not a folder", f.path)),
                    Err(_) => tokio::fs::create_dir(&dir)
                        .await
                        .map_err(|e| format!("cannot write {}: {e}", f.path))?,
                }
            }
            let mut file = tokio::fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(dir.join(parts[parts.len() - 1]))
                .await
                .map_err(|e| format!("cannot write {}: {e}", f.path))?;
            file.write_all(f.text.as_bytes())
                .await
                .map_err(|e| format!("cannot write {}: {e}", f.path))?;
            file.flush()
                .await
                .map_err(|e| format!("cannot write {}: {e}", f.path))?;
        }
        if replace_empty {
            // fails if something was put there meanwhile, which is what we want
            tokio::fs::remove_dir(&target).await.map_err(|e| {
                format!("{name} already exists in that folder and is not empty: {e}")
            })?;
        }
        tokio::fs::rename(&tmp, &target)
            .await
            .map_err(|e| format!("cannot write {}: {e}", target.display()))
    }
    .await;
    if let Err(e) = written {
        let _ = tokio::fs::remove_dir_all(&tmp).await;
        return Err(e);
    }
    Ok(target.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests;
