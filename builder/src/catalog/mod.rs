//! Catalog app profiles and opt-in feature packs (`Taurifier-Catalog` v2, online store).

pub mod loader;
pub mod model;

pub use loader::{
    fetch_and_apply_feature_overlays, fetch_feature, fetch_profile, parse_feature_manifest,
    parse_profile_document, render_feature_placeholders, sanitize_catalog_map,
    validate_feature_params,
};
pub use model::{
    is_safe_relative_path, CatalogProfile, FeatureHooks, FeatureManifest, FeatureOverlay,
    FeatureParam, NsisUninstallHook,
};
