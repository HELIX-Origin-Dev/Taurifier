<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset=".github/branding/banners/readme-banner-1280x320-light.png">
    <img src=".github/branding/banners/readme-banner-1280x320-dark.png" alt="Taurifier Banner" width="100%">
  </picture>
</p>

# Taurifier

<p>
  <a href="https://taurifier.helix-origin.club/"><img src="https://img.shields.io/github/actions/workflow/status/HELIX-Origin-Dev/taurifier/pages.yml?branch=main&amp;label=Docs&amp;style=plastic&amp;labelColor=090b12" alt="Docs" height="22" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-38bdf8?style=plastic&amp;labelColor=090b12" alt="License: MIT" height="22" /></a>
</p>

**Turn any website into a native desktop app.** Taurifier is the maintained revival of the archived [Nativefier](https://github.com/nativefier/nativefier) (52.0.0) under its new name: same command-line usage and versioning system, now building apps with **Tauri v2**. Sites load in your operating system's native webview — WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux — with its stock platform user agent, inside a small native shell (tray, menus, window options).

- **Documentation:** [taurifier.helix-origin.club](https://taurifier.helix-origin.club/)
- **HELIX Origin Portal:** [www.helix-origin.club](https://www.helix-origin.club/)

> Status: the revival is in progress and **no package release is published yet** (no npm/GitHub Packages release, no Docker/Snap builds). Install from a clone below; the builder manages its own Rust toolchain and caches, so there is nothing else to set up by hand.

## Installation & usage

```bash
git clone https://github.com/HELIX-Origin-Dev/taurifier.git
cd taurifier
npm install
npm run build
npm link   # optional: puts `taurifier` on your PATH
```

Requirements: **Node.js ≥ 22.12**. Rust is bootstrapped automatically into Taurifier's own shared cache (`~/.cache/taurifier/`) on first build — you never install it manually, and a system-installed Rust is left untouched and unused by Taurifier. First builds are slow (toolchain + dependency compile); later builds reuse the shared cargo cache.

```bash
taurifier 'https://web.whatsapp.com'
# developers can equivalently run: node lib/cli.js 'https://web.whatsapp.com'
```

Taurifier infers the app name and icon (your `--icon` → icons catalogue → site favicon), then builds installers (MSI + NSIS on Windows, DMG/`.app` on macOS, DEB/AppImage/RPM on Linux) plus the raw binary into `<output>/<Name>-tauri/`. There are **no Docker or Snap builds of Taurifier** — the clone above is the supported install path.

## Features

- Same CLI syntax as Nativefier: `taurifier <targetUrl> [outputDirectory] [options]`
- Tray, menus, window sizing/position, single-instance, zoom, inject CSS/JS (`--inject`)
- Opt-in **app templates** (`--app-template`) and **installer templates** (`--installer-template`): bundled Svelte default app template and generic `stock` installer template; premade per-site templates and the shared `helix-modernxp` installer by name/path
- Internal/external URL routing, Google sign-in hand-off (`--system-browser-auth`), proxy support, downloads (`--downloads-enabled`, `--save-as`)
- Programmatic API with full parity: `buildNativefierApp(options)` (legacy callback style also exported)

Removed Nativefier options (Electron-era) and their replacements are listed in the [CLI reference](https://taurifier.helix-origin.club/user/cli-reference/). Notably, `--user-agent` is gone by design: the native webview serves the correct platform user agent, and overriding it breaks site trust checks.

## Examples

```bash
# Basic wrap with a name and tray
taurifier https://example.com --name Example --tray true

# Downloads with a save prompt, custom template + installer by name
taurifier https://lewdzone.com --app-template lewdzone --installer-template helix-modernxp --downloads-enabled --save-as

# Binary only, no installers (fast iteration)
taurifier https://example.com --skip-bundle
```

## See it in action

![Walkthrough animation](.github/nativefier-walkthrough.gif)

![Example of a wrapped app in the macOS dock](.github/dock-screenshot.png)

(The preview media above is carried over from upstream Nativefier — the wrapped-app experience it shows is unchanged; the new Taurifier branding kit lives under `.github/branding/` alongside it.)

## Development

```bash
npm run build        # TypeScript build (shared + src)
npm run lint
npx jest --coverage=false   # unit tests on compiled lib/
```

See the [developer documentation](https://taurifier.helix-origin.club/developer/architecture/) for the pipeline, template contract, and verification gate.

## History & license

Taurifier continues Nativefier's versioning and changelog from `52.0.0` (first Taurifier version: `53.0.0`); the full history is preserved in [CHANGELOG.md](CHANGELOG.md). MIT-licensed, as upstream was.
