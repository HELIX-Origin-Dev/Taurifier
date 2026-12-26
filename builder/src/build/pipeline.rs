//! Unified project preparation pipeline: stages template, stamps
//! `tauri.conf.json`, `taurifier-options.json`, `--inject`, `--adguard`,
//! optional icon master resolution, and online `--feature` overlays.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::catalog::{fetch_and_apply_feature_overlays, fetch_feature};
use crate::constants::{TAURIFIER_CRATES_REPO, TAURIFIER_CRATES_REV_OR_TAG};
use crate::icon::{resolve_and_write_icon_master, MaterializedIcon};
use crate::options::{AppOptions, StringOrList};

use super::prepare::{
    apply_bundle_targets, copy_dir_recursive, deep_merge_json, derive_identifier,
    stamp_generic_installer_defaults, stamp_installer_languages, stamp_taurifier_crates_deps,
};
use super::stamp::{build_inject_script, pick_taurifier_options_json, stamp_adguard_files};

pub struct PrepareRequest<'a> {
    pub template_path: &'a Path,
    pub out_dir: &'a Path,
    pub options: &'a AppOptions,
    pub features: &'a [String],
    pub feature_params: &'a BTreeMap<String, String>,
    pub crates: &'a [String],
    pub resolve_icon: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PrepareReport {
    pub applied_features: Vec<String>,
    pub materialized_icon: Option<MaterializedIcon>,
}

fn first_explicit_icon(options: &AppOptions) -> Option<&str> {
    match options.packager.icon.as_ref() {
        Some(StringOrList::Single(s)) => Some(s.as_str()),
        Some(StringOrList::List(list)) => list.first().map(String::as_str),
        None => None,
    }
}

/// Copies the template and stamps all Taurifier `54.x` configuration files.
pub fn prepare_project(req: &PrepareRequest<'_>) -> Result<PrepareReport, String> {
    if !req.template_path.is_dir() {
        return Err(format!(
            "Template not found: {}",
            req.template_path.display()
        ));
    }

    copy_dir_recursive(req.template_path, req.out_dir)?;

    let conf_path = req.out_dir.join("src-tauri/tauri.conf.json");
    let raw_conf = fs::read_to_string(&conf_path)
        .map_err(|err| format!("Failed reading {}: {err}", conf_path.display()))?;
    let mut tauri_conf: Value = serde_json::from_str(&raw_conf)
        .map_err(|err| format!("Failed parsing {}: {err}", conf_path.display()))?;

    if let Some(obj) = tauri_conf.as_object_mut() {
        if let Some(name) = req.options.packager.name.as_deref() {
            obj.insert("productName".to_string(), Value::String(name.to_string()));
        }
        let id = derive_identifier(
            req.options.packager.identifier.as_deref(),
            req.options.packager.name.as_deref(),
            &req.options.packager.target_url,
        );
        obj.insert("identifier".to_string(), Value::String(id));
    }

    stamp_generic_installer_defaults(&mut tauri_conf);

    if let Some(merge_map) = req.options.packager.tauri_merge.as_ref() {
        let merge_val = Value::Object(
            merge_map
                .iter()
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect(),
        );
        deep_merge_json(&mut tauri_conf, &merge_val);
    }

    if let Some(targets) = req.options.packager.bundle_targets.as_deref() {
        apply_bundle_targets(&mut tauri_conf, targets);
    }

    if let Some(lang_csv) = req.options.taurifier.lang.as_deref() {
        stamp_installer_languages(&mut tauri_conf, lang_csv);
    }

    let formatted_conf = serde_json::to_string_pretty(&tauri_conf)
        .map_err(|err| format!("Failed serializing tauri.conf.json: {err}"))?;
    fs::write(&conf_path, formatted_conf)
        .map_err(|err| format!("Failed writing {}: {err}", conf_path.display()))?;

    // Stamp runtime options consumed by the Tauri template shell.
    let opts_json = pick_taurifier_options_json(req.options);
    let formatted_opts = serde_json::to_string_pretty(&opts_json)
        .map_err(|err| format!("Failed serializing taurifier-options.json: {err}"))?;
    fs::write(
        req.out_dir.join("src-tauri/taurifier-options.json"),
        formatted_opts,
    )
    .map_err(|err| format!("Failed writing src-tauri/taurifier-options.json: {err}"))?;

    if let Some(injects) = req.options.taurifier.inject.as_deref() {
        let paths: Vec<PathBuf> = injects.iter().map(PathBuf::from).collect();
        let script = build_inject_script(&paths)?;
        fs::write(req.out_dir.join("src-tauri/inject.js"), script)
            .map_err(|err| format!("Failed writing src-tauri/inject.js: {err}"))?;
    }

    if let Some(adguard) = req.options.taurifier.adguard.as_deref() {
        let paths: Vec<PathBuf> = adguard.iter().map(PathBuf::from).collect();
        stamp_adguard_files(&paths, &req.options.packager.target_url, req.out_dir)?;
    }

    let materialized_icon = if req.resolve_icon {
        Some(resolve_and_write_icon_master(
            first_explicit_icon(req.options),
            &req.options.packager.target_url,
            req.out_dir,
        )?)
    } else {
        None
    };

    if !req.crates.is_empty() {
        let cargo_path = req.out_dir.join("src-tauri/Cargo.toml");
        let raw_cargo = fs::read_to_string(&cargo_path)
            .map_err(|err| format!("Failed reading {}: {err}", cargo_path.display()))?;
        let updated = stamp_taurifier_crates_deps(
            &raw_cargo,
            req.crates,
            TAURIFIER_CRATES_REPO,
            TAURIFIER_CRATES_REV_OR_TAG,
        )?;
        fs::write(&cargo_path, updated)
            .map_err(|err| format!("Failed writing {}: {err}", cargo_path.display()))?;
    }

    let mut applied_features = Vec::new();
    for feature_id in req.features {
        let manifest = fetch_feature(feature_id)?;
        fetch_and_apply_feature_overlays(&manifest, req.out_dir, req.feature_params)?;
        applied_features.push(feature_id.clone());
    }

    Ok(PrepareReport {
        applied_features,
        materialized_icon,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::options::{resolve_app_options, RawOptions};

    #[test]
    fn prepares_template_with_tauri_conf_and_taurifier_options() {
        let repo_root = Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("crate lives under repo root");
        let tpl = repo_root.join("template/app");
        if !tpl.is_dir() {
            return;
        }
        let out =
            std::env::temp_dir().join(format!("taurifier-pipeline-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&out);

        let raw = RawOptions {
            target_url: Some("https://example.com".to_string()),
            name: Some("Pipeline Demo".to_string()),
            platform: Some("linux".to_string()),
            arch: Some("x64".to_string()),
            bundle_targets: Some("deb".to_string()),
            ..RawOptions::default()
        };
        let (app, _) = resolve_app_options(raw).expect("resolve");
        let params = BTreeMap::new();
        let report = prepare_project(&PrepareRequest {
            template_path: &tpl,
            out_dir: &out,
            options: &app,
            features: &[],
            feature_params: &params,
            crates: &[],
            resolve_icon: false,
        })
        .expect("prepare");

        assert!(report.applied_features.is_empty());
        assert!(report.materialized_icon.is_none());
        assert!(out.join("src-tauri/tauri.conf.json").is_file());
        let runtime_opts =
            fs::read_to_string(out.join("src-tauri/taurifier-options.json")).expect("read opts");
        assert!(runtime_opts.contains("\"targetUrl\": \"https://example.com/\""));
        assert!(runtime_opts.contains("\"name\": \"Pipeline Demo\""));
        let _ = fs::remove_dir_all(&out);
    }
}
