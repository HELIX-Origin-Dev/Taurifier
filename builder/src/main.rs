//! Thin CLI entry point for the native Taurifier 54.x Rust builder.
#![deny(warnings)]

use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::path::PathBuf;
use std::process;

use serde_json::Value;
use taurifier_builder::build::{
    apply_bundle_targets, build_inject_script, copy_dir_recursive, deep_merge_json,
    derive_identifier, is_tauri_project_dir, run_tauri_build, stamp_adguard_files,
    stamp_generic_installer_defaults, BuildInvocationOptions,
};
use taurifier_builder::catalog::{
    fetch_and_apply_feature_overlays, fetch_feature, fetch_profile,
};
use taurifier_builder::constants::BUILDER_VERSION;
use taurifier_builder::infer::{infer_arch, infer_platform};
use taurifier_builder::options::normalize_url::normalize_url;
use taurifier_builder::options::sanitize_filename::sanitize_filename;
use taurifier_builder::options::{parse_raw_options, resolve_app_options};

fn print_usage() {
    println!(
        "taurifier {} (native Rust builder)\n\
Usage:\n\
  taurifier --version\n\
  taurifier --info\n\
  taurifier --normalize <url>\n\
  taurifier --sanitize <name> [platform]\n\
  taurifier --scaffold <out> [--template <path-or-url>] [--name <name>] [--url <url>] [--catalogue <id>] [--feature <id>]... [--inject <file>]... [--adguard <file>]... [--param KEY=VALUE]... [--config <file>] [--targets <csv>]\n\
  taurifier --resolve <options...>\n\
  taurifier --build <dir> [--targets <csv>] [--debug] [--dry-run]",
        BUILDER_VERSION
    );
}

fn parse_flag_value(args: &[String], idx: &mut usize, flag: &str) -> Result<String, String> {
    *idx += 1;
    args.get(*idx)
        .cloned()
        .ok_or_else(|| format!("Missing value after {flag}."))
}

fn run_scaffold(args: &[String]) -> Result<(), String> {
    let mut out_dir: Option<PathBuf> = None;
    let mut template_path = PathBuf::from("template/app");
    let mut name: Option<String> = None;
    let mut target_url: Option<String> = None;
    let mut catalogue_id: Option<String> = None;
    let mut features: Vec<String> = Vec::new();
    let mut inject_files: Vec<PathBuf> = Vec::new();
    let mut adguard_files: Vec<PathBuf> = Vec::new();
    let mut params: BTreeMap<String, String> = BTreeMap::new();
    let mut config_path: Option<PathBuf> = None;
    let mut bundle_targets: Option<String> = None;

    let mut idx = 0;
    while idx < args.len() {
        let flag = args[idx].as_str();
        match flag {
            "--scaffold" => out_dir = Some(PathBuf::from(parse_flag_value(args, &mut idx, flag)?)),
            "--template" => template_path = PathBuf::from(parse_flag_value(args, &mut idx, flag)?),
            "--name" => name = Some(parse_flag_value(args, &mut idx, flag)?),
            "--url" => target_url = Some(parse_flag_value(args, &mut idx, flag)?),
            "--catalogue" | "--catalog" => catalogue_id = Some(parse_flag_value(args, &mut idx, flag)?),
            "--feature" => features.push(parse_flag_value(args, &mut idx, flag)?),
            "--inject" => inject_files.push(PathBuf::from(parse_flag_value(args, &mut idx, flag)?)),
            "--adguard" => adguard_files.push(PathBuf::from(parse_flag_value(args, &mut idx, flag)?)),
            "--config" => config_path = Some(PathBuf::from(parse_flag_value(args, &mut idx, flag)?)),
            "--targets" => bundle_targets = Some(parse_flag_value(args, &mut idx, flag)?),
            "--param" => {
                let raw = parse_flag_value(args, &mut idx, flag)?;
                let (k, v) = raw
                    .split_once('=')
                    .ok_or_else(|| format!("--param expects KEY=VALUE, got \"{raw}\""))?;
                params.insert(k.to_string(), v.to_string());
            }
            other => return Err(format!("Unknown scaffold flag \"{other}\".")),
        }
        idx += 1;
    }

    let out = out_dir.ok_or_else(|| "Missing <out> after --scaffold.".to_string())?;
    if !template_path.is_dir() {
        return Err(format!("Template not found: {}", template_path.display()));
    }

    // Online catalogue store lookup by profile name.
    if let Some(id) = catalogue_id.as_deref() {
        let profile = fetch_profile(id)?;
        if name.is_none() {
            name = profile.name;
        }
        if target_url.is_none() {
            target_url = profile.target_url.or(profile.url);
        }
    }

    copy_dir_recursive(&template_path, &out)?;

    let conf_path = out.join("src-tauri/tauri.conf.json");
    let raw_conf = fs::read_to_string(&conf_path)
        .map_err(|err| format!("Failed reading {}: {err}", conf_path.display()))?;
    let mut tauri_conf: Value = serde_json::from_str(&raw_conf)
        .map_err(|err| format!("Failed parsing {}: {err}", conf_path.display()))?;

    if let Some(app_name) = name.as_deref() {
        if let Some(obj) = tauri_conf.as_object_mut() {
            obj.insert("productName".to_string(), Value::String(app_name.to_string()));
        }
    }
    if let Some(raw_url) = target_url.as_deref() {
        let (normalized, warn) = normalize_url(raw_url)?;
        if let Some(msg) = warn {
            eprintln!("WARN: {msg}");
        }
        let id = derive_identifier(None, name.as_deref(), &normalized);
        if let Some(obj) = tauri_conf.as_object_mut() {
            obj.insert("identifier".to_string(), Value::String(id));
        }
    }

    stamp_generic_installer_defaults(&mut tauri_conf);

    if let Some(cfg_file) = config_path.as_deref() {
        let cfg_text = fs::read_to_string(cfg_file)
            .map_err(|err| format!("Failed reading --config {}: {err}", cfg_file.display()))?;
        let merge_val: Value = serde_json::from_str(&cfg_text)
            .map_err(|err| format!("Failed parsing --config {}: {err}", cfg_file.display()))?;
        deep_merge_json(&mut tauri_conf, &merge_val);
    }

    if let Some(targets) = bundle_targets.as_deref() {
        apply_bundle_targets(&mut tauri_conf, targets);
    }

    let formatted = serde_json::to_string_pretty(&tauri_conf)
        .map_err(|err| format!("Failed serializing tauri.conf.json: {err}"))?;
    fs::write(&conf_path, formatted)
        .map_err(|err| format!("Failed writing {}: {err}", conf_path.display()))?;

    // Bundle local --inject scripts/styles and --adguard filter files when supplied.
    if !inject_files.is_empty() {
        let script = build_inject_script(&inject_files)?;
        fs::write(out.join("src-tauri/inject.js"), script)
            .map_err(|err| format!("Failed writing src-tauri/inject.js: {err}"))?;
    }
    if !adguard_files.is_empty() {
        let url_for_rules = target_url.as_deref().unwrap_or("");
        stamp_adguard_files(&adguard_files, url_for_rules, &out)?;
    }

    // Online catalogue store lookup for opt-in feature packs by name.
    for feature_id in &features {
        let manifest = fetch_feature(feature_id)?;
        let written = fetch_and_apply_feature_overlays(&manifest, &out, &params)?;
        println!("Applied feature \"{feature_id}\": {}", written.join(", "));
    }

    println!("Scaffolded Taurifier project at {}", out.display());
    Ok(())
}

fn run_build(args: &[String]) -> Result<(), String> {
    let mut project_dir: Option<PathBuf> = None;
    let mut targets: Option<String> = None;
    let mut debug = false;
    let mut dry_run = false;

    let mut idx = 0;
    while idx < args.len() {
        let flag = args[idx].as_str();
        match flag {
            "--build" => project_dir = Some(PathBuf::from(parse_flag_value(args, &mut idx, flag)?)),
            "--targets" => targets = Some(parse_flag_value(args, &mut idx, flag)?),
            "--debug" => debug = true,
            "--dry-run" => dry_run = true,
            other => return Err(format!("Unknown build flag \"{other}\".")),
        }
        idx += 1;
    }

    let dir = project_dir.ok_or_else(|| "Missing <dir> after --build.".to_string())?;
    if !is_tauri_project_dir(&dir) {
        return Err(format!(
            "Not a Taurifier/Tauri project directory (missing src-tauri/tauri.conf.json): {}",
            dir.display()
        ));
    }

    let planned = run_tauri_build(&BuildInvocationOptions {
        project_dir: dir,
        targets,
        debug,
        skip_bundle: false,
        dry_run,
    })?;

    if dry_run {
        println!(
            "DRY-RUN cwd={} cmd={} {}",
            planned.cwd.display(),
            planned.program,
            planned.args.join(" ")
        );
    }
    Ok(())
}

fn run(args: &[String]) -> Result<(), String> {
    match args.first().map(String::as_str) {
        None | Some("--help") | Some("-h") => {
            print_usage();
            Ok(())
        }
        Some("--version") | Some("-v") => {
            println!("{BUILDER_VERSION}");
            Ok(())
        }
        Some("--info") => {
            let platform = infer_platform()?;
            let arch = infer_arch()?;
            println!(r#"{{"platform":"{platform}","arch":"{arch}"}}"#);
            Ok(())
        }
        Some("--normalize") => {
            let raw = args
                .get(1)
                .ok_or_else(|| "Missing <url> argument after --normalize.".to_string())?;
            let (normalized, warning) = normalize_url(raw)?;
            if let Some(msg) = warning {
                eprintln!("WARN: {msg}");
            }
            println!("{normalized}");
            Ok(())
        }
        Some("--sanitize") => {
            let raw = args
                .get(1)
                .ok_or_else(|| "Missing <name> argument after --sanitize.".to_string())?;
            let platform = args.get(2).map(String::as_str);
            let (name, warning) = sanitize_filename(platform, raw);
            if let Some(msg) = warning {
                eprintln!("WARN: {msg}");
            }
            println!("{name}");
            Ok(())
        }
        Some("--scaffold") => run_scaffold(args),
        Some("--resolve") => {
            let raw = parse_raw_options(&args[1..])?;
            let (app, warnings) = resolve_app_options(raw)?;
            for msg in warnings {
                eprintln!("WARN: {msg}");
            }
            let json = serde_json::to_string_pretty(&app)
                .map_err(|err| format!("Failed serializing resolved options: {err}"))?;
            println!("{json}");
            Ok(())
        }
        Some("--build") => run_build(args),
        Some(other) => Err(format!(
            "Unknown flag \"{other}\". Run with --help for usage."
        )),
    }
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if let Err(err) = run(&args) {
        eprintln!("ERROR: {err}");
        process::exit(1);
    }
}
