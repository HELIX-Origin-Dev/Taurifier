//! Pure preparation helpers, template staging, `tauri.conf.json` merging,
//! and `cargo tauri build` execution.

pub mod execute;
pub mod prepare;

pub use execute::{
    is_tauri_project_dir, plan_tauri_build_command, resolve_tauri_command, run_tauri_build,
    BuildInvocationOptions, PlannedCommand,
};
pub use prepare::{
    apply_bundle_targets, copy_dir_recursive, deep_merge_json, derive_identifier,
    normalize_app_name, parse_adguard_rules, rust_raw_string_literal, slugify_binary_name,
    stamp_generic_installer_defaults, ParsedAdguardRules,
};
