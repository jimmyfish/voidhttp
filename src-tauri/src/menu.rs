//! The macOS menu bar: Close Tab and Close Project in place of the native Close Window.

use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Runtime};

pub const CLOSE_TAB: &str = "close_tab";
pub const CLOSE_PROJECT: &str = "close_project";
pub const CHECK_UPDATES: &str = "check_updates";
pub const ABOUT: &str = "about";

/// The stock Tauri menu binds ⌘W to the native "Close Window", which quits a
/// single-window app. This menu gives ⌘W to "Close Tab" and ⇧⌘W to "Close
/// Project" (both handled by the frontend); ⌘Q still quits.
pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let pkg = app.package_info();

    let app_menu = Submenu::with_items(
        app,
        pkg.name.clone(),
        true,
        &[
            // our own About dialog (frontend): the native panel only takes plain text
            &MenuItem::with_id(
                app,
                ABOUT,
                format!("About {}", pkg.name),
                true,
                None::<&str>,
            )?,
            &MenuItem::with_id(app, CHECK_UPDATES, "Check for Updates…", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::services(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;

    let file = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &MenuItem::with_id(app, CLOSE_TAB, "Close Tab", true, Some("CmdOrCtrl+W"))?,
            &MenuItem::with_id(
                app,
                CLOSE_PROJECT,
                "Close Project",
                true,
                Some("CmdOrCtrl+Shift+W"),
            )?,
        ],
    )?;

    // Edit items are what make ⌘C/⌘V/⌘Z/⌘A work inside the webview on macOS.
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;

    let view = Submenu::with_items(
        app,
        "View",
        true,
        &[&PredefinedMenuItem::fullscreen(app, None)?],
    )?;

    let window = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
        ],
    )?;

    Menu::with_items(app, &[&app_menu, &file, &edit, &view, &window])
}

pub fn on_event<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    match event.id().as_ref() {
        CLOSE_TAB => {
            let _ = app.emit("menu:close-tab", ());
        }
        CHECK_UPDATES => {
            let _ = app.emit("menu:check-updates", ());
        }
        ABOUT => {
            let _ = app.emit("menu:about", ());
        }
        CLOSE_PROJECT => {
            let _ = app.emit("menu:close-project", ());
        }
        _ => {}
    }
}
