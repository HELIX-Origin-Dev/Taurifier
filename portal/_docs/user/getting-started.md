---
title: "Getting Started"
description: "Install Taurifier from source, wrap your first website, and understand what a build produces."
slug: "user/getting-started"
category: "User Guide"
weight: 1
---

Taurifier turns a website into a native desktop app. It is the maintained revival of the archived Nativefier (52.0.0), keeping the same command-line usage — `taurifier <targetUrl> [outputDirectory] [options]` — while building apps with **Tauri v2**: the site loads in your operating system's native webview (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux) with its stock platform user agent, inside a small native shell with tray, menus, and window options. The result is a set of platform installers plus the app binary itself.

## Status

Taurifier is **not yet published as a package release**. Install it from a clone of this repository (below). The version line continues Nativefier's: `53.0.0` is the first Taurifier version, with the full changelog history preserved.

## Requirements

- **Node.js ≥ 22.12** (with npm) to run the Taurifier CLI.
- **Rust is handled for you.** On the first build, Taurifier bootstraps its own managed Rust toolchain into its shared cache (`~/.cache/taurifier/.rustup` + `~/.cache/taurifier/.cargo`) — like Electron's cache used to work. You never install Rust by hand, and a system-installed Rust (if you have one) is left untouched and unused by Taurifier. First builds take a while (toolchain + dependency compile); later builds reuse the shared cargo cache and are much faster.

## Launch

```bash
git clone https://github.com/HELIX-Origin-Dev/taurifier.git
cd taurifier
npm install
npm run build
npm link   # optional: puts `taurifier` on your PATH
```

This builds the CLI. The app template under `app/` is a Tauri v2 + Svelte project; its frontend dependencies are installed per-workspace at wrap time into the shared cache (nothing else to pre-install).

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
import { buildNativefierApp } from 'taurifier';

await buildNativefierApp({
  targetUrl: 'https://example.com',
  name: 'Example',
});
```

The legacy callback-style default export is also supported. Every CLI option is available through the same `RawOptions` model.
