//! Pure preparation helpers, template staging, `tauri.conf.json` merging,
//! options/inject/adguard stamping, unified pipeline, and `cargo tauri build`.

pub mod execute;
pub mod pipeline;
pub mod prepare;
pub mod stamp;
pub mod tauri_passthrough;

pub use execute::{
    is_tauri_project_dir, plan_tauri_build_command, resolve_tauri_command, run_tauri_build,
    BuildInvocationOptions, PlannedCommand,
};
pub use pipeline::{prepare_project, PrepareReport, PrepareRequest};
pub use prepare::{
    apply_bundle_targets, copy_dir_recursive, deep_merge_json, derive_identifier,
    normalize_app_name, parse_adguard_rules, resolve_crate_package_name, rust_raw_string_literal,
    slugify_binary_name, stamp_generic_installer_defaults, stamp_installer_languages,
    stamp_taurifier_crates_deps, ParsedAdguardRules,
};
pub use stamp::{build_inject_script, pick_taurifier_options_json, stamp_adguard_files};
pub use tauri_passthrough::{is_tauri_subcommand, plan_tauri_passthrough, run_tauri_passthrough};
