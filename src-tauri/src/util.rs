//! Small helpers more than one protocol needs: base64url for tokens, `~` in paths pasted from a shell.

use std::path::PathBuf;

/// Base64url without padding, as JWTs and PKCE use it.
pub(crate) fn b64url(bytes: &[u8]) -> String {
    base64::Engine::encode(&base64::engine::general_purpose::URL_SAFE_NO_PAD, bytes)
}

/// $HOME, when it is set to something.
pub(crate) fn home() -> Option<PathBuf> {
    std::env::var_os("HOME").filter(|h| !h.is_empty()).map(PathBuf::from)
}

/// "~/keys/x.json" -> "/Users/me/keys/x.json"
pub(crate) fn expand(path: &str) -> PathBuf {
    let p = path.trim();
    if p == "~" {
        return home().unwrap_or_else(|| PathBuf::from(p));
    }
    if let (Some(rest), Some(h)) = (p.strip_prefix("~/"), home()) {
        return h.join(rest);
    }
    PathBuf::from(p)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tilde_paths_expand() {
        let h = std::env::var("HOME").unwrap();
        assert_eq!(expand("~/keys/k.json"), PathBuf::from(&h).join("keys/k.json"));
        assert_eq!(expand(" ~/protos/a.proto "), PathBuf::from(&h).join("protos/a.proto"));
        assert_eq!(expand("~"), PathBuf::from(&h));
        assert_eq!(expand("/abs/k.json"), PathBuf::from("/abs/k.json"));
    }

    #[test]
    fn b64url_has_no_padding() {
        assert_eq!(b64url(b"\xfb\xff"), "-_8");
    }
}
