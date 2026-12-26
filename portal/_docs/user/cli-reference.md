---
title: "CLI Reference"
description: "Every Taurifier command-line option, including Tauri-era additions and what replaced removed Nativefier options."
slug: "user/cli-reference"
category: "User Guide"
weight: 2
---

Usage: `taurifier <targetUrl> [outputDirectory] [options]`. The syntax is unchanged from Nativefier; the options below reflect the Tauri v2 engine. Run `taurifier --help` for the always-current list.

## Parameters

### App creation

| Option | What it does |
|---|---|
| `-a, --arch` | CPU architecture to build for (kept from Nativefier) |
| `-p, --platform` | `win32` / `darwin` / `linux` / `android` / `ios` (unspecified = host OS+arch; iOS builds require a macOS host, Android builds require the Android SDK/NDK) |
| `-n, --name` | App name (defaults to the site host name when omitted; never named after Taurifier) |
| `-i, --icon` | Override icon image (`.png` preferred; `.ico` accepted). When omitted, the icon engine discovers the site's icon live, falling back to the bundled Taurifier icon |
| `--identifier` | Reverse-domain app id (e.g. `com.example.myapp`); stable across rebuilds so upgrades keep app data. Generated from name+URL by default |
| `--overwrite` / `--no-overwrite` | Replace the output folder if it exists |
| `--portable` | Keep app data in the app folder (warning: shared builds leak logins) |
| `--bundle-targets` | Comma-separated bundle targets (e.g. `nsis,msi`; `dmg,app`; `deb,appimage,rpm`; desktop only) |
| `--skip-bundle` | Build only the app binary, no installers (desktop only) |
| `--install-mode` | NSIS scope: `currentUser` or `perMachine` |
| `--signing-identity` | macOS code-signing identity |
| `--config <path>` | Tauri merge config JSON merged over `tauri.conf.json` — same semantics as `tauri build --config` (desktop only; e.g. CI-generated Windows signing). Builder keys never live here; they use their own flags or `--options-file` |
| `--app-version` | App version (macOS/Windows only): maps to `ProductVersion` on Windows and `CFBundleShortVersionString` on macOS |
| `--build-version` | Build version (macOS/Windows only): maps to `FileVersion` on Windows and `CFBundleVersion` on macOS |
| `--global-shortcuts` | JSON file of global keyboard shortcuts |

### Frameworks & catalogue

| Option | What it does |
|---|---|
| `--framework` | Frontend scaffold for the generated workspace: `vanilla` (default, the Tauri v2 default), `svelte`, `react`, or `vue`. The generated app is yours to redesign afterwards |
| `--template <path>` | Advanced — your own app template directory (containing `src-tauri/` plus your frontend) for proper web apps of your own, not site wraps (use generation for wraps). Replaces the bundled Taurifier template and framework scaffold; the builder still stamps options, injects, icon and `tauri.conf.json` into it, and the template must build on Taurifier's runtime methods for Taurifier features — customize/improve them, do not replace them (see the [templates guide](/user/templates/)) |
| `--catalogue <app>` (alias `--catalog`) | Build from a catalogue profile (taurifier-catalog): supplies target URL, name, options and remote injects; explicit args override. Programmatic: `buildTaurifierApp({ catalogue: '<app>' })` |
| `--crate <id>` | Opt-in companion Rust crate from `Taurifier-Crates` wired into the generated app's `Cargo.toml` |
| `--options-file <path>` | JSON file of option values merged under explicit CLI args |

See the [templates guide](/user/templates/).

### Window

`--width`, `--height`, `--min-width`, `--min-height`, `--max-width`, `--max-height`, `-x`, `-y`, `--maximize`, `--full-screen`, `--always-on-top`, `--hide-window-frame`, `-m/--show-menu-bar`, `--background-color`, `--theme` (`dark`/`light`/`system` — replaces the old darwin-dark-mode flag), `--tray` (`true`/`false`/`start-in-tray`), `--single-instance`, `--disable-context-menu`, `--disable-dev-tools`, `--zoom`, `--title-bar-style` (hidden/hiddenInset), `--counter`, `--bounce`, `-f/--fast-quit`, `--bookmarks-menu`, `--process-envs`, and `--tauri-options` (a JSON object merged into the generated `tauri.conf.json` — the escape hatch replacing the old `--browserwindow-options`).

### URL handling & auth

- `--internal-urls <regex>` — URLs considered "internal" (stay in-app). Default: same registrable domain as the target, plus built-in login/auth page patterns. This is the per-site opt-in for cross-domain auth flows — catalogue profiles use it where needed instead of baked-in site patterns.
- `--strict-internal-urls` — exact-URL internal matching only.
- `--block-external-urls` — block external navigation instead of opening the system browser.
- `--proxy <url>` — single proxy URL for all traffic.
- `--proxy-rules <rules>` — Chromium-style proxy rules.
- `--browser-extensions <path>` (repeatable) — unpacked browser extension directory; best-effort on Windows/WebView2 via load-extension, ignored elsewhere (system webviews cannot load Chrome extensions generally).
- `--cloudflare` — keep Cloudflare challenge/Turnstile/Access flows in-app (challenge and Access domains treated as internal; cookies preserved by the webview). Does not bypass challenges — genuine native-webview behavior only.

### Integration

- `--protocol <schemes>` — deep-link URL scheme(s) to register (comma-separated); incoming links open in the app window.
- `--autostart` — launch at user login.
- `--updater <json>` — enable the Tauri updater, e.g. `{"endpoints":["https://example.com/latest.json"],"pubkey":"..."}`; stamped into `tauri.conf.json` with updater artifacts created at bundle time.
- `--discord-rpc <client-id>` — Discord Rich Presence showing the app name + target URL.

### Browser behavior

- `--inject <file>` (repeatable) — CSS/JS injected into every page. This is the Nativefier delivery model: custom JS injects provide extra features; UI updates are userstyles.
- `--adguard <file>` (repeatable) — ad-filter rules file layered over the built-in adblock engine lists (EasyList + EasyPrivacy + HELIX supplement). Passing any file also enables the engine.
- `--adguard-enabled` — enable the built-in adblock engine (bundled EasyList + EasyPrivacy + HELIX supplement) with no extra rule files.
- `--lang <locale>`
- `--clear-cache`, `--disk-cache-size`
- `--file-download-options <json>` — presence enables app-managed downloads, saved silently to the system Downloads folder; `{"saveAs":true}` prompts per download. Omit entirely to disable downloads.
- `--enable-es3-apis` — force WebGL 2.0 activation.
- `--disable-gpu`, `--ignore-gpu-blacklist`
- `--ignore-certificate`, `--insecure`

### Debug

`--crash-reporter <url>`, `--verbose`, `--quiet`.

## Examples

```bash
# Basic wrap with a name and tray
taurifier https://example.com --name Example --tray true

# Build from a catalogue profile (options + site fixes included)
taurifier --catalogue youtube-music

# Internal-only navigation, custom window size, single instance
taurifier https://chat.example.com --internal-urls '.*chat\.example\.com.*' --width 900 --height 700 --single-instance

# Downloads with a save prompt, React frontend scaffold
taurifier https://example.com --framework react --file-download-options '{"saveAs":true}'

# Binary only, no installers (fast iteration)
taurifier https://example.com --skip-bundle

# Android APK (requires the Android SDK/NDK)
taurifier https://example.com --platform android --arch arm64
```

## Exit codes

- `0` — success (including `--help` / `--version`).
- `1` — argument parsing failed, or the build failed (see `--verbose` logs). Template/toolchain problems also fail loudly with an actionable message rather than producing partial output.

## Removed Nativefier options and their replacements

Removed options are gone (no compatibility shims): `--electron-version`, `--widevine`, `--flash`/`--flash-path`, `--chromium`, `--user-agent`, `--user-agent-honest`, `--extension`, `--browserwindow-options`, `--downloads-enabled`, `--save-as`, `--basic-auth-username`/`--basic-auth-password`, `--app-template`, `--installer-template`, `--upgrade`, `--conceal`, `--win32metadata`, `--app-copyright`, `--darwin-dark-mode-support`, `--disable-old-build-warning-yesiknowitisinsecure`.

| Removed | Replacement |
|---|---|
| `--browserwindow-options` | `--tauri-options` |
| `--downloads-enabled` + `--save-as` | `--file-download-options <json>` (e.g. `{"saveAs":true}`) |
| `--user-agent` / `--user-agent-honest` | None — the native webview serves the correct platform UA by construction |
| `--widevine` | Platform webview CDM support (WebView2/WKWebView native DRM) |
| `--extension` | `--browser-extensions <path>` (Windows/WebView2 best-effort via load-extension; ignored elsewhere — system webviews cannot load Chrome extensions generally) |
| `--basic-auth-*` | None — system webviews handle auth challenges natively |
| `--app-template` / `--installer-template` | `--framework` scaffolds + stock Tauri installers; customize the generated workspace |
| `--upgrade` | Rebuild with the same `--identifier` (profile continuity) |
| `--darwin-dark-mode-support` | `--theme` |
