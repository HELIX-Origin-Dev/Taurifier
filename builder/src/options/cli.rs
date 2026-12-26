//! Single-word-first CLI option parser mapping Taurifier `54.x` flags into
//! `RawOptions`. Multi-word flags are reserved strictly for cases where a
//! single word would be ambiguous (e.g. `--dry-run`).

use super::model::{JsonOrFile, RawOptions, StringOrObject, ThemeValue, TitleBarValue, TrayValue};

/// Parses simplified `54.x` key/value CLI options into `RawOptions`.
pub fn parse_raw_options(args: &[String]) -> Result<RawOptions, String> {
    let mut opts = RawOptions::default();
    let mut idx = 0;

    let take_value = |idx: &mut usize, flag: &str| -> Result<String, String> {
        *idx += 1;
        args.get(*idx)
            .cloned()
            .ok_or_else(|| format!("Missing value after {flag}."))
    };

    while idx < args.len() {
        let flag = args[idx].as_str();
        match flag {
            "--url" => opts.target_url = Some(take_value(&mut idx, flag)?),
            "--name" => opts.name = Some(take_value(&mut idx, flag)?),
            "--catalogue" | "--catalog" => opts.catalogue = Some(take_value(&mut idx, flag)?),
            "--options" => opts.options_file = Some(take_value(&mut idx, flag)?),
            "--config" => opts.config = Some(take_value(&mut idx, flag)?),
            "--template" => opts.template = Some(take_value(&mut idx, flag)?),
            "--framework" => opts.framework = Some(take_value(&mut idx, flag)?),
            "--scaffold" => opts.scaffold = Some(take_value(&mut idx, flag)?),
            "--targets" => opts.bundle_targets = Some(take_value(&mut idx, flag)?),
            "--identifier" | "--id" => opts.identifier = Some(take_value(&mut idx, flag)?),
            "--icon" => opts.icon = Some(take_value(&mut idx, flag)?),
            "--out" => opts.out = Some(take_value(&mut idx, flag)?),
            "--platform" => opts.platform = Some(take_value(&mut idx, flag)?),
            "--arch" => opts.arch = Some(take_value(&mut idx, flag)?),
            "--version" => opts.app_version = Some(take_value(&mut idx, flag)?),
            "--build" => opts.build_version = Some(take_value(&mut idx, flag)?),
            "--background" => opts.background_color = Some(take_value(&mut idx, flag)?),
            "--lang" => opts.lang = Some(take_value(&mut idx, flag)?),
            "--proxy" => opts.proxy = Some(take_value(&mut idx, flag)?),
            "--identity" => opts.signing_identity = Some(take_value(&mut idx, flag)?),
            "--discord" => opts.discord_rpc = Some(take_value(&mut idx, flag)?),
            "--crash" => opts.crash_reporter = Some(take_value(&mut idx, flag)?),
            "--protocol" => opts.protocol = Some(take_value(&mut idx, flag)?),
            "--internal" => opts.internal_urls = Some(take_value(&mut idx, flag)?),
            "--mode" => opts.install_mode = Some(take_value(&mut idx, flag)?),
            "--envs" => {
                opts.process_envs = Some(StringOrObject::Raw(take_value(&mut idx, flag)?));
            }
            "--downloads" => {
                opts.file_download_options =
                    Some(JsonOrFile::Path(take_value(&mut idx, flag)?));
            }
            "--shortcuts" => {
                opts.global_shortcuts = Some(JsonOrFile::Path(take_value(&mut idx, flag)?));
            }
            "--bookmarks" => {
                opts.bookmarks_menu = Some(JsonOrFile::Path(take_value(&mut idx, flag)?));
            }
            "--updater" => {
                opts.updater = Some(JsonOrFile::Path(take_value(&mut idx, flag)?));
            }
            "--inject" => {
                let value = take_value(&mut idx, flag)?;
                opts.inject.get_or_insert_with(Vec::new).push(value);
            }
            "--adguard" => {
                let value = take_value(&mut idx, flag)?;
                opts.adguard.get_or_insert_with(Vec::new).push(value);
            }
            "--extensions" => {
                let value = take_value(&mut idx, flag)?;
                opts.browser_extensions
                    .get_or_insert_with(Vec::new)
                    .push(value);
            }
            "--theme" => {
                let raw = take_value(&mut idx, flag)?;
                opts.theme = Some(match raw.to_ascii_lowercase().as_str() {
                    "dark" => ThemeValue::Dark,
                    "light" => ThemeValue::Light,
                    "system" => ThemeValue::System,
                    _ => return Err(format!("Invalid --theme value \"{raw}\" (dark|light|system).")),
                });
            }
            "--titlebar" => {
                let raw = take_value(&mut idx, flag)?;
                opts.title_bar_style = Some(match raw.as_str() {
                    "default" => TitleBarValue::Default,
                    "hidden" => TitleBarValue::Hidden,
                    "hiddenInset" => TitleBarValue::HiddenInset,
                    "customButtonsOnHover" => TitleBarValue::CustomButtonsOnHover,
                    _ => return Err(format!("Invalid --titlebar value \"{raw}\".")),
                });
            }
            "--tray" => {
                let raw = take_value(&mut idx, flag)?;
                opts.tray = Some(match raw.as_str() {
                    "true" => TrayValue::True,
                    "false" => TrayValue::False,
                    "start-in-tray" => TrayValue::StartInTray,
                    _ => {
                        return Err(format!(
                            "Invalid --tray value \"{raw}\" (true|false|start-in-tray)."
                        ));
                    }
                });
            }
            "--width" => opts.width = Some(parse_i32(&take_value(&mut idx, flag)?, flag)?),
            "--height" => opts.height = Some(parse_i32(&take_value(&mut idx, flag)?, flag)?),
            "--x" => opts.x = Some(parse_i32(&take_value(&mut idx, flag)?, flag)?),
            "--y" => opts.y = Some(parse_i32(&take_value(&mut idx, flag)?, flag)?),
            "--zoom" => {
                let raw = take_value(&mut idx, flag)?;
                opts.zoom = Some(
                    raw.parse::<f64>()
                        .map_err(|err| format!("Invalid --zoom \"{raw}\": {err}"))?,
                );
            }
            "--top" => opts.always_on_top = Some(true),
            "--autostart" => opts.autostart = Some(true),
            "--bounce" => opts.bounce = Some(true),
            "--cloudflare" => opts.cloudflare = Some(true),
            "--counter" => opts.counter = Some(true),
            "--clear" => opts.clear_cache = Some(true),
            "--frameless" => opts.hide_window_frame = Some(true),
            "--fullscreen" => opts.full_screen = Some(true),
            "--insecure" => opts.insecure = Some(true),
            "--maximize" => opts.maximize = Some(true),
            "--menubar" => opts.show_menu_bar = Some(true),
            "--overwrite" => opts.overwrite = Some(true),
            "--portable" => opts.portable = Some(true),
            "--quiet" => opts.quiet = Some(true),
            "--single" => opts.single_instance = Some(true),
            "--strict" => opts.strict_internal_urls = Some(true),
            "--verbose" => opts.verbose = Some(true),
            "--nodevtools" => opts.disable_dev_tools = Some(true),
            "--nocontext" => opts.disable_context_menu = Some(true),
            "--nogpu" => opts.disable_gpu = Some(true),
            "--nobundle" => opts.skip_bundle = Some(true),
            other => return Err(format!("Unknown option \"{other}\".")),
        }
        idx += 1;
    }

    Ok(opts)
}

fn parse_i32(raw: &str, flag: &str) -> Result<i32, String> {
    raw.parse::<i32>()
        .map_err(|err| format!("Invalid {flag} \"{raw}\": {err}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_simplified_single_word_flags() {
        let args: Vec<String> = [
            "--url",
            "https://example.com",
            "--name",
            "Example",
            "--catalogue",
            "outlook",
            "--template",
            "./custom-tpl",
            "--targets",
            "deb,rpm",
            "--theme",
            "dark",
            "--tray",
            "start-in-tray",
            "--fullscreen",
            "--single",
            "--frameless",
            "--width",
            "1280",
            "--zoom",
            "1.25",
            "--inject",
            "a.js",
            "--inject",
            "b.css",
        ]
        .iter()
        .map(|s| s.to_string())
        .collect();

        let parsed = parse_raw_options(&args).expect("parse args");
        assert_eq!(parsed.target_url.as_deref(), Some("https://example.com"));
        assert_eq!(parsed.name.as_deref(), Some("Example"));
        assert_eq!(parsed.catalogue.as_deref(), Some("outlook"));
        assert_eq!(parsed.template.as_deref(), Some("./custom-tpl"));
        assert_eq!(parsed.bundle_targets.as_deref(), Some("deb,rpm"));
        assert_eq!(parsed.theme, Some(ThemeValue::Dark));
        assert_eq!(parsed.tray, Some(TrayValue::StartInTray));
        assert_eq!(parsed.full_screen, Some(true));
        assert_eq!(parsed.single_instance, Some(true));
        assert_eq!(parsed.hide_window_frame, Some(true));
        assert_eq!(parsed.width, Some(1280));
        assert_eq!(parsed.zoom, Some(1.25));
        assert_eq!(
            parsed.inject,
            Some(vec!["a.js".to_string(), "b.css".to_string()])
        );
    }

    #[test]
    fn rejects_unknown_and_invalid_enum_flags() {
        let bad = vec!["--bogus".to_string()];
        assert!(parse_raw_options(&bad).is_err());

        let bad_theme = vec!["--theme".to_string(), "purple".to_string()];
        assert!(parse_raw_options(&bad_theme).is_err());
    }
}
