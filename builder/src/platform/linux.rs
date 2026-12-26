//! Linux platform specifics (isolated from shared builder logic).

use super::HostPlatformInfo;

pub fn host_platform_info() -> HostPlatformInfo {
    HostPlatformInfo {
        os_id: "linux",
        path_separator: ':',
        default_bundle_targets: &["deb", "rpm", "appimage"],
    }
}
