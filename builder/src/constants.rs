//! Shared builder constants (single canonical source).

pub const DEFAULT_APP_NAME: &str = "APP";
pub const BUILDER_VERSION: &str = env!("CARGO_PKG_VERSION");
pub const DEFAULT_NSIS_INSTALLER_RELATIVE: &str = "template/app/src-tauri/nsis/installer.nsi";
pub const DEFAULT_NSIS_SIDEBAR_RELATIVE: &str = "template/app/src-tauri/nsis/sidebar.bmp";
pub const DEFAULT_LINUX_POSTINST_RELATIVE: &str = "template/app/src-tauri/linux/postinst.sh";
