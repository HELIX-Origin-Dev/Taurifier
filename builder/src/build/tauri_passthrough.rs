//! Verbatim pass-through for native `cargo tauri` subcommands.

use std::process::Command;

/// Native Tauri CLI subcommands forwarded verbatim to `cargo tauri`.
const TAURI_SUBCOMMANDS: &[&str] = &[
    "init",
    "dev",
    "build",
    "bundle",
    "android",
    "ios",
    "migrate",
    "info",
    "add",
    "remove",
    "plugin",
    "icon",
    "signer",
    "completions",
    "permission",
    "capability",
];

/// Returns `true` when `token` is a known native `cargo tauri` subcommand.
pub fn is_tauri_subcommand(token: &str) -> bool {
    TAURI_SUBCOMMANDS.contains(&token)
}

/// Plans the verbatim `cargo tauri <args...>` command without mutating flags.
pub fn plan_tauri_passthrough(args: &[String]) -> (String, Vec<String>) {
    let mut full_args = Vec::with_capacity(args.len() + 1);
    full_args.push("tauri".to_string());
    full_args.extend(args.iter().cloned());
    ("cargo".to_string(), full_args)
}

/// Executes `cargo tauri <args...>` inheriting stdio and forwarding failures.
pub fn run_tauri_passthrough(args: &[String]) -> Result<(), String> {
    let (program, full_args) = plan_tauri_passthrough(args);
    let status = Command::new(&program)
        .args(&full_args)
        .status()
        .map_err(|err| format!("Failed to run `{program} {}`: {err}", full_args.join(" ")))?;
    if !status.success() {
        let code = status.code().unwrap_or(1);
        return Err(format!("`cargo tauri` exited with status {code}."));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn owned(items: &[&str]) -> Vec<String> {
        items.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn recognizes_native_tauri_subcommands() {
        for cmd in [
            "init", "dev", "build", "bundle", "android", "ios", "migrate", "info", "add",
            "remove", "plugin", "icon", "signer", "completions", "permission", "capability",
        ] {
            assert!(is_tauri_subcommand(cmd), "expected {cmd} to be recognized");
        }
        assert!(!is_tauri_subcommand("wrap"));
        assert!(!is_tauri_subcommand("resolve"));
        assert!(!is_tauri_subcommand("https://example.com"));
    }

    #[test]
    fn preserves_all_args_verbatim() {
        let input = owned(&[
            "build",
            "--bundles",
            "deb,appimage",
            "--config",
            "src-tauri/override.json",
            "--",
            "--locked",
            "--offline",
        ]);
        let (program, args) = plan_tauri_passthrough(&input);
        assert_eq!(program, "cargo");
        let mut expected = vec!["tauri".to_string()];
        expected.extend(input);
        assert_eq!(args, expected);
    }
}
