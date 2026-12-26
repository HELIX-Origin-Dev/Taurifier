//! Thin CLI entry point for the native Taurifier 54.x Rust builder.
#![deny(warnings)]

use std::collections::BTreeMap;
use std::env;
use std::path::PathBuf;
use std::process;
use taurifier_builder::build::{
    is_tauri_project_dir, prepare_project, run_tauri_build, BuildInvocationOptions, PrepareRequest,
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
  taurifier --scaffold <out> [--template <path-or-url>] [--name <name>] [--url <url>] [--catalogue <id>] [--feature <id>]... [--crate <id>]... [--inject <file>]... [--adguard <file>]... [--param KEY=VALUE]... [--config <file>] [--targets <csv>]\n\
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
    let mut features: Vec<String> = Vec::new();
    let mut crates: Vec<String> = Vec::new();
    let mut params: BTreeMap<String, String> = BTreeMap::new();
    let mut forward_args: Vec<String> = Vec::new();

    let mut idx = 0;
    while idx < args.len() {
        let flag = args[idx].as_str();
        match flag {
            "--scaffold" => out_dir = Some(PathBuf::from(parse_flag_value(args, &mut idx, flag)?)),
            "--template" => {
                let value = parse_flag_value(args, &mut idx, flag)?;
                template_path = PathBuf::from(&value);
                forward_args.push("--template".to_string());
                forward_args.push(value);
            }
            "--feature" => features.push(parse_flag_value(args, &mut idx, flag)?),
            "--crate" => crates.push(parse_flag_value(args, &mut idx, flag)?),
            "--param" => {
                let raw = parse_flag_value(args, &mut idx, flag)?;
                let (k, v) = raw
                    .split_once('=')
                    .ok_or_else(|| format!("--param expects KEY=VALUE, got \"{raw}\""))?;
                params.insert(k.to_string(), v.to_string());
            }
            other => {
                forward_args.push(other.to_string());
            }
        }
        idx += 1;
    }

    let out = out_dir.ok_or_else(|| "Missing <out> after --scaffold.".to_string())?;
    let raw = parse_raw_options(&forward_args)?;
    let (app, warnings) = resolve_app_options(raw)?;
    for msg in warnings {
        eprintln!("WARN: {msg}");
    }

    let report = prepare_project(&PrepareRequest {
        template_path: &template_path,
        out_dir: &out,
        options: &app,
        features: &features,
        feature_params: &params,
        crates: &crates,
        resolve_icon: true,
    })?;
    if let Some(icon) = report.materialized_icon {
        println!(
            "Materialized icon master {} ({}x{})",
            icon.master_path.display(),
            icon.width,
            icon.height
        );
    }
    for feature_id in report.applied_features {
        println!("Applied feature \"{feature_id}\"");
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
