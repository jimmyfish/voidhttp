//! The cookie jar dialog's commands. They live with `HttpState`, which owns the jars and the pooled
//! clients that hold them, so `cookies` stays a plain store that `http` uses.

use tauri::State;

use super::HttpState;
use crate::cookies::{CookieKey, CookieRow};

#[tauri::command]
pub async fn cookies_list(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
) -> Result<Vec<CookieRow>, String> {
    http.cookies.list(&jar, persist)
}

#[tauri::command]
pub async fn cookies_set(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
    domain: String,
    line: String,
    replace: Option<CookieKey>,
) -> Result<CookieRow, String> {
    http.cookies
        .set(&jar, persist, &domain, &line, replace.as_ref())
}

#[tauri::command]
pub async fn cookies_delete(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
    keys: Vec<CookieKey>,
) -> Result<(), String> {
    http.cookies.delete(&jar, persist, &keys)
}

#[tauri::command]
pub async fn cookies_clear(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
    domain: Option<String>,
) -> Result<(), String> {
    http.cookies.clear(&jar, persist, domain.as_deref())
}

#[tauri::command]
pub async fn cookies_persist(
    http: State<'_, HttpState>,
    jar: String,
    on: bool,
) -> Result<(), String> {
    http.cookies.persist(&jar, on)
}

/// Also drops that jar's pooled clients, which hold its store.
#[tauri::command]
pub async fn cookies_forget(http: State<'_, HttpState>, jar: String) -> Result<(), String> {
    http.cookies.forget(&jar)?;
    http.drop_jar_clients(&jar);
    Ok(())
}
