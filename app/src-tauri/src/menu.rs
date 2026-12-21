//! Optional in-window menu bar (reload / fullscreen / devtools /
//! quit) and its global menu-event handling.

use tauri::menu::{MenuBuilder, MenuEvent};
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::options::Options;

pub fn attach_menu<R: tauri::Runtime>(
    app: &tauri::App<R>,
    window: &WebviewWindow<R>,
    options: &Options,
) -> tauri::Result<()> {
    if !options.show_menu_bar {
        return Ok(());
    }
    let mut menu_builder = MenuBuilder::new(app)
        .text("nativefier-reload", "Reload")
        .text("nativefier-fullscreen", "Toggle Full Screen");
    if !options.disable_dev_tools {
        menu_builder = menu_builder.text("nativefier-devtools", "Toggle DevTools");
    }
    let menu = menu_builder
        .separator()
        .text("nativefier-quit", "Quit")
        .build()?;
    window.set_menu(menu)?;
    Ok(())
}

pub fn handle_menu_event<R: tauri::Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    match event.id().as_ref() {
        "nativefier-reload" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("window.location.reload()");
            }
        }
        "nativefier-fullscreen" => {
            if let Some(window) = app.get_webview_window("main") {
                let next = !window.is_fullscreen().unwrap_or(false);
                let _ = window.set_fullscreen(next);
            }
        }
        "nativefier-devtools" => {
            if let Some(window) = app.get_webview_window("main") {
                window.open_devtools();
            }
        }
        "nativefier-quit" => app.exit(0),
        _ => {}
    }
}
