//! Per-OS platform adapter selected cleanly via `cfg` gates.

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "windows")]
mod windows;

#[cfg(target_os = "linux")]
pub use linux::*;
#[cfg(target_os = "macos")]
pub use macos::*;
#[cfg(target_os = "windows")]
pub use windows::*;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HostPlatformInfo {
    pub os_id: &'static str,
    pub path_separator: char,
    pub default_bundle_targets: &'static [&'static str],
}
