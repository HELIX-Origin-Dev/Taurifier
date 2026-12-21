# Hacking on Taurifier

Taurifier is the HELIX Origin revival of Nativefier (52.0.0), building apps with Tauri v2. This file is the contributor short version; the full documentation lives at <https://taurifier.helix-origin.club/>.

## Setup

```bash
git clone https://github.com/HELIX-Origin-Dev/taurifier.git
cd taurifier
npm install
npm run build
```

Requirements: Node.js ≥ 22.12. Rust is **not** a manual prerequisite: the builder bootstraps its own managed toolchain into `~/.cache/taurifier/` (`.rustup/` + `.cargo/`) on first wrap. To work on the bundled template directly (`app/`), you can also bootstrap there with `rustup` yourself — builds through the CLI always use the managed homes unless you explicitly set `RUSTUP_HOME`/`CARGO_HOME`.

## Repo layout

- `src/` — CLI + builder (TypeScript): `cli.ts` (yargs surface), `options/` (normalization + inference), `build/` (Tauri pipeline: `buildNativefierApp`, `prepareTauriApp`), `infer/` (title/icon/OS inference), `helpers/`.
- `shared/src/options/model.ts` — the `RawOptions`/`AppOptions` contract shared by CLI and programmatic API. Every option lands here first.
- `app/` — the bundled default template: Svelte frontend (`app/src/`) + Tauri shell (`app/src-tauri/`). The frontend is build-time shell/fallback only; the main window loads the target site directly in the native webview.
- `templates/installer/stock/` — bundled generic installer template (the installer default).
- `portal/` — documentation site (Obsidian theme, zero-build assembler).

## Build, lint, test

```bash
npm run build                 # tsc: shared + src (template builds at wrap time)
npm run lint
npx jest --coverage=false     # unit tests on compiled lib/
```

Tests run on compiled output in `lib/`, never directly on `src/`. Coverage collection is disabled in the Jest config (babel-plugin-istanbul crashes on Node 26).

## Wrapping a site (dev loop)

```bash
node lib/cli.js https://example.com --name Example --overwrite /tmp/example-out
```

Useful env knobs while developing:

- `TAURIFIER_CACHE_DIR` — shared cache root (default `~/.cache/taurifier/`).
- `CARGO_TARGET_DIR` — override the shared cargo target dir.
- `NATIVEFIER_TEMPLATES_REPO` — templates repo URL override.
- `CARGO_BUILD_JOBS` — parallelism cap (the dev box has ~3.7 GB RAM; `2` is safe there).

## Template development

Templates are modular: shared logic in app-level modules, OS-specific behavior only in cfg-gated `platform/{windows,macos,linux}` modules — never scattered platform branches in shared code. The builder contract (generated `nativefier-options.json`, `generated_inject.rs`, `tauri.conf.json` stamping) is documented in the [architecture guide](https://taurifier.helix-origin.club/developer/architecture/).

## Verification standards

Static checks are hygiene only. Runtime changes need a live wrap + launched binary clicked through in the real window (held open for the user). CDP attachment is prohibited for Taurifier apps (bot-flagged activity) — verify with the launched binary and real interaction, never direct-call probes alone. CI is the org lab gate (`helix-test-lab` test-matrix, `node` profile) via `.github/workflows/ci.yml`.

## Versioning

Taurifier continues Nativefier's semver from `52.0.0` (first Taurifier version `53.0.0` in `package.json` + `VERSION`). Changelog history is preserved in full: prepend new sections, never rewrite old entries. No package release until the revival is finished and premade templates are proven; distribution will be GitHub Packages (`@helix-origin-dev/taurifier`).
