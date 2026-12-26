# 🗺️ Taurifier — Project Roadmap

Native web-to-app builder and scaffolding toolkit for Tauri v2 (native Rust builder shipped via a thin Node wrapper over native platform webviews with stock user agents).

## 📊 Status At A Glance

[![Latest Release Card](https://health.helix-origin.club/release-card/Taurifier.svg)](https://github.com/HELIX-Origin-Dev/Taurifier/releases/latest)

| Area | Current State | Notes |
| --- | --- | --- |
| Latest Release | ![Latest Release](https://img.shields.io/github/v/release/HELIX-Origin-Dev/Taurifier?style=plastic&labelColor=090b12) | Live from GitHub Releases · ![Pre-release](https://img.shields.io/github/v/release/HELIX-Origin-Dev/Taurifier?include_prereleases&label=pre-release&style=plastic&labelColor=090b12) |
| CI & Health | ![CI](https://img.shields.io/github/actions/workflow/status/HELIX-Origin-Dev/Taurifier/ci.yml?branch=main&label=CI&style=plastic&labelColor=090b12) | ![Open Issues](https://img.shields.io/github/issues/HELIX-Origin-Dev/Taurifier?style=plastic&labelColor=090b12) ![Downloads](https://img.shields.io/github/downloads/HELIX-Origin-Dev/Taurifier/total?style=plastic&labelColor=090b12) |
| Engine | ✅ Live | Native Tauri v2 webviews (WebView2 / WKWebView / WebKitGTK), stock platform UA |
| Builder & API | ✅ Live | Native Rust builder (`taurifier-builder`) + thin Node wrapper (`node-wrapper/`); plain Tauri `--config` merge semantics |
| Template System | ✅ Live | Unified `template/` root (`template/app/` Rust core + `template/frameworks/<name>/`) |
| Installers | ✅ Live | Opt-in `--bundle-targets` using stock Tauri bundles (NSIS/MSI, DMG, deb/AppImage/rpm) |

## 🧱 Builder Pipeline Architecture

```mermaid
flowchart LR
  CLI["taurifier CLI / buildTaurifierApp API"] --> Opts["Options Contract (shared/src/options/model.ts)"]
  Opts --> Asm["Template Assembly (template/app + framework fragment)"]
  Asm --> Build["Tauri Build (Native Webview, Stock UA)"]
  Build --> Out["App Binary + Opt-In Installers (--bundle-targets)"]
```

## ✅ Current State

- **Native Webview Contract:**
  - Wraps web apps strictly on native platform webviews with stock OS user agents — zero hidden-browser extraction, CDP, or UA spoofing.
- **Unified Builder & Template Modes:**
  - Supports both `--scaffold` (generates a standalone Tauri v2 project with standard `src-tauri/` + frontend layouts) and `--template <path>` (builds custom web apps directly over Taurifier runtime methods).
  - Keeps user-owned `rustup`/`cargo` and `npm` homes/caches untouched; `~/.cache/taurifier/` (`TAURIFIER_CACHE_DIR`) stores only reusable Taurifier-generated `node_modules` trees.
  - Restores `--config` to plain Tauri merge semantics, isolating builder keys under CLI flags and `--options-file`.
- **Packaging & Distribution:**
  - Ships as `@helix-origin-dev/taurifier` on GitHub Packages and as version-free release tarballs.

## 🚫 Deliberately Absent

- **Hidden-Browser / CDP Extraction & UA Spoofing:** Native webviews only.
- **System-Browser Cookie Extraction:** No driving or reading the user's installed browser.
- **Bundled Complete App Templates:** Only the canonical core and minimal framework fragments are bundled.
- **Pulled Templates Repository / Cache:** Abandoned in favor of `--template <path>` and `--scaffold`.
- **Docker / Snap Builds:** npm package, release tarball, and git clone are the supported install paths.

## 🚀 Planned Milestones & Features

| Milestone | Target | Status | Scope |
| --- | --- | --- | --- |
| Builder Fixes Release | `53.3.0` | Shipped | Node 24 LTS floor, plain `--config` merge, user-owned Rust/npm homes, unified `template/`, `.npmrc` scaffold wiring |
| Native Rust Builder | `54.0.0` | Shipped | Native Rust builder (`builder/`) shipped via the thin Node wrapper package (`node-wrapper/`) with bundled per-platform binaries and `template/app`; classic positional CLI forms retained |
| Patch Fix Release | `54.0.1` | Shipped | Linux display-name sanitization preserves spaces for `.desktop` and Wayland `app_id` matching |
| Tauri-Native CLI | `55.x` | Planned | Drop `--scaffold`; keep upstream Tauri commands (`init`, `dev`, `build`, `icon`, `info`, `android`, `ios`, `signer`, `add`, `plugin`, `migrate`, `completions`) as verbatim pass-throughs; add dedicated `taurifier wrap <url>` for web-wrapper creation |
| Tauri v3 Migration | `56.x` | Expected | Track Tauri v3 API, AGP, and template changes once released |

- **Current (`54.x`):**
  - Native Rust builder (`builder/`) and thin Node wrapper (`node-wrapper/`) share the same toolchain and runtime as Tauri itself, with opt-in companion crate support (`--crate <id>`) and preserved Linux display names.
- **Next Major (`55.x` — Tauri-Native CLI):**
  - Drop `--scaffold` and forward Tauri's own native commands (`init`, `dev`, `build`, `icon`, `info`, `android`, `ios`, `signer`, `add`, `plugin`, `migrate`, `completions`) verbatim with full upstream flag support.
  - Introduce `taurifier wrap <url>` as the dedicated web-wrapper creation command (with `--catalogue`, `--crate`, `--inject`, `--adguard`, and wrapper options), keeping Taurifier-only commands limited to capabilities Tauri does not provide (`resolve`, `normalize`, `sanitize`, `crates`, `catalogue`).
- **Following Major (`56.x` — Tauri v3):**
  - Adopt Tauri v3 (`56.x`) in step with upstream releases while keeping downstream upgrade paths predictable (tracked daily via the open `Tauri v3 Migration Tracker (56.x)` GitHub issue).
