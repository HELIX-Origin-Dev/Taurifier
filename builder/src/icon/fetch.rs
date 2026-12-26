//! Strict-TLS live icon candidate fetcher and verifier using `decode.rs` and
//! `engine.rs` anti-impostor checks.

use std::io::Read;
use std::time::Duration;

use url::Url;

use super::decode::{
    detect_convertible_raster, is_parked_body, is_parked_host, is_svg, largest_ico_png, png_dims,
};
use super::engine::{build_candidate_urls, is_allowed_final_host, match_definition};
use super::model::{IconDefinition, IconsIndex};

const HTTP_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_ICON_BYTES: u64 = 16 * 1024 * 1024;
const USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum IconFormat {
    Png,
    Svg,
    IcoPng,
    Raster(&'static str),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResolvedIcon {
    pub url: String,
    pub format: IconFormat,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub bytes: Vec<u8>,
}

/// Validates downloaded icon bytes against anti-impostor domain rules,
/// parked-domain markers, and minimum pixel size.
pub fn validate_icon_candidate(
    bytes: &[u8],
    final_url: &str,
    definition: Option<&IconDefinition>,
    min_px: u32,
) -> Option<ResolvedIcon> {
    let parsed = Url::parse(final_url).ok()?;
    let host = parsed.host_str()?;
    if is_parked_host(host) {
        return None;
    }
    if let Some(def) = definition {
        if !is_allowed_final_host(def, host) {
            return None;
        }
    }

    if let Some((w, h)) = png_dims(bytes) {
        if w >= min_px && h >= min_px {
            return Some(ResolvedIcon {
                url: final_url.to_string(),
                format: IconFormat::Png,
                width: Some(w),
                height: Some(h),
                bytes: bytes.to_vec(),
            });
        }
        return None;
    }

    if is_svg(bytes) {
        let head = String::from_utf8_lossy(&bytes[..bytes.len().min(2048)]);
        if is_parked_body(&head) {
            return None;
        }
        return Some(ResolvedIcon {
            url: final_url.to_string(),
            format: IconFormat::Svg,
            width: None,
            height: None,
            bytes: bytes.to_vec(),
        });
    }

    if let Some(frame) = largest_ico_png(bytes) {
        if let Some((w, h)) = png_dims(&frame) {
            if w >= min_px && h >= min_px {
                return Some(ResolvedIcon {
                    url: final_url.to_string(),
                    format: IconFormat::IcoPng,
                    width: Some(w),
                    height: Some(h),
                    bytes: frame,
                });
            }
        }
    }

    if let Some(kind) = detect_convertible_raster(bytes) {
        return Some(ResolvedIcon {
            url: final_url.to_string(),
            format: IconFormat::Raster(kind),
            width: None,
            height: None,
            bytes: bytes.to_vec(),
        });
    }

    None
}

/// Probes candidate URLs derived from `index` over strict-TLS HTTPS and returns
/// the first verified icon meeting `index.engine.min_px`.
pub fn resolve_live_icon(
    target_url: &str,
    index: &IconsIndex,
    max_candidates: usize,
) -> Result<Option<ResolvedIcon>, String> {
    let parsed = Url::parse(target_url)
        .map_err(|err| format!("Invalid target URL \"{target_url}\": {err}"))?;
    let host = parsed.host_str().unwrap_or_default();
    let definition = match_definition(&index.definitions, target_url, host);
    let candidates = build_candidate_urls(
        target_url,
        definition,
        &index.engine.generic_paths,
        max_candidates,
    )?;

    let agent = ureq::AgentBuilder::new()
        .timeout(HTTP_TIMEOUT)
        .user_agent(USER_AGENT)
        .build();

    for url in candidates {
        let Ok(response) = agent.get(&url).call() else {
            continue;
        };
        if response.status() >= 400 {
            continue;
        }
        let final_url = response.get_url().to_string();
        let mut buf = Vec::new();
        if response
            .into_reader()
            .take(MAX_ICON_BYTES)
            .read_to_end(&mut buf)
            .is_err()
        {
            continue;
        }
        if let Some(resolved) =
            validate_icon_candidate(&buf, &final_url, definition, index.engine.min_px)
        {
            return Ok(Some(resolved));
        }
    }

    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fake_png(width: u32, height: u32) -> Vec<u8> {
        let mut buf = vec![0u8; 32];
        buf[0..8].copy_from_slice(&[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        buf[16..20].copy_from_slice(&width.to_be_bytes());
        buf[20..24].copy_from_slice(&height.to_be_bytes());
        buf
    }

    #[test]
    fn validates_large_png_and_rejects_small_or_off_domain() {
        let def = IconDefinition {
            slug: "example".to_string(),
            domains: vec!["example.com".to_string()],
            paths: vec!["/apple-touch-icon.png".to_string()],
            cdn_domains: vec!["cdn.example.net".to_string()],
            note: None,
            status: None,
        };

        let ok = validate_icon_candidate(
            &fake_png(256, 256),
            "https://cdn.example.net/icon.png",
            Some(&def),
            144,
        );
        assert!(ok.is_some());

        let too_small = validate_icon_candidate(
            &fake_png(64, 64),
            "https://example.com/icon.png",
            Some(&def),
            144,
        );
        assert!(too_small.is_none());

        let off_domain = validate_icon_candidate(
            &fake_png(512, 512),
            "https://evil.other/icon.png",
            Some(&def),
            144,
        );
        assert!(off_domain.is_none());
    }
}
