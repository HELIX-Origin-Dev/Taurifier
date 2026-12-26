//! End-to-end icon master resolution and `cargo tauri icon` invocation.

use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use crate::build::execute::{resolve_tauri_command, PlannedCommand};

use super::convert::{convert_raster_to_png, convert_svg_to_png};
use super::decode::is_svg;
use super::engine::fetch_icons_index;
use super::fetch::resolve_live_icon;

const ICON_MASTER_PX: u32 = 512;
const HTTP_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_ICON_BYTES: u64 = 16 * 1024 * 1024;
const MAX_DISCOVERY_CANDIDATES: usize = 14;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum IconSource {
    ExplicitPath(PathBuf),
    ExplicitUrl(String),
    LiveDiscovery(String),
    BundledFallback(PathBuf),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MaterializedIcon {
    pub source: IconSource,
    pub master_path: PathBuf,
    pub width: u32,
    pub height: u32,
}

fn fetch_url_bytes(url: &str) -> Result<Vec<u8>, String> {
    let agent = ureq::AgentBuilder::new().timeout(HTTP_TIMEOUT).build();
    let response = agent
        .get(url)
        .call()
        .map_err(|err| format!("Failed fetching icon URL \"{url}\": {err}"))?;
    if response.status() >= 400 {
        return Err(format!(
            "Icon URL \"{url}\" returned HTTP {}",
            response.status()
        ));
    }
    let mut buf = Vec::new();
    response
        .into_reader()
        .take(MAX_ICON_BYTES)
        .read_to_end(&mut buf)
        .map_err(|err| format!("Failed reading icon bytes from \"{url}\": {err}"))?;
    Ok(buf)
}

fn normalize_to_master_png(raw: &[u8]) -> Result<(Vec<u8>, u32, u32), String> {
    if is_svg(raw) {
        convert_svg_to_png(raw, ICON_MASTER_PX)
    } else {
        convert_raster_to_png(raw, Some(ICON_MASTER_PX))
    }
}

/// Resolves an app icon in priority order:
/// 1. Explicit `--icon` local path or HTTP(S) URL
/// 2. Live discovery via online `Taurifier-Icons` v2 index
/// 3. Existing bundled template icon (`src-tauri/icons/icon.png`)
///
/// Writes the normalized PNG master to `out_dir/src-tauri/icons/icon.png`.
pub fn resolve_and_write_icon_master(
    explicit_icon: Option<&str>,
    target_url: &str,
    out_dir: &Path,
) -> Result<MaterializedIcon, String> {
    let dest_dir = out_dir.join("src-tauri/icons");
    fs::create_dir_all(&dest_dir)
        .map_err(|err| format!("Failed creating {}: {err}", dest_dir.display()))?;
    let master_path = dest_dir.join("icon.png");

    let (raw_bytes, source) = if let Some(spec) = explicit_icon.map(str::trim).filter(|s| !s.is_empty()) {
        if spec.starts_with("http://") || spec.starts_with("https://") {
            (fetch_url_bytes(spec)?, IconSource::ExplicitUrl(spec.to_string()))
        } else {
            let p = PathBuf::from(spec);
            let bytes = fs::read(&p)
                .map_err(|err| format!("Failed reading --icon file {}: {err}", p.display()))?;
            (bytes, IconSource::ExplicitPath(p))
        }
    } else {
        match fetch_icons_index().and_then(|idx| {
            resolve_live_icon(target_url, &idx, MAX_DISCOVERY_CANDIDATES)
        }) {
            Ok(Some(resolved)) => (resolved.bytes, IconSource::LiveDiscovery(resolved.url)),
            _ if master_path.is_file() => {
                let bytes = fs::read(&master_path).map_err(|err| {
                    format!("Failed reading fallback icon {}: {err}", master_path.display())
                })?;
                (bytes, IconSource::BundledFallback(master_path.clone()))
            }
            _ => {
                return Err(format!(
                    "No icon resolved for \"{target_url}\" and no fallback icon exists at {}",
                    master_path.display()
                ));
            }
        }
    };

    let (png_bytes, width, height) = normalize_to_master_png(&raw_bytes)?;
    fs::write(&master_path, png_bytes)
        .map_err(|err| format!("Failed writing icon master {}: {err}", master_path.display()))?;

    Ok(MaterializedIcon {
        source,
        master_path,
        width,
        height,
    })
}

/// Builds the argument array for `cargo tauri icon <master_png>`.
pub fn plan_tauri_icon_command(project_dir: &Path, master_path: &Path) -> PlannedCommand {
    let (program, mut args) = resolve_tauri_command();
    args.push("icon".to_string());
    args.push(master_path.to_string_lossy().into_owned());
    PlannedCommand {
        program,
        args,
        cwd: project_dir.to_path_buf(),
    }
}

/// Invokes `cargo tauri icon` directly unless `dry_run` is true.
pub fn run_tauri_icon(
    project_dir: &Path,
    master_path: &Path,
    dry_run: bool,
) -> Result<PlannedCommand, String> {
    let planned = plan_tauri_icon_command(project_dir, master_path);
    if dry_run {
        return Ok(planned);
    }
    let status = Command::new(&planned.program)
        .args(&planned.args)
        .current_dir(&planned.cwd)
        .status()
        .map_err(|err| format!("Failed launching {}: {err}", planned.program))?;
    if !status.success() {
        return Err(format!(
            "tauri icon exited with status {}",
            status.code().unwrap_or(-1)
        ));
    }
    Ok(planned)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::icon::decode::png_dims;

    #[test]
    fn materializes_explicit_svg_icon_to_512_png_master() {
        let dir =
            std::env::temp_dir().join(format!("taurifier-icon-pipe-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("create temp dir");
        let svg_path = dir.join("custom.svg");
        fs::write(
            &svg_path,
            br##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#38bdf8"/></svg>"##,
        )
        .expect("write svg");

        let out_dir = dir.join("app");
        let materialized = resolve_and_write_icon_master(
            Some(svg_path.to_str().expect("utf8")),
            "https://example.com/",
            &out_dir,
        )
        .expect("materialize svg");

        assert_eq!(materialized.width, 512);
        assert_eq!(materialized.height, 512);
        assert_eq!(
            materialized.source,
            IconSource::ExplicitPath(svg_path)
        );
        let written = fs::read(&materialized.master_path).expect("read master");
        assert_eq!(png_dims(&written), Some((512, 512)));

        let planned = plan_tauri_icon_command(&out_dir, &materialized.master_path);
        assert!(planned.args.contains(&"icon".to_string()));
        let _ = fs::remove_dir_all(&dir);
    }
}
