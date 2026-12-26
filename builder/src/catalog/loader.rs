//! Pure parsing, placeholder rendering, overlay application, and strict-TLS
//! remote fetching for `Taurifier-Catalog` profiles and feature packs.

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::time::Duration;

use serde_json::Value;

use crate::constants::{CATALOG_RAW_BASE, ELECTRON_ONLY_KEYS};

use super::model::{is_safe_relative_path, CatalogProfile, FeatureManifest};

const HTTP_TIMEOUT: Duration = Duration::from_secs(10);

fn fetch_text(url: &str) -> Option<String> {
    let agent = ureq::AgentBuilder::new().timeout(HTTP_TIMEOUT).build();
    let response = agent.get(url).call().ok()?;
    if response.status() >= 400 {
        return None;
    }
    response.into_string().ok()
}

/// Drops Electron-only keys that Tauri v2 handles natively.
pub fn sanitize_catalog_map(
    input: &BTreeMap<String, Value>,
) -> (BTreeMap<String, Value>, Vec<String>) {
    let mut kept = BTreeMap::new();
    let mut dropped = Vec::new();
    for (key, value) in input {
        if ELECTRON_ONLY_KEYS.contains(&key.as_str()) {
            dropped.push(key.clone());
        } else {
            kept.insert(key.clone(), value.clone());
        }
    }
    (kept, dropped)
}

/// Parses a YAML or JSON profile document into `CatalogProfile`.
pub fn parse_profile_document(
    content: &str,
    is_json: bool,
    fallback_id: &str,
) -> Result<CatalogProfile, String> {
    let mut profile: CatalogProfile = if is_json {
        serde_json::from_str(content)
            .map_err(|err| format!("Failed to parse profile JSON for \"{fallback_id}\": {err}"))?
    } else {
        serde_yaml_ng::from_str(content)
            .map_err(|err| format!("Failed to parse profile YAML for \"{fallback_id}\": {err}"))?
    };
    if profile.id.is_none() {
        profile.id = Some(fallback_id.to_string());
    }
    let (clean_options, _) = sanitize_catalog_map(&profile.options);
    profile.options = clean_options;
    let (clean_extra, _) = sanitize_catalog_map(&profile.extra);
    profile.extra = clean_extra;
    Ok(profile)
}

/// Parses and validates a YAML or JSON feature manifest (`feature.yml|yaml|json`).
pub fn parse_feature_manifest(
    content: &str,
    is_json: bool,
    expected_id: &str,
) -> Result<FeatureManifest, String> {
    let manifest: FeatureManifest = if is_json {
        serde_json::from_str(content)
            .map_err(|err| format!("Failed to parse feature JSON for \"{expected_id}\": {err}"))?
    } else {
        serde_yaml_ng::from_str(content)
            .map_err(|err| format!("Failed to parse feature YAML for \"{expected_id}\": {err}"))?
    };
    if manifest.id != expected_id {
        return Err(format!(
            "Feature manifest id \"{}\" does not match requested slug \"{expected_id}\"",
            manifest.id
        ));
    }
    if manifest.platforms.is_empty() {
        return Err(format!(
            "Feature \"{expected_id}\" must declare at least one platform"
        ));
    }
    for overlay in &manifest.overlays {
        if !is_safe_relative_path(&overlay.source) {
            return Err(format!(
                "Feature \"{expected_id}\" has unsafe overlay source \"{}\"",
                overlay.source
            ));
        }
        if !is_safe_relative_path(&overlay.target) {
            return Err(format!(
                "Feature \"{expected_id}\" has unsafe overlay target \"{}\"",
                overlay.target
            ));
        }
    }
    Ok(manifest)
}

/// Replaces `{{KEY}}` tokens in feature text overlays and hook commands.
pub fn render_feature_placeholders(template: &str, params: &BTreeMap<String, String>) -> String {
    let mut rendered = template.to_string();
    for (key, value) in params {
        let token = format!("{{{{{key}}}}}");
        rendered = rendered.replace(&token, value);
    }
    rendered
}

/// Validates required feature parameters before applying overlays or hooks.
pub fn validate_feature_params(
    manifest: &FeatureManifest,
    params: &BTreeMap<String, String>,
) -> Result<(), String> {
    for param in &manifest.params {
        if param.required
            && params
                .get(&param.name)
                .map(|v| v.trim().is_empty())
                .unwrap_or(true)
        {
            return Err(format!(
                "Feature \"{}\" requires parameter \"{}\"",
                manifest.id, param.name
            ));
        }
    }
    Ok(())
}

/// Loads a profile from a directory (used only by offline unit tests).
#[cfg(test)]
pub(crate) fn load_profile_from_dir(catalog_dir: &Path, id: &str) -> Result<CatalogProfile, String> {
    let candidates = [
        format!("profiles/{id}.yml"),
        format!("profiles/{id}.yaml"),
        format!("profiles/{id}.json"),
        format!("{id}.yml"),
        format!("{id}.yaml"),
        format!("{id}.json"),
    ];
    for rel in candidates {
        let path = catalog_dir.join(&rel);
        if path.is_file() {
            let content = fs::read_to_string(&path)
                .map_err(|err| format!("Failed reading {}: {err}", path.display()))?;
            return parse_profile_document(&content, rel.ends_with(".json"), id);
        }
    }
    Err(format!(
        "Catalogue profile \"{id}\" not found under {}",
        catalog_dir.display()
    ))
}

/// Loads a feature manifest from a directory (used only by offline unit tests).
#[cfg(test)]
pub(crate) fn load_feature_from_dir(catalog_dir: &Path, id: &str) -> Result<FeatureManifest, String> {
    let feature_dir = catalog_dir.join("features").join(id);
    for name in ["feature.yml", "feature.yaml", "feature.json"] {
        let path = feature_dir.join(name);
        if path.is_file() {
            let content = fs::read_to_string(&path)
                .map_err(|err| format!("Failed reading {}: {err}", path.display()))?;
            return parse_feature_manifest(&content, name.ends_with(".json"), id);
        }
    }
    Err(format!(
        "Catalogue feature \"{id}\" not found under {}",
        feature_dir.display()
    ))
}

/// Fetches a profile from `Taurifier-Catalog` over HTTPS.
pub fn fetch_profile(id: &str) -> Result<CatalogProfile, String> {
    let candidates = [
        format!("profiles/{id}.yml"),
        format!("profiles/{id}.yaml"),
        format!("profiles/{id}.json"),
    ];
    for rel in candidates {
        let url = format!("{CATALOG_RAW_BASE}/{rel}");
        if let Some(content) = fetch_text(&url) {
            return parse_profile_document(&content, rel.ends_with(".json"), id);
        }
    }
    Err(format!(
        "Catalogue profile \"{id}\" not found at {CATALOG_RAW_BASE}/profiles/{id}.yml|yaml|json"
    ))
}

/// Fetches a feature manifest from `Taurifier-Catalog` over HTTPS.
pub fn fetch_feature(id: &str) -> Result<FeatureManifest, String> {
    for name in ["feature.yml", "feature.yaml", "feature.json"] {
        let url = format!("{CATALOG_RAW_BASE}/features/{id}/{name}");
        if let Some(content) = fetch_text(&url) {
            return parse_feature_manifest(&content, name.ends_with(".json"), id);
        }
    }
    Err(format!(
        "Catalogue feature \"{id}\" not found at {CATALOG_RAW_BASE}/features/{id}/feature.yml|yaml|json"
    ))
}

/// Fetches a feature pack's overlays from the online `Taurifier-Catalog` store
/// over strict-TLS HTTPS into `stage_dir`, rendering `{{PARAM}}` placeholders
/// and applying Unix execute bits (`0755`) where declared.
pub fn fetch_and_apply_feature_overlays(
    manifest: &FeatureManifest,
    stage_dir: &Path,
    params: &BTreeMap<String, String>,
) -> Result<Vec<String>, String> {
    validate_feature_params(manifest, params)?;
    let mut written = Vec::new();

    for overlay in &manifest.overlays {
        let url = format!(
            "{CATALOG_RAW_BASE}/features/{}/{}",
            manifest.id, overlay.source
        );
        let raw = fetch_text(&url).ok_or_else(|| {
            format!(
                "Failed fetching overlay \"{}\" for feature \"{}\" from {url}",
                overlay.source, manifest.id
            )
        })?;
        let dest = stage_dir.join(&overlay.target);
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("Failed creating {}: {err}", parent.display()))?;
        }
        let rendered = render_feature_placeholders(&raw, params);
        fs::write(&dest, rendered)
            .map_err(|err| format!("Failed writing {}: {err}", dest.display()))?;
        apply_overlay_mode(&dest, overlay.mode.as_deref())?;
        written.push(overlay.target.clone());
    }

    Ok(written)
}

/// Copies a feature pack's overlays from a directory (used only by offline unit tests).
#[cfg(test)]
pub(crate) fn apply_feature_overlays_from_dir(
    catalog_dir: &Path,
    manifest: &FeatureManifest,
    stage_dir: &Path,
    params: &BTreeMap<String, String>,
) -> Result<Vec<String>, String> {
    validate_feature_params(manifest, params)?;
    let feature_dir = catalog_dir.join("features").join(&manifest.id);
    let mut written = Vec::new();

    for overlay in &manifest.overlays {
        let src = feature_dir.join(&overlay.source);
        if !src.is_file() {
            return Err(format!(
                "Feature \"{}\" missing overlay file: {}",
                manifest.id,
                src.display()
            ));
        }
        let dest = stage_dir.join(&overlay.target);
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("Failed creating {}: {err}", parent.display()))?;
        }
        let raw = fs::read_to_string(&src)
            .map_err(|err| format!("Failed reading {}: {err}", src.display()))?;
        let rendered = render_feature_placeholders(&raw, params);
        fs::write(&dest, rendered)
            .map_err(|err| format!("Failed writing {}: {err}", dest.display()))?;
        apply_overlay_mode(&dest, overlay.mode.as_deref())?;
        written.push(overlay.target.clone());
    }

    Ok(written)
}

#[cfg(unix)]
fn apply_overlay_mode(dest: &Path, mode_str: Option<&str>) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    if let Some(raw) = mode_str {
        let parsed = u32::from_str_radix(raw.trim_start_matches("0o"), 8)
            .map_err(|err| format!("Invalid octal mode \"{raw}\": {err}"))?;
        let perms = fs::Permissions::from_mode(parsed);
        fs::set_permissions(dest, perms)
            .map_err(|err| format!("Failed setting permissions on {}: {err}", dest.display()))?;
    }
    Ok(())
}

#[cfg(not(unix))]
fn apply_overlay_mode(_dest: &Path, _mode_str: Option<&str>) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn sibling_catalog_dir() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .and_then(Path::parent)
            .expect("taurifier sits under repos/")
            .join("taurifier-catalog")
    }

    #[test]
    fn rejects_electron_only_keys_in_profiles() {
        let yaml = r#"
id: sample
name: Sample
targetUrl: https://example.com
userAgent: old-ua
widevine: true
options:
  browserwindowOptions: {}
  tray: "true"
"#;
        let parsed = parse_profile_document(yaml, false, "sample").expect("parse profile");
        assert!(!parsed.extra.contains_key("userAgent"));
        assert!(!parsed.extra.contains_key("widevine"));
        assert!(!parsed.options.contains_key("browserwindowOptions"));
        assert_eq!(
            parsed.options.get("tray").and_then(Value::as_str),
            Some("true")
        );
    }

    #[test]
    fn rejects_unsafe_overlay_paths() {
        let yaml = r#"
id: bad-pack
name: Bad
category: test
summary: Unsafe overlay test
version: 1.0.0
platforms: [linux]
overlays:
  - source: ../escape.sh
    target: src-tauri/linux/postinst.sh
"#;
        let err = parse_feature_manifest(yaml, false, "bad-pack").expect_err("must reject");
        assert!(err.contains("unsafe overlay source"));
    }

    #[test]
    fn renders_feature_placeholders() {
        let mut params = BTreeMap::new();
        params.insert("APP_NAME".to_string(), "My App".to_string());
        params.insert("STEM".to_string(), "MyApp".to_string());
        let out = render_feature_placeholders(
            "APP=\"{{APP_NAME}}\"\nSTEM=\"{{STEM}}\"",
            &params,
        );
        assert_eq!(out, "APP=\"My App\"\nSTEM=\"MyApp\"");
    }

    #[test]
    fn loads_real_outlook_profile_and_applies_synthetic_feature_pack() {
        let dir = sibling_catalog_dir();
        if dir.is_dir() {
            let outlook = load_profile_from_dir(&dir, "outlook").expect("load outlook");
            assert_eq!(outlook.id.as_deref(), Some("outlook"));
            assert_eq!(
                outlook.target_url.as_deref(),
                Some("https://outlook.office.com/mail")
            );
        }

        let synthetic_root =
            std::env::temp_dir().join(format!("taurifier-catalog-synth-{}", std::process::id()));
        let overlay_dir = synthetic_root.join("features/sample-hook/overlays");
        let _ = fs::remove_dir_all(&synthetic_root);
        fs::create_dir_all(&overlay_dir).expect("create overlay dir");
        fs::write(
            synthetic_root.join("features/sample-hook/feature.yml"),
            r#"
id: sample-hook
name: Sample Hook
category: packaging
summary: Synthetic feature pack for unit tests.
version: 1.0.0
platforms: [linux]
overlays:
  - source: overlays/postinst.sh
    target: src-tauri/linux/postinst.sh
    mode: "0755"
params:
  - name: APP_NAME
    description: Display name
    required: true
"#,
        )
        .expect("write manifest");
        fs::write(
            overlay_dir.join("postinst.sh"),
            "#!/bin/sh\necho \"{{APP_NAME}}\"\n",
        )
        .expect("write overlay");

        let manifest = load_feature_from_dir(&synthetic_root, "sample-hook").expect("load feature");
        assert_eq!(manifest.id, "sample-hook");

        let stage = synthetic_root.join("stage");
        let mut params = BTreeMap::new();
        params.insert("APP_NAME".to_string(), "Demo App".to_string());
        let written = apply_feature_overlays_from_dir(&synthetic_root, &manifest, &stage, &params)
            .expect("apply overlays");
        assert_eq!(written, vec!["src-tauri/linux/postinst.sh".to_string()]);
        let postinst =
            fs::read_to_string(stage.join("src-tauri/linux/postinst.sh")).expect("read staged");
        assert!(postinst.contains("echo \"Demo App\""));
        assert!(!postinst.contains("{{APP_NAME}}"));
        let _ = fs::remove_dir_all(&synthetic_root);
    }
}
