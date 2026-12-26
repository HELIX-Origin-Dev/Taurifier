//! Maps Rust compile-time OS/arch constants to Taurifier's Node-style names.

pub const SUPPORTED_ARCHS: &[&str] = &["x64", "armv7l", "arm64", "universal"];
pub const SUPPORTED_PLATFORMS: &[&str] = &[
    "darwin", "linux", "mac", "mas", "osx", "win32", "windows", "android", "ios",
];

pub fn map_os_name(rust_os: &str) -> Result<&'static str, String> {
    match rust_os {
        "macos" => Ok("darwin"),
        "linux" => Ok("linux"),
        "windows" => Ok("win32"),
        other => Err(format!("Untested platform {other} detected")),
    }
}

pub fn map_arch_name(rust_arch: &str) -> Result<&'static str, String> {
    let mapped = match rust_arch {
        "x86_64" => "x64",
        "aarch64" => "arm64",
        "arm" => "armv7l",
        other => other,
    };
    if SUPPORTED_ARCHS.contains(&mapped) {
        Ok(match mapped {
            "x64" => "x64",
            "arm64" => "arm64",
            "armv7l" => "armv7l",
            _ => "universal",
        })
    } else {
        Err(format!("Incompatible architecture {rust_arch} detected"))
    }
}

pub fn infer_platform() -> Result<&'static str, String> {
    map_os_name(std::env::consts::OS)
}

pub fn infer_arch() -> Result<&'static str, String> {
    map_arch_name(std::env::consts::ARCH)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_desktop_os_names() {
        assert_eq!(map_os_name("macos").expect("macos"), "darwin");
        assert_eq!(map_os_name("linux").expect("linux"), "linux");
        assert_eq!(map_os_name("windows").expect("windows"), "win32");
        assert!(map_os_name("freebsd").is_err());
    }

    #[test]
    fn maps_supported_architectures() {
        assert_eq!(map_arch_name("x86_64").expect("x86_64"), "x64");
        assert_eq!(map_arch_name("aarch64").expect("aarch64"), "arm64");
        assert_eq!(map_arch_name("arm").expect("arm"), "armv7l");
        assert_eq!(map_arch_name("universal").expect("universal"), "universal");
        assert!(map_arch_name("mips").is_err());
    }

    #[test]
    fn infers_current_host() {
        let os = infer_platform().expect("host platform");
        let arch = infer_arch().expect("host arch");
        assert!(SUPPORTED_PLATFORMS.contains(&os));
        assert!(SUPPORTED_ARCHS.contains(&arch));
    }
}
