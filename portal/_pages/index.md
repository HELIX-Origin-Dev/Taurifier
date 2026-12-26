---
title: "Taurifier Documentation"
description: "Taurifier turns websites into native desktop apps with Tauri v2 — user guide, CLI reference, templates guide, and developer documentation for the maintained revival of Nativefier."
permalink: /
layout: docs
book: docs
modal: false
hero:
  eyebrow: HELIX Origin • Documentation
  title: "Taurifier"
  lead: "Welcome to the documentation for Taurifier, the maintained revival of Nativefier — turn any website into a native desktop app with Tauri v2, using the same CLI usage you already know."
  actions:
    - label: "Getting Started"
      url: /user/getting-started/
      style: primary
    - label: GitHub Repository
      url: https://github.com/HELIX-Origin-Dev/Taurifier
---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="/assets/img/readme-banner-1280x320-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="/assets/img/readme-banner-1280x320-light.png" />
    <img alt="Taurifier Banner" src="/assets/img/readme-banner-1280x320-dark.png" width="100%" />
  </picture>
</p>

Welcome to the documentation for **Taurifier**, the maintained revival of the archived Nativefier (52.0.0) under its new name. Taurifier keeps Nativefier's command-line usage and versioning system (continuing from `52.0.0`, first Taurifier version `53.0.0`) while building apps with Tauri v2: sites load in your operating system's native webview — WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux — with its stock platform user agent, inside a small native shell with tray, menus, and window options.

```mermaid
flowchart LR
    CLI["taurifier &lt;url&gt; [options]<br/>(CLI or programmatic API)"] --> Options["Normalize options<br/>defaults, name/icon inference"]
    Options --> Templates["Assemble template<br/>template/app + framework fragment"]
    Templates --> Toolchain["Your Rust toolchain<br/>(rustup homes as rustup resolves them)"]
    Toolchain --> Build["tauri build<br/>native webview, stock UA"]
    Build --> Installers["Installers + app binary<br/>Windows / macOS / Linux"]
```

> [!TIP]
> The wrapped site loads directly in your operating system's native webview with its stock platform user agent — no hidden browser, no cookie extraction, no user-agent spoofing. Sign-in, video, and downloads behave as they do in a native app window.

## Core Capabilities

| Feature | Description |
| --- | --- |
| **Same CLI** | `taurifier <targetUrl> [outputDirectory] [options]` — Nativefier's usage and versioning continue under the new name (52.0.0 → first Taurifier 53.0.0). |
| **Native Webview** | Tauri v2 on WebView2 / WKWebView / WebKitGTK with the stock platform user agent; sites load directly, with tray, menus, and window options. |
| **Templates & Scaffolds** | `--framework` (`vanilla`, `svelte`, `react`, `vue`) over the canonical Rust core (`template/app/`), plus `--template <path>` and `--scaffold` for custom apps. |
| **Companion Crates** | Opt-in `--crate <id>` support for companion Rust crates from `Taurifier-Crates`. |
| **Your Toolchain** | Taurifier builds with your own rustup/cargo installation exactly as rustup resolves it — Rust homes are never redirected into a builder cache. |
| **Cross-Platform** | Windows, macOS, and Linux installers from one codebase, with per-OS platform modules in every template. |

## Status

Taurifier **`54.0.0`** (native Rust builder via thin Node wrapper) is published on GitHub Packages as `@helix-origin-dev/taurifier` and on GitHub Releases with per-platform native binaries (see [Getting Started](/user/getting-started/)). See the repository `CHANGELOG.md` for the full Nativefier-to-Taurifier history and `ROADMAP.md` for the plan.

## Quick Navigation

- **[Getting Started](/user/getting-started/)** — Install Taurifier from source, wrap your first website, and understand what a build produces.
- **[CLI Reference](/user/cli-reference/)** — Every option, with Tauri-era additions and what replaced removed Taurifier options.
- **[Templates](/user/templates/)** — Opt-in app and installer templates, premade per-site templates, and writing your own.
- **[Troubleshooting](/user/troubleshooting/)** — Slow first builds, toolchain setup, icons, sign-in, and clipping fixes.
- **[Architecture](/developer/architecture/)** — How Taurifier turns a URL into a Tauri app: pipeline, template contract, and caches.
- **[Testing and CI](/developer/testing-and-ci/)** — Verification gates, the org lab CI, versioning, and changelog policy.
