//! Thin CLI entry point for the native Taurifier 54.x Rust builder.
#![deny(warnings)]

use std::collections::BTreeMap;
use std::env;
use std::path::PathBuf;
use std::process;
use taurifier_builder::build::{
    is_tauri_project_dir, is_tauri_subcommand, prepare_project, run_tauri_build,
    run_tauri_passthrough, BuildInvocationOptions, PrepareRequest,
};
use taurifier_builder::constants::BUILDER_VERSION;
use taurifier_builder::infer::{infer_arch, infer_platform};
use taurifier_builder::options::normalize_url::normalize_url;
use taurifier_builder::options::sanitize_filename::sanitize_filename;
use taurifier_builder::options::{parse_raw_options, resolve_app_options};

fn print_usage() {
    println!(
        "taurifier {} (native Rust CLI for Taurifier 55.x)\n\
Usage:\n\
  taurifier wrap <url> [--out <dir>] [--name <name>] [--template <path-or-url>] [--catalogue <id>] [--feature <id>]... [--crate <id>]... [--inject <file>]... [--adguard <file>]... [--param KEY=VALUE]... [--config <file>] [--targets <csv>]\n\
  taurifier resolve <options...>\n\
  taurifier normalize <url>\n\
  taurifier sanitize <name> [platform]\n\
  taurifier crates [list]\n\
  taurifier catalogue [list]\n\
  taurifier <tauri-subcommand> [args...]   (verbatim pass-through to `cargo tauri`)\n\
  taurifier tauri <args...>                (explicit pass-through to `cargo tauri`)\n\
  taurifier --version | --info | --help",
        BUILDER_VERSION
    );
}

fn parse_flag_value(args: &[String], idx: &mut usize, flag: &str) -> Result<String, String> {
    *idx += 1;
    args.get(*idx)
        .cloned()
        .ok_or_else(|| format!("Missing value after {flag}."))
}

/// Mirrors the 53.x TypeScript CLI's URL test: a full URL, or a bare
/// domain (contains a dot, no spaces).
fn is_url_like(value: &str) -> bool {
    value.starts_with("http://")
        || value.starts_with("https://")
        || (!value.contains(char::is_whitespace) && value.contains('.'))
}

/// Translates `wrap <url> [options...]` into normalized wrap arguments.
fn wrap_args_from_cli(args: &[String]) -> Result<(PathBuf, Vec<String>), String> {
    let url = args
        .first()
        .filter(|a| !a.starts_with('-'))
        .ok_or_else(|| "Missing <url> after `wrap`.".to_string())?;
    let mut out_dir: Option<PathBuf> = None;
    let mut name_hint: Option<String> = None;
    let mut rest: Vec<String> = vec!["--url".to_string(), url.clone()];
    let mut idx = 1;
    while idx < args.len() {
        let flag = args[idx].as_str();
        match flag {
            "--out" | "-o" => {
                out_dir = Some(PathBuf::from(parse_flag_value(args, &mut idx, flag)?));
            }
            "--name" | "-n" => {
                let value = parse_flag_value(args, &mut idx, flag)?;
                name_hint = Some(value.clone());
                rest.push("--name".to_string());
                rest.push(value);
            }
            other => rest.push(other.to_string()),
        }
        idx += 1;
    }
    let resolved_out = match out_dir {
        Some(path) => path,
        None => {
            let candidate = name_hint.unwrap_or_else(|| {
                url.trim_start_matches("https://")
                    .trim_start_matches("http://")
                    .split('/')
                    .next()
                    .unwrap_or("app")
                    .to_string()
            });
            PathBuf::from(sanitize_filename(None, &candidate).0)
        }
    };
    Ok((resolved_out, rest))
}

/// Default template resolution: `template/app` relative to the cwd
/// (repo checkout), else relative to the executable (npm bundle:
/// `bin/<platform>-<arch>/taurifier` → package `template/app`).
fn resolve_default_template_path(requested: &PathBuf) -> PathBuf {
    if requested.is_dir() {
        return requested.clone();
    }
    if let Ok(exe) = env::current_exe() {
        if let Some(dir) = exe.parent() {
            for candidate in [
                dir.join("template/app"),
                dir.join("../template/app"),
                dir.join("../../template/app"),
            ] {
                if candidate.is_dir() {
                    return candidate;
                }
            }
        }
    }
    requested.clone()
}

fn run_wrap(args: &[String]) -> Result<(), String> {
    let (out, raw_args) = wrap_args_from_cli(args)?;
    let mut template_path = PathBuf::from("template/app");
    let mut template_explicit = false;
    let mut features: Vec<String> = Vec::new();
    let mut crates: Vec<String> = Vec::new();
    let mut params: BTreeMap<String, String> = BTreeMap::new();
    let mut forward_args: Vec<String> = Vec::new();

    let mut idx = 0;
    while idx < raw_args.len() {
        let flag = raw_args[idx].as_str();
        match flag {
            "--template" => {
                let value = parse_flag_value(&raw_args, &mut idx, flag)?;
                template_path = PathBuf::from(&value);
                template_explicit = true;
                forward_args.push("--template".to_string());
                forward_args.push(value);
            }
            "--feature" => features.push(parse_flag_value(&raw_args, &mut idx, flag)?),
            "--crate" => crates.push(parse_flag_value(&raw_args, &mut idx, flag)?),
            "--param" => {
                let raw = parse_flag_value(&raw_args, &mut idx, flag)?;
                let (k, v) = raw
                    .split_once('=')
                    .ok_or_else(|| format!("--param expects KEY=VALUE, got \"{raw}\""))?;
                params.insert(k.to_string(), v.to_string());
            }
            other => forward_args.push(other.to_string()),
        }
        idx += 1;
    }

    if !template_explicit {
        template_path = resolve_default_template_path(&template_path);
    }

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

    println!("Wrapped Taurifier project at {}", out.display());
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
        Some("normalize") | Some("--normalize") => {
            let raw = args
                .get(1)
                .ok_or_else(|| "Missing <url> argument after normalize.".to_string())?;
            let (normalized, warning) = normalize_url(raw)?;
            if let Some(msg) = warning {
                eprintln!("WARN: {msg}");
            }
            println!("{normalized}");
            Ok(())
        }
        Some("sanitize") | Some("--sanitize") => {
            let raw = args
                .get(1)
                .ok_or_else(|| "Missing <name> argument after sanitize.".to_string())?;
            let platform = args.get(2).map(String::as_str);
            let (name, warning) = sanitize_filename(platform, raw);
            if let Some(msg) = warning {
                eprintln!("WARN: {msg}");
            }
            println!("{name}");
            Ok(())
        }
        Some("wrap") => run_wrap(&args[1..]),
        Some("--scaffold") => Err(
            "`--scaffold` was removed in Taurifier 55.x. Use `taurifier wrap <url> [--out <dir>]` instead."
                .to_string(),
        ),
        Some("resolve") | Some("--resolve") => {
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
        Some("crates") => {
            println!("Companion crates registry: https://github.com/HELIX-Origin-Dev/Taurifier-Crates");
            Ok(())
        }
        Some("catalogue") => {
            println!("Catalogue profiles registry: https://github.com/HELIX-Origin-Dev/Taurifier-Catalog");
            Ok(())
        }
        Some("--build") => run_build(args),
        Some("tauri") => run_tauri_passthrough(&args[1..]),
        Some(cmd) if is_tauri_subcommand(cmd) => run_tauri_passthrough(args),
        Some(other) if is_url_like(other) => run_wrap(args),
        Some(other) => Err(format!(
            "Unknown command \"{other}\". Run `taurifier --help` for usage."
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

#[cfg(test)]
mod tests {
    use super::*;

    fn owned(items: &[&str]) -> Vec<String> {
        items.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn wrap_derives_out_dir_from_url_or_name() {
        let (out, args) =
            wrap_args_from_cli(&owned(&["https://example.com"])).expect("url wraps cleanly");
        assert_eq!(out, PathBuf::from("example.com"));
        assert_eq!(args, owned(&["--url", "https://example.com"]));

        let (named_out, named_args) = wrap_args_from_cli(&owned(&[
            "https://example.com",
            "--name",
            "My App",
            "--out",
            "dist-app",
        ]))
        .expect("named wrap parses");
        assert_eq!(named_out, PathBuf::from("dist-app"));
        assert_eq!(
            named_args,
            owned(&["--url", "https://example.com", "--name", "My App"])
        );
    }

    #[test]
    fn bare_domain_is_url_like_but_app_name_is_not() {
        assert!(is_url_like("example.com"));
        assert!(is_url_like("https://example.com/page"));
        assert!(!is_url_like("My App"));
        assert!(!is_url_like("localhost"));
    }

    #[test]
    fn scaffold_flag_is_removed_in_55() {
        assert!(run(&owned(&["--scaffold", "out"])).is_err());
    }

    #[test]
    fn wrap_requires_url_positional() {
        assert!(wrap_args_from_cli(&owned(&["--name", "My App"])).is_err());
    }
}
