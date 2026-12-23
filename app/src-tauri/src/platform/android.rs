//! Android-only platform hooks (mobile webview).
//!
//! The mobile webview exposes no browser-process argument surface
//! and no title-bar styling, so both hooks are no-ops by design
//! (documented limitation, mirroring the macOS module). App-specific
//! Android operations (package launch/install intents via JNI) belong
//! in the consuming app's own android module additions, not the
//! shared template core.

use tauri::{webview::WebviewWindowBuilder, Manager};

#[allow(dead_code)]
pub fn apply_browser_args<'a, R: tauri::Runtime, M: Manager<R>>(
    builder: WebviewWindowBuilder<'a, R, M>,
    _args: &str,
) -> WebviewWindowBuilder<'a, R, M> {
    builder
}

#[allow(dead_code)]
pub fn apply_title_bar_style<'a, R: tauri::Runtime, M: Manager<R>>(
    builder: WebviewWindowBuilder<'a, R, M>,
    _style: Option<&str>,
) -> WebviewWindowBuilder<'a, R, M> {
    builder
}
