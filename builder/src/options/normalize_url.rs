//! Pure URL normalization matching `src/options/normalizeUrl.ts`.

use url::Url;

fn has_scheme_with_slashes(input: &str) -> bool {
    let Some(idx) = input.find("://") else {
        return false;
    };
    let scheme = &input[..idx];
    let mut chars = scheme.chars();
    let Some(first) = chars.next() else {
        return false;
    };
    first.is_ascii_alphabetic()
        && chars.all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '+' | '.' | '-'))
}

fn append_protocol(input_url: &str) -> (String, Option<String>) {
    if !has_scheme_with_slashes(input_url) {
        let with_protocol = format!("https://{input_url}");
        let warning = format!(
            "URL \"{input_url}\" lacks a protocol. Will try to parse it as HTTPS: \"{with_protocol}\". Please pass \"http://{input_url}\" if this is what you meant."
        );
        (with_protocol, Some(warning))
    } else {
        (input_url.to_string(), None)
    }
}

/// Normalizes `url_to_normalize`, prepending `https://` with a warning when no
/// explicit scheme (`<scheme>://`) is present.
pub fn normalize_url(url_to_normalize: &str) -> Result<(String, Option<String>), String> {
    let (with_protocol, warning) = append_protocol(url_to_normalize);
    let parsed = Url::parse(&with_protocol)
        .map_err(|err| format!("Your url \"{with_protocol}\" is invalid: {err}"))?;
    Ok((parsed.to_string(), warning))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_explicit_https_url() {
        let (url, warn) = normalize_url("https://example.com").expect("valid");
        assert_eq!(url, "https://example.com/");
        assert!(warn.is_none());
    }

    #[test]
    fn preserves_explicit_http_url_with_path() {
        let (url, warn) = normalize_url("http://localhost:8080/app").expect("valid");
        assert_eq!(url, "http://localhost:8080/app");
        assert!(warn.is_none());
    }

    #[test]
    fn prepends_https_with_warning_when_scheme_missing() {
        let (url, warn) = normalize_url("example.com").expect("valid");
        assert_eq!(url, "https://example.com/");
        let msg = warn.expect("expected warning");
        assert!(msg.contains("lacks a protocol"));
    }

    #[test]
    fn rejects_invalid_url() {
        let err = normalize_url("http://[invalid").expect_err("expected error");
        assert!(err.contains("is invalid"));
    }
}
