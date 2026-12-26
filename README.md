# Taurifier

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/HELIX-Origin-Dev/Taurifier/main/.github/branding/banners/readme-banner-1280x320-light.stamped.png">
    <img src="https://raw.githubusercontent.com/HELIX-Origin-Dev/Taurifier/main/.github/branding/banners/readme-banner-1280x320-dark.stamped.png" alt="Taurifier Banner" width="100%">
  </picture>
</p>

<p>
  <a href="https://github.com/HELIX-Origin-Dev/Taurifier/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/HELIX-Origin-Dev/Taurifier/ci.yml?branch=main&amp;label=CI&amp;style=plastic&amp;labelColor=090b12" alt="CI" height="22" /></a>
  <a href="https://taurifier.helix-origin.club/"><img src="https://img.shields.io/github/actions/workflow/status/HELIX-Origin-Dev/Taurifier/pages.yml?branch=main&amp;label=Docs&amp;style=plastic&amp;labelColor=090b12" alt="Docs" height="22" /></a>
  <a href="https://github.com/HELIX-Origin-Dev/Taurifier/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-38bdf8?style=plastic&amp;labelColor=090b12" alt="License: MIT" height="22" /></a>
</p>

**Turn any website into a native desktop app.** Taurifier is the maintained revival of the archived [Nativefier](https://github.com/nativefier/nativefier) (52.0.0) under its new name: same command-line usage and versioning system, now building apps with **Tauri v2**. Sites load in your operating system's native webview — WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux — with its stock platform user agent, inside a small native shell (tray, menus, window options).

- **Documentation:** [taurifier.helix-origin.club](https://taurifier.helix-origin.club/)
- **HELIX Origin Portal:** [www.helix-origin.club](https://www.helix-origin.club/)

> Status: The native Rust builder (`builder/`, `taurifier-builder`) is distributed as **direct per-arch binaries on GitHub Releases** (`taurifier-linux-{x64,arm64}`, `taurifier-darwin-{x64,arm64}`, `taurifier-win32-{x64,arm64}.exe`, verified by `SHA256SUMS.txt`). **GitHub Packages (npm) publishing is retired** because immutable npm package versions require every platform binary to exist before publishing, meaning a queued macOS runner could block Linux, Windows, and downstream builds. Direct release binaries keep every platform/arch independent and require no registry auth. Taurifier uses your own rustup/cargo installation directly (no Docker/Snap builds).

## Installation & usage

Download the native binary for your platform and architecture from the [latest GitHub Release](https://github.com/HELIX-Origin-Dev/Taurifier/releases/latest) (no registry authentication needed):

- **Linux:** `taurifier-linux-x64` or `taurifier-linux-arm64`
- **macOS:** `taurifier-darwin-x64` or `taurifier-darwin-arm64`
- **Windows:** `taurifier-win32-x64.exe` or `taurifier-win32-arm64.exe`

Verify the download against `SHA256SUMS.txt` on the same release, make it executable on Linux/macOS (`chmod +x taurifier-*`), and place it on your `PATH` (or point `TAURIFIER_BIN` at it):

```bash
./taurifier-linux-x64 --version
```

> **Why no GitHub Packages / npm wrapper?** Starting with the native Rust rewrite, the thin Node.js wrapper is no longer needed. Because npm/GitHub Packages versions are immutable, publishing a single multi-platform package forced every release to wait for all 6 native runners (most notably macOS queue capacity). Direct per-arch GitHub Release binaries publish independently as each runner finishes so no platform blocks another.

Or install from a clone:

```bash
git clone https://github.com/HELIX-Origin-Dev/Taurifier.git
cd taurifier
npm install
npm run build
npm link   # optional: puts `taurifier` on your PATH
```

Requirements: **Node.js ≥ 24 (LTS)** and a Rust toolchain (via rustup — Taurifier never installs Rust itself; with none found it fails with install guidance). The CLI enforces the Node floor at startup. Taurifier uses your own rustup/cargo installation exactly as rustup resolves it (`RUSTUP_HOME`/`CARGO_HOME` env, else `~/.rustup` + `~/.cargo`) and never redirects Rust homes into a builder cache. First builds are slow (dependency compile); later builds reuse your cargo cache.

```bash
taurifier 'https://web.whatsapp.com'
# developers can equivalently run: node lib/cli.js 'https://web.whatsapp.com'
```

Taurifier infers the app name (your `--name`, else the site host) and icon (your `--icon` override wins; otherwise the icon engine discovers the site's icon live from the icons repo's definitions, falling back to provider search and finally the bundled Taurifier icon), then builds the app into `src-tauri/target/build/<channel>/` (exe + loader DLLs + loose `resources/` internals, mirrored to `<output>/<Name>-tauri/`; the builder also bundles the Tauri CLI itself, so template projects take Taurifier as a devDependency and don't carry `@tauri-apps/cli` separately) and builds installers (MSI + NSIS on Windows, DMG/`.app` on macOS, DEB/AppImage/RPM on Linux) only when `--bundle-targets` is given — a portable self-contained exe is never the product, since the installer (including its Portable mode) ships the proper app structure. There are **no Docker or Snap builds of Taurifier** — the npm package, the release tarball, and the clone above are the supported install paths.

## Features

- Same CLI syntax as Nativefier: `taurifier <targetUrl> [outputDirectory] [options]`
- Tray, menus, window sizing/position, single-instance, zoom, inject CSS/JS (`--inject`)
- **Framework choice** (`--framework`: vanilla default, svelte, react, vue) for the generated app workspace — generate, then redesign freely; stock Tauri installers only when `--bundle-targets` is given
- **Per-platform template core:** cfg-gated Rust modules for windows/macos/linux/android/ios plus per-platform `Tauri.<platform>.toml` config fragments, so desktop and mobile targets build from one template without leaking each other's constraints
- **Companion Rust crates (`--crate <id>`):** opt-in companion crates from `Taurifier-Crates` wired directly into generated apps
- **Catalogue profiles** (`--catalogue <app>`): premade per-site options + inject fixes from the separate catalogue repo, via CLI or the programmatic API
- Internal/external URL routing (`--internal-urls` opt-in per site), proxy support, downloads (`--file-download-options`), deep links (`--protocol`), autostart, updater, Discord Rich Presence
- Programmatic API with full parity: `buildTaurifierApp(options)` (legacy callback style also exported)

Removed Nativefier options (Electron-era) and their replacements are listed in the [CLI reference](https://taurifier.helix-origin.club/user/cli-reference/). Notably, `--user-agent` is gone by design: the native webview serves the correct platform user agent, and overriding it breaks site trust checks.

## Examples

```bash
# Basic wrap with a name and tray
taurifier wrap https://example.com --name Example --tray true

# Custom output directory
taurifier wrap https://example.com --out ./my-app --name "Example App" --tray

# Build from a catalogue profile (options + site fixes included)
taurifier wrap https://music.youtube.com --catalogue youtube-music

# Forward native Tauri CLI commands verbatim to `cargo tauri`
taurifier build --bundles deb,appimage
taurifier dev
taurifier tauri info

# Taurifier utility commands
taurifier resolve --url https://example.com --name Example
taurifier normalize example.com
taurifier sanitize "My App" linux
taurifier crates
taurifier catalogue
```

## Migration (`54.x → 55.x`)

- **`--scaffold` is removed:** replace `taurifier --scaffold <out> --url <url>` with `taurifier wrap <url> --out <out>`.
- **Native Tauri CLI pass-through:** any standard `cargo tauri` subcommand (`init`, `dev`, `build`, `bundle`, `android`, `ios`, `migrate`, `info`, `add`, `remove`, `plugin`, `icon`, `signer`, `completions`, `permission`, `capability`) or `taurifier tauri <args...>` forwards verbatim to `cargo tauri`.
- **Direct binary distribution:** GitHub Packages / the Node.js wrapper are retired; download per-arch native binaries directly from GitHub Releases. macOS and iOS builds are manual-build-only due to runner capacity limits.

## App Catalogue Store (Planned in `55.x`)

Building an App Catalogue Store that requires **GitHub login** and creates each user's per-app repository under their **own GitHub profile**, with a **PayPal recurring monthly subscription button** (disabled initially until every listed app is verified working end-to-end):

| Tier | Price | Apps | Platforms & Support |
| --- | --- | --- | --- |
| **Tier 1** | Free | Up to `3` apps | Full update support, `1` platform per app |
| **Tier 2** | \$5 / month | Up to `5` apps | Full update support, Windows + macOS + Linux + Android + iOS _(includes notice on macOS/iOS runner capacity issues)_ |
| **Tier 3** | \$10 / month | Up to `10` apps | Same full multi-platform support as Tier 2 |

## See it in action

![Walkthrough animation](https://raw.githubusercontent.com/HELIX-Origin-Dev/Taurifier/main/.github/taurifier-walkthrough.gif)

![Example of a wrapped app in the macOS dock](https://raw.githubusercontent.com/HELIX-Origin-Dev/Taurifier/main/.github/dock-screenshot.png)

(The preview media above is carried over from upstream Nativefier — the wrapped-app experience it shows is unchanged; the new Taurifier branding kit lives under `.github/branding/` alongside it.)

## Development

```bash
npm run build        # TypeScript build (shared + src)
npm run lint
npm test             # jest unit tests on compiled lib/
cargo test --manifest-path builder/Cargo.toml   # native Rust builder tests
```

See the [developer documentation](https://taurifier.helix-origin.club/developer/architecture/) for the pipeline, template contract, and verification gate.

## History & license

Taurifier continues Nativefier's versioning and changelog from `52.0.0` (first Taurifier version: `53.0.0`); the full history is preserved in [CHANGELOG.md](https://github.com/HELIX-Origin-Dev/Taurifier/blob/main/CHANGELOG.md). MIT-licensed, as upstream was.
