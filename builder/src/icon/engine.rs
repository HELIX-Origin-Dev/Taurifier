//! Definition matching, index loading, candidate URL construction, and
//! anti-impostor domain checks for the Rust icon discovery engine.

use std::fs;
use std::path::Path;
use std::time::Duration;

use url::Url;

use crate::constants::ICONS_RAW_INDEX_URL;

use super::decode::registrable_domain;
use super::model::{IconDefinition, IconsIndex};

const HTTP_TIMEOUT: Duration = Duration::from_secs(10);

pub fn load_icons_index_from_file(path: &Path) -> Result<IconsIndex, String> {
    let content = fs::read_to_string(path)
        .map_err(|err| format!("Failed reading icons index {}: {err}", path.display()))?;
    parse_icons_index(&content)
}

pub fn parse_icons_index(json_text: &str) -> Result<IconsIndex, String> {
    let index: IconsIndex = serde_json::from_str(json_text)
        .map_err(|err| format!("Failed parsing Taurifier-Icons index.json: {err}"))?;
    if index.version != 2 {
        return Err(format!(
            "Unsupported Taurifier-Icons index version {} (expected 2)",
            index.version
        ));
    }
    Ok(index)
}

/// Fetches `Taurifier-Icons` `index.json` over strict TLS HTTPS.
pub fn fetch_icons_index() -> Result<IconsIndex, String> {
    let agent = ureq::AgentBuilder::new().timeout(HTTP_TIMEOUT).build();
    let response = agent
        .get(ICONS_RAW_INDEX_URL)
        .call()
        .map_err(|err| format!("Failed fetching icons index: {err}"))?;
    let body = response
        .into_string()
        .map_err(|err| format!("Failed reading icons index response: {err}"))?;
    parse_icons_index(&body)
}

/// Matches a site URL/host against `index.json` `definitions[]`.
pub fn match_definition<'a>(
    definitions: &'a [IconDefinition],
    target_url: &str,
    host: &str,
) -> Option<&'a IconDefinition> {
    let lower_host = host.to_ascii_lowercase();
    let lower_url = target_url.to_ascii_lowercase();
    definitions.iter().find(|def| {
        let domain_hit = def.domains.iter().any(|dom| {
            let lower_dom = dom.to_ascii_lowercase();
            lower_host == lower_dom || lower_host.ends_with(&format!(".{lower_dom}"))
        });
        if domain_hit {
            return true;
        }
        !def.slug.is_empty() && lower_url.contains(&def.slug.to_ascii_lowercase())
    })
}

/// Verifies that `final_host` belongs to one of the definition's declared
/// registrable domains (or declared CDN domains).
pub fn is_allowed_final_host(def: &IconDefinition, final_host: &str) -> bool {
    let final_reg = registrable_domain(final_host);
    def.domains
        .iter()
        .chain(def.cdn_domains.iter())
        .any(|allowed| registrable_domain(allowed) == final_reg)
}

/// Builds ordered probe URLs: definition paths first, then generic paths.
pub fn build_candidate_urls(
    origin_url: &str,
    definition: Option<&IconDefinition>,
    generic_paths: &[String],
    max_candidates: usize,
) -> Result<Vec<String>, String> {
    let base = Url::parse(origin_url)
        .map_err(|err| format!("Invalid origin URL \"{origin_url}\": {err}"))?;
    let mut urls = Vec::new();
    let mut push_unique = |candidate: &str| {
        let resolved = if candidate.starts_with("http://") || candidate.starts_with("https://") {
            Url::parse(candidate).ok()
        } else {
            base.join(candidate).ok()
        };
        if let Some(u) = resolved {
            let s = u.to_string();
            if !urls.contains(&s) && urls.len() < max_candidates {
                urls.push(s);
            }
        }
    };

    if let Some(def) = definition {
        for p in &def.paths {
            push_unique(p);
        }
    }
    for p in generic_paths {
        push_unique(p);
    }

    Ok(urls)
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::decode::{detect_convertible_raster, is_parked_body, is_parked_host, is_svg, png_dims};
    use std::path::PathBuf;

    fn sibling_icons_index() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .and_then(Path::parent)
            .expect("taurifier sits under repos/")
            .join("taurifier-icons")
            .join("index.json")
    }

    #[test]
    fn loads_real_taurifier_icons_index_v2_when_present() {
        let path = sibling_icons_index();
        if !path.is_file() {
            return;
        }
        let index = load_icons_index_from_file(&path).expect("parse real index.json");
        assert_eq!(index.version, 2);
        assert!(index.definitions.len() >= 40);
        assert!(index.engine.min_px >= 144);

        let fb = match_definition(&index.definitions, "https://www.facebook.com/", "www.facebook.com")
            .expect("facebook definition");
        assert_eq!(fb.slug, "facebook");
        assert!(is_allowed_final_host(fb, "static.facebook.com"));
        assert!(!is_allowed_final_host(fb, "impostor-site.example"));

        let candidates = build_candidate_urls(
            "https://www.facebook.com/",
            Some(fb),
            &index.engine.generic_paths,
            8,
        )
        .expect("build candidates");
        assert!(candidates[0].contains("apple-touch-icon.png"));
    }

    #[test]
    fn detects_formats_and_parked_guards() {
        let mut fake_png = vec![0u8; 32];
        fake_png[0..8].copy_from_slice(&[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        fake_png[16..20].copy_from_slice(&512u32.to_be_bytes());
        fake_png[20..24].copy_from_slice(&256u32.to_be_bytes());
        assert_eq!(png_dims(&fake_png), Some((512, 256)));

        assert_eq!(detect_convertible_raster(b"\xff\xd8\xff\xe0"), Some("jpeg"));
        assert_eq!(detect_convertible_raster(b"RIFF\x00\x00\x00\x00WEBP"), Some("webp"));
        assert!(is_svg(b"  <?xml version=\"1.0\"?><svg></svg>"));
        assert!(is_parked_host("my-domain-forsale.example"));
        assert!(is_parked_body("This domain may be for sale!"));
        assert_eq!(registrable_domain("app.example.co.uk"), "example.co.uk");
    }
}
