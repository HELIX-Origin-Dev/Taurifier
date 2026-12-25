---
title: "Architecture"
description: "How Taurifier turns a URL into a Tauri app: CLI pipeline, template contract, caches, and the native-webview model."
slug: "developer/architecture"
category: "Developer Guide"
weight: 1
---

## Overview

Taurifier is a Node/TypeScript CLI (and library) whose scripted core generates a Tauri v2 webapp for the target site with exactly the features the args specify, then builds it. Generated apps load their target site directly in the platform's native webview (WebView2 / WKWebView / WebKitGTK) with the stock platform user agent; Electron is not involved anywhere in the current builder. There are no bundled app templates: one canonical Rust core plus scripted frontend scaffolds (`--framework`).

## Pipeline (`src/build/buildTaurifierApp.ts`)

1. **Normalize options** (`src/options/optionsMain.ts` + `src/options/fields/`): defaults, platform/arch inference, name/icon inference (catalogue → favicon), global-shortcuts file parsing.
2. **Resolve recipes**: `--catalog <id>` / `--options-file <path>` merge curated options + injects under explicit CLI args. One template root (`template/`) carries both modes: the single canonical Rust core (`template/app/src-tauri`) serves webwrap generation (stamped with a `--framework` fragment from `template/frameworks/<name>/`, default `vanilla`, the Tauri v2 default) and `--scaffold` template projects (core + fragment copied, consuming-product files generated around them) — assembled dynamically, never duplicated. Installers are the stock Tauri v2 bundle installers.
3. **Ensure toolchain**: the user's own rustup/cargo installation as rustup resolves it (`RUSTUP_HOME`/`CARGO_HOME` env, else `~/.rustup` + `~/.cargo`; cargo found on PATH or in `$CARGO_HOME/bin`) — never redirected into the builder cache, and never installed by the builder (no bootstrap: absent toolchain fails loud with install guidance). Cross targets are checked/installed via `rustup target add`.
4. **Prepare workspace** (`src/build/prepareTauriApp.ts`): copy the Rust core (excluding `node_modules`, build outputs), stamp the `--framework` frontend scaffold, write `src-tauri/taurifier-options.json`, generate `src-tauri/src/generated_inject.rs` from `--inject` files, stamp `tauri.conf.json` (productName/version/identifier, NSIS install mode, signing identity, plugin config for deep-link/updater, then the user's `--tauri-options` deep-merge), stamp arg-gated capabilities, and rename the Cargo package from our placeholder name to the app-derived binary name.
5. **Install + build**: `npm install` (via npm's JS entry point, node invoked directly — no shell shims), `tauri icon` from the resolved source icon (`--fit cover`; `.ico` sources are PNG-extracted first), then `tauri build` with bundle targets and target triple as requested.
6. **Finalize**: copy the binary and only this product's bundles out of the shared cargo target dir (other apps' artifacts accumulate there); an empty output is a hard error, never a silent success.

Child processes are invoked without a shell (node JS entry points for npm/Tauri CLI), and the builder guarantees its own Node directory is first on the child PATH so npm lifecycle scripts (`node install.js`) resolve.

## Template runtime (`template/app/src-tauri/src/`)

- `lib.rs` — builder/plugin wiring only.
- `options.rs` — the generated options struct (single normalized options set consumed by every template).
- `navigation.rs` — internal/login-page routing and domain matching. (Google sign-in stays in-app: Tauri webviews have isolated profiles, so a system-browser hand-off can never return a session to the app.)
- `window.rs` — main window creation: external target URL, init script (injects + zoom + context-menu suppression), navigation and `on_new_window` popup routing (internal popups navigate the main window; external open in the system browser; blocked are denied).
- `tray.rs`, `menu.rs` — tray toggle/menu and optional menu bar.
- `platform/{windows,macos,linux,android,ios}.rs` — cfg-gated OS hooks dispatched by `platform/mod.rs` (browser-args application: WebView2 supports `additional_browser_args`, WKWebView/WebKitGTK ignore by design; Android/iOS hooks are documented no-ops since mobile webviews expose no browser-args/title-bar surface — app-specific mobile operations belong in the consuming app's own android module additions). Per-platform bundle config lives in `Tauri.<platform>.toml` fragments merged over `tauri.conf.json` (the template enables Tauri's `config-toml` feature for this), and desktop-only builder surfaces are `cfg(desktop)`-gated so Android/iOS template builds compile.

The generated frontend (the `--framework` fragment) is build-time shell/fallback only; the main window loads the target URL directly. Remote content receives no Tauri IPC capabilities (see `capabilities/default.json`).

## Shared cache root

`~/.cache/taurifier/` (`TAURIFIER_CACHE_DIR` override), mirroring how Electron's cache worked, holding only what Taurifier itself produces: `node-modules/` (dependency trees reused across wraps, keyed by lockfile hash). The pulled templates repository was abandoned and no longer exists. Toolchains with caches of their own keep them: Rust homes stay at the user's standard rustup locations and npm keeps its own cache — neither is ever redirected into this root. Cargo's target dir likewise stays out of the cache: it is the template's own `src-tauri/target` (or an explicit `CARGO_TARGET_DIR`). The builder persists no configuration today, so there is deliberately no `~/.config/taurifier/` yet — when a persisted-settings feature ships, durable configuration goes there and disposable cache stays here.

## Engine history in one paragraph

The revival first modernized the Electron builder, then prototyped embedded-Chromium frontends (CDP screencast, then OS-window embedding). Both were removed: CDP/DevTools-protocol communication is bot-flagged and prohibited, driving the system browser is out of scope, and Electron's bundled-Chromium UA never matched the native platform identity services check. Tauri v2's native webviews present the platform UA by construction, which is what works. No legacy compatibility shims are carried: removed options simply no longer exist (see the CLI reference for replacements).

Planned direction — the official **next-major** direction (54.x, continuing Nativefier's versioning; not current work): replace the TypeScript builder — inherited from Nativefier — with a native Rust builder framework. The TS builder came first deliberately, to prove out the structure and feature set inherited from Nativefier before committing to a native implementation; the final product will be built in Rust, the same native language Tauri itself uses, which generally works better for a builder wrapped around Tauri. The swap is builder-side only: the template core under `template/app/` is already Rust, and the `template/` root assembly (core + fragment + generated consuming files) is framework-agnostic.
