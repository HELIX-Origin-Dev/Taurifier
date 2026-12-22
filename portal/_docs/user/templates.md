---
title: "Templates"
description: "Framework scaffolds: the scripted core generates your app, you redesign it freely."
slug: "user/templates"
category: "User Guide"
weight: 3
---

Taurifier does not bundle complete app templates. The builder's scripted
core generates a Tauri v2 webapp for your site with every feature your
args specify — then the generated workspace is yours to redesign (the
classic Nativefier flow).

## Framework scaffolds (`--framework`)

The frontend scaffold is chosen at generation time:

- **`vanilla`** (default) — Tauri v2's own default scaffold: plain
  HTML/JS with a tiny dev server and build copy step, no dependencies.
- **`svelte`**, **`react`**, **`vue`** — Vite scaffolds for those
  frameworks.

All four share the same canonical Rust core; only the frontend files
differ. Every scaffold ships a memory-first storage helper
(`cacheGet`/`cacheSet`/`secureGet`/`secureSet`) backed by the SQLite
persistence layer on a background worker thread.

## Custom templates (`--template`)

For your own apps, pass `--template <path>` pointing at your own template directory (containing `src-tauri/` plus your frontend). It replaces the bundled Taurifier template and the `--framework` scaffold: the builder still stamps your options, injects, icon and `tauri.conf.json` into it, and every other Taurifier argument still applies. The template must build on Taurifier's runtime methods for Taurifier-provided features — customize and improve them, do not replace them — and the builder enforces those runtime-wiring markers in the template's Rust sources.

## Installers

Installers are the stock Tauri v2 bundle installers (NSIS/MSI on
Windows, DMG/app on macOS, deb/AppImage/RPM on Linux). There is no
custom installer-template system; customize via `--tauri-options`
(the escape hatch merged into `tauri.conf.json`) in the generated app.

## Making it yours

After generation, edit the workspace freely: redesign the UI, add
features, change the frontend. The builder contract baked into the
generated app:

- `src-tauri/taurifier-options.json` — the normalized per-app options
  your args produced (read by the Rust core),
- `src-tauri/src/generated_inject.rs` — concatenated `--inject` scripts,
- stamped identity in `tauri.conf.json` (product name, version,
  identifier from your name/URL unless `--identifier` is given),
- beneficial plugins included out of the box (dialog, fs, http,
  notification, clipboard, window-state, SQLite) with local-frontend
  capabilities; arg-gated plugins (deep-link, autostart, updater)
  stamp their capabilities at build time.

Per-site working configurations (options + inject fixes) come from the
catalogue: `taurifier --catalog <id>` applies a curated entry so the
app works out of the box.
