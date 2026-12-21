//! Nativefier Tauri template runtime.
//!
//! The builder generates `nativefier-options.json` (all ported CLI
//! options for this app) and `generated_inject.rs` (concatenated
//! --inject scripts) next to this file, then builds this template
//! with Tauri. The window loads the target site directly in the
//! system webview (WebView2 on Windows, WKWebView on macOS,
//! WebKitGTK on Linux); remote content gets no Tauri IPC
//! capabilities (see capabilities/default.json).
//!
//! Module layout (org template standard): shared logic lives in
//! `options` / `navigation` / `window` / `tray` / `menu`; anything
//! OS-specific lives in the cfg-gated `platform` modules.

mod generated_inject;
mod menu;
mod navigation;
mod options;
mod platform;
mod tray;
mod window;

use tauri::Manager;

#[allow(dead_code)]
pub fn run() {
    let options = options::load();

    let mut builder = tauri::Builder::default();

    if options.single_instance {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .plugin(tauri_plugin_opener::init())
        .on_menu_event(menu::handle_menu_event)
        .setup(move |app| {
            let window = window::create_main_window(app.handle(), &options)?;
            menu::attach_menu(app, &window, &options)?;
            if options.tray != "false" && !options.tray.is_empty() {
                tray::create_tray(app, &options.app_name())?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
