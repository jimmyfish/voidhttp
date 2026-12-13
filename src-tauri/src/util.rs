//! Small helpers more than one protocol needs: base64url for tokens, `~` in paths pasted from a shell,
//! and the per-OS rules for absolute paths and the home folder.

use std::ffi::OsString;
use std::path::PathBuf;

/// Base64url without padding, as JWTs and PKCE use it.
pub(crate) fn b64url(bytes: &[u8]) -> String {
    base64::Engine::encode(&base64::engine::general_purpose::URL_SAFE_NO_PAD, bytes)
}

/// The OS whose path and environment rules apply. Passed explicitly to the `_in` helpers so every
/// OS's rules can be tested on any host.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Os {
    Mac,
    Windows,
    Linux,
}

/// The OS this build runs on. Anything that is neither Windows nor macOS follows the Linux rules.
pub(crate) const HOST: Os = if cfg!(windows) {
    Os::Windows
} else if cfg!(target_os = "macos") {
    Os::Mac
} else {
    Os::Linux
};

/// Absolute by `os`'s rules, whatever the host: `/…` on unix; `C:\…`, `C:/…` or `\\server\…` on Windows.
pub(crate) fn is_absolute(os: Os, p: &str) -> bool {
    match os {
        Os::Windows => {
            let b = p.as_bytes();
            p.starts_with("\\\\")
                || (b.len() >= 3
                    && b[0].is_ascii_alphabetic()
                    && b[1] == b':'
                    && (b[2] == b'\\' || b[2] == b'/'))
        }
        Os::Mac | Os::Linux => p.starts_with('/'),
    }
}

/// An environment variable as an absolute path by `os`'s rules; unset, empty or relative is None.
pub(crate) fn abs_var(
    os: Os,
    env: &impl Fn(&str) -> Option<OsString>,
    key: &str,
) -> Option<PathBuf> {
    env(key)
        .filter(|v| is_absolute(os, &v.to_string_lossy()))
        .map(PathBuf::from)
}

/// USERPROFILE on Windows, HOME elsewhere; None when unset, empty or not absolute by `os`'s rules.
pub(crate) fn home_in(os: Os, env: impl Fn(&str) -> Option<OsString>) -> Option<PathBuf> {
    abs_var(
        os,
        &env,
        if os == Os::Windows {
            "USERPROFILE"
        } else {
            "HOME"
        },
    )
}

/// `~` and `~/x` to the home folder (and `~\x` on Windows only); anything else, or no home, as typed (trimmed).
pub(crate) fn expand_in(os: Os, path: &str, env: impl Fn(&str) -> Option<OsString>) -> PathBuf {
    let p = path.trim();
    if p == "~" {
        return home_in(os, env).unwrap_or_else(|| PathBuf::from(p));
    }
    let rest = p.strip_prefix("~/").or_else(|| {
        if os == Os::Windows {
            p.strip_prefix("~\\")
        } else {
            None
        }
    });
    if let (Some(rest), Some(h)) = (rest, home_in(os, env)) {
        return h.join(rest);
    }
    PathBuf::from(p)
}

/// The user's home folder: USERPROFILE on Windows, $HOME elsewhere, when set to an absolute path.
pub(crate) fn home() -> Option<PathBuf> {
    home_in(HOST, |k| std::env::var_os(k))
}

/// "~/keys/x.json" -> "/Users/me/keys/x.json"
pub(crate) fn expand(path: &str) -> PathBuf {
    expand_in(HOST, path, |k| std::env::var_os(k))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tilde_paths_expand() {
        let h = home().expect("the home folder is set");
        assert_eq!(expand("~/keys/k.json"), h.join("keys/k.json"));
        assert_eq!(expand(" ~/protos/a.proto "), h.join("protos/a.proto"));
        assert_eq!(expand("~"), h);
        assert_eq!(expand("/abs/k.json"), PathBuf::from("/abs/k.json"));
    }

    #[test]
    fn b64url_has_no_padding() {
        assert_eq!(b64url(b"\xfb\xff"), "-_8");
    }
}
