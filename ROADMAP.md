# 🗺️ Taurifier — Project Roadmap

Native web-to-app builder and scaffolding toolkit for Tauri v2 (TypeScript CLI + programmatic API over native platform webviews with stock user agents).

## 📊 Status At A Glance

| Area | Current State | Notes |
| --- | --- | --- |
| Latest Release | `53.3.0` (preparing) | Final TypeScript 53.x update; published as `@helix-origin-dev/taurifier` + release tarball |
| Engine | ✅ Live | Native Tauri v2 webviews (WebView2 / WKWebView / WebKitGTK), stock platform UA |
| Builder & API | ✅ Live | TypeScript CLI + `buildTaurifierApp`; plain Tauri `--config` merge semantics |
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
| Tauri v3 Migration | `55.x` | Expected | Track Tauri v3 API, AGP, and template changes once released |

- **Near-Term (`53.x`):**
  - Ship in-tree fixes for `--config` semantics, untouched user toolchain homes, single `template/` consolidation, and complete scaffold readiness warnings (including `.npmrc` GitHub Packages registry wiring).
- **Major Evolution (`54.x` → `55.x`):**
  - Migrate the builder orchestration layer from TypeScript to native Rust (`54.x`) so both builder and template core share the same toolchain and runtime as Tauri itself.
  - Adopt Tauri v3 (`55.x`) in step with upstream releases while keeping downstream upgrade paths predictable.
