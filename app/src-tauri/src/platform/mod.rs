//! Per-OS platform hooks. Shared/template code never branches on the
//! OS inline; platform-specific behavior lives in the cfg-gated
//! modules below so one platform's constraints never block another.

#[cfg(target_os = "linux")]
pub mod linux;
#[cfg(target_os = "macos")]
pub mod macos;
#[cfg(target_os = "windows")]
pub mod windows;

use tauri::{webview::WebviewWindowBuilder, Manager};

/// Apply extra browser-process arguments (Windows/WebView2 only;
/// other platforms have no equivalent surface and ignore them).
pub fn apply_browser_args<'a, R: tauri::Runtime, M: Manager<R>>(
    builder: WebviewWindowBuilder<'a, R, M>,
    args: &str,
) -> WebviewWindowBuilder<'a, R, M> {
    #[cfg(target_os = "windows")]
    {
        windows::apply_browser_args(builder, args)
    }
    #[cfg(target_os = "macos")]
    {
        macos::apply_browser_args(builder, args)
    }
    #[cfg(target_os = "linux")]
    {
        linux::apply_browser_args(builder, args)
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        builder
    }
}
