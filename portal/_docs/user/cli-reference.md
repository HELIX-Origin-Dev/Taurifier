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
| `-p, --platform` | `win32` / `darwin` / `linux` (mobile targets are a follow-up) |
| `-n, --name` | App name (inferred from the page title when omitted) |
| `-i, --icon` | Source icon image (`.png` preferred; `.ico` accepted on Windows) |
| `--identifier` | Reverse-domain app id (e.g. `com.example.myapp`); stable across rebuilds so upgrades keep app data. Generated from name+URL by default |
| `--overwrite` / `--no-overwrite` | Replace the output folder if it exists |
| `--portable` | Keep app data in the app folder (warning: shared builds leak logins) |
| `--bundle-targets` | Comma-separated bundle targets (e.g. `nsis,msi`; `dmg,app`; `deb,appimage,rpm`) |
| `--skip-bundle` | Build only the app binary, no installers |
| `--install-mode` | NSIS scope: `currentUser` or `perMachine` |
| `--signing-identity` | macOS code-signing identity |
| `--global-shortcuts` | JSON file of global keyboard shortcuts |

### Templates (opt-in)

| Option | What it does |
|---|---|
| `--app-template` | App template: full path, or a name resolved via templates dirs/cache/templates repo. Default: bundled Svelte template |
| `--installer-template` | Installer template: full path or name (e.g. `helix-modernxp`). Default: bundled generic `stock` installer template |

See the [templates guide](/user/templates/).

### Window

`--width`, `--height`, `--min-width`, `--min-height`, `--max-width`, `--max-height`, `-x`, `-y`, `--maximize`, `--full-screen`, `--always-on-top`, `--hide-window-frame`, `-m/--show-menu-bar`, `--background-color`, `--tray` (`true`/`false`/`start-in-tray`), `--single-instance`, `--disable-context-menu`, `--disable-dev-tools`, `--zoom`, `--title-bar-style` (hidden/hiddenInset), `--counter`, `--bounce`, `-f/--fast-quit`, `--bookmarks-menu`, `--process-envs`, and `--tauri-options` (a JSON object merged into the generated `tauri.conf.json` — the escape hatch replacing the old `--browserwindow-options`).

### URL handling & auth

- `--internal-urls <regex>` — URLs considered "internal" (stay in-app). Default: same base domain as the target.
- `--strict-internal-urls` — exact-URL internal matching only.
- `--block-external-urls` — block external navigation instead of opening the system browser.
- `--system-browser-auth` (default on) — route Google sign-in (`accounts.google.*`) to the default browser; pass `--no-system-browser-auth` to keep it in-app. Google blocks sign-in inside embedded webviews by policy, though native-webview builds on Windows/macOS/Linux are live-verified per site.
- `--basic-auth-username` / `--basic-auth-password`
- `--proxy <url>` — single proxy URL for all traffic.
- `--proxy-rules <rules>` — Chromium-style proxy rules.

### Browser behavior

- `--inject <file>` (repeatable) — CSS/JS injected into every page
- `--lang <locale>`
- `--clear-cache`, `--disk-cache-size`
- `--downloads-enabled` — app-managed downloads (bare flag = true; `--no-downloads-enabled` disables). Silent save to the system Downloads folder.
- `--save-as` — prompt with a save dialog per download (bare flag = true; `--save-as=false` disables). Pair with `--downloads-enabled`. The download *directory* itself is a template-level runtime setting in template apps that expose one.
- `--enable-es3-apis` — force WebGL 2.0 activation.
- `--disable-gpu`, `--ignore-gpu-blacklist`
- `--ignore-certificate`, `--insecure`

## Examples

```bash
# Basic wrap with a name and tray
taurifier https://example.com --name Example --tray true

# Internal-only navigation, custom window size, single instance
taurifier https://chat.example.com --internal-urls '.*chat\.example\.com.*' --width 900 --height 700 --single-instance

# Downloads with a save prompt, custom template + installer by name
taurifier https://lewdzone.com --app-template lewdzone --installer-template helix-modernxp --downloads-enabled --save-as

# Binary only, no installers (fast iteration)
taurifier https://example.com --skip-bundle
```

## Exit codes

- `0` — success (including `--help` / `--version`).
- `1` — argument parsing failed, or the build failed (see `--verbose` logs). Template/toolchain problems also fail loudly with an actionable message rather than producing partial output.

## Removed Nativefier options and their replacements

Removed options are gone (no compatibility shims): `--electron-version`, `--widevine`, `--flash`/`--flash-path`, `--chromium`, `--user-agent`, `--user-agent-honest`, `--extension`, `--browserwindow-options`, `--file-download-options`, `--upgrade`, `--conceal`, `--win32metadata`, `--app-copyright`, `--darwin-dark-mode-support`, `--disable-old-build-warning-yesiknowitisinsecure`.

| Removed | Replacement |
|---|---|
| `--browserwindow-options` | `--tauri-options` |
| `--file-download-options` | `--downloads-enabled` + `--save-as` |
| `--user-agent` / `--user-agent-honest` | None — the native webview serves the correct platform UA by construction |
| `--widevine` | Platform webview CDM support (WebView2/WKWebView native DRM) |
| `--extension` | No unpacked-extension loading in Tauri/WebView2 (a future `--browser-extensions` toggle covers the Windows capability flag only) |
| `--upgrade` | Rebuild with the same `--identifier` (profile continuity) |
