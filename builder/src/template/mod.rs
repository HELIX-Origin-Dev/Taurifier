//! Bundled generic template asset verification and path resolution.

use std::path::{Path, PathBuf};

use crate::constants::{
    DEFAULT_LINUX_POSTINST_RELATIVE, DEFAULT_NSIS_INSTALLER_RELATIVE,
    DEFAULT_NSIS_SIDEBAR_RELATIVE,
};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BundledInstallerAssets {
    pub nsis_installer: PathBuf,
    pub nsis_sidebar: PathBuf,
    pub linux_postinst: PathBuf,
}

/// Resolves the bundled generic installer assets relative to `repo_root` and
/// verifies each file exists before handing paths to Tauri bundling.
pub fn resolve_bundled_installer_assets(repo_root: &Path) -> Result<BundledInstallerAssets, String> {
    let assets = BundledInstallerAssets {
        nsis_installer: repo_root.join(DEFAULT_NSIS_INSTALLER_RELATIVE),
        nsis_sidebar: repo_root.join(DEFAULT_NSIS_SIDEBAR_RELATIVE),
        linux_postinst: repo_root.join(DEFAULT_LINUX_POSTINST_RELATIVE),
    };

    for path in [
        &assets.nsis_installer,
        &assets.nsis_sidebar,
        &assets.linux_postinst,
    ] {
        if !path.is_file() {
            return Err(format!("Missing bundled template asset: {}", path.display()));
        }
    }

    Ok(assets)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn repo_root() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("builder crate sits under repo root")
            .to_path_buf()
    }

    #[test]
    fn bundled_installer_assets_exist_and_stay_generic() {
        let assets = resolve_bundled_installer_assets(&repo_root()).expect("assets present");
        let nsis_text =
            std::fs::read_to_string(&assets.nsis_installer).expect("read installer.nsi");
        let postinst_text =
            std::fs::read_to_string(&assets.linux_postinst).expect("read postinst.sh");

        let forbidden = ["HOLIDAY_TASK_PATH", "holiday icon", "holiday-icon", "Managed by"];
        for marker in forbidden {
            assert!(
                !nsis_text.to_ascii_lowercase().contains(&marker.to_ascii_lowercase()),
                "installer.nsi must not contain app-specific marker: {marker}"
            );
            assert!(
                !postinst_text.to_ascii_lowercase().contains(&marker.to_ascii_lowercase()),
                "postinst.sh must not contain app-specific marker: {marker}"
            );
        }

        let bmp = std::fs::read(&assets.nsis_sidebar).expect("read sidebar.bmp");
        assert!(bmp.starts_with(b"BM"), "sidebar.bmp must be a valid BMP");
    }
}
