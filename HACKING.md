# Hacking on Taurifier

Taurifier is the HELIX Origin revival of Nativefier (52.0.0), building apps with Tauri v2. This file is the contributor short version; the full documentation lives at <https://taurifier.helix-origin.club/>.

## Setup

```bash
git clone https://github.com/HELIX-Origin-Dev/Taurifier.git
cd taurifier
npm install
npm run build
```

Requirements: Node.js ≥ 24 (LTS — 22 is end-of-life; the CLI enforces the floor at startup) and Rust (via rustup — the builder never installs it; with no toolchain found it fails with install guidance). The builder uses your own rustup/cargo installation as rustup resolves it (`RUSTUP_HOME`/`CARGO_HOME` env, else `~/.rustup` + `~/.cargo`) and never redirects Rust homes into its cache.

## Repo layout

- `src/` — CLI + builder (TypeScript): `cli.ts` (yargs surface), `options/` (normalization + inference), `build/` (Tauri pipeline: `buildTaurifierApp`, `prepareTauriApp`), `infer/` (title/icon/OS inference), `helpers/`.
- `shared/src/options/model.ts` — the `RawOptions`/`AppOptions` contract shared by CLI and programmatic API. Every option lands here first.
- `template/` — the single root folder carrying the templates for both modes, assembled dynamically: `template/app/` is the one canonical core (Rust core `template/app/src-tauri/` + bundled adblock crate `template/app/adblock/`) — webwrap generation builds directly on it, and `--scaffold` copies it as the core of a consuming-product template project and generates the surrounding files (package.json, .npmrc, build-app script). The main window loads the target site directly in the native webview.
- `template/frameworks/<name>/` — frontend fragments (`vanilla` default, `svelte`, `react`, `vue`) stamped over the core at generation/scaffold time.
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
- `CARGO_TARGET_DIR` — override cargo's target dir (default: the template's own `src-tauri/target`).
- `CARGO_BUILD_JOBS` — parallelism cap (the dev box has ~3.7 GB RAM; `2` is safe there).

## Template development

Templates are modular: shared logic in app-level modules, OS-specific behavior only in cfg-gated `platform/{windows,macos,linux}` modules — never scattered platform branches in shared code. The builder contract (generated `taurifier-options.json`, `generated_inject.rs`, `tauri.conf.json` stamping) is documented in the [architecture guide](https://taurifier.helix-origin.club/developer/architecture/).

## Verification standards

Static checks are hygiene only. Runtime changes need a live wrap + launched binary clicked through in the real window (held open for the user). CDP attachment is prohibited for Taurifier apps (bot-flagged activity) — verify with the launched binary and real interaction, never direct-call probes alone. CI is the org lab gate (`helix-test-lab` test-matrix, `node` profile) via `.github/workflows/ci.yml`.

## Versioning

Taurifier continues Nativefier's semver from `52.0.0` (first Taurifier version `53.0.0` in `package.json` + `VERSION`). Changelog history is preserved in full: prepend new sections, never rewrite old entries. No package release until the revival is finished and premade templates are proven; distribution will be GitHub Packages (`@helix-origin-dev/taurifier`).
