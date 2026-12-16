//! Path rules per OS, tested with a fake environment so every OS runs on any host: what counts as an
//! absolute path, where the home folder comes from, how `~` expands, and where the vault lives.
//! Paths are compared as PathBufs built the same way, never through Display, so Windows-style
//! strings compare the same on a macOS or Linux host.

use crate::store::{dev_config_dir_in, env_file_value, vault_root};
use crate::util::{expand_in, home_in, is_absolute, Os, HOST};
use std::ffi::OsString;
use std::path::PathBuf;

/// A fake environment: only the given variables are set.
fn env<'a>(vars: &'a [(&'a str, &'a str)]) -> impl Fn(&str) -> Option<OsString> + 'a {
    move |k| {
        vars.iter()
            .find(|(n, _)| *n == k)
            .map(|(_, v)| OsString::from(v))
    }
}

const MAC_HOME: &str = "/Users/capy";
const LINUX_HOME: &str = "/home/capy";
const WIN_HOME: &str = r"C:\Users\capy";
const WIN_APPDATA: &str = r"C:\Users\capy\AppData\Roaming";

// ---------- HOST ----------

#[test]
fn host_is_the_target_os() {
    #[cfg(target_os = "macos")]
    assert_eq!(HOST, Os::Mac);
    #[cfg(target_os = "windows")]
    assert_eq!(HOST, Os::Windows);
    #[cfg(target_os = "linux")]
    assert_eq!(HOST, Os::Linux);
}

// ---------- is_absolute ----------

#[test]
fn absolute_unix() {
    for os in [Os::Mac, Os::Linux] {
        assert!(is_absolute(os, "/x"), "{os:?}");
        assert!(is_absolute(os, "/"), "{os:?}");
        assert!(is_absolute(os, "/Users/capy/a b/c.json"), "{os:?}");
        assert!(!is_absolute(os, "x"), "{os:?}");
        assert!(!is_absolute(os, "./x"), "{os:?}");
        assert!(!is_absolute(os, "~/x"), "{os:?}");
        assert!(!is_absolute(os, ""), "{os:?}");
        // Windows forms are relative names on unix
        assert!(!is_absolute(os, r"C:\x"), "{os:?}");
        assert!(!is_absolute(os, "C:/x"), "{os:?}");
        assert!(!is_absolute(os, r"\\srv\share"), "{os:?}");
    }
}

#[test]
fn absolute_windows() {
    let w = Os::Windows;
    assert!(is_absolute(w, r"C:\x"));
    assert!(is_absolute(w, "C:/x"));
    assert!(is_absolute(w, r"c:\x"));
    assert!(is_absolute(w, r"D:\Users\capy\AppData\Roaming"));
    assert!(is_absolute(w, r"\\srv\share"));
    assert!(is_absolute(w, r"\\srv\share\dir\a.json"));
    // drive-relative: C:x is "x in C:'s current folder"
    assert!(!is_absolute(w, "C:x"));
    assert!(!is_absolute(w, "C:"));
    // a unix path, or a rooted path without a drive, is not absolute on Windows
    assert!(!is_absolute(w, "/x"));
    assert!(!is_absolute(w, "/c/Users"));
    assert!(!is_absolute(w, r"\x"));
    assert!(!is_absolute(w, "x"));
    assert!(!is_absolute(w, r"AppData\Roaming"));
    assert!(!is_absolute(w, ""));
}

// ---------- home_in ----------

#[test]
fn home_unix_reads_home() {
    let both = env(&[("HOME", MAC_HOME), ("USERPROFILE", WIN_HOME)]);
    assert_eq!(home_in(Os::Mac, &both), Some(PathBuf::from(MAC_HOME)));
    assert_eq!(
        home_in(
            Os::Linux,
            env(&[("HOME", LINUX_HOME), ("USERPROFILE", WIN_HOME)])
        ),
        Some(PathBuf::from(LINUX_HOME))
    );
    for os in [Os::Mac, Os::Linux] {
        // USERPROFILE alone is not a unix home
        assert_eq!(
            home_in(os, env(&[("USERPROFILE", WIN_HOME)])),
            None,
            "{os:?}"
        );
        assert_eq!(home_in(os, env(&[])), None, "{os:?}");
        assert_eq!(home_in(os, env(&[("HOME", "")])), None, "{os:?}");
        assert_eq!(home_in(os, env(&[("HOME", "capy")])), None, "{os:?}");
        assert_eq!(home_in(os, env(&[("HOME", WIN_HOME)])), None, "{os:?}");
    }
}

#[test]
fn home_windows_reads_userprofile() {
    let w = Os::Windows;
    assert_eq!(
        home_in(w, env(&[("USERPROFILE", WIN_HOME), ("HOME", LINUX_HOME)])),
        Some(PathBuf::from(WIN_HOME))
    );
    assert_eq!(
        home_in(w, env(&[("USERPROFILE", r"\\srv\home\capy")])),
        Some(PathBuf::from(r"\\srv\home\capy"))
    );
    // HOME (set by Git Bash, MSYS) is ignored on Windows
    assert_eq!(home_in(w, env(&[("HOME", LINUX_HOME)])), None);
    assert_eq!(home_in(w, env(&[("HOME", WIN_HOME)])), None);
    assert_eq!(home_in(w, env(&[])), None);
    assert_eq!(home_in(w, env(&[("USERPROFILE", "")])), None);
    assert_eq!(home_in(w, env(&[("USERPROFILE", r"Users\capy")])), None);
    assert_eq!(home_in(w, env(&[("USERPROFILE", "/c/Users/capy")])), None);
}

// ---------- expand_in ----------

#[test]
fn expand_unix() {
    for (os, home) in [(Os::Mac, MAC_HOME), (Os::Linux, LINUX_HOME)] {
        let vars = [("HOME", home), ("USERPROFILE", WIN_HOME)];
        let e = env(&vars);
        let h = PathBuf::from(home);
        assert_eq!(expand_in(os, "~", &e), h, "{os:?}");
        assert_eq!(expand_in(os, "~/a/b", &e), h.join("a/b"), "{os:?}");
        assert_eq!(expand_in(os, "~/", &e), h.join(""), "{os:?}");
        // trimmed before expanding
        assert_eq!(expand_in(os, " ~/a ", &e), h.join("a"), "{os:?}");
        assert_eq!(expand_in(os, "\t~\n", &e), h, "{os:?}");
        // a backslash is a file name character on unix, not a separator
        assert_eq!(expand_in(os, r"~\a", &e), PathBuf::from(r"~\a"), "{os:?}");
        // another user's home is not expanded
        assert_eq!(
            expand_in(os, "~user/x", &e),
            PathBuf::from("~user/x"),
            "{os:?}"
        );
        assert_eq!(expand_in(os, "~user", &e), PathBuf::from("~user"), "{os:?}");
        // anything else stays as typed, trimmed
        assert_eq!(
            expand_in(os, "/abs/k.pem", &e),
            PathBuf::from("/abs/k.pem"),
            "{os:?}"
        );
        assert_eq!(
            expand_in(os, "  /abs/k.pem  ", &e),
            PathBuf::from("/abs/k.pem"),
            "{os:?}"
        );
        assert_eq!(
            expand_in(os, "rel/k.pem", &e),
            PathBuf::from("rel/k.pem"),
            "{os:?}"
        );
        assert_eq!(expand_in(os, "a/~/b", &e), PathBuf::from("a/~/b"), "{os:?}");
    }
}

#[test]
fn expand_unix_without_home_is_as_typed() {
    for os in [Os::Mac, Os::Linux] {
        let cases: [&[(&str, &str)]; 4] = [
            &[],
            &[("HOME", "")],
            &[("HOME", "relative")],
            &[("USERPROFILE", WIN_HOME)],
        ];
        for vars in cases {
            let e = env(vars);
            assert_eq!(
                expand_in(os, "~/a", &e),
                PathBuf::from("~/a"),
                "{os:?} {vars:?}"
            );
            assert_eq!(
                expand_in(os, " ~/a ", &e),
                PathBuf::from("~/a"),
                "{os:?} {vars:?}"
            );
            assert_eq!(
                expand_in(os, "~", &e),
                PathBuf::from("~"),
                "{os:?} {vars:?}"
            );
        }
    }
}

#[test]
fn expand_windows() {
    let w = Os::Windows;
    let e = env(&[("USERPROFILE", WIN_HOME), ("HOME", "/ignored")]);
    let h = PathBuf::from(WIN_HOME);
    assert_eq!(expand_in(w, "~", &e), h);
    assert_eq!(expand_in(w, "~/a/b", &e), h.join("a/b"));
    assert_eq!(expand_in(w, r"~\a\b", &e), h.join(r"a\b"));
    assert_eq!(expand_in(w, r" ~\a ", &e), h.join("a"));
    assert_eq!(expand_in(w, "~user/x", &e), PathBuf::from("~user/x"));
    assert_eq!(expand_in(w, r"~user\x", &e), PathBuf::from(r"~user\x"));
    assert_eq!(
        expand_in(w, r"C:\abs\k.pem", &e),
        PathBuf::from(r"C:\abs\k.pem")
    );
    assert_eq!(expand_in(w, r"  D:\k.pem ", &e), PathBuf::from(r"D:\k.pem"));
    assert_eq!(
        expand_in(w, r"\\srv\share\k.pem", &e),
        PathBuf::from(r"\\srv\share\k.pem")
    );
}

#[test]
fn expand_windows_without_home_is_as_typed() {
    let w = Os::Windows;
    // HOME alone, a unix-style or relative USERPROFILE: no usable home on Windows
    let cases: [&[(&str, &str)]; 5] = [
        &[],
        &[("HOME", LINUX_HOME)],
        &[("USERPROFILE", "")],
        &[("USERPROFILE", "/home/capy")],
        &[("USERPROFILE", r"Users\capy")],
    ];
    for vars in cases {
        let e = env(vars);
        assert_eq!(expand_in(w, "~/a", &e), PathBuf::from("~/a"), "{vars:?}");
        assert_eq!(expand_in(w, r"~\a", &e), PathBuf::from(r"~\a"), "{vars:?}");
        assert_eq!(expand_in(w, " ~ ", &e), PathBuf::from("~"), "{vars:?}");
    }
}

// ---------- vault_root ----------

#[test]
fn vault_windows_uses_appdata() {
    let w = Os::Windows;
    assert_eq!(
        vault_root(w, env(&[("APPDATA", WIN_APPDATA)])).unwrap(),
        PathBuf::from(WIN_APPDATA)
    );
    assert_eq!(
        vault_root(w, env(&[("APPDATA", "C:/Users/capy/AppData/Roaming")])).unwrap(),
        PathBuf::from("C:/Users/capy/AppData/Roaming")
    );
    assert_eq!(
        vault_root(w, env(&[("APPDATA", r"\\srv\home\AppData")])).unwrap(),
        PathBuf::from(r"\\srv\home\AppData")
    );
    // HOME and XDG_CONFIG_HOME mean nothing on Windows
    assert_eq!(
        vault_root(
            w,
            env(&[
                ("APPDATA", WIN_APPDATA),
                ("HOME", LINUX_HOME),
                ("XDG_CONFIG_HOME", "/srv/cfg"),
                ("USERPROFILE", WIN_HOME)
            ])
        )
        .unwrap(),
        PathBuf::from(WIN_APPDATA)
    );
}

#[test]
fn vault_windows_errors_without_usable_appdata() {
    let w = Os::Windows;
    assert!(vault_root(w, env(&[])).is_err());
    assert!(vault_root(w, env(&[("APPDATA", "")])).is_err());
    assert!(vault_root(w, env(&[("APPDATA", r"AppData\Roaming")])).is_err());
    assert!(vault_root(w, env(&[("APPDATA", "C:AppData")])).is_err());
    // a unix-style path is not absolute on Windows
    assert!(vault_root(w, env(&[("APPDATA", "/c/Users/capy/AppData/Roaming")])).is_err());
    // no fallback to HOME, XDG_CONFIG_HOME or USERPROFILE
    assert!(vault_root(w, env(&[("HOME", LINUX_HOME)])).is_err());
    assert!(vault_root(w, env(&[("XDG_CONFIG_HOME", "/srv/cfg")])).is_err());
    assert!(vault_root(w, env(&[("XDG_CONFIG_HOME", r"C:\cfg")])).is_err());
    assert!(vault_root(w, env(&[("USERPROFILE", WIN_HOME)])).is_err());
}

#[test]
fn vault_unix_prefers_absolute_xdg() {
    for (os, home) in [(Os::Mac, MAC_HOME), (Os::Linux, LINUX_HOME)] {
        assert_eq!(
            vault_root(os, env(&[("HOME", home), ("XDG_CONFIG_HOME", "/srv/cfg")])).unwrap(),
            PathBuf::from("/srv/cfg"),
            "{os:?}"
        );
        // XDG alone is enough
        assert_eq!(
            vault_root(os, env(&[("XDG_CONFIG_HOME", "/srv/cfg")])).unwrap(),
            PathBuf::from("/srv/cfg"),
            "{os:?}"
        );
        // APPDATA is a Windows thing
        assert_eq!(
            vault_root(os, env(&[("HOME", home), ("APPDATA", WIN_APPDATA)])).unwrap(),
            PathBuf::from(home).join(".config"),
            "{os:?}"
        );
    }
}

#[test]
fn vault_unix_falls_back_to_home_config() {
    for (os, home) in [(Os::Mac, MAC_HOME), (Os::Linux, LINUX_HOME)] {
        let want = PathBuf::from(home).join(".config");
        assert_eq!(
            vault_root(os, env(&[("HOME", home)])).unwrap(),
            want,
            "{os:?}"
        );
        // XDG relative or empty: ignored, as the XDG spec says
        assert_eq!(
            vault_root(os, env(&[("HOME", home), ("XDG_CONFIG_HOME", "cfg")])).unwrap(),
            want,
            "{os:?}"
        );
        assert_eq!(
            vault_root(os, env(&[("HOME", home), ("XDG_CONFIG_HOME", "")])).unwrap(),
            want,
            "{os:?}"
        );
        // a Windows path is not absolute on unix
        assert_eq!(
            vault_root(os, env(&[("HOME", home), ("XDG_CONFIG_HOME", r"C:\cfg")])).unwrap(),
            want,
            "{os:?}"
        );
    }
}

#[test]
fn vault_unix_errors_when_nothing_usable() {
    for os in [Os::Mac, Os::Linux] {
        assert!(vault_root(os, env(&[])).is_err(), "{os:?}");
        assert!(vault_root(os, env(&[("HOME", "")])).is_err(), "{os:?}");
        assert!(
            vault_root(os, env(&[("HOME", "relative")])).is_err(),
            "{os:?}"
        );
        assert!(
            vault_root(os, env(&[("XDG_CONFIG_HOME", "cfg")])).is_err(),
            "{os:?}"
        );
        assert!(
            vault_root(os, env(&[("XDG_CONFIG_HOME", ""), ("HOME", "")])).is_err(),
            "{os:?}"
        );
        // Windows variables don't count
        assert!(
            vault_root(
                os,
                env(&[("APPDATA", WIN_APPDATA), ("USERPROFILE", WIN_HOME)])
            )
            .is_err(),
            "{os:?}"
        );
    }
}

// ---------- dev CONFIG_DIR ----------

#[test]
fn env_file_reads_config_dir() {
    let text = "# dev\nFOO=1\nexport CONFIG_DIR = \"/tmp/void dev\"\n#CONFIG_DIR=/nope\n";
    assert_eq!(
        env_file_value(text, "CONFIG_DIR").as_deref(),
        Some("/tmp/void dev")
    );
    assert_eq!(
        env_file_value("CONFIG_DIR='/a'\nCONFIG_DIR=/b", "CONFIG_DIR").as_deref(),
        Some("/b")
    );
    assert_eq!(env_file_value("CONFIG_DIR=", "CONFIG_DIR"), None);
    assert_eq!(env_file_value("CONFIG_DIRX=/a", "CONFIG_DIR"), None);
}

#[test]
fn dev_config_dir_prefers_env_then_file() {
    let vars = [("HOME", MAC_HOME), ("CONFIG_DIR", "/from/env")];
    assert_eq!(
        dev_config_dir_in(Os::Mac, env(&vars), Some("CONFIG_DIR=/from/file")),
        Some(PathBuf::from("/from/env"))
    );
    let vars = [("HOME", MAC_HOME)];
    assert_eq!(
        dev_config_dir_in(Os::Mac, env(&vars), Some("CONFIG_DIR=/from/file")),
        Some(PathBuf::from("/from/file"))
    );
    assert_eq!(
        dev_config_dir_in(Os::Mac, env(&vars), Some("CONFIG_DIR=~/vdev")),
        Some(PathBuf::from(MAC_HOME).join("vdev"))
    );
}

#[test]
fn dev_config_dir_unset_or_relative_is_none() {
    let vars = [("HOME", MAC_HOME)];
    assert_eq!(dev_config_dir_in(Os::Mac, env(&vars), None), None);
    assert_eq!(
        dev_config_dir_in(Os::Mac, env(&vars), Some("OTHER=/x")),
        None
    );
    assert_eq!(
        dev_config_dir_in(Os::Mac, env(&vars), Some("CONFIG_DIR=relative/dir")),
        None
    );
}
