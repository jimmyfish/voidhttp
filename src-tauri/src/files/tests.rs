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
    tauri::async_runtime::block_on(write_text_file(target.clone(), "{\"a\":1}".into())).unwrap();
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
    let read = tauri::async_runtime::block_on(read_folder(&col.to_string_lossy(), &[])).unwrap();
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
    let all = tauri::async_runtime::block_on(read_folder(&home.to_string_lossy(), &own)).unwrap();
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
