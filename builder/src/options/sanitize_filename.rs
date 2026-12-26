//! Pure cross-OS filename sanitizer matching `src/utils/sanitizeFilename.ts`
//! and the npm `sanitize-filename` rules (reserved chars, control chars,
//! trailing dots/spaces, Windows reserved device names, 255-byte truncation).

use crate::constants::DEFAULT_APP_NAME;

const MAX_UTF8_BYTES: usize = 255;

fn is_illegal_char(ch: char) -> bool {
    matches!(ch, '/' | '?' | '<' | '>' | '\\' | ':' | '*' | '|' | '"')
}

fn is_control_char(ch: char) -> bool {
    let code = ch as u32;
    code <= 0x1f || (0x80..=0x9f).contains(&code)
}

fn is_windows_reserved_name(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or(name);
    let upper = stem.to_ascii_uppercase();
    if matches!(upper.as_str(), "CON" | "PRN" | "AUX" | "NUL") {
        return true;
    }
    if let Some(rest) = upper.strip_prefix("COM").or_else(|| upper.strip_prefix("LPT")) {
        return matches!(rest, "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9");
    }
    false
}

fn truncate_utf8_bytes(input: &str, max_bytes: usize) -> &str {
    if input.len() <= max_bytes {
        return input;
    }
    let mut end = max_bytes;
    while !input.is_char_boundary(end) {
        end -= 1;
    }
    &input[..end]
}

fn apply_base_sanitize(input: &str) -> String {
    let filtered: String = input
        .chars()
        .filter(|&ch| !is_illegal_char(ch) && !is_control_char(ch))
        .collect();

    // Strip relative-path segments composed solely of dots ("." / "..") and trailing dots/spaces.
    let collapsed = if !filtered.is_empty() && filtered.chars().all(|ch| ch == '.') {
        String::new()
    } else {
        filtered
    };
    let trimmed = collapsed.trim_end_matches(['.', ' ']);

    let without_reserved = if is_windows_reserved_name(trimmed) {
        ""
    } else {
        trimmed
    };

    truncate_utf8_bytes(without_reserved, MAX_UTF8_BYTES).to_string()
}

/// Sanitizes `filename_to_sanitize` for safe cross-platform app naming.
/// On `linux`, preserves spaces while stripping LTR/RTL marks (`\u{200e}`, `\u{200f}`) and trimming.
/// Falls back to `DEFAULT_APP_NAME` with a warning when the result is empty.
pub fn sanitize_filename(
    platform: Option<&str>,
    filename_to_sanitize: &str,
) -> (String, Option<String>) {
    let mut result = apply_base_sanitize(filename_to_sanitize);

    if platform == Some("linux") {
        result = result
            .chars()
            .filter(|ch| *ch != '\u{200e}' && *ch != '\u{200f}')
            .collect::<String>()
            .trim()
            .to_string();
    }

    if result.is_empty() {
        let warning = "Falling back to default app name as result of filename sanitization. Use flag \"--name\" to set a name".to_string();
        return (DEFAULT_APP_NAME.to_string(), Some(warning));
    }

    (result, None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_reserved_characters() {
        let (result, warn) = sanitize_filename(Some(""), "\\/?*<>:|abc");
        assert_eq!(result, "abc");
        assert!(warn.is_none());
    }

    #[test]
    fn preserves_non_ascii_characters() {
        let (result, warn) = sanitize_filename(Some(""), "\\/?*<>:|微信读书");
        assert_eq!(result, "微信读书");
        assert!(warn.is_none());
    }

    #[test]
    fn falls_back_to_default_when_only_reserved_chars() {
        let (result, warn) = sanitize_filename(Some(""), "\\/?*<>:|");
        assert_eq!(result, DEFAULT_APP_NAME);
        assert!(warn.is_some());
    }

    #[test]
    fn preserves_spaces_and_strips_bidi_marks_on_linux() {
        let (result, warn) = sanitize_filename(Some("linux"), "some \u{200e}name\u{200f} ");
        assert_eq!(result, "some name");
        assert!(warn.is_none());
    }

    #[test]
    fn preserves_spaces_on_windows_and_macos() {
        assert_eq!(sanitize_filename(Some("win32"), "My App").0, "My App");
        assert_eq!(sanitize_filename(Some("darwin"), "My App").0, "My App");
    }

    #[test]
    fn rejects_windows_device_names_and_dot_segments() {
        assert_eq!(sanitize_filename(Some("win32"), "CON").0, DEFAULT_APP_NAME);
        assert_eq!(sanitize_filename(Some("win32"), "lpt1.txt").0, DEFAULT_APP_NAME);
        assert_eq!(sanitize_filename(Some("linux"), "..").0, DEFAULT_APP_NAME);
    }

    #[test]
    fn truncates_on_utf8_char_boundary() {
        let long = "é".repeat(200);
        let (result, _) = sanitize_filename(Some("darwin"), &long);
        assert!(result.len() <= MAX_UTF8_BYTES);
        assert!(result.is_char_boundary(result.len()));
    }
}
