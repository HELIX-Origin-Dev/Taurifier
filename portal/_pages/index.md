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
      url: https://github.com/HELIX-Origin-Dev/taurifier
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
    Options --> Templates["Resolve templates<br/>app + paired installer (opt-in)"]
    Templates --> Toolchain["Managed Rust toolchain<br/>(~/.cache/taurifier, first-build bootstrap)"]
    Toolchain --> Build["tauri build<br/>native webview, stock UA"]
    Build --> Installers["Installers + app binary<br/>Windows / macOS / Linux"]
```

> [!TIP]
> The wrapped site loads directly in your operating system's native webview with its stock platform user agent — no hidden browser, no cookie extraction, no user-agent spoofing. Sign-in, video, and downloads behave as they do in a native app window.

<p class="hx-badges">
  <a href="https://github.com/HELIX-Origin-Dev/taurifier/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/HELIX-Origin-Dev/taurifier/ci.yml?branch=main&amp;label=CI&amp;style=plastic&amp;labelColor=090b12" alt="CI" height="22" /></a>
  <a href="https://github.com/HELIX-Origin-Dev/taurifier/actions/workflows/pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/HELIX-Origin-Dev/taurifier/pages.yml?branch=main&amp;label=Docs&amp;style=plastic&amp;labelColor=090b12" alt="Docs" height="22" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-38bdf8?style=plastic&amp;labelColor=090b12" alt="License: MIT" height="22" /></a>
</p>

## Core Capabilities

| Feature | Description |
| --- | --- |
| **Same CLI** | `taurifier <targetUrl> [outputDirectory] [options]` — Nativefier's usage and versioning continue under the new name (52.0.0 → first Taurifier 53.0.0). |
| **Native Webview** | Tauri v2 on WebView2 / WKWebView / WebKitGTK with the stock platform user agent; sites load directly, with tray, menus, and window options. |
| **Templates** | Opt-in app + installer template pairing (`--app-template`, `--installer-template`); unspecified means the bundled Svelte app template and generic `stock` installer. |
| **Managed Toolchain** | Taurifier owns its Rust homes under `~/.cache/taurifier/` and bootstraps on first build — system Rust is never required or touched. |
| **Cross-Platform** | Windows, macOS, and Linux installers from one codebase, with per-OS platform modules in every template. |

## Status

Taurifier is not yet published as a package release — install it from a clone of the repository (see [Getting Started](/user/getting-started/)). See the repository `CHANGELOG.md` for the full Nativefier-to-Taurifier history and `ROADMAP.md` for the plan.

## Quick Navigation

- **[Getting Started](/user/getting-started/)** — Install Taurifier from source, wrap your first website, and understand what a build produces.
- **[CLI Reference](/user/cli-reference/)** — Every option, with Tauri-era additions and what replaced removed Nativefier options.
- **[Templates](/user/templates/)** — Opt-in app and installer templates, premade per-site templates, and writing your own.
- **[Troubleshooting](/user/troubleshooting/)** — Slow first builds, toolchain bootstrap, icons, sign-in, and clipping fixes.
- **[Architecture](/developer/architecture/)** — How Taurifier turns a URL into a Tauri app: pipeline, template contract, and caches.
- **[Testing and CI](/developer/testing-and-ci/)** — Verification gates, the org lab CI, versioning, and changelog policy.
