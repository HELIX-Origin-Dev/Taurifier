//! Generates `taurifier-options.json`, combined `--inject` script, and
//! AdGuard cosmetic/network rule outputs matching `src/build/prepareTauriApp.ts`.

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::{Map, Value};

use crate::options::AppOptions;

use super::prepare::parse_adguard_rules;

/// Concatenates local `.js` and `.css` `--inject` files into a single init script.
/// `.js` files are appended verbatim; `.css` files are wrapped in a `<style>` injector.
pub fn build_inject_script(paths: &[PathBuf]) -> Result<String, String> {
    if paths.is_empty() {
        return Ok(String::new());
    }
    let mut parts = Vec::new();
    for path in paths {
        if !path.is_file() {
            return Err(format!(
                "Injection file not found: {} (expected local file path)",
                path.display()
            ));
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        let content = fs::read_to_string(path)
            .map_err(|err| format!("Failed reading inject file {}: {err}", path.display()))?;
        match ext.as_str() {
            "js" => parts.push(content),
            "css" => {
                let json_css = serde_json::to_string(&content)
                    .map_err(|err| format!("Failed escaping CSS inject: {err}"))?;
                parts.push(format!(
                    "(()=>{{const s=document.createElement('style');s.textContent={json_css};(document.head||document.documentElement).appendChild(s);}})();"
                ));
            }
            _ => continue,
        }
    }
    Ok(parts.join("\n;\n"))
}

/// Builds the JSON payload written to `src-tauri/taurifier-options.json`.
pub fn pick_taurifier_options_json(options: &AppOptions) -> Value {
    let n = &options.taurifier;
    let p = &options.packager;
    let mut map = Map::new();
    let mut set = |key: &str, value: Value| {
        map.insert(key.to_string(), value);
    };
    fn to_val<T: serde::Serialize>(v: &T) -> Value {
        serde_json::to_value(v).unwrap_or(Value::Null)
    }

    set("accessibilityPrompt", to_val(&n.accessibility_prompt));
    set("adguardEnabled", to_val(&n.adguard_enabled));
    set("adguardRules", to_val(&n.adguard_rules));
    set("adguardSupplement", to_val(&n.adguard_supplement));
    set("alwaysOnTop", to_val(&n.always_on_top));
    set("autostart", to_val(&n.autostart));
    set("discordRpc", to_val(&n.discord_rpc));
    set("protocol", to_val(&n.protocol));
    set("updater", to_val(&n.updater));
    set("backgroundColor", to_val(&n.background_color));
    set("blockExternalUrls", to_val(&n.block_external_urls));
    set("bookmarksMenu", to_val(&n.bookmarks_menu));
    set("browserExtensions", to_val(&n.browser_extensions));
    set("cloudflare", to_val(&n.cloudflare));
    set("bounce", to_val(&n.bounce));
    set("clearCache", to_val(&n.clear_cache));
    set("counter", to_val(&n.counter));
    set("crashReporter", to_val(&n.crash_reporter));
    set("disableContextMenu", to_val(&n.disable_context_menu));
    set("disableDevTools", to_val(&n.disable_dev_tools));
    set("disableGpu", to_val(&n.disable_gpu));
    set("diskCacheSize", to_val(&n.disk_cache_size));
    set("fileDownloadOptions", to_val(&n.file_download_options));
    set("enableEs3Apis", to_val(&n.enable_es3_apis));
    set("fastQuit", to_val(&n.fast_quit));
    set("fullScreen", to_val(&n.full_screen));
    set("globalShortcuts", to_val(&n.global_shortcuts));
    set("height", to_val(&n.height));
    set("hideWindowFrame", to_val(&n.hide_window_frame));
    set("ignoreCertificate", to_val(&n.ignore_certificate));
    set("ignoreGpuBlacklist", to_val(&n.ignore_gpu_blacklist));
    set("insecure", to_val(&n.insecure));
    set("internalUrls", to_val(&n.internal_urls));
    set("lang", to_val(&n.lang));
    set("maximize", to_val(&n.maximize));
    set("maxHeight", to_val(&n.max_height));
    set("maxWidth", to_val(&n.max_width));
    set("minHeight", to_val(&n.min_height));
    set("minWidth", to_val(&n.min_width));
    set("name", to_val(&p.name));
    set("portable", to_val(&p.portable));
    set("processEnvs", to_val(&n.process_envs));
    set("proxy", to_val(&n.proxy));
    set("proxyRules", to_val(&n.proxy_rules));
    set("showMenuBar", to_val(&n.show_menu_bar));
    set("singleInstance", to_val(&n.single_instance));
    set("strictInternalUrls", to_val(&n.strict_internal_urls));
    set("targetUrl", to_val(&p.target_url));
    set("theme", to_val(&n.theme));
    set("titleBarStyle", to_val(&n.title_bar_style));
    set("tray", to_val(&n.tray));
    set("width", to_val(&n.width));
    set("x", to_val(&n.x));
    set("y", to_val(&n.y));
    set("zoom", to_val(&n.zoom));
    Value::Object(map)
}

/// Reads local AdGuard filter files and writes derived CSS/network rules
/// into `out_dir/src-tauri/` when present.
pub fn stamp_adguard_files(
    rule_paths: &[PathBuf],
    target_url: &str,
    out_dir: &Path,
) -> Result<(String, Vec<String>), String> {
    if rule_paths.is_empty() {
        return Ok((String::new(), Vec::new()));
    }
    let mut contents = Vec::new();
    for path in rule_paths {
        let text = fs::read_to_string(path)
            .map_err(|err| format!("Failed reading AdGuard file {}: {err}", path.display()))?;
        contents.push(text);
    }
    let parsed = parse_adguard_rules(&contents, target_url);
    let tauri_dir = out_dir.join("src-tauri");
    fs::create_dir_all(&tauri_dir)
        .map_err(|err| format!("Failed creating {}: {err}", tauri_dir.display()))?;
    if !parsed.css.is_empty() {
        fs::write(tauri_dir.join("adguard-cosmetic.css"), &parsed.css)
            .map_err(|err| format!("Failed writing adguard-cosmetic.css: {err}"))?;
    }
    if !parsed.network_rules.is_empty() {
        let json = serde_json::to_string_pretty(&parsed.network_rules)
            .map_err(|err| format!("Failed serializing adguard network rules: {err}"))?;
        fs::write(tauri_dir.join("adguard-network.json"), json)
            .map_err(|err| format!("Failed writing adguard-network.json: {err}"))?;
    }
    Ok((parsed.css, parsed.network_rules))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_combined_js_and_css_inject_script() {
        let dir = std::env::temp_dir().join(format!("taurifier-inject-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("create temp dir");
        let js_file = dir.join("custom.js");
        let css_file = dir.join("custom.css");
        fs::write(&js_file, "console.log('hi');").expect("write js");
        fs::write(&css_file, "body { background: #000; }").expect("write css");

        let script = build_inject_script(&[js_file, css_file]).expect("build inject");
        assert!(script.contains("console.log('hi');"));
        assert!(script.contains("createElement('style')"));
        assert!(script.contains("background: #000;"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn writes_adguard_cosmetic_and_network_outputs() {
        let dir = std::env::temp_dir().join(format!("taurifier-adguard-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("create temp dir");
        let rules = dir.join("filters.txt");
        fs::write(&rules, "example.com##.promo\n||tracker.example^\n").expect("write rules");

        let (css, net) =
            stamp_adguard_files(&[rules], "https://example.com/", &dir).expect("stamp adguard");
        assert!(css.contains(".promo{display:none!important}"));
        assert_eq!(net, vec!["||tracker.example^"]);
        assert!(dir.join("src-tauri/adguard-cosmetic.css").is_file());
        assert!(dir.join("src-tauri/adguard-network.json").is_file());
        let _ = fs::remove_dir_all(&dir);
    }
}
