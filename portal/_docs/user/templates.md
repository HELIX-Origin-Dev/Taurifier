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

## Custom templates (`--template`) — advanced

`--template` is the advanced path, for proper web apps rather than site wraps: pass `--template <path>` pointing at your own template directory (containing `src-tauri/` plus your frontend) when you are building an application of your own — your frontend, your features — on Taurifier's runtime. Wrapping an existing site should use generation (the `--framework` scaffolds above) instead.

A user template replaces the bundled Taurifier template and the `--framework` scaffold: the builder still stamps your options, injects, icon and `tauri.conf.json` into it, and every other Taurifier argument still applies. The template must build on Taurifier's runtime methods for Taurifier-provided features — customize and improve them, do not replace them — and the builder enforces those runtime-wiring markers in the template's Rust sources. Templates are referenced by path only; Taurifier keeps no templates cache or templates repository.

### Self-build setup (packaging-supported pattern — not mandatory)

A `--template` build is builder-driven and needs none of this — the builder copies your template and builds it itself. The setup below is for a template that also builds *itself* (its own `build:app` script), the consuming-product pattern packaging offers and supports: Taurifier taken as a devDependency. That pattern is supported and proven, but it is **not** a requirement for templates — a self-build can equally resolve a globally installed Taurifier (including the tokenless release tarball) or plain stock Tauri tooling, since the template is a proper Tauri project. `taurifier --scaffold <path>` generates the devDependency pattern; a hand-authored template adopting it needs:

- `package.json`: `@helix-origin-dev/taurifier` in `devDependencies`, commit the lockfile, and a `"build:app": "node scripts/build-app.mjs"` script. The template also keeps its own `@tauri-apps/cli` devDependency and `tauri` script even though Taurifier bundles/satisfies the CLI internally — those dependencies are included so normal packaging (`npm run tauri build`) works with stock Tauri tooling too, Taurifier or not.
- `.npmrc`: route the scope to GitHub Packages so the devDependency installs — `@helix-origin-dev:registry=https://npm.pkg.github.com` with the token read from the `NODE_AUTH_TOKEN` environment variable (never a committed secret).
- `scripts/build-app.mjs`: your self-build entry — invoke the builder (devDependency CLI/API, or a global Taurifier) with `--template` pointing at your own project root, the stamped app identity (name, version, identifier) and your defaults baked in, forwarding `-p/--platform`, `-a/--arch` and `--bundle-targets` (and `--config <tauri-merge.json>` for e.g. CI Windows signing).

The builder warns at wrap time when a template lacks any of these (the CLI-driven build still proceeds either way; only the template's own self-build via the devDependency pattern needs them).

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
