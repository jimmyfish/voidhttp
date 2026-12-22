mod auth;
mod bodyfile;
mod certs;
mod common;
mod cookies;
mod dial;
mod files;
mod fonts;
mod fsutil;
mod grpc;
mod http;
mod kafka;
mod mock;
mod mqtt;
mod net;
#[cfg(test)]
mod platform_tests;
mod pubsub;
mod script;
mod session;
mod sio;
mod store;
mod timing;
mod util;
mod ws;

#[cfg(target_os = "macos")]
mod menu;

pub fn run() {
    let builder = tauri::Builder::default();

    #[cfg(target_os = "macos")]
    let builder = builder.menu(menu::build).on_menu_event(menu::on_event);

    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            store::move_old_app_data(app.handle());
            // Saved cookie jars ("Keep after quit") live in the app data folder, per device.
            use tauri::Manager as _;
            match store::local_dir(app.handle()) {
                Ok(dir) => app
                    .state::<http::HttpState>()
                    .cookies
                    .set_dir(dir.join("cookies")),
                Err(e) => eprintln!("voidHTTP: cookie jars will not be saved: {e}"),
            }
            Ok(())
        })
        .manage(http::HttpState::default())
        .manage(auth::oauth::OAuthState::default())
        .manage(grpc::GrpcState::default())
        .manage(ws::WsState::default())
        .manage(sio::SioState::default())
        .manage(kafka::KafkaState::default())
        .manage(mqtt::MqttState::default())
        .manage(pubsub::PubsubState::default())
        .manage(mock::MockState::default())
        .invoke_handler(tauri::generate_handler![
            script::run_script,
            script::check_script,
            http::send_request,
            http::cancel_request,
            http::cookie_commands::cookies_list,
            http::cookie_commands::cookies_set,
            http::cookie_commands::cookies_delete,
            http::cookie_commands::cookies_clear,
            http::cookie_commands::cookies_persist,
            http::cookie_commands::cookies_forget,
            auth::jwt::auth_jwt_sign,
            auth::oauth::oauth2_token,
            auth::oauth::oauth2_cancel,
            auth::oauth::oauth2_reopen,
            grpc::grpc_describe,
            grpc::grpc_invoke,
            grpc::grpc_send,
            grpc::grpc_end,
            grpc::grpc_cancel,
            ws::ws_connect,
            ws::ws_send,
            ws::ws_close,
            sio::sio_connect,
            sio::sio_emit,
            sio::sio_close,
            kafka::kafka_connect,
            kafka::kafka_produce,
            kafka::kafka_seek,
            kafka::kafka_pause,
            kafka::kafka_refresh,
            kafka::kafka_close,
            mqtt::mqtt_connect,
            mqtt::mqtt_publish,
            mqtt::mqtt_subscriptions,
            mqtt::mqtt_close,
            pubsub::pubsub_inspect,
            pubsub::pubsub_list,
            pubsub::pubsub_connect,
            pubsub::pubsub_publish,
            pubsub::pubsub_pull,
            pubsub::pubsub_pause,
            pubsub::pubsub_refresh,
            pubsub::pubsub_close,
            mock::mock_start,
            mock::mock_update,
            mock::mock_stop,
            net::net_configure,
            net::probe::net_test,
            certs::certs_configure,
            certs::certs_inspect_ca,
            certs::certs_inspect_client,
            certs::certs_set_passphrase,
            certs::certs_has_passphrase,
            store::load_state,
            store::save_state,
            store::save_response,
            store::load_response,
            store::prune_responses,
            fonts::list_fonts,
            files::read_text_file,
            files::read_ref_file,
            files::write_text_file,
            files::write_response_file,
            files::path_is_dir,
            files::read_bruno_folder,
            files::write_bruno_folder,
            bodyfile::body_file_info,
            bodyfile::body_file_neighbours,
        ])
        .build(tauri::generate_context!())
        .expect("error while running voidHTTP")
        .run(|_app, _event| {
            // Tauri sets the dev Dock icon from icons/icon.icns just before this Ready event
            // reaches us, so setting ours here replaces it.
            #[cfg(all(dev, target_os = "macos"))]
            if let tauri::RunEvent::Ready = _event {
                set_dev_dock_icon();
            }
        });
}

/// Puts the yellow DEV badge icon in the Dock and ⌘Tab while running under `tauri dev`.
/// Release builds keep the bundled icon.
#[cfg(all(dev, target_os = "macos"))]
fn set_dev_dock_icon() {
    use objc2::AllocAnyThread;
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSApplication, NSImage};
    use objc2_foundation::NSData;

    const DEV_ICON: &[u8] = include_bytes!("../icons/dev/icon.png");

    // RunEvent::Ready is delivered on the main thread.
    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let data = NSData::with_bytes(DEV_ICON);
    let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) else {
        return;
    };
    let app = NSApplication::sharedApplication(mtm);
    unsafe { app.setApplicationIconImage(Some(&image)) };
}
