//! Passphrases live in the OS secret store, one item per client certificate (account = its id).
//! Nothing secret is ever written to a file, and there is no fallback store on Windows or Linux.
//! - macOS: a generic password in the login keychain, service "voidHTTP client certificate".
//! - Windows: a generic credential in Credential Manager, target "voidHTTP client certificate:<id>",
//!   persisted LOCAL_MACHINE (this device only, never roamed with the profile).
//! - Linux: an item in the Secret Service's default collection (GNOME Keyring, KWallet, KeePassXC),
//!   attributes service="voidHTTP client certificate" account=<id>. Spoken over D-Bus in pure Rust
//!   (zbus), so no libdbus or libsecret is needed at run time.

#[cfg(target_os = "macos")]
mod os {
    use security_framework::passwords::{
        delete_generic_password, get_generic_password, set_generic_password,
    };

    const SERVICE: &str = "voidHTTP client certificate";
    /// errSecItemNotFound
    const NOT_FOUND: i32 = -25300;

    pub fn get(id: &str) -> Result<Option<String>, String> {
        match get_generic_password(SERVICE, id) {
            Ok(bytes) => String::from_utf8(bytes)
                .map(Some)
                .map_err(|_| "The saved passphrase is not text".into()),
            Err(e) if e.code() == NOT_FOUND => Ok(None),
            Err(e) => Err(format!("Keychain: {e}")),
        }
    }

    pub fn set(id: &str, passphrase: &str) -> Result<(), String> {
        set_generic_password(SERVICE, id, passphrase.as_bytes())
            .map_err(|e| format!("Keychain: {e}"))
    }

    pub fn delete(id: &str) -> Result<(), String> {
        match delete_generic_password(SERVICE, id) {
            Ok(()) => Ok(()),
            Err(e) if e.code() == NOT_FOUND => Ok(()),
            Err(e) => Err(format!("Keychain: {e}")),
        }
    }
}

/// Credential Manager through advapi32's Cred* calls. The blob is the passphrase's UTF-8 bytes.
#[cfg(windows)]
mod os {
    use std::ptr;
    use windows_sys::Win32::Foundation::{GetLastError, ERROR_NOT_FOUND};
    use windows_sys::Win32::Security::Credentials::{
        CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_MAX_CREDENTIAL_BLOB_SIZE,
        CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC,
    };

    const SERVICE: &str = "voidHTTP client certificate";

    /// NUL-terminated UTF-16.
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// A certificate's Credential Manager target.
    fn target(id: &str) -> Vec<u16> {
        wide(&format!("{SERVICE}:{id}"))
    }

    fn failed(what: &str, code: u32) -> String {
        format!("Credential Manager: could not {what} the passphrase (Windows error {code})")
    }

    pub fn get(id: &str) -> Result<Option<String>, String> {
        let target = target(id);
        let mut p: *mut CREDENTIALW = ptr::null_mut();
        // SAFETY: `target` is NUL-terminated and alive; `p` receives a system allocation on success
        if unsafe { CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut p) } == 0 {
            let code = unsafe { GetLastError() };
            return if code == ERROR_NOT_FOUND {
                Ok(None)
            } else {
                Err(failed("read", code))
            };
        }
        if p.is_null() {
            return Err(failed("read", 0));
        }
        // SAFETY: CredReadW succeeded, so `p` is a valid CREDENTIALW whose blob holds CredentialBlobSize
        // bytes; the bytes are copied before the one CredFree, and `p` is not used after it
        let bytes = unsafe {
            let c = &*p;
            let bytes = if c.CredentialBlob.is_null() || c.CredentialBlobSize == 0 {
                Vec::new()
            } else {
                std::slice::from_raw_parts(c.CredentialBlob, c.CredentialBlobSize as usize).to_vec()
            };
            CredFree(p.cast_const().cast());
            bytes
        };
        String::from_utf8(bytes)
            .map(Some)
            .map_err(|_| "The saved passphrase is not text".into())
    }

    pub fn set(id: &str, passphrase: &str) -> Result<(), String> {
        let secret = passphrase.as_bytes();
        if secret.len() > CRED_MAX_CREDENTIAL_BLOB_SIZE as usize {
            return Err(format!(
                "Credential Manager: the passphrase is too long ({} bytes; Windows keeps at most {CRED_MAX_CREDENTIAL_BLOB_SIZE})",
                secret.len()
            ));
        }
        let mut target = target(id);
        let mut user = wide(id);
        let cred = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: target.as_mut_ptr(),
            UserName: user.as_mut_ptr(),
            CredentialBlobSize: secret.len() as u32,
            // CredWriteW only reads the blob; the field is *mut in the C struct
            CredentialBlob: secret.as_ptr().cast_mut(),
            // this device only: a roaming profile never carries it elsewhere
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            ..Default::default()
        };
        // SAFETY: every pointer in `cred` points into `target`, `user` or `secret`, all alive for the call
        if unsafe { CredWriteW(&cred, 0) } != 0 {
            Ok(())
        } else {
            Err(failed("save", unsafe { GetLastError() }))
        }
    }

    pub fn delete(id: &str) -> Result<(), String> {
        let target = target(id);
        // SAFETY: `target` is NUL-terminated and alive for the call
        if unsafe { CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) } != 0 {
            return Ok(());
        }
        match unsafe { GetLastError() } {
            ERROR_NOT_FOUND => Ok(()),
            code => Err(failed("remove", code)),
        }
    }
}

/// Secret Service (org.freedesktop.secrets) over D-Bus, through the pure-Rust zbus.
#[cfg(target_os = "linux")]
mod os {
    use secret_service::blocking::SecretService;
    use secret_service::{EncryptionType, Error};
    use std::collections::HashMap;

    const SERVICE: &str = "voidHTTP client certificate";
    const NO_KEYRING: &str =
        "No keyring is running (GNOME Keyring, KWallet or KeePassXC with Secret Service on), so the passphrase can't be saved.";
    const NO_KEYRING_DELETE: &str =
        "No keyring is running (GNOME Keyring, KWallet or KeePassXC with Secret Service on), so the saved passphrase can't be removed.";
    const FAILED: &str = "Keyring: the Secret Service call failed unexpectedly";

    /// No Secret Service provider, or no session bus to find one on.
    fn no_provider(e: &Error) -> bool {
        const MISSING: [&str; 3] = [
            "org.freedesktop.DBus.Error.ServiceUnknown",
            "org.freedesktop.DBus.Error.NameHasNoOwner",
            "org.freedesktop.DBus.Error.Spawn",
        ];
        match e {
            Error::Unavailable => true,
            Error::Zbus(zbus::Error::MethodError(name, _, _)) => {
                MISSING.iter().any(|m| name.as_str().starts_with(m))
            }
            Error::Zbus(zbus::Error::FDO(f)) => fdo_missing(f),
            Error::ZbusFdo(f) => fdo_missing(f),
            _ => false,
        }
    }

    fn fdo_missing(e: &zbus::fdo::Error) -> bool {
        use zbus::fdo::Error as F;
        matches!(
            e,
            F::ServiceUnknown(_)
                | F::NameHasNoOwner(_)
                | F::SpawnFailed(_)
                | F::SpawnServiceNotFound(_)
                | F::SpawnExecFailed(_)
        )
    }

    /// `no_keyring` is what to say when no provider is on the bus.
    fn err(e: Error, no_keyring: &str) -> String {
        match e {
            e if no_provider(&e) => no_keyring.into(),
            Error::Prompt | Error::PromptDisconnected => {
                "Keyring: the keyring stayed locked (its unlock prompt was dismissed).".into()
            }
            Error::Locked => "Keyring: the keyring is locked. Unlock it, then try again.".into(),
            e => format!("Keyring: {e}"),
        }
    }

    /// On its own plain thread: zbus's blocking API may block_on a runtime of its own, which would panic
    /// on a thread already inside tokio (async commands and the request path call in from tokio's
    /// threads). The calls are few (a request reads a passphrase once, then keeps the loaded
    /// certificate), so a thread each costs nothing.
    fn on_own_thread<T: Send>(f: impl FnOnce() -> Result<T, String> + Send) -> Result<T, String> {
        std::thread::scope(|s| s.spawn(f).join()).map_err(|_| FAILED.to_string())?
    }

    fn attrs(id: &str) -> HashMap<&str, &str> {
        HashMap::from([("service", SERVICE), ("account", id)])
    }

    pub fn get(id: &str) -> Result<Option<String>, String> {
        on_own_thread(|| {
            let ss = match SecretService::connect(EncryptionType::Dh) {
                Ok(ss) => ss,
                // no keyring on the bus: no passphrase to read. A key that needs one says so when it
                // loads, and saving one explains the missing keyring; a key without one still works.
                Err(e) if no_provider(&e) => return Ok(None),
                Err(e) => return Err(err(e, NO_KEYRING)),
            };
            let found = ss.search_items(attrs(id)).map_err(|e| err(e, NO_KEYRING))?;
            let item = match (found.unlocked.first(), found.locked.first()) {
                (Some(item), _) => item,
                (None, Some(item)) => {
                    item.unlock().map_err(|e| err(e, NO_KEYRING))?;
                    item
                }
                (None, None) => return Ok(None),
            };
            let bytes = item.get_secret().map_err(|e| err(e, NO_KEYRING))?;
            String::from_utf8(bytes)
                .map(Some)
                .map_err(|_| "The saved passphrase is not text".into())
        })
    }

    pub fn set(id: &str, passphrase: &str) -> Result<(), String> {
        on_own_thread(|| {
            let ss = SecretService::connect(EncryptionType::Dh).map_err(|e| err(e, NO_KEYRING))?;
            let col = ss.get_default_collection().map_err(|e| match e {
                Error::NoResult => "Keyring: there is no default keyring. Make one the default in Seahorse, KWallet or KeePassXC, then try again.".to_string(),
                e => err(e, NO_KEYRING),
            })?;
            // a locked keyring: the provider shows its own unlock prompt
            if col.is_locked().map_err(|e| err(e, NO_KEYRING))? {
                col.unlock().map_err(|e| err(e, NO_KEYRING))?;
            }
            let label = format!("{SERVICE}: {id}");
            // replace: an item with the same attributes is overwritten, not duplicated
            col.create_item(&label, attrs(id), passphrase.as_bytes(), true, "text/plain")
                .map_err(|e| err(e, NO_KEYRING))?;
            Ok(())
        })
    }

    pub fn delete(id: &str) -> Result<(), String> {
        on_own_thread(|| {
            let ss = SecretService::connect(EncryptionType::Dh)
                .map_err(|e| err(e, NO_KEYRING_DELETE))?;
            let found = ss
                .search_items(attrs(id))
                .map_err(|e| err(e, NO_KEYRING_DELETE))?;
            for item in found.locked.iter() {
                item.unlock().map_err(|e| err(e, NO_KEYRING_DELETE))?;
            }
            // every match, so a stray duplicate never brings an old passphrase back
            for item in found.unlocked.iter().chain(found.locked.iter()) {
                item.delete().map_err(|e| err(e, NO_KEYRING_DELETE))?;
            }
            Ok(())
        })
    }
}

/// Elsewhere passphrases last until the app quits.
#[cfg(not(any(target_os = "macos", windows, target_os = "linux")))]
mod os {
    use std::{collections::HashMap, sync::Mutex};

    static SECRETS: Mutex<Option<HashMap<String, String>>> = Mutex::new(None);

    pub fn get(id: &str) -> Result<Option<String>, String> {
        Ok(SECRETS
            .lock()
            .map_err(|e| e.to_string())?
            .as_ref()
            .and_then(|m| m.get(id).cloned()))
    }

    pub fn set(id: &str, passphrase: &str) -> Result<(), String> {
        SECRETS
            .lock()
            .map_err(|e| e.to_string())?
            .get_or_insert_with(HashMap::new)
            .insert(id.into(), passphrase.into());
        Ok(())
    }

    pub fn delete(id: &str) -> Result<(), String> {
        if let Some(m) = SECRETS.lock().map_err(|e| e.to_string())?.as_mut() {
            m.remove(id);
        }
        Ok(())
    }
}

pub(super) use os::{delete, get, set};
