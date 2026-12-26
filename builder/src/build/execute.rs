//! Plans and invokes `cargo tauri build` using direct argument arrays
//! (no shell string interpolation).

use std::env;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BuildInvocationOptions {
    pub project_dir: PathBuf,
    pub targets: Option<String>,
    pub debug: bool,
    pub skip_bundle: bool,
    pub dry_run: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlannedCommand {
    pub program: String,
    pub args: Vec<String>,
    pub cwd: PathBuf,
}

/// Resolves the Tauri CLI executable: env override first, then `cargo`.
pub fn resolve_tauri_command() -> (String, Vec<String>) {
    if let Ok(explicit) = env::var("TAURIFIER_TAURI_BIN") {
        let trimmed = explicit.trim();
        if !trimmed.is_empty() {
            return (trimmed.to_string(), Vec::new());
        }
    }
    ("cargo".to_string(), vec!["tauri".to_string()])
}

/// Builds the exact argument array for `tauri build`.
pub fn plan_tauri_build_command(opts: &BuildInvocationOptions) -> PlannedCommand {
    let (program, mut args) = resolve_tauri_command();
    args.push("build".to_string());

    if opts.debug {
        args.push("--debug".to_string());
    }
    if opts.skip_bundle {
        args.push("--no-bundle".to_string());
    } else if let Some(raw_targets) = opts.targets.as_deref() {
        let trimmed = raw_targets.trim();
        if trimmed.eq_ignore_ascii_case("none") {
            args.push("--no-bundle".to_string());
        } else if !trimmed.is_empty() {
            args.push("--bundles".to_string());
            args.push(trimmed.to_string());
        }
    }

    PlannedCommand {
        program,
        args,
        cwd: opts.project_dir.clone(),
    }
}

/// Executes (or prints when `dry_run` is true) the planned `tauri build` command.
pub fn run_tauri_build(opts: &BuildInvocationOptions) -> Result<PlannedCommand, String> {
    if !opts.project_dir.is_dir() {
        return Err(format!(
            "Project directory not found: {}",
            opts.project_dir.display()
        ));
    }
    let planned = plan_tauri_build_command(opts);
    if opts.dry_run {
        return Ok(planned);
    }

    let status = Command::new(&planned.program)
        .args(&planned.args)
        .current_dir(&planned.cwd)
        .status()
        .map_err(|err| format!("Failed launching {}: {err}", planned.program))?;

    if !status.success() {
        return Err(format!(
            "Tauri build exited with status {}",
            status.code().unwrap_or(-1)
        ));
    }
    Ok(planned)
}

/// Returns `true` when `dir` looks like a staged Taurifier project.
pub fn is_tauri_project_dir(dir: &Path) -> bool {
    dir.join("src-tauri/tauri.conf.json").is_file()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plans_release_build_with_targets() {
        let opts = BuildInvocationOptions {
            project_dir: PathBuf::from("/tmp/demo-app"),
            targets: Some("deb,rpm".to_string()),
            debug: false,
            skip_bundle: false,
            dry_run: true,
        };
        let planned = plan_tauri_build_command(&opts);
        assert!(planned.args.contains(&"build".to_string()));
        assert!(planned.args.contains(&"--bundles".to_string()));
        assert!(planned.args.contains(&"deb,rpm".to_string()));
    }

    #[test]
    fn plans_no_bundle_when_targets_none_or_skip_bundle() {
        let opts = BuildInvocationOptions {
            project_dir: PathBuf::from("/tmp/demo-app"),
            targets: Some("none".to_string()),
            debug: true,
            skip_bundle: false,
            dry_run: true,
        };
        let planned = plan_tauri_build_command(&opts);
        assert!(planned.args.contains(&"--debug".to_string()));
        assert!(planned.args.contains(&"--no-bundle".to_string()));
        assert!(!planned.args.contains(&"--bundles".to_string()));
    }
}
