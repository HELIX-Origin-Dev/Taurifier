---
title: "Architecture"
description: "How Taurifier turns a URL into a Tauri app: CLI pipeline, template contract, caches, and the native-webview model."
slug: "developer/architecture"
category: "Developer Guide"
weight: 1
---

## Overview

Taurifier is a Node/TypeScript CLI (and library) that generates a Tauri v2
project from a template, bakes per-app options into it, and builds it.
Generated apps load their target site directly in the platform's native
webview (WebView2 / WKWebView / WebKitGTK) with the stock platform user
agent; Electron is not involved anywhere in the current builder.

## Pipeline (`src/build/buildNativefierApp.ts`)

1. **Normalize options** (`src/options/optionsMain.ts` +
   `src/options/fields/`): defaults, platform/arch inference, name/icon
   inference (catalogue → favicon), global-shortcuts file parsing.
2. **Resolve templates**: `--app-template` (path or name; searches package
   templates, cwd templates, sibling templates repo, shared cache, then
   pulls the templates repo) split into app + paired installer dirs;
   `--installer-template` overrides the pairing. Defaults: bundled Svelte
   app template (`app/`) + bundled generic `stock` installer template
   (`templates/installer/stock/`).
3. **Ensure toolchain**: Taurifier-managed Rust homes under the shared
   cache root (`<cache>/.rustup`, `<cache>/.cargo`) — reused if working,
   bootstrapped via rustup-init if absent. Explicit user
   `RUSTUP_HOME`/`CARGO_HOME` env is respected instead. Cross targets are
   checked/installed via `rustup target add`.
4. **Prepare workspace** (`src/build/prepareTauriApp.ts`): copy template
   (excluding `node_modules`, build outputs), write
   `src-tauri/nativefier-options.json`, generate
   `src-tauri/src/generated_inject.rs` from `--inject` files, stamp
   `tauri.conf.json` (productName/version/identifier, NSIS install mode,
   signing identity, installer template/hooks/images from the installer
   template, then the user's `--tauri-options` deep-merge), and rename the
   Cargo package when the template uses our placeholder name.
5. **Install + build**: `npm install` (via npm's JS entry point, node
   invoked directly — no shell shims), `tauri icon` from the resolved
   source icon (`--fit cover`; `.ico` sources are PNG-extracted first),
   then `tauri build` with bundle targets and target triple as requested.
6. **Finalize**: copy the binary and only this product's bundles out of
   the shared cargo target dir (other apps' artifacts accumulate there);
   an empty output is a hard error, never a silent success.

Child processes are invoked without a shell (node JS entry points for
npm/Tauri CLI), and the builder guarantees its own Node directory is first
on the child PATH so npm lifecycle scripts (`node install.js`) resolve.

## Template runtime (`app/src-tauri/src/`)

- `lib.rs` — builder/plugin wiring only.
- `options.rs` — the generated options struct (single normalized options
  set consumed by every template).
- `navigation.rs` — internal/login-page routing, domain matching, Google
  auth hand-off classification.
- `window.rs` — main window creation: external target URL, init script
  (injects + zoom + context-menu suppression), navigation and
  `on_new_window` popup routing (internal popups navigate the main
  window; external open in the system browser; blocked are denied).
- `tray.rs`, `menu.rs` — tray toggle/menu and optional menu bar.
- `platform/{windows,macos,linux}.rs` — cfg-gated OS hooks (currently
  browser-args application: WebView2 supports
  `additional_browser_args`, WKWebView/WebKitGTK ignore by design).

The Svelte frontend (`app/src/`) is build-time shell/fallback only; the
main window loads the target URL directly. Remote content receives no
Tauri IPC capabilities (see `capabilities/default.json`).

## Shared cache root

`~/.cache/taurifier/` (`TAURIFIER_CACHE_DIR` override), mirroring how
Electron's cache worked: `npm/` (npm cache), `.rustup/` + `.cargo/`
(managed toolchain), `tauri-target/<lockfile-hash>/` (shared compiled
dependencies — only the app crate recompiles per wrap), `templates/`
(locally placed templates), `templates-repo/` (pulled templates repo).

## Engine history in one paragraph

The revival first modernized the Electron builder, then prototyped
embedded-Chromium frontends (CDP screencast, then OS-window embedding).
Both were removed: CDP/DevTools-protocol communication is bot-flagged and
prohibited, driving the system browser is out of scope, and Electron's
bundled-Chromium UA never matched the native platform identity services
check. Tauri v2's native webviews present the platform UA by construction,
which is what works. No legacy compatibility shims are carried: removed
options simply no longer exist (see the CLI reference for replacements).
