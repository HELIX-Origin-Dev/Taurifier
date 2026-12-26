---
title: "CLI Reference"
description: "Every Taurifier 54.x command and option, verified directly against builder/src/main.rs and builder/src/options/cli.rs."
slug: "user/cli-reference"
category: "User Guide"
weight: 2
---

Taurifier **`54.x`** ships the native Rust builder (`taurifier-builder`) behind the thin `@helix-origin-dev/taurifier` Node wrapper. Flags are **single-word-first** (`--targets`, `--nobundle`, `--single`, etc.). Run `taurifier --help` for the always-current usage text.

## Commands

```text
taurifier --version
taurifier --info
taurifier --normalize <url>
taurifier --sanitize <name> [platform]
taurifier --scaffold <out> [options...]
taurifier --resolve <options...>
taurifier --build <dir> [--targets <csv>] [--debug] [--dry-run]
taurifier <targetUrl> [outputDirectory] [options...]
taurifier "<Name>" <targetUrl> [outputDirectory] [options...]
```

The classic positional forms (`<targetUrl> [outputDirectory]` and `"<Name>" <targetUrl> [outputDirectory]`) are translated to `--scaffold` internally and expand `-n` → `--name`, `-p` → `--platform`, and `-a` → `--arch`.

| Command | What it does |
| --- | --- |
| `--version`, `-v` | Print the builder version and exit |
| `--help`, `-h` | Print CLI usage and exit |
| `--info` | Print detected host platform and architecture as JSON |
| `--normalize <url>` | Normalize and print a URL (warns on stderr when adjusted) |
| `--sanitize <name> [platform]` | Sanitize an app name for safe cross-OS naming (spaces are preserved on Linux; bidi marks are stripped and trimmed) |
| `--scaffold <out>` | Prepare a Taurifier/Tauri v2 project workspace at `<out>`. Also accepts positional `<out> ["<Name>" ["<URL>"]]` |
| `--resolve <options...>` | Parse and resolve options, printing the normalized JSON without writing files |
| `--build <dir>` | Build an existing Taurifier/Tauri project directory (must contain `src-tauri/tauri.conf.json`). Accepts `--targets <csv>`, `--debug`, and `--dry-run` |

## Scaffold-specific options

| Option | What it does |
| --- | --- |
| `--feature <id>` | Apply a feature module (repeatable) |
| `--crate <id>` | Wire an opt-in companion Rust crate from `Taurifier-Crates` (repeatable) |
| `--param KEY=VALUE` | Pass a key/value parameter to applied features (repeatable) |

## Build & option flags

### App creation & identity

| Option | What it does |
| --- | --- |
| `--url <url>` | Target URL for the wrapped app |
| `--name <name>` (positional short: `-n`) | App display name (defaults to the site host when omitted) |
| `--out <dir>` | Output directory |
| `--platform <os>` (positional short: `-p`) | Target OS (`win32`, `darwin`, `linux`, `android`, `ios`; defaults to host) |
| `--arch <arch>` (positional short: `-a`) | Target CPU architecture (defaults to host) |
| `--targets <csv>` | Comma-separated Tauri bundle targets (e.g. `nsis,msi`; `dmg,app`; `deb,appimage,rpm`) |
| `--nobundle` | Skip bundle/installer generation |
| `--identifier <id>`, `--id <id>` | Reverse-domain app identifier |
| `--icon <path>` | Source icon image (`.png` preferred; `.ico` accepted). When omitted, the icon engine discovers the site's icon and falls back to the bundled Taurifier icon |
| `--version <ver>` | App version stamped into generated manifests |
| `--build <ver>` | Build version metadata |
| `--mode <mode>` | Installer scope/mode (e.g. NSIS `currentUser` or `perMachine`) |
| `--identity <id>` | macOS code-signing identity |
| `--overwrite` | Allow overwriting an existing output directory |
| `--portable` | Keep app data alongside the app folder |
| `--catalogue <id>`, `--catalog <id>` | Apply a catalogue profile from `taurifier-catalog` |
| `--options <file>` | JSON options file merged under explicit CLI flags |
| `--config <file>` | Tauri merge config JSON merged over `tauri.conf.json` |
| `--template <path>` | Custom app template directory containing `src-tauri/` plus frontend |
| `--framework <name>` | Frontend scaffold (`vanilla` default, `svelte`, `react`, `vue`) |

### Window & shell

| Option | What it does |
| --- | --- |
| `--width <px>`, `--height <px>` | Initial window size |
| `--x <px>`, `--y <px>` | Initial window position |
| `--zoom <factor>` | Initial zoom factor (float) |
| `--background <color>` | Initial window background color |
| `--theme <mode>` | `dark`, `light`, or `system` |
| `--titlebar <style>` | `default`, `hidden`, `hiddenInset`, or `customButtonsOnHover` |
| `--tray <mode>` | `true`, `false`, or `start-in-tray` |
| `--top` | Keep window always on top |
| `--maximize` | Start maximized |
| `--fullscreen` | Start full-screen |
| `--frameless` | Hide the native window frame |
| `--menubar` | Show the menu bar |
| `--single` | Enforce a single running instance |
| `--counter` | Show a badge counter from the document title |
| `--bounce` | Bounce the dock/taskbar icon on counter updates |
| `--nocontext` | Disable the webview context menu |
| `--nodevtools` | Disable DevTools |
| `--bookmarks <file>` | JSON file defining a bookmarks menu |
| `--shortcuts <file>` | JSON file defining global keyboard shortcuts |

### URL handling, network & behavior

| Option | What it does |
| --- | --- |
| `--internal <regex>` | Regex matching URLs treated as internal (stay in-app) |
| `--strict` | Exact-URL internal matching only |
| `--cloudflare` | Keep Cloudflare challenge/Turnstile/Access flows in-app |
| `--proxy <url>` | Single proxy URL |
| `--lang <locale>` | Locale passed to the webview |
| `--inject <file>` | CSS/JS file injected into pages (repeatable) |
| `--adguard <file>` | Adblock rule file layered over the built-in lists (repeatable) |
| `--extensions <path>` | Unpacked browser extension directory (repeatable; Windows/WebView2 best-effort only) |
| `--downloads <file>` | Download options JSON file |
| `--envs <json-or-value>` | Environment variables passed to the app process |
| `--clear` | Clear cached browsing data on startup |
| `--nogpu` | Disable GPU acceleration |
| `--insecure` | Ignore TLS certificate errors |

### Integration & diagnostics

| Option | What it does |
| --- | --- |
| `--protocol <schemes>` | Deep-link URL scheme(s) |
| `--autostart` | Launch at user login |
| `--updater <file>` | Tauri updater config JSON file |
| `--discord <client-id>` | Discord Rich Presence client ID |
| `--crash <url>` | Crash reporter endpoint URL |
| `--verbose` | Enable verbose logging |
| `--quiet` | Suppress non-error logging |

## Examples

```bash
# Scaffold and configure a wrapped app
taurifier --scaffold ./my-app --url https://example.com --name Example --tray true

# Classic positional syntax (maps to --scaffold internally)
taurifier "Example App" https://example.com --tray true

# Scaffold with an opt-in companion crate from Taurifier-Crates
taurifier --scaffold ./my-app --url https://example.com --crate adblock

# Build an existing project for Linux deb + AppImage (dry-run first)
taurifier --build ./my-app --targets deb,appimage --dry-run
taurifier --build ./my-app --targets deb,appimage

# Inspect resolved options JSON
taurifier --resolve --url https://example.com --name Example --theme dark
```

## Exit codes

- `0` — success (including `--help` and `--version`).
- `1` — invalid flag/value or build failure (error printed to stderr).

## Removed Nativefier options

Electron-era flags are gone with no compatibility shims: `--electron-version`, `--widevine`, `--flash`/`--flash-path`, `--chromium`, `--user-agent`, `--user-agent-honest`, `--extension`, `--browserwindow-options`, `--downloads-enabled`, `--save-as`, `--basic-auth-username`/`--basic-auth-password`, `--app-template`, `--installer-template`, `--upgrade`, `--conceal`, `--win32metadata`, `--app-copyright`, `--darwin-dark-mode-support`, `--disable-old-build-warning-yesiknowitisinsecure`.
