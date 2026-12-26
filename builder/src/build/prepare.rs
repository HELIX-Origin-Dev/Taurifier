//! Ports `src/build/prepareTauriApp.ts` pure helpers and staging logic.

use std::fs;
use std::path::Path;

use serde_json::{Map, Value};
use url::Url;

use crate::constants::DEFAULT_APP_NAME;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedAdguardRules {
    pub css: String,
    pub network_rules: Vec<String>,
}

/// Pure RFC 1321 MD5 digest (used only for deterministic legacy appData naming
/// parity with `prepareTauriApp.ts` — never for cryptographic security).
fn md5_hex(input: &[u8]) -> String {
    const S: [u32; 64] = [
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5,
        9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10,
        15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];
    const K: [u32; 64] = [
        0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613,
        0xfd469501, 0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193,
        0xa679438e, 0x49b40821, 0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d,
        0x02441453, 0xd8a1e681, 0xe7d3fbc8, 0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed,
        0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a, 0xfffa3942, 0x8771f681, 0x6d9d6122,
        0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70, 0x289b7ec6, 0xeaa127fa,
        0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665, 0xf4292244,
        0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
        0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb,
        0xeb86d391,
    ];

    let mut msg = input.to_vec();
    let bit_len = (msg.len() as u64).wrapping_mul(8);
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_le_bytes());

    let mut a0: u32 = 0x67452301;
    let mut b0: u32 = 0xefcdab89;
    let mut c0: u32 = 0x98badcfe;
    let mut d0: u32 = 0x10325476;

    for chunk in msg.chunks_exact(64) {
        let mut m = [0u32; 16];
        for (idx, word) in m.iter_mut().enumerate() {
            let off = idx * 4;
            *word = u32::from_le_bytes([chunk[off], chunk[off + 1], chunk[off + 2], chunk[off + 3]]);
        }
        let (mut a, mut b, mut c, mut d) = (a0, b0, c0, d0);
        for i in 0..64 {
            let (f, g) = match i {
                0..=15 => ((b & c) | ((!b) & d), i),
                16..=31 => ((d & b) | ((!d) & c), (5 * i + 1) % 16),
                32..=47 => (b ^ c ^ d, (3 * i + 5) % 16),
                _ => (c ^ (b | (!d)), (7 * i) % 16),
            };
            let temp = f.wrapping_add(a).wrapping_add(K[i]).wrapping_add(m[g]);
            a = d;
            d = c;
            c = b;
            b = b.wrapping_add(temp.rotate_left(S[i]));
        }
        a0 = a0.wrapping_add(a);
        b0 = b0.wrapping_add(b);
        c0 = c0.wrapping_add(c);
        d0 = d0.wrapping_add(d);
    }

    let mut out = String::with_capacity(32);
    for word in [a0, b0, c0, d0] {
        for byte in word.to_le_bytes() {
            out.push_str(&format!("{byte:02x}"));
        }
    }
    out
}

/// Deterministic normalized app folder name matching `prepareTauriApp.ts`.
pub fn normalize_app_name(app_name: &str, url: &str) -> String {
    let digest = md5_hex(url.as_bytes());
    let postfix = &digest[..6];
    let normalized: String = app_name
        .to_ascii_lowercase()
        .chars()
        .filter(|ch| !matches!(ch, ',' | ':' | '.'))
        .map(|ch| if ch.is_whitespace() || ch == '_' { '-' } else { ch })
        .collect();
    format!("{normalized}-app-{postfix}")
}

/// Kebab-case binary/crate-safe name derived from the display name.
pub fn slugify_binary_name(app_name: &str) -> String {
    let mut slug = String::new();
    let mut prev_dash = false;
    for ch in app_name.to_ascii_lowercase().chars() {
        if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
            slug.push(ch);
            prev_dash = false;
        } else if !prev_dash && !slug.is_empty() {
            slug.push('-');
            prev_dash = true;
        }
    }
    let trimmed = slug.trim_matches('-');
    if trimmed.is_empty() {
        return "app".to_string();
    }
    if trimmed
        .chars()
        .next()
        .map(|c| c.is_ascii_lowercase())
        .unwrap_or(false)
    {
        trimmed.to_string()
    } else {
        format!("app-{trimmed}")
    }
}

/// Derives a stable reverse-domain identifier unless explicitly overridden.
pub fn derive_identifier(override_id: Option<&str>, app_name: Option<&str>, target_url: &str) -> String {
    if let Some(id) = override_id.filter(|s| !s.trim().is_empty()) {
        return id.to_string();
    }
    let name = app_name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(DEFAULT_APP_NAME);
    let normalized: String = normalize_app_name(name, target_url)
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '-' {
                ch
            } else {
                '-'
            }
        })
        .collect();
    let segment = if normalized
        .chars()
        .next()
        .map(|c| c.is_ascii_alphabetic())
        .unwrap_or(false)
    {
        normalized
    } else {
        format!("app-{normalized}")
    };
    format!("dev.helix.taurifier.{segment}")
}

/// Wraps arbitrary content in the shortest collision-free Rust raw string literal.
pub fn rust_raw_string_literal(content: &str) -> String {
    let mut hashes = 1usize;
    while content.contains(&format!("\"{}", "#".repeat(hashes))) {
        hashes += 1;
    }
    let marks = "#".repeat(hashes);
    format!("r{marks}\"{content}\"{marks}")
}

/// Parses AdBlock/AdGuard-style filter lists into domain-scoped hide CSS and
/// passthrough network rules.
pub fn parse_adguard_rules(contents: &[String], target_url: &str) -> ParsedAdguardRules {
    let host = Url::parse(target_url)
        .ok()
        .and_then(|u| u.host_str().map(|h| h.to_ascii_lowercase()))
        .unwrap_or_default();

    let mut hide_selectors = Vec::new();
    let mut network_rules = Vec::new();

    for content in contents {
        for raw_line in content.lines() {
            let line = raw_line.trim();
            if line.is_empty() || line.starts_with('!') {
                continue;
            }
            if line.contains("#@#") {
                continue;
            }
            if let Some(pos) = line.find("##") {
                let domain_part = line[..pos].to_ascii_lowercase();
                let selector = line[pos + 2..].trim();
                if selector.is_empty() || selector.starts_with('+') {
                    continue;
                }
                if !domain_part.is_empty()
                    && host != domain_part
                    && !host.ends_with(&format!(".{domain_part}"))
                {
                    continue;
                }
                hide_selectors.push(selector.to_string());
                continue;
            }
            if line.starts_with('#') {
                continue;
            }
            network_rules.push(line.to_string());
        }
    }

    let css = hide_selectors
        .iter()
        .map(|s| format!("{s}{{display:none!important}}"))
        .collect::<Vec<_>>()
        .join("\n");

    ParsedAdguardRules { css, network_rules }
}

/// Recursively merges JSON objects (`source` overrides `target` leaves).
pub fn deep_merge_json(target: &mut Value, source: &Value) {
    match (target, source) {
        (Value::Object(dst), Value::Object(src)) => {
            for (k, v) in src {
                match dst.get_mut(k) {
                    Some(existing) if existing.is_object() && v.is_object() => {
                        deep_merge_json(existing, v);
                    }
                    _ => {
                        dst.insert(k.clone(), v.clone());
                    }
                }
            }
        }
        (dst, src) => {
            *dst = src.clone();
        }
    }
}

/// Sets `bundle.targets` from a comma-separated `--bundle-targets` argument.
pub fn apply_bundle_targets(tauri_conf: &mut Value, raw_targets: &str) {
    let targets: Vec<Value> = raw_targets
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| Value::String(s.to_string()))
        .collect();
    if targets.is_empty() {
        return;
    }
    let root = tauri_conf.as_object_mut();
    if let Some(obj) = root {
        let bundle = obj
            .entry("bundle")
            .or_insert_with(|| Value::Object(Map::new()));
        if let Some(bundle_obj) = bundle.as_object_mut() {
            if targets.len() == 1 && targets[0] == Value::String("none".to_string()) {
                bundle_obj.insert("active".to_string(), Value::Bool(false));
            } else {
                bundle_obj.insert("targets".to_string(), Value::Array(targets));
            }
        }
    }
}

/// Wires bundled generic NSIS maintenance installer and Linux postinst cache
/// hook defaults when the user/config has not supplied overrides.
pub fn stamp_generic_installer_defaults(tauri_conf: &mut Value) {
    let Some(obj) = tauri_conf.as_object_mut() else {
        return;
    };
    let bundle = obj
        .entry("bundle")
        .or_insert_with(|| Value::Object(Map::new()));
    let Some(bundle_obj) = bundle.as_object_mut() else {
        return;
    };

    let windows = bundle_obj
        .entry("windows")
        .or_insert_with(|| Value::Object(Map::new()));
    if let Some(win_obj) = windows.as_object_mut() {
        let nsis = win_obj
            .entry("nsis")
            .or_insert_with(|| Value::Object(Map::new()));
        if let Some(nsis_obj) = nsis.as_object_mut() {
            nsis_obj
                .entry("template")
                .or_insert_with(|| Value::String("nsis/installer.nsi".to_string()));
            nsis_obj
                .entry("sidebarImage")
                .or_insert_with(|| Value::String("nsis/sidebar.bmp".to_string()));
        }
    }

    let linux = bundle_obj
        .entry("linux")
        .or_insert_with(|| Value::Object(Map::new()));
    if let Some(linux_obj) = linux.as_object_mut() {
        let deb = linux_obj
            .entry("deb")
            .or_insert_with(|| Value::Object(Map::new()));
        if let Some(deb_obj) = deb.as_object_mut() {
            deb_obj
                .entry("postInstallScript")
                .or_insert_with(|| Value::String("linux/postinst.sh".to_string()));
        }
        let rpm = linux_obj
            .entry("rpm")
            .or_insert_with(|| Value::Object(Map::new()));
        if let Some(rpm_obj) = rpm.as_object_mut() {
            rpm_obj
                .entry("postInstallScript")
                .or_insert_with(|| Value::String("linux/postinst.sh".to_string()));
        }
    }
}

const EXCLUDED_TEMPLATE_DIRS: &[&str] = &["node_modules", "target", "gen", ".git"];

/// Stamps Tauri v2 installer language configuration (`bundle.windows.nsis.languages`
/// and `displayLanguageSelector`) from a comma-separated `--lang` value.
/// Individual custom `maint*` LangStrings can still be overridden per language
/// via Tauri's `bundle.windows.nsis.customLanguageFiles`.
pub fn stamp_installer_languages(tauri_conf: &mut Value, raw_languages: &str) {
    let langs: Vec<String> = raw_languages
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect();
    if langs.is_empty() {
        return;
    }
    let Some(obj) = tauri_conf.as_object_mut() else {
        return;
    };
    let bundle = obj
        .entry("bundle")
        .or_insert_with(|| Value::Object(Map::new()));
    let Some(bundle_obj) = bundle.as_object_mut() else {
        return;
    };
    let windows = bundle_obj
        .entry("windows")
        .or_insert_with(|| Value::Object(Map::new()));
    if let Some(win_obj) = windows.as_object_mut() {
        let nsis = win_obj
            .entry("nsis")
            .or_insert_with(|| Value::Object(Map::new()));
        if let Some(nsis_obj) = nsis.as_object_mut() {
            let show_selector = langs.len() > 1;
            let values = langs.into_iter().map(Value::String).collect();
            nsis_obj.insert("languages".to_string(), Value::Array(values));
            nsis_obj
                .entry("displayLanguageSelector")
                .or_insert(Value::Bool(show_selector));
        }
    }
}

/// Maps a short `--crate <id>` name to its Cargo package name inside `Taurifier-Crates`.
pub fn resolve_crate_package_name(id: &str) -> &'static str {
    match id {
        "adblock" | "taurifier-adblock" => "taurifier-adblock",
        "icon-switching" | "iconswitching" => "icon-switching",
        _ => "",
    }
}

/// Inserts missing `Taurifier-Crates` git dependency lines under `[dependencies]`
/// in a generated `src-tauri/Cargo.toml`.
pub fn stamp_taurifier_crates_deps(
    cargo_toml: &str,
    crate_ids: &[String],
    git_url: &str,
    tag: &str,
) -> Result<String, String> {
    if crate_ids.is_empty() {
        return Ok(cargo_toml.to_string());
    }
    let mut additions = Vec::new();
    for id in crate_ids {
        let pkg = resolve_crate_package_name(id);
        if pkg.is_empty() {
            return Err(format!(
                "Unknown Taurifier-Crates id \"{id}\" (supported: adblock, icon-switching)"
            ));
        }
        let dep_line = format!("{pkg} = {{ git = \"{git_url}\", tag = \"{tag}\" }}");
        if !cargo_toml.contains(&format!("{pkg} =")) {
            additions.push(dep_line);
        }
    }
    if additions.is_empty() {
        return Ok(cargo_toml.to_string());
    }
    let marker = "[dependencies]";
    if let Some(pos) = cargo_toml.find(marker) {
        let insert_at = cargo_toml[pos..]
            .find('\n')
            .map(|rel| pos + rel + 1)
            .unwrap_or(cargo_toml.len());
        let mut out = String::with_capacity(cargo_toml.len() + additions.len() * 80);
        out.push_str(&cargo_toml[..insert_at]);
        for line in additions {
            out.push_str(&line);
            out.push('\n');
        }
        out.push_str(&cargo_toml[insert_at..]);
        Ok(out)
    } else {
        Err("Generated Cargo.toml is missing [dependencies] section".to_string())
    }
}

/// Recursively copies a template directory into `dest`, skipping generated
/// build/VCS directories (`node_modules`, `target`, `gen`, `.git`).
pub fn copy_dir_recursive(src: &Path, dest: &Path) -> Result<(), String> {
    fs::create_dir_all(dest)
        .map_err(|err| format!("Failed creating {}: {err}", dest.display()))?;
    for entry in
        fs::read_dir(src).map_err(|err| format!("Failed reading {}: {err}", src.display()))?
    {
        let entry = entry.map_err(|err| format!("Failed reading dir entry: {err}"))?;
        let name = entry.file_name();
        let file_type = entry
            .file_type()
            .map_err(|err| format!("Failed statting {}: {err}", entry.path().display()))?;
        let dest_path = dest.join(&name);
        if file_type.is_dir() {
            if let Some(dir_name) = name.to_str() {
                if EXCLUDED_TEMPLATE_DIRS.contains(&dir_name) {
                    continue;
                }
            }
            copy_dir_recursive(&entry.path(), &dest_path)?;
        } else {
            fs::copy(entry.path(), &dest_path).map_err(|err| {
                format!(
                    "Failed copying {} -> {}: {err}",
                    entry.path().display(),
                    dest_path.display()
                )
            })?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn normalize_app_name_matches_typescript_hash() {
        assert_eq!(
            normalize_app_name("Trello", "https://trello.com"),
            "trello-app-679e8e"
        );
    }

    #[test]
    fn slugifies_display_names() {
        assert_eq!(slugify_binary_name("YouTube"), "youtube");
        assert_eq!(slugify_binary_name("My Cool App!"), "my-cool-app");
        assert_eq!(slugify_binary_name("123 App"), "app-123-app");
        assert_eq!(slugify_binary_name("!!!"), "app");
    }

    #[test]
    fn parses_adguard_cosmetic_and_network_rules() {
        let rules = vec![
            "! comment".to_string(),
            "##.ad-banner".to_string(),
            "example.com##.site-ad".to_string(),
            "other.com##.foreign-ad".to_string(),
            "example.com#@#.keep-me".to_string(),
            "||ads.example.net^".to_string(),
            "@@||good.example.net^".to_string(),
            "example.com##+js(hide)".to_string(),
        ];
        let parsed = parse_adguard_rules(&rules, "https://example.com/page");
        assert!(parsed.css.contains(".ad-banner{display:none!important}"));
        assert!(parsed.css.contains(".site-ad{display:none!important}"));
        assert!(!parsed.css.contains(".foreign-ad"));
        assert!(!parsed.css.contains(".keep-me"));
        assert_eq!(
            parsed.network_rules,
            vec!["||ads.example.net^", "@@||good.example.net^"]
        );
    }

    #[test]
    fn wraps_rust_raw_string_literals() {
        assert_eq!(rust_raw_string_literal("hello"), r##"r#"hello"#"##);
        let content = "a \"# b";
        let literal = rust_raw_string_literal(content);
        assert!(literal.starts_with("r##\""));
        assert!(literal.ends_with("\"##"));
        assert!(literal.contains(content));
    }

    #[test]
    fn deep_merges_config_and_stamps_generic_defaults() {
        let mut conf = json!({
            "productName": "Demo",
            "bundle": {
                "windows": { "nsis": { "template": "custom/my.nsi" } }
            }
        });
        deep_merge_json(&mut conf, &json!({ "productName": "Merged Demo" }));
        apply_bundle_targets(&mut conf, "deb, rpm");
        stamp_generic_installer_defaults(&mut conf);

        assert_eq!(conf["productName"], "Merged Demo");
        assert_eq!(conf["bundle"]["targets"], json!(["deb", "rpm"]));
        assert_eq!(
            conf["bundle"]["windows"]["nsis"]["template"],
            "custom/my.nsi"
        );
        assert_eq!(
            conf["bundle"]["windows"]["nsis"]["sidebarImage"],
            "nsis/sidebar.bmp"
        );
        assert_eq!(
            conf["bundle"]["linux"]["deb"]["postInstallScript"],
            "linux/postinst.sh"
        );
    }

    #[test]
    fn stamps_installer_languages_and_selector() {
        let mut conf = json!({ "productName": "Demo" });
        stamp_installer_languages(&mut conf, "English, Spanish, French");
        assert_eq!(
            conf["bundle"]["windows"]["nsis"]["languages"],
            json!(["English", "Spanish", "French"])
        );
        assert_eq!(
            conf["bundle"]["windows"]["nsis"]["displayLanguageSelector"],
            json!(true)
        );
    }

    #[test]
    fn stamps_taurifier_crates_git_dependencies() {
        let base = "[package]\nname = \"demo\"\n\n[dependencies]\nserde = \"1\"\n";
        let out = stamp_taurifier_crates_deps(
            base,
            &["adblock".to_string(), "icon-switching".to_string()],
            "https://github.com/HELIX-Origin-Dev/Taurifier-Crates.git",
            "v0.1.0",
        )
        .expect("stamp crates");
        assert!(out.contains(
            "taurifier-adblock = { git = \"https://github.com/HELIX-Origin-Dev/Taurifier-Crates.git\", tag = \"v0.1.0\" }"
        ));
        assert!(out.contains(
            "icon-switching = { git = \"https://github.com/HELIX-Origin-Dev/Taurifier-Crates.git\", tag = \"v0.1.0\" }"
        ));
        assert!(stamp_taurifier_crates_deps(base, &["unknown".to_string()], "https://example.com/r.git", "v0.1.0").is_err());
    }
}
