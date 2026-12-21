# stock — bundled generic installer template

The simply-bundled installer template shipped with Taurifier:
the same general layout as the `helix-modernxp` installer template
(welcome → install → finish wizard, uninstaller flow) but with a
generic, unbranded UI style and stock sidebar/header art — no HELIX
Modern-XP branding.

This is the DEFAULT installer template: used whenever no
`--installer-template` is passed and the app template provides no
paired installer — mirroring how the bundled Svelte template is the
default app template. Pass `--installer-template <name>` (e.g.
`helix-modernxp`) to override with a branded/custom installer.

Contents:
- `template.nsi` — NSIS installer template (based on Tauri's default
  installer script, MPL-2.0, tauri-apps/tauri dev branch)
- `header.bmp` (150x57), `sidebar.bmp` (164x314) — stock placeholder
  art (plain two-tone panels); replace with real art per app/template
- `hooks.nsh` — placeholder hook macros (currently empty stubs)

The branded HELIX look lives in the separate `helix-modernxp`
installer template (shared cache / templates repo), not here.
