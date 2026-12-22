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
    let cookies = http.cookies.clone();
    tokio::task::spawn_blocking(move || cookies.list(&jar, persist))
        .await
        .map_err(|e| e.to_string())?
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
    let cookies = http.cookies.clone();
    tokio::task::spawn_blocking(move || {
        cookies.set(&jar, persist, &domain, &line, replace.as_ref())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn cookies_delete(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
    keys: Vec<CookieKey>,
) -> Result<(), String> {
    let cookies = http.cookies.clone();
    tokio::task::spawn_blocking(move || cookies.delete(&jar, persist, &keys))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn cookies_clear(
    http: State<'_, HttpState>,
    jar: String,
    persist: bool,
    domain: Option<String>,
) -> Result<(), String> {
    let cookies = http.cookies.clone();
    tokio::task::spawn_blocking(move || cookies.clear(&jar, persist, domain.as_deref()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn cookies_persist(
    http: State<'_, HttpState>,
    jar: String,
    on: bool,
) -> Result<(), String> {
    let cookies = http.cookies.clone();
    tokio::task::spawn_blocking(move || cookies.persist(&jar, on))
        .await
        .map_err(|e| e.to_string())?
}

/// Also drops that jar's pooled clients, which hold its store.
#[tauri::command]
pub async fn cookies_forget(http: State<'_, HttpState>, jar: String) -> Result<(), String> {
    let cookies = http.cookies.clone();
    let jar_for_io = jar.clone();
    tokio::task::spawn_blocking(move || cookies.forget(&jar_for_io))
        .await
        .map_err(|e| e.to_string())??;
    http.drop_jar_clients(&jar);
    Ok(())
}
