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

- `builder/` — native Rust builder (`taurifier-builder`, shipped as `54.x`): `src/main.rs` (CLI dispatch), `src/options/` (`cli.rs`, `model.rs`, `resolve.rs`, `sanitize_filename.rs`, `normalize_url.rs`), `src/build/` (scaffold/prepare/build pipeline), `src/icon/` (icon discovery/conversion), `src/catalog/` (catalogue loader), `src/platform/`.
- `node-wrapper/` — thin zero-dependency Node wrapper published as `@helix-origin-dev/taurifier` that resolves and invokes the bundled per-platform Rust binary.
- `src/` + `shared/` — legacy 53.x TypeScript builder and `RawOptions` contract (kept for reference and JS tests).
- `template/` — single root folder carrying the templates assembled dynamically: `template/app/` is the canonical Rust core (`template/app/src-tauri/` + bundled adblock crate `template/app/adblock/`).
- `template/frameworks/<name>/` — frontend fragments (`vanilla` default, `svelte`, `react`, `vue`) stamped over the core at generation/scaffold time.
- `portal/` — documentation site (Obsidian theme, zero-build assembler).

## Build, lint, test

```bash
cargo test --manifest-path builder/Cargo.toml   # native Rust builder tests
npm run build                 # legacy TS build (shared + src)
npm run lint
npm test                      # jest unit tests on compiled lib/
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

Static checks are hygiene only. Runtime changes need a live wrap + launched binary clicked through in the real window (held open for the user). CDP attachment is prohibited for Taurifier apps (bot-flagged activity) — verify with the launched binary and real interaction, never direct-call probes alone. CI is the org lab gate (`helix-forge` test-matrix, `node` profile) via `.github/workflows/ci.yml`.

## Versioning

Taurifier continues Nativefier's semver from `52.0.0` (first Taurifier version `53.0.0`, native Rust builder `54.0.0` in `package.json` + `builder/Cargo.toml`). Changelog history is preserved in full: prepend new sections, never rewrite old entries. Releases publish `@helix-origin-dev/taurifier` to GitHub Packages and attach per-platform binaries + `SHA256SUMS.txt` on GitHub Releases.
