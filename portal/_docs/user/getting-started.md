---
title: "Getting Started"
description: "Install Taurifier from source, wrap your first website, and understand what a build produces."
slug: "user/getting-started"
category: "User Guide"
weight: 1
---

Taurifier turns a website into a native desktop app. It is the maintained revival of the archived Nativefier (52.0.0), keeping the same command-line usage — `taurifier <targetUrl> [outputDirectory] [options]` — while building apps with **Tauri v2**: the site loads in your operating system's native webview (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux) with its stock platform user agent, inside a small native shell with tray, menus, and window options. The result is a set of platform installers plus the app binary itself.

## Status

Taurifier **`54.0.0`** (`54.0.1-rc.2` in flight) is published on GitHub Packages as `@helix-origin-dev/taurifier` — a thin zero-dependency Node wrapper that invokes the bundled per-platform native Rust builder (`taurifier-builder`) — and as release binaries/tarball on GitHub Releases; installing from a clone (below) also works. The version line continues Nativefier's (`52.0.0` → first Taurifier `53.0.0` → Rust rewrite `54.0.0`), with the full changelog history preserved.

## Requirements

- **Node.js ≥ 24 (LTS)** (with npm) to run the Taurifier CLI — older majors are refused at startup.
- **Rust is your own.** Taurifier builds with your existing rustup/cargo installation, resolved exactly as rustup resolves it (`RUSTUP_HOME`/`CARGO_HOME`, else `~/.rustup` + `~/.cargo`) — it never redirects Rust homes into a builder cache and never installs Rust itself (install rustup first; the builder fails with guidance when none is found). First builds take a while (dependency compile); later builds reuse your cargo cache and are much faster.

## Launch

Install the published package (GitHub Packages registry — map the scope in your `.npmrc` and authenticate with a token carrying `read:packages`), or download the version-free `taurifier.tgz` from the GitHub Release and run `npm install -g ./taurifier.tgz`:

```bash
npm install -g @helix-origin-dev/taurifier
taurifier --version
```

Or install from a clone:

```bash
git clone https://github.com/HELIX-Origin-Dev/Taurifier.git
cd taurifier
npm install
npm run build
npm link   # optional: puts `taurifier` on your PATH
```

The clone path builds the CLI from source. Frontend scaffolds live under `template/frameworks/` (vanilla default, svelte, react, vue) on the canonical Rust core under `template/app/src-tauri/`; their dependencies are installed per-workspace at wrap time (nothing else to pre-install).

## First run

```bash
taurifier https://example.com --name Example
```

(Developers can equivalently run `node lib/cli.js https://example.com --name Example` straight from the clone — that is the developer shortcut, not the user-facing command.)

Output lands in `<output>/<Name>-tauri/` containing:

- the app binary (`.exe` on Windows),
- platform installers (`.msi` + NSIS `-setup.exe` on Windows; `.dmg`/`.app` on macOS; `.deb`/`.AppImage`/`.rpm` on Linux).

Run the binary directly, or distribute the installers.

## Configuration

Icon resolution order: your `--icon` source image → the icons catalogue (`taurifier-icons`) → the site's own favicon → a bundled placeholder. Only a single **source** icon is needed: Taurifier generates every required format with `tauri icon`. A `.png` source is preferred; a Windows `.ico` also works. All other behavior is configured with CLI options — see the [CLI reference](/user/cli-reference/).

## Next steps

- Browse the [CLI reference](/user/cli-reference/) for every option.
- See [Templates](/user/templates/) for premade app/installer templates and writing your own.
- Developers: read the [architecture guide](/developer/architecture/) and use Taurifier as a library:

```ts
import { buildTaurifierApp } from 'taurifier';

await buildTaurifierApp({
  targetUrl: 'https://example.com',
  name: 'Example',
});
```

The legacy callback-style default export is also supported. Every CLI option is available through the same `RawOptions` model.
