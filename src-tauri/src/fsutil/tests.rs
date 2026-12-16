//! Atomic writes and private folders. Every test works in a fresh folder under the system temp dir.

use super::*;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

/// A fresh, empty folder for one test.
fn scratch(name: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let dir = std::env::temp_dir().join(format!(
        "voidhttp-fsutil-{name}-{}-{nanos}",
        std::process::id()
    ));
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

/// The names in a folder, sorted.
fn names(dir: &Path) -> Vec<String> {
    let mut out: Vec<String> = std::fs::read_dir(dir)
        .unwrap()
        .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    out.sort();
    out
}

#[test]
fn a_blocking_write_leaves_exactly_the_bytes_and_no_temp_file() {
    let dir = scratch("blocking");
    let path = dir.join("out.bin");
    let bytes = [0u8, 1, 2, 0xff, b'\n', b'x'];
    write_atomic_blocking(&path, &bytes).unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), bytes);
    assert_eq!(names(&dir), vec!["out.bin".to_string()]);
    std::fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn a_blocking_write_replaces_what_was_there() {
    let dir = scratch("replace");
    let path = dir.join("out.txt");
    write_atomic_blocking(&path, b"a much longer first version").unwrap();
    write_atomic_blocking(&path, b"short").unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), b"short");
    assert_eq!(names(&dir), vec!["out.txt".to_string()]);
    std::fs::remove_dir_all(&dir).unwrap();
}

#[tokio::test]
async fn an_async_write_leaves_exactly_the_bytes_and_no_temp_file() {
    let dir = scratch("async");
    let path = dir.join("out.json");
    write_atomic(&path, b"{\"a\":1}".to_vec()).await.unwrap();
    write_atomic(&path, b"{\"b\":2}".to_vec()).await.unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), b"{\"b\":2}");
    assert_eq!(names(&dir), vec!["out.json".to_string()]);
    std::fs::remove_dir_all(&dir).unwrap();
}

#[tokio::test]
async fn many_async_writes_to_one_file_all_succeed_and_one_wins_whole() {
    let dir = scratch("race-async");
    let path = Arc::new(dir.join("state.json"));
    let inputs: Vec<Vec<u8>> = (0..32)
        .map(|i| format!("{{\"writer\":{i},\"pad\":\"{}\"}}", "x".repeat(i * 512)).into_bytes())
        .collect();
    let mut set = tokio::task::JoinSet::new();
    for bytes in inputs.clone() {
        let path = path.clone();
        set.spawn(async move { write_atomic(&path, bytes).await });
    }
    while let Some(done) = set.join_next().await {
        done.unwrap().expect("every concurrent write succeeds");
    }
    let last = std::fs::read(&*path).unwrap();
    assert!(
        inputs.contains(&last),
        "the file holds one whole input, not a mix"
    );
    assert_eq!(names(&dir), vec!["state.json".to_string()]);
    std::fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn many_blocking_writes_from_threads_all_succeed_and_one_wins_whole() {
    let dir = scratch("race-threads");
    let path = Arc::new(dir.join("state.json"));
    let inputs: Vec<Vec<u8>> = (0..16)
        .map(|i| format!("writer {i} {}", "y".repeat(i * 1024)).into_bytes())
        .collect();
    let threads: Vec<_> = inputs
        .iter()
        .cloned()
        .map(|bytes| {
            let path = path.clone();
            std::thread::spawn(move || write_atomic_blocking(&path, &bytes))
        })
        .collect();
    for t in threads {
        t.join().unwrap().expect("every concurrent write succeeds");
    }
    let last = std::fs::read(&*path).unwrap();
    assert!(
        inputs.contains(&last),
        "the file holds one whole input, not a mix"
    );
    assert_eq!(names(&dir), vec!["state.json".to_string()]);
    std::fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn private_dir_makes_nested_folders_and_is_fine_when_they_exist() {
    let dir = scratch("private");
    let nested = dir.join("a").join("b").join("c");
    private_dir(&nested).unwrap();
    assert!(nested.is_dir());
    private_dir(&nested).unwrap();
    assert!(nested.is_dir());
    std::fs::remove_dir_all(&dir).unwrap();
}

#[cfg(unix)]
#[test]
fn private_dir_is_owner_only_on_unix() {
    use std::os::unix::fs::PermissionsExt;
    let dir = scratch("private-mode");
    let nested = dir.join("x").join("y");
    private_dir(&nested).unwrap();
    let mode = std::fs::metadata(&nested).unwrap().permissions().mode() & 0o777;
    assert_eq!(mode, 0o700);
    std::fs::remove_dir_all(&dir).unwrap();
}
