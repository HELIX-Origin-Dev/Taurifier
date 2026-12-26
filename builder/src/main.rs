//! Thin CLI entry point for the native Taurifier 54.x Rust builder.
#![deny(warnings)]

use std::env;
use std::process;

use taurifier_builder::constants::BUILDER_VERSION;
use taurifier_builder::infer::{infer_arch, infer_platform};
use taurifier_builder::options::normalize_url::normalize_url;
use taurifier_builder::options::sanitize_filename::sanitize_filename;

fn print_usage() {
    println!(
        "taurifier {} (native Rust builder, phase 1+2 foundation)\n\
Usage:\n\
  taurifier --version\n\
  taurifier --platform-info\n\
  taurifier --normalize-url <url>\n\
  taurifier --sanitize-name <name> [platform]",
        BUILDER_VERSION
    );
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
        Some("--platform-info") => {
            let platform = infer_platform()?;
            let arch = infer_arch()?;
            println!(r#"{{"platform":"{platform}","arch":"{arch}"}}"#);
            Ok(())
        }
        Some("--normalize-url") => {
            let raw = args
                .get(1)
                .ok_or_else(|| "Missing <url> argument after --normalize-url.".to_string())?;
            let (normalized, warning) = normalize_url(raw)?;
            if let Some(msg) = warning {
                eprintln!("WARN: {msg}");
            }
            println!("{normalized}");
            Ok(())
        }
        Some("--sanitize-name") => {
            let raw = args
                .get(1)
                .ok_or_else(|| "Missing <name> argument after --sanitize-name.".to_string())?;
            let platform = args.get(2).map(String::as_str);
            let (name, warning) = sanitize_filename(platform, raw);
            if let Some(msg) = warning {
                eprintln!("WARN: {msg}");
            }
            println!("{name}");
            Ok(())
        }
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
