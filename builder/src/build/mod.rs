//! Pure preparation helpers, template staging, and `tauri.conf.json` merging.

pub mod prepare;

pub use prepare::{
    apply_bundle_targets, copy_dir_recursive, deep_merge_json, derive_identifier,
    normalize_app_name, parse_adguard_rules, rust_raw_string_literal, slugify_binary_name,
    stamp_generic_installer_defaults, ParsedAdguardRules,
};
