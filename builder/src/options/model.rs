//! Option models mirroring `shared/src/options/model.ts` for serde parity.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TitleBarValue {
    Default,
    Hidden,
    HiddenInset,
    CustomButtonsOnHover,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum TrayValue {
    #[serde(rename = "true")]
    True,
    #[serde(rename = "false")]
    False,
    #[serde(rename = "start-in-tray")]
    StartInTray,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ThemeValue {
    Dark,
    Light,
    System,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookmarkItem {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub href: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<BookmarkItem>>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDownloadOptions {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub save_as: Option<bool>,
    #[serde(flatten)]
    pub extra: BTreeMap<String, Value>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterOptions {
    pub endpoints: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pubkey: Option<String>,
    #[serde(flatten)]
    pub extra: BTreeMap<String, Value>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum StringOrList {
    Single(String),
    List(Vec<String>),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum StringOrObject {
    Raw(String),
    Map(BTreeMap<String, String>),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum JsonOrFile<T> {
    Path(String),
    Value(T),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum InputEventType {
    MouseDown,
    MouseUp,
    MouseEnter,
    MouseLeave,
    ContextMenu,
    MouseWheel,
    MouseMove,
    KeyDown,
    KeyUp,
    Char,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalShortcutInputEvent {
    #[serde(rename = "type")]
    pub event_type: InputEventType,
    pub key_code: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalShortcut {
    pub key: String,
    pub input_events: Vec<GlobalShortcutInputEvent>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackagerOptions {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub arch: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub build_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bundle_targets: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tauri_config: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tauri_merge: Option<BTreeMap<String, Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<StringOrList>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon_user_supplied: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub framework: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub template: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scaffold: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub identifier: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub install_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub skip_bundle: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub out: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub overwrite: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub platform: Option<String>,
    pub portable: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quiet: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub signing_identity: Option<String>,
    pub target_url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tauri_options: Option<BTreeMap<String, Value>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaurifierOptions {
    pub accessibility_prompt: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub adguard: Option<Vec<String>>,
    pub adguard_enabled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub adguard_rules: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub adguard_supplement: Option<Vec<String>>,
    pub always_on_top: bool,
    pub autostart: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub discord_rpc: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub protocol: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub updater: Option<UpdaterOptions>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub background_color: Option<String>,
    pub block_external_urls: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bookmarks_menu: Option<Vec<BookmarkItem>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub browser_extensions: Option<Vec<String>>,
    pub cloudflare: bool,
    pub bounce: bool,
    pub clear_cache: bool,
    pub counter: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub crash_reporter: Option<String>,
    pub disable_context_menu: bool,
    pub disable_dev_tools: bool,
    pub disable_gpu: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disk_cache_size: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_download_options: Option<FileDownloadOptions>,
    pub enable_es3_apis: bool,
    pub fast_quit: bool,
    pub full_screen: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub global_shortcuts: Option<Vec<GlobalShortcut>>,
    pub hide_window_frame: bool,
    pub ignore_certificate: bool,
    pub ignore_gpu_blacklist: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub inject: Option<Vec<String>>,
    pub insecure: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub internal_urls: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lang: Option<String>,
    pub maximize: bool,
    pub taurifier_version: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub process_envs: Option<StringOrObject>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub proxy: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub proxy_rules: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quiet: Option<bool>,
    pub show_menu_bar: bool,
    pub single_instance: bool,
    pub strict_internal_urls: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme: Option<ThemeValue>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title_bar_style: Option<TitleBarValue>,
    pub tray: TrayValue,
    pub verbose: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min_width: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min_height: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_width: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_height: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub x: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub y: Option<i32>,
    pub zoom: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppOptions {
    pub packager: PackagerOptions,
    pub taurifier: TaurifierOptions,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawOptions {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub adguard: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub adguard_enabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub catalogue: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub catalog: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub options_file: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub always_on_top: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub autostart: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub discord_rpc: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub protocol: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub updater: Option<JsonOrFile<UpdaterOptions>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub arch: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub background_color: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub block_external_urls: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bookmarks_menu: Option<JsonOrFile<Vec<BookmarkItem>>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub browser_extensions: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cloudflare: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bounce: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub build_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bundle_targets: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub clear_cache: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub counter: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub crash_reporter: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disable_context_menu: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disable_dev_tools: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disable_gpu: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disk_cache_size: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_download_options: Option<JsonOrFile<FileDownloadOptions>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub enable_es3_apis: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fast_quit: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub full_screen: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub global_shortcuts: Option<JsonOrFile<Vec<GlobalShortcut>>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hide_window_frame: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub framework: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub template: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scaffold: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub identifier: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ignore_certificate: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ignore_gpu_blacklist: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub inject: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub insecure: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub install_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub internal_urls: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lang: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_height: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub maximize: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_width: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min_height: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min_width: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub skip_bundle: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub out: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub overwrite: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub platform: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub portable: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub process_envs: Option<StringOrObject>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub proxy: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub proxy_rules: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quiet: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub show_menu_bar: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub signing_identity: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub single_instance: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub strict_internal_urls: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub target_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub config: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tauri_config: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tauri_merge: Option<BTreeMap<String, Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tauri_options: Option<BTreeMap<String, Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme: Option<ThemeValue>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title_bar_style: Option<TitleBarValue>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tray: Option<TrayValue>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub verbose: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub x: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub y: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub zoom: Option<f64>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn raw_options_round_trip_camel_case() {
        let json = r#"{
            "targetUrl": "https://example.com",
            "name": "Example",
            "tray": "start-in-tray",
            "theme": "system",
            "titleBarStyle": "hiddenInset",
            "fileDownloadOptions": { "saveAs": true, "customKey": 42 },
            "updater": { "endpoints": ["https://updates.example.com/latest.json"] }
        }"#;
        let parsed: RawOptions = serde_json::from_str(json).expect("parse RawOptions");
        assert_eq!(parsed.target_url.as_deref(), Some("https://example.com"));
        assert_eq!(parsed.tray, Some(TrayValue::StartInTray));
        assert_eq!(parsed.theme, Some(ThemeValue::System));
        assert_eq!(parsed.title_bar_style, Some(TitleBarValue::HiddenInset));

        let serialized = serde_json::to_string(&parsed).expect("serialize RawOptions");
        let reparsed: RawOptions = serde_json::from_str(&serialized).expect("reparse RawOptions");
        assert_eq!(parsed, reparsed);
    }

    #[test]
    fn app_options_round_trip() {
        let json = r#"{
            "packager": {
                "portable": false,
                "targetUrl": "https://example.com/",
                "icon": ["a.png", "b.ico"]
            },
            "taurifier": {
                "accessibilityPrompt": false,
                "adguardEnabled": false,
                "alwaysOnTop": false,
                "autostart": false,
                "blockExternalUrls": false,
                "cloudflare": false,
                "bounce": false,
                "clearCache": false,
                "counter": false,
                "disableContextMenu": false,
                "disableDevTools": false,
                "disableGpu": false,
                "enableEs3Apis": false,
                "fastQuit": false,
                "fullScreen": false,
                "hideWindowFrame": false,
                "ignoreCertificate": false,
                "ignoreGpuBlacklist": false,
                "insecure": false,
                "maximize": false,
                "taurifierVersion": "54.0.0-alpha.1",
                "showMenuBar": false,
                "singleInstance": false,
                "strictInternalUrls": false,
                "tray": "false",
                "verbose": false,
                "zoom": 1.0
            }
        }"#;
        let parsed: AppOptions = serde_json::from_str(json).expect("parse AppOptions");
        assert_eq!(
            parsed.packager.icon,
            Some(StringOrList::List(vec![
                "a.png".to_string(),
                "b.ico".to_string()
            ]))
        );
        assert_eq!(parsed.taurifier.tray, TrayValue::False);
        assert_eq!(parsed.taurifier.zoom, 1.0);
    }
}
