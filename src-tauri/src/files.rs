//! Plain text files for import and export: read a file the person picked or dropped
//! (and files an OpenAPI `$ref` points to beside it), write the export where they chose to save it.

use std::path::{Path, PathBuf};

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

/// A fresh, unguessable name beside `name` in `dir`, for a write that is renamed into place.
fn tmp_sibling(dir: &Path, name: &str) -> PathBuf {
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    dir.join(format!(".{name}.{}-{nonce:x}.tmp", std::process::id()))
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
    write_atomic(&path, contents.as_bytes()).await
}

/// A response body saved where the person chose in the save panel: the bytes as they came, so a body
/// that is not UTF-8 arrives as base64 and is decoded here.
#[tauri::command]
pub async fn write_response_file(
    path: String,
    body: String,
    encoding: BodyEncoding,
) -> Result<(), String> {
    write_atomic(&path, &encoding.decode(body)?).await
}

async fn write_atomic(path: &str, contents: &[u8]) -> Result<(), String> {
    let target = Path::new(&path);
    let name = target
        .file_name()
        .ok_or_else(|| format!("{path} is not a file path"))?
        .to_string_lossy()
        .into_owned();
    // a fresh, unguessable name, created only if nothing is there: a symlink planted at a predictable
    // temp name (from a cloned repo or an unzipped download) would otherwise send the write elsewhere
    let tmp = tmp_sibling(target.parent().unwrap_or(Path::new("")), &name);
    let mut file = tokio::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&tmp)
        .await
        .map_err(|e| format!("cannot write {path}: {e}"))?;
    let written = async {
        use tokio::io::AsyncWriteExt;
        file.write_all(contents).await?;
        file.flush().await
    }
    .await;
    drop(file);
    if let Err(e) = written {
        let _ = tokio::fs::remove_file(&tmp).await;
        return Err(format!("cannot write {path}: {e}"));
    }
    if let Err(e) = tokio::fs::rename(&tmp, target).await {
        let _ = tokio::fs::remove_file(&tmp).await;
        return Err(format!("cannot write {path}: {e}"));
    }
    Ok(())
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
mod tests {
    #[cfg(unix)]
    use super::{read_folder, write_bruno_folder, write_text_file, FolderFile};
    use super::{read_ref, write_response_file, BodyEncoding};
    use std::fs;

    #[test]
    #[cfg(unix)] // symlinks
    fn ref_files_stay_in_the_spec_folder_through_symlinks() {
        let home = std::env::temp_dir().join(format!("voidhttp-ref-{}", std::process::id()));
        let _ = fs::remove_dir_all(&home);
        let repo = home.join("code").join("vendor-api");
        fs::create_dir_all(repo.join("schemas")).unwrap();
        fs::create_dir_all(home.join(".config").join("voidhttp")).unwrap();
        fs::write(
            home.join(".config/voidhttp/workspace.json"),
            "CANARY-SECRET",
        )
        .unwrap();
        fs::write(repo.join("schemas/pet.yaml"), "type: object").unwrap();
        std::os::unix::fs::symlink(
            "../../../.config/voidhttp/workspace.json",
            repo.join("schemas/common.json"),
        )
        .unwrap();
        let spec = repo.join("openapi.yaml").to_string_lossy().into_owned();
        let read = |p: &str| {
            tauri::async_runtime::block_on(read_ref(&spec, &repo.join(p).to_string_lossy(), &[]))
        };

        assert_eq!(read("schemas/pet.yaml").unwrap(), "type: object");
        let err = read("schemas/common.json").unwrap_err();
        assert!(err.contains("outside the spec's folder"), "{err}");
        assert!(read("../../.config/voidhttp/workspace.json").is_err());
        let _ = fs::remove_dir_all(&home);
    }

    #[test]
    fn a_spec_in_the_home_folder_reaches_no_secrets_beside_it() {
        let home = std::env::temp_dir().join(format!("voidhttp-home-{}", std::process::id()));
        let _ = fs::remove_dir_all(&home);
        let vault = home.join("vault");
        fs::create_dir_all(home.join(".config/voidhttp")).unwrap();
        fs::create_dir_all(&vault).unwrap();
        fs::write(home.join(".config/voidhttp/workspace.json"), "CANARY-VAULT").unwrap();
        fs::write(vault.join("workspace.json"), "CANARY-OWN").unwrap();
        fs::write(home.join("app.vendor.com.har"), "CANARY-HAR").unwrap();
        fs::write(home.join("schema.yml"), "type: string").unwrap();
        let spec = home.join("openapi.yaml").to_string_lossy().into_owned();
        let own = [vault.clone()];
        let read = |p: &str| {
            tauri::async_runtime::block_on(read_ref(&spec, &home.join(p).to_string_lossy(), &own))
        };

        assert_eq!(read("schema.yml").unwrap(), "type: string");
        assert!(read(".config/voidhttp/workspace.json")
            .unwrap_err()
            .contains("hidden folder"));
        assert!(read("app.vendor.com.har")
            .unwrap_err()
            .contains(".json, .yaml or .yml"));
        assert!(read("vault/workspace.json")
            .unwrap_err()
            .contains("own data"));
        let _ = fs::remove_dir_all(&home);
    }

    #[test]
    #[cfg(unix)] // symlinks
    fn an_export_does_not_follow_a_planted_temp_symlink() {
        let dir = std::env::temp_dir().join(format!("voidhttp-write-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("repo")).unwrap();
        fs::write(dir.join("zshrc"), "ORIGINAL").unwrap();
        // the old predictable temp name, pointing out of the folder
        std::os::unix::fs::symlink("../zshrc", dir.join("repo/.export.json.tmp")).unwrap();
        let target = dir.join("repo/export.json").to_string_lossy().into_owned();
        tauri::async_runtime::block_on(write_text_file(target.clone(), "{\"a\":1}".into()))
            .unwrap();
        assert_eq!(fs::read_to_string(dir.join("zshrc")).unwrap(), "ORIGINAL");
        assert_eq!(fs::read_to_string(&target).unwrap(), "{\"a\":1}");
        assert!(!fs::symlink_metadata(&target)
            .unwrap()
            .file_type()
            .is_symlink());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_response_is_saved_as_its_bytes() {
        let dir = std::env::temp_dir().join(format!("voidhttp-save-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let png = dir.join("logo.png").to_string_lossy().into_owned();
        // 0x89 'P' 'N' 'G' 0xff: not UTF-8, so it travels as base64
        tauri::async_runtime::block_on(write_response_file(
            png.clone(),
            "iVBOR/8=".into(),
            BodyEncoding::Base64,
        ))
        .unwrap();
        assert_eq!(fs::read(&png).unwrap(), [0x89, b'P', b'N', b'G', 0xff]);
        let json = dir.join("cus.json").to_string_lossy().into_owned();
        tauri::async_runtime::block_on(write_response_file(
            json.clone(),
            "{\"a\":\"é\"}".into(),
            BodyEncoding::Utf8,
        ))
        .unwrap();
        assert_eq!(fs::read_to_string(&json).unwrap(), "{\"a\":\"é\"}");
        assert!(tauri::async_runtime::block_on(write_response_file(
            json,
            "%%".into(),
            BodyEncoding::Base64
        ))
        .is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    #[cfg(unix)] // symlinks
    fn a_bruno_folder_is_read_without_following_links_out_of_it() {
        let home = std::env::temp_dir().join(format!("voidhttp-bru-{}", std::process::id()));
        let _ = fs::remove_dir_all(&home);
        let col = home.join("work").join("api-bruno");
        fs::create_dir_all(col.join("customers")).unwrap();
        fs::create_dir_all(col.join(".git")).unwrap();
        fs::create_dir_all(col.join("node_modules/pkg")).unwrap();
        fs::create_dir_all(home.join("outside")).unwrap();
        fs::create_dir_all(home.join("vault")).unwrap();
        fs::write(home.join("outside/secret.bru"), "CANARY-OUTSIDE").unwrap();
        fs::write(home.join("secret.json"), "CANARY-FILE").unwrap();
        fs::write(col.join("bruno.json"), "{\"name\":\"api\"}").unwrap();
        fs::write(col.join("health.bru"), "meta {\n  name: Health\n}\n").unwrap();
        fs::write(col.join("customers/list.bru"), "get {\n  url: x\n}\n").unwrap();
        fs::write(col.join("notes.txt"), "not read").unwrap();
        fs::write(col.join(".git/config.bru"), "CANARY-HIDDEN").unwrap();
        fs::write(col.join("node_modules/pkg/x.json"), "CANARY-MODULES").unwrap();
        // a file link and a folder link, both pointing out of the collection
        std::os::unix::fs::symlink("../../secret.json", col.join("leak.json")).unwrap();
        std::os::unix::fs::symlink("../../outside", col.join("linked")).unwrap();
        let read =
            tauri::async_runtime::block_on(read_folder(&col.to_string_lossy(), &[])).unwrap();
        let paths: Vec<&str> = read.iter().map(|f| f.path.as_str()).collect();
        assert_eq!(paths, ["bruno.json", "customers/list.bru", "health.bru"]);
        assert!(read.iter().all(|f| !f.text.contains("CANARY")));
        // voidHTTP's own data is refused as a folder, and skipped below one
        fs::write(home.join("vault/workspace.json"), "CANARY-VAULT").unwrap();
        let own = [home.join("vault")];
        let err = tauri::async_runtime::block_on(read_folder(
            &home.join("vault").to_string_lossy(),
            &own,
        ))
        .unwrap_err();
        assert!(err.contains("own data"), "{err}");
        let all =
            tauri::async_runtime::block_on(read_folder(&home.to_string_lossy(), &own)).unwrap();
        assert!(all.iter().all(|f| !f.text.contains("CANARY-VAULT")));
        let _ = fs::remove_dir_all(&home);
    }

    #[test]
    #[cfg(unix)] // symlinks
    fn a_bruno_export_makes_a_new_folder_and_nothing_else() {
        let dir = std::env::temp_dir().join(format!("voidhttp-bru-write-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("exports/taken")).unwrap();
        fs::create_dir_all(dir.join("exports/empty")).unwrap();
        fs::create_dir_all(dir.join("elsewhere")).unwrap();
        fs::write(dir.join("exports/taken/keep.bru"), "KEEP").unwrap();
        let parent = dir.join("exports").to_string_lossy().into_owned();
        let files = || {
            vec![
                FolderFile {
                    path: "bruno.json".into(),
                    text: "{}".into(),
                },
                FolderFile {
                    path: "customers/folder.bru".into(),
                    text: "meta {}".into(),
                },
                FolderFile {
                    path: "customers/List.bru".into(),
                    text: "get {}".into(),
                },
            ]
        };
        let write = |name: &str, files: Vec<FolderFile>| {
            tauri::async_runtime::block_on(write_bruno_folder(parent.clone(), name.into(), files))
        };

        let out = write("api", files()).unwrap();
        assert!(out.ends_with("api"));
        assert_eq!(
            fs::read_to_string(dir.join("exports/api/customers/List.bru")).unwrap(),
            "get {}"
        );
        // an empty folder may be used, a folder with something in it may not
        write("empty", files()).unwrap();
        assert!(dir.join("exports/empty/bruno.json").is_file());
        assert!(write("taken", files()).unwrap_err().contains("not empty"));
        assert_eq!(
            fs::read_to_string(dir.join("exports/taken/keep.bru")).unwrap(),
            "KEEP"
        );
        assert!(!dir.join("exports/taken/bruno.json").exists());
        // a link planted where the folder goes is not followed
        std::os::unix::fs::symlink("../elsewhere", dir.join("exports/planted")).unwrap();
        assert!(write("planted", files()).is_err());
        assert_eq!(fs::read_dir(dir.join("elsewhere")).unwrap().count(), 0);
        // paths that climb out, hide, or name the folder oddly are refused before anything is written
        assert!(write(
            "bad",
            vec![FolderFile {
                path: "../x.bru".into(),
                text: String::new()
            }]
        )
        .is_err());
        assert!(write(
            "bad",
            vec![FolderFile {
                path: "a/.hidden".into(),
                text: String::new()
            }]
        )
        .is_err());
        assert!(write("../up", files()).is_err());
        assert!(!dir.join("exports/bad").exists());
        // no temporary folder is left behind
        let left: Vec<_> = fs::read_dir(dir.join("exports"))
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .filter(|n| n.starts_with('.'))
            .collect();
        assert!(left.is_empty(), "{left:?}");
        let _ = fs::remove_dir_all(&dir);
    }
}
