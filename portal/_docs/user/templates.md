---
title: "Templates"
description: "App and installer templates: opt-in layouts, premade templates, and writing your own."
slug: "user/templates"
category: "User Guide"
weight: 3
---

Taurifier ships with a default Svelte app template and a generic `stock`
installer template. Everything else is **opt-in**: no template is ever
auto-applied beyond those defaults.

## App templates (`--app-template`)

Accepted values:

- **Full path** to a Tauri v2 app template directory.
- **Name** — resolved in order: `<pkg>/templates/app/<name>`,
  `<pkg>/templates/<name>`, `./templates/...`, a sibling
  `nativefier-templates` checkout, the shared cache
  (`~/.cache/taurifier/templates/app/<name>`), and finally the templates
  repository (pulled into the shared cache and read through its index).

Layout forms understood: split (`templates/app/<name>` +
`templates/installer/<name>`), bundle (`<name>/app` + `<name>/installer`),
and flat (template directory with `src-tauri/` at its root).

Any Tauri v2 frontend framework works in a premade/user template (React,
Vue, Svelte, vanilla…); only the bundled default template is Svelte.

## Installer templates (`--installer-template`)

Custom installer UI, opt-in only. Resolution mirrors app templates under
`templates/installer/<name>`. A template directory may contain:

- `template.nsi` — full custom NSIS installer template (handlebars)
- `hooks.nsh` / `hooks.nsi` — NSIS hook macros
  (`NSIS_HOOK_PREINSTALL`, `NSIS_HOOK_POSTINSTALL`,
  `NSIS_HOOK_PREUNINSTALL`, `NSIS_HOOK_POSTUNINSTALL`,
  `NSIS_HOOK_PREFINISHPAGE`)
- `header.bmp` (150×57), `sidebar.bmp` (164×314) — installer art

The builder copies these into `src-tauri/windows/` and wires
`nsis.template` / `nsis.installerHooks` / `nsis.headerImage` /
`nsis.sidebarImage` accordingly (overridable via `--tauri-options`).

Bundled options:

- **`stock`** (default) — generic, unbranded wizard layout with stock art.
- **`helix-modernxp`** — the shared HELIX Origin Modern-XP installer
  template used by our own app templates; pass it explicitly:
  `--installer-template helix-modernxp`.

## Writing your own template

A template is any Tauri v2 project. The builder:

- copies it to a scratch workspace,
- writes `src-tauri/nativefier-options.json` (the normalized per-app
  options) and `src-tauri/src/generated_inject.rs` (concatenated
  `--inject` scripts) — your Rust opts in by reading/including them,
- stamps identity into `tauri.conf.json` (product name, version,
  identifier, installer mode/signing, your `--tauri-options` merge),
- generates the full icon set from the resolved source icon
  (`tauri icon`), and builds.

Templates use a modular structure: shared helpers for shared logic and
per-OS modules (`platform/{windows,macos,linux}`) for platform-specific
behavior, so one platform's constraints never block another.

## Premade templates

Per-site premade templates (e.g. LewdZone, nhentai, rule34video, and a
tray music player) live in the templates repository / shared cache and
are used by name, e.g. `taurifier https://lewdzone.com --app-template lewdzone`.
