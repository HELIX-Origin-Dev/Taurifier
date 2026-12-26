//! Shared builder constants (single canonical source).

pub const DEFAULT_APP_NAME: &str = "APP";
pub const BUILDER_VERSION: &str = env!("CARGO_PKG_VERSION");

pub const CATALOG_COMBINED_URL: &str = "https://taurifier.helix-origin.club/index.json";
pub const CATALOG_RAW_BASE: &str =
    "https://raw.githubusercontent.com/HELIX-Origin-Dev/Taurifier-Catalog/main";
pub const ICONS_RAW_INDEX_URL: &str =
    "https://raw.githubusercontent.com/HELIX-Origin-Dev/Taurifier-Icons/main/index.json";

pub const TAURIFIER_CRATES_REPO: &str = "https://github.com/HELIX-Origin-Dev/Taurifier-Crates.git";
pub const TAURIFIER_CRATES_REV_OR_TAG: &str = "v0.1.0";

pub const DEFAULT_NSIS_INSTALLER_RELATIVE: &str = "template/app/src-tauri/nsis/installer.nsi";
pub const DEFAULT_NSIS_SIDEBAR_RELATIVE: &str = "template/app/src-tauri/nsis/sidebar.bmp";
pub const DEFAULT_LINUX_POSTINST_RELATIVE: &str = "template/app/src-tauri/linux/postinst.sh";

pub const ELECTRON_ONLY_KEYS: &[&str] = &["userAgent", "browserwindowOptions", "widevine"];
