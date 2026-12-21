//! Main window construction: loads the target site directly as the
//! webview's external URL (the proven no-frontend runtime path — the
//! Svelte shell is build-time fallback only), with navigation and
//! new-window (popup) routing via `navigation::NavRules`.

use tauri::{
    webview::{NewWindowResponse, WebviewWindow, WebviewWindowBuilder},
    AppHandle, Manager, Url, WebviewUrl,
};
use tauri_plugin_opener::OpenerExt;

use crate::generated_inject;
use crate::navigation::{NavRules, Route};
use crate::options::Options;
use crate::platform;

fn parse_color(value: &str) -> Option<tauri::window::Color> {
    let hex = value.trim().strip_prefix('#')?;
    if hex.len() != 6 {
        return None;
    }
    let r = u8::from_str_radix(&hex[0..2], 16).ok()?;
    let g = u8::from_str_radix(&hex[2..4], 16).ok()?;
    let b = u8::from_str_radix(&hex[4..6], 16).ok()?;
    Some(tauri::window::Color(r, g, b, 255))
}

fn build_init_script(options: &Options) -> String {
    let mut script = String::from(generated_inject::INJECT_SCRIPT);
    if let Some(zoom) = options.zoom {
        script.push_str(&format!(
            "window.__nativefierZoom={zoom};document.addEventListener('DOMContentLoaded',function(){{document.documentElement.style.zoom=window.__nativefierZoom;}});document.addEventListener('keydown',function(e){{if(!e.ctrlKey&&!e.metaKey)return;var z=window.__nativefierZoom||1;if(e.key==='='||e.key==='+')z=Math.min(5,z+0.1);else if(e.key==='-')z=Math.max(0.1,z-0.1);else if(e.key==='0')z=1;else return;window.__nativefierZoom=Math.round(z*100)/100;document.documentElement.style.zoom=window.__nativefierZoom;}});"
        ));
    }
    if options.disable_context_menu {
        script.push_str(
            "document.addEventListener('contextmenu',function(e){e.preventDefault();},true);",
        );
    }
    script
}

fn browser_args(options: &Options) -> Vec<String> {
    let mut args: Vec<String> = Vec::new();
    if options.disable_gpu {
        args.push("--disable-gpu".to_string());
    }
    if options.ignore_certificate || options.insecure {
        args.push("--ignore-certificate-errors".to_string());
    }
    if options.enable_es3_apis {
        args.push("--enable-es3-apis".to_string());
    }
    if let Some(proxy) = &options.proxy {
        if !proxy.is_empty() {
            args.push(format!("--proxy-server={proxy}"));
        }
    } else if let Some(proxy_rules) = &options.proxy_rules {
        if !proxy_rules.is_empty() {
            args.push(format!("--proxy-server={proxy_rules}"));
        }
    }
    if let Some(lang) = &options.lang {
        if !lang.is_empty() {
            args.push(format!("--lang={lang}"));
        }
    }
    if let Some(size) = options.disk_cache_size {
        args.push(format!("--disk-cache-size={size}"));
    }
    args
}

pub fn create_main_window<R: tauri::Runtime>(
    app: &AppHandle<R>,
    options: &Options,
) -> tauri::Result<WebviewWindow<R>> {
    let target_url: Url = options
        .target_url
        .parse()
        .unwrap_or_else(|_| "https://example.com".parse().unwrap());
    let app_name = options.app_name();
    let start_in_tray = options.tray == "start-in-tray";
    let rules = NavRules::from_options(options, &target_url);

    let nav_handle = app.clone();
    let nav_rules = rules.clone();
    let new_window_handle = app.clone();
    let new_window_rules = rules.clone();

    let mut builder = WebviewWindowBuilder::new(
        app,
        "main",
        WebviewUrl::External(target_url.clone()),
    )
    .title(&app_name)
    .inner_size(
        f64::from(options.width.unwrap_or(1280)),
        f64::from(options.height.unwrap_or(800)),
    )
    .maximized(options.maximize)
    .fullscreen(options.full_screen)
    .always_on_top(options.always_on_top)
    .decorations(!options.hide_window_frame)
    .visible(!start_in_tray)
    .initialization_script(build_init_script(options))
    .on_navigation(move |url: &Url| match nav_rules.route(url) {
        Route::InApp => true,
        Route::External => {
            let _ = nav_handle
                .opener()
                .open_url(url.as_str(), None::<String>);
            false
        }
        Route::Blocked => false,
    })
    .on_new_window(move |url: Url, _features| {
        match new_window_rules.route(&url) {
            Route::InApp => {
                // Popup sign-in flows (window.open) continue in the
                // main window so the redirect chain stays in one
                // webview, like the proven wrapper behavior.
                if let Some(window) = new_window_handle.get_webview_window("main") {
                    let _ = window.navigate(url);
                }
            }
            Route::External => {
                let _ = new_window_handle
                    .opener()
                    .open_url(url.as_str(), None::<String>);
            }
            Route::Blocked => {}
        }
        NewWindowResponse::Deny
    });

    if let (Some(min_w), Some(min_h)) = (options.min_width, options.min_height) {
        builder = builder.min_inner_size(f64::from(min_w), f64::from(min_h));
    }
    if let (Some(max_w), Some(max_h)) = (options.max_width, options.max_height) {
        builder = builder.max_inner_size(f64::from(max_w), f64::from(max_h));
    }
    if let (Some(x), Some(y)) = (options.x, options.y) {
        builder = builder.position(f64::from(x), f64::from(y));
    }
    if let Some(color) = options.background_color.as_deref().and_then(parse_color) {
        builder = builder.background_color(color);
    }

    let args = browser_args(options);
    if !args.is_empty() {
        builder = platform::apply_browser_args(builder, &args.join(" "));
    }

    let window = builder.build()?;

    if options.clear_cache {
        let _ = window.clear_all_browsing_data();
    }

    Ok(window)
}
