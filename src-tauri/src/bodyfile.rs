//! The file of a binary request body: what it is (size, Content-Type), and, when it has gone missing,
//! what sits in its folder now so a renamed file is one click away. Only names, sizes and times are read
//! here; the bytes are read by the HTTP engine when the request is sent.

use std::{path::Path, time::UNIX_EPOCH};

use serde::Serialize;

/// Files offered in place of a missing one, newest first.
const MAX_NEIGHBOURS: usize = 5;
/// A folder with more entries than this is not looked through.
const MAX_SCAN: usize = 5000;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BodyFileInfo {
    pub exists: bool,
    /// the folder it was in is still there
    pub dir_exists: bool,
    pub size: u64,
    /// ms since the epoch
    pub modified: Option<u64>,
    /// the Content-Type its extension says
    pub mime: String,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BodyFileNeighbour {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub modified: Option<u64>,
}

fn ms(t: std::io::Result<std::time::SystemTime>) -> Option<u64> {
    t.ok()?
        .duration_since(UNIX_EPOCH)
        .ok()
        .map(|d| d.as_millis() as u64)
}

fn ext_of(p: &Path) -> Option<String> {
    p.extension().map(|e| e.to_string_lossy().to_lowercase())
}

/// What the body's file is now. A path that is missing (or a folder) comes back with `exists: false`.
#[tauri::command]
pub async fn body_file_info(path: String) -> BodyFileInfo {
    let p = Path::new(&path);
    let mime = crate::common::mime_of(p);
    let dir_exists = match p.parent() {
        Some(d) if !d.as_os_str().is_empty() => {
            tokio::fs::metadata(d).await.is_ok_and(|m| m.is_dir())
        }
        _ => false,
    };
    match tokio::fs::metadata(p).await {
        Ok(m) if m.is_file() => BodyFileInfo {
            exists: true,
            dir_exists: true,
            size: m.len(),
            modified: ms(m.modified()),
            mime,
        },
        _ => BodyFileInfo {
            exists: false,
            dir_exists,
            size: 0,
            modified: None,
            mime,
        },
    }
}

/// Files beside a missing body file that may be it, renamed: same extension, not hidden, not links,
/// newest first. Nothing below the folder is read.
#[tauri::command]
pub async fn body_file_neighbours(path: String) -> Vec<BodyFileNeighbour> {
    let p = Path::new(&path);
    let (Some(dir), want) = (p.parent().filter(|d| !d.as_os_str().is_empty()), ext_of(p)) else {
        return vec![];
    };
    let Ok(mut rd) = tokio::fs::read_dir(dir).await else {
        return vec![];
    };
    let mut out = Vec::new();
    let mut seen = 0;
    while let Ok(Some(entry)) = rd.next_entry().await {
        seen += 1;
        if seen > MAX_SCAN {
            break;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        // symlink_metadata: a link is not followed, so it is not a regular file here
        let Ok(meta) = tokio::fs::symlink_metadata(entry.path()).await else {
            continue;
        };
        if !meta.is_file() || ext_of(&entry.path()) != want || entry.path() == p {
            continue;
        }
        out.push(BodyFileNeighbour {
            path: entry.path().to_string_lossy().into_owned(),
            name,
            size: meta.len(),
            modified: ms(meta.modified()),
        });
    }
    out.sort_by(|a, b| {
        b.modified
            .cmp(&a.modified)
            .then_with(|| a.name.cmp(&b.name))
    });
    out.truncate(MAX_NEIGHBOURS);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn info_and_neighbours() {
        let dir = std::env::temp_dir().join(format!("voidhttp-bodyfile-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("sub")).unwrap();
        fs::write(dir.join("ktp-v2.JPG"), [1, 2, 3]).unwrap();
        fs::write(dir.join("ktp (1).jpg"), [1]).unwrap();
        fs::write(dir.join("npwp.pdf"), [1]).unwrap();
        fs::write(dir.join(".hidden.jpg"), [1]).unwrap();
        fs::write(dir.join("sub/deep.jpg"), [1]).unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(dir.join("npwp.pdf"), dir.join("link.jpg")).unwrap();

        let here = dir.join("ktp-v2.JPG").to_string_lossy().into_owned();
        let info = tauri::async_runtime::block_on(body_file_info(here));
        assert!(info.exists);
        assert_eq!((info.size, info.mime.as_str()), (3, "image/jpeg"));

        let gone = dir.join("ktp.jpg").to_string_lossy().into_owned();
        let info = tauri::async_runtime::block_on(body_file_info(gone.clone()));
        assert!(!info.exists && info.dir_exists);

        let mut names: Vec<String> = tauri::async_runtime::block_on(body_file_neighbours(gone))
            .into_iter()
            .map(|n| n.name)
            .collect();
        names.sort();
        // same extension, any case; no hidden files, folders, links or files below
        assert_eq!(names, ["ktp (1).jpg", "ktp-v2.JPG"]);

        let lost = dir.join("nowhere/ktp.jpg").to_string_lossy().into_owned();
        let info = tauri::async_runtime::block_on(body_file_info(lost.clone()));
        assert!(!info.exists && !info.dir_exists);
        assert!(tauri::async_runtime::block_on(body_file_neighbours(lost)).is_empty());
        let _ = fs::remove_dir_all(&dir);
    }
}
