//! Resolves `RawOptions` into validated `AppOptions` (applying online
//! `--catalogue` profile defaults, `--options` JSON file, URL normalization,
//! filename sanitization, and host platform/arch inference).

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

use serde_json::Value;

use crate::catalog::{fetch_profile, sanitize_catalog_map};
use crate::constants::BUILDER_VERSION;
use crate::infer::{infer_arch, infer_platform};

use super::model::{
    AppOptions, BookmarkItem, FileDownloadOptions, GlobalShortcut, JsonOrFile, PackagerOptions,
    RawOptions, TaurifierOptions, TrayValue, UpdaterOptions,
};
use super::normalize_url::normalize_url;
use super::sanitize_filename::sanitize_filename;

fn resolve_json_or_file<T>(input: Option<JsonOrFile<T>>, label: &str) -> Result<Option<T>, String>
where
    T: serde::de::DeserializeOwned,
{
    match input {
        None => Ok(None),
        Some(JsonOrFile::Value(value)) => Ok(Some(value)),
        Some(JsonOrFile::Path(raw)) => {
            let trimmed = raw.trim();
            let text = if trimmed.starts_with('{') || trimmed.starts_with('[') {
                trimmed.to_string()
            } else {
                fs::read_to_string(trimmed)
                    .map_err(|err| format!("Failed reading {label} file \"{trimmed}\": {err}"))?
            };
            let parsed = serde_json::from_str::<T>(&text)
                .map_err(|err| format!("Failed parsing {label} JSON: {err}"))?;
            Ok(Some(parsed))
        }
    }
}

/// Applies a JSON map onto `RawOptions` (keeping already-set CLI fields intact).
pub fn merge_raw_defaults(cli: &RawOptions, defaults: &BTreeMap<String, Value>) -> Result<RawOptions, String> {
    let (clean, _) = sanitize_catalog_map(defaults);
    let mut base_val = Value::Object(
        clean
            .into_iter()
            .collect::<serde_json::Map<String, Value>>(),
    );
    let cli_val = serde_json::to_value(cli)
        .map_err(|err| format!("Failed serializing CLI options: {err}"))?;
    if let (Value::Object(dst), Value::Object(src)) = (&mut base_val, cli_val) {
        for (k, v) in src {
            if !v.is_null() {
                dst.insert(k, v);
            }
        }
    }
    serde_json::from_value(base_val)
        .map_err(|err| format!("Failed merging options defaults: {err}"))
}

/// Resolves `RawOptions` into a complete `AppOptions` plus non-fatal warnings.
pub fn resolve_app_options(raw_input: RawOptions) -> Result<(AppOptions, Vec<String>), String> {
    let mut warnings = Vec::new();
    let mut merged = raw_input;

    if let Some(options_path) = merged.options_file.clone() {
        let text = fs::read_to_string(&options_path)
            .map_err(|err| format!("Failed reading --options \"{options_path}\": {err}"))?;
        let parsed: Value = serde_json::from_str(&text)
            .map_err(|err| format!("Failed parsing --options \"{options_path}\": {err}"))?;
        let map_val = parsed
            .get("options")
            .and_then(Value::as_object)
            .or_else(|| parsed.as_object())
            .ok_or_else(|| format!("--options \"{options_path}\" must be a JSON object"))?;
        let defaults: BTreeMap<String, Value> = map_val
            .iter()
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect();
        merged = merge_raw_defaults(&merged, &defaults)?;
    }

    if let Some(catalog_id) = merged.catalogue.clone().or_else(|| merged.catalog.clone()) {
        let profile = fetch_profile(&catalog_id)?;
        let mut defaults = profile.extra.clone();
        defaults.extend(profile.options.clone());
        if let Some(name) = profile.name {
            defaults
                .entry("name".to_string())
                .or_insert(Value::String(name));
        }
        if let Some(url) = profile.target_url.or(profile.url) {
            defaults
                .entry("targetUrl".to_string())
                .or_insert(Value::String(url));
        }
        merged = merge_raw_defaults(&merged, &defaults)?;
    }

    let raw_url = merged
        .target_url
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| "Missing target URL (pass --url <url> or --catalogue <id>).".to_string())?;
    let (normalized_url, url_warn) = normalize_url(raw_url)?;
    if let Some(w) = url_warn {
        warnings.push(w);
    }

    let platform = match merged.platform.as_deref() {
        Some(p) if !p.trim().is_empty() => p.to_string(),
        _ => infer_platform()?.to_string(),
    };
    let arch = match merged.arch.as_deref() {
        Some(a) if !a.trim().is_empty() => a.to_string(),
        _ => infer_arch()?.to_string(),
    };

    let raw_name = merged.name.as_deref().unwrap_or("");
    let (sanitized_name, name_warn) = sanitize_filename(Some(&platform), raw_name);
    if let Some(w) = name_warn {
        warnings.push(w);
    }

    let tauri_merge = match merged.config.as_deref() {
        Some(cfg_path) => {
            let text = fs::read_to_string(Path::new(cfg_path))
                .map_err(|err| format!("Failed reading --config \"{cfg_path}\": {err}"))?;
            let map: BTreeMap<String, Value> = serde_json::from_str(&text)
                .map_err(|err| format!("Failed parsing --config \"{cfg_path}\": {err}"))?;
            Some(map)
        }
        None => merged.tauri_merge,
    };

    let protocol = merged.protocol.map(|raw| {
        raw.split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .collect()
    });

    let bookmarks_menu: Option<Vec<BookmarkItem>> =
        resolve_json_or_file(merged.bookmarks_menu, "--bookmarks")?;
    let file_download_options: Option<FileDownloadOptions> =
        resolve_json_or_file(merged.file_download_options, "--downloads")?;
    let global_shortcuts: Option<Vec<GlobalShortcut>> =
        resolve_json_or_file(merged.global_shortcuts, "--shortcuts")?;
    let updater: Option<UpdaterOptions> = resolve_json_or_file(merged.updater, "--updater")?;

    let app = AppOptions {
        packager: PackagerOptions {
            app_version: merged.app_version,
            arch: Some(arch),
            build_version: merged.build_version,
            bundle_targets: merged.bundle_targets,
            tauri_config: merged.tauri_config,
            tauri_merge,
            icon: merged
                .icon
                .map(super::model::StringOrList::Single),
            icon_user_supplied: None,
            framework: merged.framework,
            template: merged.template,
            scaffold: merged.scaffold,
            identifier: merged.identifier,
            install_mode: merged.install_mode,
            name: Some(sanitized_name),
            skip_bundle: merged.skip_bundle,
            out: merged.out,
            overwrite: merged.overwrite,
            platform: Some(platform),
            portable: merged.portable.unwrap_or(false),
            quiet: merged.quiet,
            signing_identity: merged.signing_identity,
            target_url: normalized_url,
            tauri_options: merged.tauri_options,
        },
        taurifier: TaurifierOptions {
            accessibility_prompt: false,
            adguard: merged.adguard,
            adguard_enabled: merged.adguard_enabled.unwrap_or(false),
            adguard_rules: None,
            adguard_supplement: None,
            always_on_top: merged.always_on_top.unwrap_or(false),
            autostart: merged.autostart.unwrap_or(false),
            discord_rpc: merged.discord_rpc,
            protocol,
            updater,
            background_color: merged.background_color,
            block_external_urls: merged.block_external_urls.unwrap_or(false),
            bookmarks_menu,
            browser_extensions: merged.browser_extensions,
            cloudflare: merged.cloudflare.unwrap_or(false),
            bounce: merged.bounce.unwrap_or(false),
            clear_cache: merged.clear_cache.unwrap_or(false),
            counter: merged.counter.unwrap_or(false),
            crash_reporter: merged.crash_reporter,
            disable_context_menu: merged.disable_context_menu.unwrap_or(false),
            disable_dev_tools: merged.disable_dev_tools.unwrap_or(false),
            disable_gpu: merged.disable_gpu.unwrap_or(false),
            disk_cache_size: merged.disk_cache_size,
            file_download_options,
            enable_es3_apis: merged.enable_es3_apis.unwrap_or(false),
            fast_quit: merged.fast_quit.unwrap_or(false),
            full_screen: merged.full_screen.unwrap_or(false),
            global_shortcuts,
            hide_window_frame: merged.hide_window_frame.unwrap_or(false),
            ignore_certificate: merged.ignore_certificate.unwrap_or(false),
            ignore_gpu_blacklist: merged.ignore_gpu_blacklist.unwrap_or(false),
            inject: merged.inject,
            insecure: merged.insecure.unwrap_or(false),
            internal_urls: merged.internal_urls,
            lang: merged.lang,
            maximize: merged.maximize.unwrap_or(false),
            taurifier_version: BUILDER_VERSION.to_string(),
            process_envs: merged.process_envs,
            proxy: merged.proxy,
            proxy_rules: merged.proxy_rules,
            quiet: merged.quiet,
            show_menu_bar: merged.show_menu_bar.unwrap_or(false),
            single_instance: merged.single_instance.unwrap_or(false),
            strict_internal_urls: merged.strict_internal_urls.unwrap_or(false),
            theme: merged.theme,
            title_bar_style: merged.title_bar_style,
            tray: merged.tray.unwrap_or(TrayValue::False),
            verbose: merged.verbose.unwrap_or(false),
            width: merged.width,
            height: merged.height,
            min_width: merged.min_width,
            min_height: merged.min_height,
            max_width: merged.max_width,
            max_height: merged.max_height,
            x: merged.x,
            y: merged.y,
            zoom: merged.zoom.unwrap_or(1.0),
        },
    };

    Ok((app, warnings))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn cli_values_override_merged_defaults() {
        let mut defaults = BTreeMap::new();
        defaults.insert("name".to_string(), json!("Default App"));
        defaults.insert("targetUrl".to_string(), json!("https://default.example"));
        defaults.insert("userAgent".to_string(), json!("dropped-ua"));
        defaults.insert("tray".to_string(), json!("true"));

        let cli = RawOptions {
            name: Some("Override".to_string()),
            ..RawOptions::default()
        };
        let merged = merge_raw_defaults(&cli, &defaults).expect("merge");
        assert_eq!(merged.name.as_deref(), Some("Override"));
        assert_eq!(merged.target_url.as_deref(), Some("https://default.example"));
        assert_eq!(merged.tray, Some(TrayValue::True));
    }

    #[test]
    fn resolves_full_app_options_with_defaults_and_warnings() {
        let raw = RawOptions {
            target_url: Some("example.com".to_string()),
            name: Some("My App".to_string()),
            platform: Some("linux".to_string()),
            arch: Some("x64".to_string()),
            protocol: Some("myapp, my-other".to_string()),
            ..RawOptions::default()
        };
        let (app, warnings) = resolve_app_options(raw).expect("resolve");
        assert_eq!(app.packager.target_url, "https://example.com/");
        assert_eq!(app.packager.name.as_deref(), Some("My App"));
        assert_eq!(
            app.taurifier.protocol,
            Some(vec!["myapp".to_string(), "my-other".to_string()])
        );
        assert_eq!(app.taurifier.zoom, 1.0);
        assert_eq!(warnings.len(), 1);
    }
}
