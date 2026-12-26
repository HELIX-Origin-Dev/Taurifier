# Changelog

All notable changes to **Taurifier** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [54.0.4] - 2026-12-26

### Added

- **Package-registry README (`node-wrapper/README.md`):** dedicated changelog-focused README for GitHub Packages using a plain raw `<img>` banner (so the banner renders without `<picture>` stripping), auto-populated with the matching version's notes from `CHANGELOG.md` during `scripts/release/assemble-wrapper.sh`.

### Restored

- **Repo root `README.md`:** restored `<picture>`/`<source>` light/dark banner switching on GitHub, isolated from the published package tarball README.

## [54.0.3] - 2026-12-26

### Changed

- **Dependencies:** fix(release): stamp node-wrapper version from VERSION and bump to 54.0.2 (automated Dependabot patch release)

## [Unreleased]

## [54.0.2] - 2026-12-26

### Fixed

- **Wrapper npm publish version stamping:** `scripts/release/assemble-wrapper.sh` now stamps `node-wrapper/package.json` from `VERSION` before publishing `@helix-origin-dev/taurifier`, and `VERSION` / `node-wrapper/package.json` are bumped past `54.0.0` so GitHub Packages publishes cleanly instead of colliding with `54.0.0`.

## [54.0.1] - 2026-12-26

### Fixed

- **Linux display-name sanitization:** preserved spaces in app names on Linux (stripping only invisible bidi control characters and trimming) so generated `productName`, `.desktop` entries, and Wayland `app_id` metadata keep the expected display name.

## [54.0.0] - 2026-12-26

The native Rust builder (`builder/`, `taurifier-builder`) becomes the shipped Taurifier: the published `@helix-origin-dev/taurifier` package is now the zero-dependency Node wrapper (`node-wrapper/`) that resolves and spawns the bundled per-platform Rust binary, with the `template/app` scaffold template carried in the package.

### Breaking changes

- **CLI distribution changed:** the npm package no longer ships the TypeScript builder; `bin/taurifier` delegates to the native Rust binary (bundled per platform/arch, `TAURIFIER_BIN` env override, then PATH). Programmatic TS consumers should use the wrapper's `runTaurifier()` instead of importing the old `lib/` entry points.
- **Canonical CLI is flag-style** (`--scaffold <out> …`, `--build <dir> …`, `--resolve`, `--info`); the classic positional forms (`taurifier <targetUrl> [outputDirectory]`, name-first `"Name" <targetUrl> …`, and `--scaffold <path> ["Name" ["URL"]]`) remain supported for 53.x compatibility.

### Added

- **Per-platform release binaries:** release builds attach the wrapper tarball plus `linux`/`darwin`/`win32` × `x64`/`arm64` native binaries and `SHA256SUMS.txt`, built by the dedicated `build-{linux,macos,windows}.yml` workflows and assembled by `scripts/release/assemble-wrapper.sh`.
- **Template resolution relative to the executable:** the default `template/app` is found next to the installed package when no checkout-relative template exists.

## [53.3.0] - 2026-12-25

Final 53.x TypeScript builder update before the 54.x Rust rewrite: raises the Node.js floor to 24 LTS, unifies templates under `template/`, keeps user-owned Rust/npm homes untouched, restores plain Tauri `--config` merge semantics, and clears all ESLint/Prettier findings.

### Changed

- **Node.js floor raised to 24 LTS:** `engines.node` is now `>=24.0.0` (22 is end-of-life and no longer relied on), `@types/node` bumped to `^24`, `.nvmrc` updated, `package-lock.json` synced, and the CLI enforces the floor at startup with install guidance. Workflows already resolve `lts/*`.
- **One template root for both modes (`template/`):** the canonical core moved `app/` → `template/app/` and framework fragments `frameworks/` → `template/frameworks/`, under a single root folder carrying the templates for web wrappers and `--scaffold` webapp template projects alike — assembled dynamically (generation stamps a fragment over the core; scaffolding copies core + fragment and generates the consuming-product files), with no duplicated core copies. The abandoned pulled-templates repository (`templates-repo`) is gone from docs and code references.
- **Toolchain homes/caches are the toolchains', never a builder cache:** the builder no longer forces `RUSTUP_HOME`/`CARGO_HOME` into `~/.cache/taurifier/` (`.rustup/` + `.cargo/`) and ignores the system installation, and no longer overrides the npm cache into the Taurifier cache either. It uses the user's own rustup/cargo exactly as rustup resolves it (explicit env, else `~/.rustup` + `~/.cargo`, cargo found on PATH or in `$CARGO_HOME/bin`) and never installs Rust itself (the old auto-install bootstrap is removed — no working toolchain anywhere fails loud with rustup install guidance); npm keeps its own cache. `TAURIFIER_CACHE_DIR` (`~/.cache/taurifier/`) holds only what Taurifier itself produces (node_modules reuse).
- **`--config` restored to plain Tauri merge semantics:** the 53.2.5 consolidated build-config conflation (builder keys + a `tauri` sub-object in one invented file) is removed — `--config` again means exactly what `tauri build --config` means: a merge config merged over `tauri.conf`. Builder keys use their existing flags or `--options-file`. Consuming apps pass `-p/-a/--bundle-targets` explicitly and `--config <signing-merge.json>` for CI-generated Windows signing.
- **Lint & formatting cleanup:** resolved all ESLint type/return-type/assertion findings and formatted `src/` and `shared/` cleanly.

## [53.0.2] - 2026-12-23

### Changed

- **Dependencies:** feat(core): Taurifier bundles @tauri-apps/cli; bump 53.2.0 (automated Dependabot patch release)

## [53.0.1] - 2026-12-23

### Changed

- **Dependencies:** chore(deps-dev): bump jest and @types/jest (#5) (automated Dependabot patch release)

## [53.2.6] - 2026-12-24

### Changed

- **Canonical template PE metadata:** `app/src-tauri/tauri.conf.json` now sets bundle publisher/copyright and short/long descriptions, so scaffolded apps ship Windows binaries with complete version metadata (CompanyName/LegalCopyright populated instead of empty) alongside the productName/version-derived FileDescription/ProductVersion.

## [53.2.5] - 2026-12-24

### Added

- **Consolidated builder `--config` (desktop):** build legs pass ONE config JSON instead of a spray of flags — top-level builder keys (`platform`, `arch`, `bundleTargets`, `signingIdentity`, ...) merge under explicit CLI args, and a `tauri` sub-object carries the Tauri merge config (e.g. Windows signing `certificateThumbprint` + `timestampUrl` generated by CI from secrets, so the inner app exe is signed during bundling instead of only the outer installer afterwards). A file with neither builder keys nor a `tauri` object is treated as a plain Tauri merge config; mobile builds warn and ignore it. Generated `build-app.mjs` scripts forward `--config`.

## [53.2.4] - 2026-12-24

### Fixed

- **Builder bundle copy keeps hyphenated RPM artifacts:** the post-build bundle filter accepted only `<Product>_<version>_...` filenames, so Linux RPMs (`<Product>-<version>-<release>.<arch>.rpm`) were produced in the workspace but dropped from the output directory (NH Reader Linux x64 shipped without its `.rpm` while deb/AppImage succeeded). The filter now also accepts the `<Product>-` prefix, matching Tauri's RPM naming alongside deb/AppImage/DMG/NSIS/MSI.

## [53.2.3] - 2026-12-23

### Fixed

- **Build output root is `src-tauri/target/<channel>` (not `target/build/<channel>`):** the builder's `CARGO_TARGET_DIR` now points at `<app>/src-tauri/target`, so release/debug binaries land in the standard organized `target/release` / `target/debug` dirs — the layout standalone desktop builds already use. The canonical template's `.cargo/config.toml` target-dir redirect (the old `target/build` mechanism) is removed: a config-level redirect also hijacked standalone mobile builds, where Tauri's CLI computes the Rust library path under the standard layout and archives failed with "Library not found" (NH iOS/Android). The redirect lives only in the builder env for builder-driven desktop builds, so organized desktop output and working mobile builds coexist.

## [53.2.2] - 2026-12-23

### Fixed

- **Builder workspace install tolerates peer conflicts:** the builder's temp-workspace `npm install` now passes `--legacy-peer-deps`. Consuming templates may carry peer ranges that `npm ci` tolerates from their lockfile but a fresh install rejects (NH Reader v0.9.1 run: vite 8.4.5's optional peer `sass ^1.70.0` vs locked sass 2.2.0, an `ERESOLVE` kill in `installFrontendDeps` — the same pairing LZ shipped green via standalone builds). The builder installs the template's locked tree as-is.

## [53.2.1] - 2026-12-23

### Fixed

- **POSIX npm-cli resolution:** `npmCliScript` assumed the Windows Node install layout (`<node-dir>/node_modules/npm/bin/npm-cli.js`), which does not exist on POSIX installs where the `node` binary lives in `<prefix>/bin` and npm under `<prefix>/lib/node_modules`. Every Taurifier-native desktop leg on Linux/macOS runners died instantly with `MODULE_NOT_FOUND` before compiling (found via NH Reader v0.9.0's first Taurifier-native release run; Windows legs were unaffected because the layout coincidentally matched). Resolution now probes the platform-correct candidate locations (`npmCliCandidates`, unit-tested for both layouts).

## [53.2.0] - 2026-12-23

### Added

- **Taurifier bundles `@tauri-apps/cli`:** the CLI is now Taurifier's own dependency with builder-side fallback resolution (workspace install first, bundled copy second), so consuming templates no longer need to carry `@tauri-apps/cli` themselves — that is the point of taking Taurifier as a devDependency: it satisfies the build tooling it uses. Scaffolded templates accordingly omit `@tauri-apps/cli` (and the bare `tauri` script) from their generated `package.json`. NH keeps its copy only until its android/iOS legs migrate from standalone CLI to the builder.
- Dependabot ignore for `yargs >=18` (ESM-only; Taurifier is CommonJS and Jest cannot parse its entry — revisit with a deliberate ESM migration).

### Changed

- Jest + `@types/jest` major update via Dependabot PR (manual review path, all checks green).

## [53.1.0] - 2026-12-23

### Added

- **`--scaffold <path>`:** emits a usable Taurifier template into the given path — canonical Rust core, `adblock/` crate, `--framework` frontend, complete root `package.json` with taurifier pinned as a devDependency at the running builder's version, `VERSION`/`.gitignore`, identity frozen in `tauri.conf.json`, and a generated `scripts/build-app.mjs` with every scaffold-time arg baked in as defaults. With a target URL also given, builds from the scaffold afterwards; with none, emits and exits. Mutually exclusive with `--template`. Forms: `taurifier --scaffold <path>`, `taurifier --scaffold <path> "<Name>" "<URL>" --tray --adguard`.
- **Name-first positional form:** `taurifier "Example App" "https://www.example.com"` — a non-URL first positional is the app name (no `--name` arg needed); `--name` works in any position as before, and URL-first invocation still requires `--name` for a custom name (else the name derives from the URL).

### Changed

- **Installers are opt-in:** without `--bundle-targets` the builder produces only the loose binary (`--no-bundle`) — a portable self-contained exe is never the product, since the installer (including its Portable mode) ships the proper app structure. Release legs pass `--bundle-targets` explicitly.
- **Binary output root:** app binaries land in `src-tauri/target/build/<channel>/` (release/debug) for builder and standalone builds alike (`CARGO_TARGET_DIR` + template `.cargo/config.toml`); the release dir is assembled in place (loader DLLs + loose `resources/frontend` internals served via the runtime `app://` protocol from `resource_dir()`) and mirrored to the output directory — no new root folders outside the gitignored `target/build/`.
- **Template conf preservation:** user-template builds keep the template's `productName`/`version`/`identifier` unless the matching CLI arg is explicit (previously a derived identifier silently forked app-data identity from standalone builds). Templates' built `dist/` now passes through builder workspaces so hash-gated frontend rebuilds skip correctly.
- **`TAURIFIER_TMPDIR`** env override for builder workspace temp directories.

### Fixed

- Template Android/lib warning cleanup (unused-mut allow, `_window` rename, `to_accelerator` dead-code gate).
- Template runtime: loose-frontend `app://` protocol registered on the builder; the protocol context is a `UriSchemeContext` (not an `AppHandle`) — `ctx.app_handle()` used for resource-dir resolution.

## [53.0.4] - 2026-12-23

### Fixed

- **Template platform parity:** the canonical Rust core now carries the full per-OS module set — `platform/{windows,macos,linux,android,ios}.rs` dispatched by `platform/mod.rs` (Android/iOS hooks are documented no-ops; app-specific mobile operations belong in the consuming app's android module) — mirroring the LZ Launcher template, which gained the matching iOS module and Android hook parity in the same pass.
- **Per-platform template config:** `Tauri.{windows,macos,linux,android,ios}.toml` fragments ship in the template and the `config-toml` feature is enabled on `tauri`/`tauri-build`, so per-platform bundle icons/targets actually merge over `tauri.conf.json`; desktop-only builder surfaces (`fullscreen`, `always_on_top`, `decorations`) are gated to desktop targets.
- **Release workflow:** retired release-autofix jobs removed (the machinery stays dormant in helix-test-lab); genuine-failure reporting is unchanged.
- `.nvmrc` updated from Node 16 to 22 (matches `engines.node >=22.12.0`); removed the legacy `.npmignore` (upstream allowlist superseded by the `files` field in package.json, which is now the single source of truth for tarball contents).

## [53.0.3] - 2026-12-22

### Fixed

- README images (banner, walkthrough, dock screenshot) now use absolute raw.githubusercontent URLs so they render on the GitHub Packages package page (relative paths broke there because `.github/` is not shipped in the npm tarball).

## [53.0.2] - 2026-12-22

### Fixed

- Republish of 53.0.1 with the corrected template files (macOS `TitleBarStyle` variants, mobile `fullscreen` gate) — GitHub Packages versions are immutable, so the 53.0.1 registry tarball still contains the pre-fix template core; 53.0.2 is identical otherwise. The v53.0.1 GitHub Release tarball asset was already clobbered with the fixed code.

## [53.0.1] - 2026-12-22

### Fixed

- **Template Android builds:** desktop-only surfaces (menu, tray, global-shortcut/single-instance/window-state/autostart plugins, maximized-at-start, dock counter badge) are now `cfg(desktop)`-gated in the canonical Rust core so `--platform android` templates compile.
- **Template macOS builds:** `TitleBarStyle` import corrected to the Tauri 2.13 crate-root path (`tauri::TitleBarStyle`).

## [53.0.0] - 2026-12-22

### Breaking changes

- **Taurifier:** the archived Nativefier project (52.0.0) revived under its new name. Same versioning system and full changelog history, bumped from 52.0.0.
- **Engine swap: Electron → Tauri v2.** Built apps now load sites in the platform's native webview (WebView2 / WKWebView / WebKitGTK) with its stock platform user agent. Electron and the embedded-Chromium prototype were removed after failing to provide working Google sign-in; no CDP/browser communication is used anywhere.
- Removed options (no compat shims): `--electron-version`, `--widevine`, `--flash`/`--flash-path`, `--chromium`, `--user-agent`/`--user-agent-honest`, `--extension`, `--browserwindow-options`, `--downloads-enabled`/`--save-as`, `--basic-auth-username`/`--basic-auth-password`, `--app-template`, `--installer-template`, `--upgrade`, `--conceal`, `--win32metadata`, `--app-copyright`, `--darwin-dark-mode-support`, `--disable-old-build-warning-yesiknowitisinsecure`, `--system-browser-auth` (removed after research: Tauri webview profiles are isolated, so a system-browser sign-in can never return a session/cookies to the app — sign-in must happen in-app).

### Added

- New options: `--identifier`, `--bundle-targets`, `--skip-bundle`, `--install-mode`, `--signing-identity`, `--proxy`, `--framework` (vanilla/svelte/react/vue frontend scaffold; no bundled complete app templates), `--template <path>` (user-provided app template only — your own UI/extras built on Taurifier's runtime methods for Taurifier features, all other Taurifier args still apply), `--catalogue <id>` (premade per-app profiles), `--adguard <files>` + `--adguard-enabled` (bundled adblock engine: EasyList + EasyPrivacy + HELIX supplement built into every app), `--cloudflare`, `--browser-extensions`, `--autostart`, `--updater`, `--protocol`, `--discord-rpc`, `-p/--platform android|ios` mobile targets.
- Icon resolution is definitions-driven (taurifier-icons engine: per-site definitions → providers → bundled fallback); `--icon` remains a user override, and Tauri generates the full icon set from the single source icon.
- The builder manages its own shared cache (`~/.cache/taurifier/`): npm cache, dep-hash-keyed node_modules reuse (incremental updates, never full reinstalls of satisfied trees), one shared cargo target dir + registry, and its own bootstrapped Rust toolchain (`.rustup`/`.cargo`) — end users never install Rust manually. `--verbose` streams full build logs.
- Non-verbose progress UI (indeterminate bar on TTY, periodic heartbeats otherwise; suppressed under `--verbose`/`--quiet`).

### Changed

- Replacements: `--tauri-options` (merge into tauri.conf), `--file-download-options` (`{"saveAs":true}` prompts per download; omitting the option disables downloads), `--theme` (replaces darwin-dark-mode), platform-CDM DRM (replaces `--widevine`).
- Full dependency sweep to current versions (0 known audit vulnerabilities), ESLint 10 flat config, Jest 30, Node ≥ 22.12.

## [52.0.0] - 2023-08-25
  **[BREAKING]**
  * Update to Electron 25.7 (#1566)
  * Update to Electron 25 (#1559)

## [51.0.1] - 2023-08-04

  * `npm i` in the Dockerfile to esnure we have what we need to build + test (#1557)

## [51.0.0] - 2023-08-03
  **[BREAKING]**
  * Update Electron to 21 + Node to 16 (#1550)
  * Update link to Development Guide (#1544)

## [50.1.1] - 2023-03-27

  * Fix shrinkwrap versions back to lockfileVersion 1 (node 12)
  * Fix typo "electon" -> "electron" (#1492)

## [50.1.0] - 2023-03-24

  * Update outdated shrinkwrap files
  * Add getDisplayMedia and PipeWire support (#1477)

## [50.0.1] - 2022-11-07

* Windows: Fix "Maximize window visual glitch" (fix #1447) (PR #1448)
* External URL protocols: add zoommtg as no-confirmation (PR #1463)
* CATALOG.md: MS Teams CSS inject (PR #1469), WhatsApp native macOS look CSS (PR #1468)
* Bump default Electron from 19.0.17 to 19.1.4, with security fixe
* CI: test on 12 and **19**, now that 19 is out
* Upgrade CLI & App dependencies

## [50.0.0] - 2022-09-17

**[BREAKING]** Add validation to opening external URLs in desktop handler (fix #1459)
This will, for security, refuse loading of certain external of two kinds.
One: using dubious URL schemes, two: including nasty characters.
Blocking URLs will be accompanied by a window explaining what's going on,
and linking to a discussion thread where you can report false positives.
Hopefully not _BREAKING_ much (the behavior should now be aligned with
what browsers do), but web weirdness happens. Shout and we'll tweak.

Also,

  * Fix double-navigation to pages (fix #1452)
  * Upgrade cli+app dependencies
  * Bump default Electron to 19.0.17 (from .14), with security fixes
    - https://github.com/electron/electron/releases/tag/v19.0.15
    - https://github.com/electron/electron/releases/tag/v19.0.16
    - https://github.com/electron/electron/releases/tag/v19.0.17

## [49.0.1] - 2022-08-28

* Bump default Electron to 19.0.14 (from .10), with security fixes
    - https://github.com/electron/electron/releases/tag/v19.0.11
    - https://github.com/electron/electron/releases/tag/v19.0.12
    - https://github.com/electron/electron/releases/tag/v19.0.13
    - https://github.com/electron/electron/releases/tag/v19.0.14
* macOS: Move handling of "Universal" apps to electron-packager instead of our own thing (PR #1443)
* Upgrade cli+app dependencies

## [49.0.0] - 2022-07-30

**[BREAKING]** 49.0.0 doesn't have more breaking changes than 48.0.0, but I'm
releasing a new major release anyway to signal one particularly noteworthy
breaking change in Electron 19 that I failed to pass along to you in 48.0.0:
**The `ia32` arch (a.k.a. `i386` or `x86/32bit`) is no longer supported.**

People still running Nativefier apps on old ia32 machines, feel free to keep
passing a flag `--electron-version 18.x.y` *while it works*. Note however that
we won't be testing it, and future Nativefier versions may depend on upcoming
Electron APIs that will crash your electron18-app-packaged-by-future-Nativefier.
The deprecation is an upstream Electron decision, and there's nothing we will
do about it. Thx @TheCleric for the catch.

Also,

* macOS: Fix "main window cannot be activated" (fix #1415, PR #1417)
* Bump default Electron from 19.0.9 to [19.0.10](https://github.com/electron/electron/releases/tag/v19.0.10)
* Fix loud axios "fetch" warning (https://github.com/nativefier/gitcloud-client/pull/4)
* Fix playwright tests on Linux (#1440)
* Docker: upgraded base node-alpine image from 12 to LTS (currently 16)

## [48.0.0] - 2022-07-24

  * **[BREAKING]** Bump default Electron to 19.0.9 (from 18.3.5)

    As usual, we did our best to adapt to Electron breaking changes, but
    patches welcome to fix regressions. If unable to submit a patch,
    feel free to revert to Nativefier 47.2.1, or pass `-e 18.3.5` for a
    _temporary_ downgrade (it will work for a while, but not forever).
    Official release notes: https://www.electronjs.org/blog/electron-19-0

    Detailed release notes:

    - https://github.com/electron/electron/releases/tag/v19.0.0
    - https://github.com/electron/electron/releases/tag/v19.0.1
    - https://github.com/electron/electron/releases/tag/v19.0.2
    - https://github.com/electron/electron/releases/tag/v19.0.3
    - https://github.com/electron/electron/releases/tag/v19.0.4
    - https://github.com/electron/electron/releases/tag/v19.0.5
    - https://github.com/electron/electron/releases/tag/v19.0.6
    - https://github.com/electron/electron/releases/tag/v19.0.7
    - https://github.com/electron/electron/releases/tag/v19.0.8
    - https://github.com/electron/electron/releases/tag/v19.0.9

  * CATALOG.md: add a new recipe for using interactive buttons on Notion (PR #1430)
  * GitHub Issues: switch from "Issue templates" to new & better "Issue forms" (fix #1258) (PR #1425)
  * Maintenance: upgrade Jest, fix PlayWright tests

## [47.2.1] - 2022-06-27

  * macOS: fix incorrect "Back" keyboard shortcut (fix #1426)
  * Bump default Electron to 18.3.5 (from 18.3.1), with security fixes:
    https://github.com/electron/electron/releases/tag/v18.3.2
    https://github.com/electron/electron/releases/tag/v18.3.3
    https://github.com/electron/electron/releases/tag/v18.3.4
    https://github.com/electron/electron/releases/tag/v18.3.5
  * Update dependencies

## [47.2.0] - 2022-05-30

  * Handle `open-url` event: support "deep-linking" e.g. for mailto links (PR #1418, fix #1412)
  * Bump default Electron to 18.3.1 (from 18.2.0), with security fixes:
    https://github.com/electron/electron/releases/tag/v18.2.1
    https://github.com/electron/electron/releases/tag/v18.2.2
    https://github.com/electron/electron/releases/tag/v18.2.3
    https://github.com/electron/electron/releases/tag/v18.2.4
    https://github.com/electron/electron/releases/tag/v18.3.0
    https://github.com/electron/electron/releases/tag/v18.3.1
  * Update dependencies
  * Docs: {API, README, CATALOG}.md cleanups

## [47.1.3] - 2022-05-02

  * Auto-internal URLs: add VMWare Workspace ONE + SecurID (PR #1391, fix #1390)
  * `--counter`: accept colon character; useful for time-tracking apps with hour:min in title (PR #1378)
  * Windows: correctly set notifications name - not electron.app.YOURAPPNAME (PR #1394)
  * macOS: support "universal" architecture (fix #1384 #1398, PR #1386)
  * macOS: fix "Open In New Tab" (fix #1260, PR #1385)
  * macOS: Change "Paste and Match Style" shortcut to match Apple's HIG guidelines (PR #1387, fix #404)
  * macOS: Bump minimum macOS version from 10.9 to 10.10 (see #1404)
    This has been effectively been the case since a long time, it was just misdocumented.
    Thus, not really a breaking change, and not major-bumping.
  * CATALOG.md: add a new "General recipes" section, with one to restore app position/size (PR #1349)
  * CI: Add integration testing to the app, using Playwright (PR #1397)
  * CI: Speed it up by parallelize tasks
  * CI: Bump max tested version of Node for CI/Publish from 17 to 18
  * Update dependencies
  * Bump default Electron to 18.2.0 (from 18.0.3), with security fixes:
    https://github.com/electron/electron/releases/tag/v18.0.4
    https://github.com/electron/electron/releases/tag/v18.1.0
    https://github.com/electron/electron/releases/tag/v18.2.0

## [47.0.0] - 2022-04-10

  * **[BREAKING]** Bump default Electron to 18.0.3 (from 16.2.2)

    As usual, we did our best to adapt to Electron breaking changes in 17/18,
    but patches welcome to fix regressions. If unable to submit a patch, then
    feel free to revert to Nativefier 46.2.1 or simply pass `-e 16.2.2` .
    Release notes with breaking changes:

    - https://www.electronjs.org/blog/electron-17-0
    - https://www.electronjs.org/blog/electron-18-0

    Detailed release notes:

    - https://github.com/electron/electron/releases/tag/v17.0.0
    - https://github.com/electron/electron/releases/tag/v18.0.0
    - https://github.com/electron/electron/releases/tag/v18.0.1
    - https://github.com/electron/electron/releases/tag/v18.0.2
    - https://github.com/electron/electron/releases/tag/v18.0.3

## [46.2.1] - 2022-04-10

  * Bump default Electron to 16.2.1 (from 16.1.0), with security fixes:
    - https://github.com/electron/electron/releases/tag/v16.1.1
    - https://github.com/electron/electron/releases/tag/v16.2.0
    - https://github.com/electron/electron/releases/tag/v16.2.1
    - https://github.com/electron/electron/releases/tag/v16.2.2
  * Upgrade dependencies lockfiles

## [46.2.0] - 2022-03-20

  * Bugfix: Strip LRM and RLM in Linux names (fix #1361, PR #1365)
  * Bugfix: Remove extra whitespace in UserAgent (fix #1357, PR #1367)
  * Docs: Fix broken link in `API.md` for `conceal` flag (PR #1364)
  * Bump default Electron to 16.1.0 (from 16.0.9), with security fixes:
    - https://github.com/electron/electron/releases/tag/v16.1.0
    - https://github.com/electron/electron/releases/tag/v16.0.10
  * Upgrade dependencies lockfiles

## [46.1.1] - 2022-02-14

  * Feature: Add "copy as plain text" in edit menu (PR #1351 @abhi12299, fix #1144)
  * Bump default Electron to 16.0.9 (from 16.0.8), with security fixes
    - https://github.com/electron/electron/releases/tag/v16.0.9
  * Upgrade dependencies

## [46.1.0] - 2022-02-06

  * Add flag `--strict-internal-urls` to disable domain and subpath matching (PR #1340 @hbridge)
  * Add flag `--quiet` flag to suppress all log output (PR #1342 @Nickersoft)
  * Fix flag `--file-download-options` (PR #1350 @abhi12299, #1275)
  * Allow setting default app destination with env. var. `NATIVEFIER_APPS_DIR` (PR #1339 @mattruzzi, #1336)
  * Bump default Electron to 16.0.8, from 16.0.6
    - https://github.com/electron/electron/releases/tag/v16.0.7
    - https://github.com/electron/electron/releases/tag/v16.0.8
  * Upgrade dependencies
  * Docs:
    - CATALOG.md: Document GCal needs lying about useragent for working notifications (fix #1292)
    - API.md: Fix broken "insecurity options" link (PR #1345 @ZacharyTalis)
    - README.md: mention Snap & AUR repos
    - HACKING.md: add triage guidelines

## [46.0.4] - 2022-01-06

  * CI: (Attempt to) push tag, not unreadable SHA

## [46.0.3] - 2022-01-06

  * CI: Push Docker image to our org, not my personal account

## [46.0.2] - 2022-01-06

  * CI: Fix Docker Hub image build & push (PR #1100, thx @snpranav)

## [46.0.1] - 2022-01-06

  * Fix `--widevine` broken since 46.0.0 (thx @loxK)
  * Bump default Electron from 16.0.5 to 16.0.6
    - https://github.com/electron/electron/releases/tag/v16.0.6

## [46.0.0] - 2022-01-02

  * **[BREAKING]** Upgrade Electron from 13.6.3 & Chrome 91 to 16.0.5 & Chrome 96 (PR #1288)
    We did our best to adapt to [Electron breaking changes](https://www.electronjs.org/docs/latest/breaking-changes) in 14/15/16, but as usual,
    patches welcome to address regressions. For detailed release notes, see
    - https://github.com/electron/electron/releases/tag/v14.0.0
    - https://github.com/electron/electron/releases/tag/v15.0.0
    - https://github.com/electron/electron/releases/tag/v16.0.0
    - https://github.com/electron/electron/releases/tag/v16.0.1
    - https://github.com/electron/electron/releases/tag/v16.0.2
    - https://github.com/electron/electron/releases/tag/v16.0.3
    - https://github.com/electron/electron/releases/tag/v16.0.4
    - https://github.com/electron/electron/releases/tag/v16.0.5
  * Build/CI: use setup-node-v2 cache to speed up build

## [45.0.8] - 2021-12-06

  * Fix 45.0.7 broken because of missing "chalk" dep (fix #1324)

## [45.0.7] - 2021-12-06

  * Use userAgentFallback for user-agent injection (PR #1316)
  * Fix `--upgrade` (PR #1286)
  * Bump default Electron to 13.6.3 with fixes & security fixes
    - 13.6.3: https://github.com/electron/electron/releases/tag/v13.6.3
  * Maintenance: documentation, scripts, dependencies bumps
  * Display "we need your help" message when running CLI:

```
Hi! Nativefier is minimally maintained these days, and needs more hands.
If you have the time & motivation, help with bugfixes and maintenance is VERY welcome.
Please go to https://github.com/nativefier/nativefier and help how you can. Thanks.
```

## [45.0.6] - 2021-11-22

  * Fix notifications (PR #1308)
  * Fix icon conversion scripts broken on recent macOS (fix #1277)
  * Bump default Electron to 13.6.2, with bug fixes & security fixes
    - 13.6.2: https://github.com/electron/electron/releases/tag/v13.6.2
  * Maintenance: bump CI Nodejs to 17, Relock dependencies

## [45.0.5] - 2021-11-01

  * Bump default Electron to 13.6.1, with bug fixes & security fixes
    - 13.5.2: https://github.com/electron/electron/releases/tag/v13.5.2
    - 13.6.0: https://github.com/electron/electron/releases/tag/v13.6.0
    - 13.6.1: https://github.com/electron/electron/releases/tag/v13.6.1
  * Maintenance: Fix auth manual tests (#1287), Bumps (axios, eslint), Doc & script nits

## [45.0.4] - 2021-09-24

  * Actually actually (TM) include lockfile in npm artifacts, duuuuuh

## [45.0.3] - 2021-09-24

  * Actually include package-lock.json in npm artifacts, duh

## [45.0.2] - 2021-09-24

  * Fix regressions in opening windows/tabs, update browser versions (PR #1284)
  * Make macOS "bundle identifier" mention Nativefier (fix #866) (PR #1259)
  * Maintenance: Work around yargs coerce issue (PR #1283)

## [45.0.1] - 2021-09-20

  * Auto-internal login pages: add `(id|auth).atlassian.com` (fix #1265)
  * API.md: document need to use CSS `!important` keyword (fix #1264)
  * Bump default Electron to 13.4.0 with security fixes
  * Maintenance: deps bumps, fix build:watch script, re-introduce a lockfile

## [45.0.0] - 2021-07-19

  * **[BREAKING]** Bump default Electron to 13.1.7 with Chrome 91 (PR #1230)
    See https://www.electronjs.org/blog/electron-13-0
    and https://www.electronjs.org/blog/electron-13-0#breaking-changes

## [44.0.7] - 2021-07-10

  * Fix badge/counter icon not being removed correctly (#1251, PR #1252)
  * App context menu: add "Save Image", "Copy Image", "Copy Image Address" (PR #1256)
  * Bump default Electron from 12.0.12 to 12.0.14. Changelogs:
    [Electron 12.0.13](https://github.com/electron/electron/releases/tag/v12.0.13)
    [Electron 12.0.14](https://github.com/electron/electron/releases/tag/v12.0.14)
  * Maintenance: {API.md, HACKING.md} documentation, improve `generate-changelog`

## [44.0.6] - 2021-06-26

Like 44.0.4, this release only contains one behind-the-scenes TS change with no user-visible changes.
It is here to let us narrow down on potential regressions that may have crept in.
It isn't especially scary, though. Do test it, use it, and report regressions!

  * App: Enable TypeScript `strict:true`, more typescript-eslint rules, shared TS project (#1231)

## [44.0.5] - 2021-06-25

  * Fix "Reset Zoom" menu item (#1241, PR #1243)
  * Fix `--tray start-in-tray` (#1225, PR #1235)
  * Fix external URLs opening in a new Nativefier tab (#1228, PR #1229)
  * Bump default Electron from 12.0.11 to 12.0.12. See changelog:
    [Electron 12.0.12](https://github.com/electron/electron/releases/tag/v12.0.12)
  * Maintenance: documentation

## [44.0.4] - 2021-06-15

This release only contains one behind-the-scenes TS change with no user-visible changes.
It is here to let us narrow down on potential regressions that may have crept in.
It isn't especially scary, though. Do test it, use it, and report regressions!

  * Enable TypeScript `strict:true`, and more typescript-eslint rules (#1223)

## [44.0.3] - 2021-06-15

  * Make CSS injection less brutal (#1222, #1227)
  * Maintenance: README nits, Fix gitcloud 0.2.3 import

## [44.0.2] - 2021-06-07

  * Fix HTTP basic auth broken since 44.0.1 (fix #1219) (#1220)
  * Fix tabs opening twice since 44.0.0 (fix #1209) (#1221)

## [44.0.1] - 2021-06-07

  * macOS: fix crash on activating main window (fix #1212) (PR #1213)
  * macOS: fix fullscreen not working + menu refactor (fix #1206) (PR #1210)

## [44.0.0] - 2021-06-04

  * **[BREAKING]** Nativefier now requires node>=12.9 and npm>=6.9 (#1192)
    We do our best to support the oldest Node we can (what Debian stable ships),
    but we are also constrained by what our _own_ Node dependencies require.
    Now is the time for a bump.

  * Feature: Provide easy-to-use user-agent shortcodes (e.g. `firefox`) (#1198)
  * Feature: Organize CLI flags into groups (for better `--help` usability) (#1191)

  * Fix broken window popups (fix #1197, PR #1203)
  * Fix allowing non-ascii app names like 微信读书 (fix #1056, PR #1207)
  * Fix considering `login.microsoftonline.com` as internal login page (#1205)
  * Bump default Electron from 12.0.7 to 12.0.10 with a couple of fixes. See changelogs for:
    [12.0.8](https://github.com/electron/electron/releases/tag/v12.0.8),
    [12.0.9](https://github.com/electron/electron/releases/tag/v12.0.9),
    [12.0.10](https://github.com/electron/electron/releases/tag/v12.0.10).

  * Maintenance: docs, tests tooling, deps bumps

## [43.1.3] - 2021-05-15

👋 dear users. Two announcements in this release:

**This release (43.1.3) is the last release supporting Node 10.x**
We do our best to support the oldest Node we can (what Debian stable ships),
but we are also constrained by what our _own_ Node dependencies require.
It's time for a bump; the next release will be 44.0.0 and will require Node 12.

Also, introducing **[CATALOG.md](https://github.com/nativefier/nativefier/blob/master/CATALOG.md),**
**a list of build commands contributed by the Nativefier community**, to help you
nativefy "complicated" apps that need a bit of elbow grease to work.
When stuck nativefying a specific site, go take a look, it might give you ideas :) .

  * Fix crash on tab close (only try to inject CSS for valid web requests) (#939, PR #1181)
  * Fix considering `shop.foo.com` and `blog.foo.com` as internal (PR #1171)
  * CATALOG.md: build command library (fix #1166) (PR #1178)
  * Bump to Electron 12.0.7

## [43.1.2] - 2021-05-03

  * Fix logging out users on upgrade / app recreate with same URL (fix #1176) (PR #1179)

## [43.1.1] - 2021-05-02

  * Fix crash in `preload.js` due to 3rd-party 'loglevel' (fix #1175, fix #1176) (PR #1177)

## [43.1.0] - 2021-05-01

This is a chunky release! Warm thanks to all the contributors that helped shape it,
with a special shoutout to @TheCleric for a mountain of awesome work.

Features! (nothing breaking)

  * Add a [`--upgrade`](https://github.com/nativefier/nativefier/blob/master/API.md#upgrade) option to easily upgrade an existing app (fix #1131) (PR #1138)
  * Support defining a custom [`--bookmarks-menu`](https://github.com/nativefier/nativefier/blob/master/API.md#bookmarks-menu) (fix #1065) (PR #1155)
  * Support setting apps [`--lang`](https://github.com/nativefier/nativefier/blob/master/API.md#lang)uage (fix #175) (PR #1173)
  * Support creating self-contained "[`--portable`](https://github.com/nativefier/nativefier/blob/master/API.md#portable)" apps writing their app data to the app folder (fix #376) (PR #1168)
  * Support opening URLs passed as arg to Nativefied apps (fix #405) (PR #1154)
  
Bugfixes!

  * App: fix child windows not inheriting mainWindow properties (including userAgent), breaking some Google login pages (#1174)
  * Fix `--inject`ing multiple css/js files (fix #458) (#1162)
  * Fix `--widevine` by properly listening to `widevine-...` events (fix #1153) (PR #1164)
  * Prompt to confirm when page is attempting to prevent unload (#1163)
  * macOS: Fix crash when using `--tray` (fix #527) (PR #1156)
  * macOS: Fix invisible icon (fix #942, fix #668) (PR #1156)
  * Auto-internal login pages: add a missing Google login page (#1167)

Maintenance!

  * Bump to [Electron 12.0.6](https://github.com/electron/electron/releases/tag/v12.0.6) with Chrome 89.0.4389.128 and security fixes
  * Docs: add troubleshooting section for common issues (#1169), document signing `--widevine` apps like HBO Max & Udemy (#1147), misc fixes
  * App: replace console.xyz calls with loglevel.xyz, with a level controlled by app argv `--verbose` (#1172)
  * Auto-internal login pages: add test to ensure we don't regress on cases of SLDs
  * CI: run in node 16, drop node 15. Run less node versions for faster CI; oldest supported / latest is enough

## [43.0.2] - 2021-04-13

  * Bump default Electron to 12.0.4 with Chrome 89.0.4389.114
    This includes the recent security fixes.
    See https://github.com/electron/electron/releases/tag/v12.0.3
    and https://github.com/electron/electron/releases/tag/v12.0.4

## [43.0.1] - 2021-04-11

  * Add a `session-interaction` event to allow injected js to interact
    with apps Electron `session` object (PR #1132)
  * Automatically-internal login pages: add Apple ID (PR #1146), GitHub 2FA (PR #1140)
  * Bump default Electron from 12.0.1 to 12.0.2 (with Chrome 89.0.4389.90)
  * Old build detection: bump old build threshold from 60 to 90 days

## [43.0.0] - 2021-03-10

  * **[BREAKING]** Bump to Electron 12.0.1 with Chrome 89.0.4389.82
    See https://www.electronjs.org/blog/electron-12-0
    and https://www.electronjs.org/docs/breaking-changes#planned-breaking-api-changes-120

    Noteworthy to Nativefier users:
    * As usual, new Chrome, with potential improvements/regressions to websites you use
    * Removed Flash support. If you still need flash, pass a <12 version to the `-e` flag
    * Removed support for older x86 CPUs that do not have SSE3

  * **[BREAKING]** Automatically consider known login pages as internal (fix #706) (PR #1124)
    URLs for known login pages (e.g. `accounts.google.com` or `login.live.com`)
    are now automatically considered internal, to let you login in your
    Nativefier app without having to fiddle with `--internal-urls`.

    This does not replace `internal-urls`, it complements it, and happens
    _before_ your `internal-urls` rule is applied. So, if you already set
    the flag to let such auth pages open internally, you can change it if
    you want to clean it up, but it's not unnecessary.

    We think this is desirable behavior and are so far unaware of cases
    where users might not want this. If you disagree, please chime in at
    [PR #1124: App: Automatically consider known login pages as internal](https://github.com/nativefier/nativefier/pull/1124)

  * Various maintenance fixes: deps, scripts, slim down Docker size

## [42.4.0] - 2021-03-04

  * macOS: Prompt for accessibility permissions if needed by Global Shortcuts using Media Keys (fix #1120, PR #1121)
  * Icon conversion: support GraphicsMagick in addition to  ImageMagick (PR #1002)
  * Docker: fix Windows builds, line endings, switch to Alpine (fix #997, PR #1122)
  * Fix considering "same domain-ish" URLs as internal (PR #1126)
    This was a regression introduced in 42.3.0 by dropping `wurl` in 6b266b781.
    The new behavior is super close to 42.2.1. So, not considering it breaking.
  * Various maintenance fixes: tooling, deps, CI

## [42.3.0] - 2021-02-25

  * Bump default Electron to 11.3.0 (with Chromium 87.0.4280.141).
    macOS-segfault-causing icon bug #1101 should remain fixed.
  * API docs: fix typo in option "-v" (PR #1114)
  * Get rid of dep `shelljs` and abandoned app dep `wurl`
  * Bump commander from 4 to 7 and eslint-config-prettier from 7 to 8

## [42.2.1] - 2021-01-30

  * Move GitHub repository to [`nativefier/nativefier`](https://github.com/nativefier/nativefier)
  * Temporarily increase timeout for network call in test
  * Move TS @types from dependencies to devDependencies (PR #1102)

## [42.2.0] - 2021-01-18

  * Revert default Electron back to 11.1.1 (Chrome 87.0.4280.88) (fix #1101)
    11.2.0 was causing segfaults in macOS.

## [42.1.0] - 2021-01-16

  * Bump default Electron to 11.2.0 (with Chromium 87.0.4280.141)
  * Maintenance:
    * A bit more filename & appname sanitization
    * Get rid of two direct deps: cheerio, lodash
    * Fix error surfacing in full since recent changes in `page-icon`
    * Publish TS types, for them to show up in npm

## [42.0.2] - 2020-12-07

  * Fix arg validation regression in #1080 with `--{x,y}` (fix #1084)

## [42.0.1] - 2020-12-06

  * Fix arg validation regression in #1080 (fix #1083)

## [42.0.0] - 2020-12-06

This release includes several contributor patches. Thanks @sorhtyre @mattruzzi !

  * **[BREAKING CHANGE] Warn on old Electron/Chrome (fix #556) (PR #1076)**
    ⚠️ Users packaging kiosk apps running for a long time on internal websites,
    see https://github.com/nativefier/nativefier/blob/master/API.md#disable-old-build-warning-yesiknowitisinsecure
  * Check for improperly-formatted arguments (fix #885) (PR #1080)
  * Correctly start in tray when both `--maximize` and `--tray start-in-tray` are passed (fix #1015) (PR #1079)
  * Fix icon path error when passing asar `--conceal` flag (fix #975) (PR #1074)
  * Migrate from Travis CI to GitHub Actions
  * Bump default Electron to 11.0.3, bump dep eslint-config-prettier to 7.x

Also, bumping npm version to something far away from current Electron version.

Rationale for the nonsensical major version bump: around Nativefier 8.x,
versions of Nativefier and Electron aligned, by release schedule coincidence.
Since Nativefier has little breaking changes, it was great: as Electron
releases are breaking, Nativefier had no breaking changes, I bumped our
major version on new major Electron, and everything was good.

Except *now*, as I have a breaking change, which would bump Nativefier to
12.x, being annoyingly confusing since we'd still default to Electron 11 :-/ .

-> To keep respecting semver and reduce confusion, bumping Nativefier
   version to something far ahead of Electron versions. No it doesn't
   matter, version number are meaningless anyway (well, outside of
   semver, whose respect is precisely the point here).

## [11.0.2] - 2020-11-21

  * **[BREAKING CHANGE] Bump default Electron to 11.0.2 / Chromium 87**
  * Support using a Widevine-enabled Electron for DRM playback, see flag `--widevine` (fix #435) (PR #1073)

## [10.1.5] - 2020-11-08

  * Bump default Electron to 10.1.5 (with Chromium 85.0.4183.121) (#1066)
  * Readme: suggest docker "-rm" flag to clean up containers after build (#1064)
  * Deps bumps: webpack, ts-eslint
  * CI: Add a node.js 15 build

## [10.1.0] - 2020-08-29

  * **[BREAKING CHANGE] Bump default Electron to 10.1.0 / Chromium 85**
  * Support `arm64` architecture (PR #1037, fix #804)
  * On successful build, better explain how to run the app and what to do with it (fix #1029)
  * Bump to TypeScript 4.x

## [9.2.0] - 2020-08-10

  * Add `--block-external-urls` flag to forbid external navigation attempts (fix #978, PR#1012)
  * Restore Docker docs in README, now that Docker build-on-release has been fixed (fix #848)
  * Emit TS type declarations, and type NativefierOptions (PR #1016)
  * Emit a warning about incorrectly-named "Electron" process when building windows apps under non-Windows and without Wine (fix #1022)
  * Add unified {build,test} watch mode, using `concurrently` (PR #1011)
  * Bump default Electron to 9.2.0
  * Bump eslint to 7.x

## [9.1.0] - 2020-07-18

  * Fix 'Image could not be created' app error on run (fix #992)
  * Bump docker Node image version from 8 to 12 (#996)
  * Bump default Electron to 9.1.0 and deps (electron-packager, ts-loader)

## [9.0.0] - 2020-06-13

  * **[BREAKING CHANGE] Require Node.js >= 10 and npm >= 6**
  * **[BREAKING CHANGE] Bump default Electron to 9.0.4**
  * Bump deps (ts-loader, jest, electron-context-menu)
  * --help: fix typo, clarify `--icon` helptext (PR #976)
  * Fix notifications (#88, #956), processEnvs, using as git dep (PR #955)

## [8.0.7] - 2020-04-22

  * Fix `Unable to load preload script` error at runtime (fix #934)
  * Bump default Electron to 8.2.3, and bump app/electron-context-menu to 1.x

## [8.0.6] - 2020-03-27

  * App: Fix unintentionally *global*/os-wide keyboard shortcuts (fix #930)
  * App: Back & forward: expose standard shortcuts first & handle mac,
    keep old weird (Ctrl+[ and Ctrl+]) shortcuts for backward compat
  * App: Properly hide Developer Tools when asked by flag (fix #842)
  * Log a helpful error when failing to parse JSON arg (fix #928)
  * Bump default Electron to 8.2.0
  * Misc GitHub & Travis nits.

## [8.0.4] - 2020-03-16

  * Fix failing to global-sudo-install due to postinstall script
    (#923, maybe #924)

## [8.0.3] - 2020-03-15

  * Attempt to fix failing to install due to app yarn install (#923)
    See https://github.com/nativefier/nativefier/pull/898#issuecomment-583865045 .

## [8.0.2] - 2020-03-15

  * CI nitty-gritty, nothing to see here. See 8.0.0 news below.

## [8.0.1] - 2020-03-15

  * CI nitty-gritty, nothing to see here. See 8.0.0 news below.

## [8.0.0] - 2020-03-15

Revamp and move to TypeScript (#898)

## Breaking changes

- Require **Node >= 8.10.0 and npm 5.6.0**
- Move to **Electron 8.1.1**.
- That's it. Lots of care went into breaking CLI & programmatic behavior
  as little as possible. **Please report regressions**.
- Known issue: build may fail behind a proxy. Get in touch if you use one:
  https://github.com/nativefier/nativefier/issues/907#issuecomment-596144768

## Changes summary

Nativefier didn't get much love recently, to the point that it's
becoming hard to run on recent Node, due to old dependencies.
Also, some past practices now seem weird, as better expressible
by modern JS/TS, discouraging contributions including mine.

Addressing this, and one thing leading to another, came a
bigger-than-expected revamp, aiming at making Nativefier more
**lean, stable, future-proof, user-friendly and dev-friendly**,
while **not changing the CLI/programmatic interfaces**. Highlights:

- **Require Node>=8**, as imposed by many of our dependencies. Node 8
  is twice LTS, and easily available even in conservative Linux distros.
  No reason not to demand it.
- **Default to Electron 8**.
- **Bump** all dependencies to latest version, including electron-packager.
- **Move to TS**. TS is great. As of today, I see no reason not to use it,
  and fight interface bugs at runtime rather than at compile time.
  With that, get rid of everything Babel/Webpack.
- **Move away from Gulp**. Gulp's selling point is perf via streaming,
  but for small builds like Nativefier, npm tasks are plenty good
  and less dependency bloat. Gulp was the driver for this PR: broken
  on Node 12, and I didn't feel like just upgrading and keeping it.
- Add tons of **verbose logs** everywhere it makes sense, to have a
  fine & clear trace of the program flow. This will be helpful to
  debug user-reported issues, and already helped me fix a few bugs.
    - With better simple logging, get rid of the quirky and buggy
      progress bar based on package `progress`. Nice logging (minimal
      by default, the verbose logging mentioned above is only used
      when passing `--verbose`) is better and one less dependency.
- **Dump `async` package**, a relic from old callback-hell early Node.
  Also dump a few other micro-packages unnecessary now.
- A first pass of code **cleanup** thanks to modern JS/TS features:
  fixes, simplifications, jsdoc type annotations to types, etc.
- **Remove GitHub integrations Hound & CodeClimate**, which are more
  exotic than good'ol'linters, and whose signal-to-noise ratio is too low.
- Quality: **Add tests** and add **Windows + macOS CI builds**.
  Also, add a **manual test script**, helping to quickly verify the
  hard-to-programatically-test stuff before releases, and limit regressions.
- **Fix a very small number of existing bugs**. The goal of this PR was
  *not* to fix bugs, but to get Nativefier in better shape to do so.
  Bugfixes will come later. Still, these got addressed:
  - Add common `Alt`+`Left`/`Right` for previous/next navigation.
  - Improve #379: fix zoom with `Ctrl` + numpad `+`/`-`
  - Fix pinch-to-zoom (see https://github.com/nativefier/nativefier/issues/379#issuecomment-598612128 )


## [7.7.1] - 2020-01-23

  * Feature: proxy rules with `--proxy-rules` flag (PR #854)
  * Fix weirdly platform-dependent folder naming logic (PR #850, issue #708)
  * Fix filter exception when injecting CSS (PR #837)
  * Fix Handle nativefier.json readonly access with options.maximize (PR #856)
  * Fix/app: Application menu support on Electron 5.x (PR #876)
  * Doc: Clarify `--background-color` arguments (PR #891)
  * Doc: Fix duplicate word for `--bounce` doc (PR #883)
  * Bump default Electron to 5.0.13

## [7.7.0] - 2019-08-22

  * Default to Electron 5.x (#796)
  * Add `--darwin-dark-mode-support` to support macOS 10.4+ Dark Mode (PR #796)
  * Add `--browserwindow-options` to completely expose Electron options (PR #835)
  * Add `--background-color` to set background color (fixes #795) (PR #819)
  * Restore login functionality broken since Electron 5.x (PR #826)
  * Squirrel: resolve .quit() issue with missing ../screen (PR #784)
  * Doc: improve doc for `--internal-urls` (PR #833)

## [7.6.12] - 2019-03-25

  * Fix crash when launching a second instance using option --single-instance (Fixes #664, PR #772)
  * Prevent menu from opening on Alt+Shift, by defining Alt+... menu shortcuts (PR #768)
  * Bump default Electron to 3.1.7

## [7.6.11] - 2019-02-10

  * Add `--clear-cache` flag to cleanup session on start/exit ("incognito" mode) (Fixes #316, PR #747)
  * Support packaging Nativefier applications as [Squirrel](https://github.com/Squirrel/)-based installers (PR #744)
  * Icon conversion: don't crash if source/destination paths have spaces (PR #736)
  * Bump default Electron to 3.1.3

## [7.6.10] - 2019-01-01

  * Fix CSS & JavaScript injection (Fixes #703, Fixes #731, PR #732)
  * Bump default Electron to 3.0.13

## [7.6.9] - 2018-12-01

  * Add `start-in-tray` CLI option to `--tray` flag to let app start in background (PR #564, Fixes #522)
  * Add `--global-shortcuts` flag to trigger in-app input events (PR #698, Fixes #15)
  * Fix CSS injection broken with Electron 3 (PR #709, Fixes #703)
  * Bump default Electron to 3.0.10

## [7.6.8] - 2018-10-06

  * Bump default Electron to 3.0.3, based on Chrome 66 / Node 10 / V8 6.6
  * Show application window on notification click (#640)
  * Update docs: Windows icon requirements (#663), badge option (#693)
  * Bump deps (eslint-config-prettier, eslint-plugin-prettier)

## [7.6.7] - 2018-07-31

  * Fix broken `--version` (issue #660)
  * Bump default Electron to 2.0.6
  * **Upcoming compatibility break notice:**
    **Nativefier may still work with node 4.x & 5.x, but <6.x is no longer tested.**
    **Minimum node version will be enforced to >=6.x at some point soon.**

## [7.6.6] - 2018-07-22

 * Nothing new, just a re-push to npm.
   See changelog for 7.6.5.

## [7.6.5] - 2018-07-21

  * Fix "Copy Current URL" causing `TypeError` (#633, PR #634)
  * Add Unix/Mac-conventional `-v` version flag (PR #628)
  * Bump default Electron to 2.0.5
  * Dev: Add `jest --watch` helper for npm scripts, Code cleanups, Add tests

## [7.6.4] - 2018-05-31

  * Add `--title-bar-style` flag (macOS only) (PR #627)
  * Make the `--counter` regexp allow punctuation (e.g. "1,234") (fix #610, PR #626)
  * Fix sites that use about:blank redirect technique (PR #623)
  * Always open external links externally (fix #621 - PRs #622 #624)
  * Only override the default window opening behavior when necessary (fix #616 - PR #620)
  * Don't run tests on node 4 and 5, due to Jest not supporting those.
    In time, Nativefier will stop supporting them too and will enforce node>=6.
  * Tests cleanups: use async/await, separate e2e tests, mocha -> jest.
  * Use [prettier](https://github.com/prettier/prettier) for code formatting.

## [7.6.3] - 2018-05-23

  * macOS: Add tabs, used automatically instead of windows (PR #579).
    Provided by Electron and (so far) no available for Windows/Linux, contributions welcome.
  * Fix #547 - Default to Electron 2.0.2 (including Chrome 61, Node 8.9.3, V8 6.1.534.41, GTK3 on Linux) (PR #587)
  * Fix Gmail complaining window creation was prevented by a popup blocker (PR #603)
  * Fix two build-time deprecation warnings

## [7.6.2] - 2018-05-01

  * Fix #94, Fix #575 - Fix run-time crash due to insufficient permissions (PR #581)
  * Fix #574 - Allow build to continue if icon conversion fails (PR#585)
  * Fix #199 - On macOS, perform image conversion tasks using `sips` when available (PR #583).
  * Fix #95, Fix #384 - Add cut/copy/paste context menu entries, using `electron-context-menu` (PR #588)
  * Fix #364 - Add `--disable-gpu` flag to disable hardware acceleration (PR #584)
  * Fix #474 - Remember custom zoom level (PR #582)
  * Fix #590, Fix #439 - Ensure children windows have the same behavior as the mainWindow (PR #591)
  * macOS: Add `--bounce` option for dock counter (PR #570)
  * Default to latest stable electron 1.8.6 and update dependencies (electron-packager)
  * Enforce staying on `npm@5.8.x` for a little while, as npm@6 breaks under Node 4, which we still support.

## [7.6.1] - 2018-03-29

  * Fix CD with Travis #482

## [7.6.0] - 2018-03-29

  * Fix infer icon url #529
  * Fix #549: Add --always-on-top build flag (PR #551)
  * Update deps, default to Electron 1.8.4 stable
  * Document internal-urls option (PR #465)
  * Support Mac App Store (--mas) builds (PR #532)
  * Fix #499: Add options to control file download behavior (PR #526)
  * Fix #325 - Add --x and --y window position flags (PR #515)
  * Fix #480 - Move all console.* to loglevel.* calls, eslint-fail on console.* (PR #507)
  * Fix #496 - Recommend .png for --icon on all platforms, even macOS (PR #502)
  * Fix #486 : --tray flag crashes nativefied app under Windows (PR #495)
  * Fix #462 - When minimized to tray and single-instance, re-running the app should activate and focus it (#490)
  * Fix #461 & address #375 in Docker: move Dockerfile to Debian and use wine32 (#488)

## [7.5.4] - 2017-11-24

  * Update Dockerfile to node8-alpine, fix typos
  * Upgrade dependencies and default to latest Electron 1.7.9 (PR #483)

## [7.5.0] - 2017-11-12

* Add `--tray` flag to let app running in background on window close. Supports in-title counter. (Issue #304, PR #457)
* Add HTTP `--basic-auth-{username,password}` flags (Issue #275, PR #444)
* Add offline build detection and advice (Issue #448, PR #452)
* Add 'Paste and Match Style' to Edit menu (Issue #404, PR #447)
* Add setting environment variables (PR #419)
* Add `app-copyright`, `app-version`, `build-version`, `version-string` and `win32metadata` flags (Issue #226, PR #244)
* Fix: Make title counter regex match '+' after number, used by certain sites (PR #424)

## [7.4.1] - 2017-08-06

 * Add support for `--disk-cache-size` Electron flag (PR #400)
 * Add `--ignore-gpu-blacklist` and `--enable-es3-apis` flags to allow WebGL
   apps to work on graphics cards unsupported/blacklisted by Chrome (PR #410)
 * Fix #28 - Executable name being always `Electron` under Windows (PR #389)
 * Fix #353 - `--crash-reporter` option crashing packaged app at startup
 * Fix #402 - Force fullscreen even after first startup, as `electron-window-state`
   does not appear to remember fullscreen in all cases (PR #403).

## [7.4.0] - 2017-05-21

  * Add jq to docs as release dependency
  * Run Nativefier with Docker (#311)
  * Add hound config (#369)
  * Add codeclimate config
  * Promisfy and parallelise config generation, add unit tests
  * Add ARM build support (#360)

## [7.3.1] - 2017-04-30

  * Add script to update version and changelog
  * Update changelog for 7.3.0
  * Remove Windows tests
  * Cleanup travis config
  * Update eslint and use Airbnb style
  * Change Mocha to not need a babel build to run (#349)
  * Promisify inferTitle module
  * Add autodeploy to NPM on tag

## [7.2.0] - 2017-04-20
  * Update dependencies, default to latest Electron 1.6.6 (#327, PR #341). **Feedback welcome in case of issues/regressions!**
  * [Feature] Add `--single-instance` switch (PR #323)
  * [Bug] Better honor `--zoom` option (#253, PR #347)
  * [Bug] Allow mDNS addresses (ending with `local.`) during URL validation (#308, PR #346)
  * [Docs] Readme and CLI cleanup
  * [Misc] Remove duplicate dependencies (#337)
  * [Misc] Rename 'Open in default browser' contextMenu to 'Open with default browser' (#338)

## [7.1.0] - 2017-04-07

  * Feature: Add "Copy link location" context menu (#230)
  * Feature: Add `--internal-urls <regex>` option to customize what should open in external browser (#230)
  * Feature: Add `--zoom` option for setting default zoom (#218)
  * Bug: Fix context menu actions broken on <a> elements containing nested markup (#263)
  * Bug: Fix counter notifications (#256)
  * Bug: Remove non-ascii characters or use default for app name (#217)
  * Doc: various fixes, including clarifying optional OSX dependencies for generating icons
  * CI: Fix Travis tests which require wine
  * Dev: Add editorconfig to trim trailing whitespace

## [7.0.1] - 2016-06-16

  * Fix/performance issues with FOUC (#214)
  * Fix bug where convert icons script fails silently if dependency is not found
  * Use original eslint module for linting instead of gulp

## [7.0.0] - 2016-05-27

  * Only support node.js >=4
  * Implement downloading of files #185
  * Implement min/max window width and height #82
  * Implement disabling of developer tools #194
  * Update default electron version to stable v1.1.3 #206
  * Update electron-packager to v7.0.1 #193
  * Update validator to v5.2.0
  * Update shelljs to v0.7.0
  * Update cheerio to v0.20.0
  * Update axios to v0.11.1
  * Update eslint to v2.0.0
  * Increase timeout for test
  * Fix bug where gitcloud matching of icons with multiple words is not supported
  * Fix bug where inferred title is too long #195
  * Fix flash of unstyled content #159

## [6.14.0] - 2016-05-08

  * Properly log errors with injected files
  * Fix slowdown bug #191
  * Revert fix for FOUC with injected CSS files #202
  * Allow fast quit of app after window close on OSX #178
  * Allow hiding of window frame #188
  * Allow disabling the context menu #187
  * Rebind 'Copy Current URL' to 'CmdOrCtrl+L' to mimic 'Open Location' in browsers #181
  * Add walkthrough gif in readme
  * No longer enable flash by default
  * Bump default electron version to 0.37.2

## [6.13.0] - 2016-03-25

  * Source files will not be included in the packaged app
  * Fix bug where state of mainWindow is not managed properly
  * Implement setting of verbose log level
  * Implement infer of user agent from electron version
  * Implement initial maximization of main window from cli
  * Fix FOUC with inject CSS files
  * No need to run CI test for gulp release

## [6.12.1] - 2016-03-14

  * Fix bugs retrieving icons from nativefier-icons
  * Add resize flag to convertToIco convert so that large `.png` will not throw errors when converting to `.ico`

## [6.12.0] - 2016-03-14

  * Try to retrieve icons from `nativefier-icons` first before inferring
  * Add progress bar
  * Use `windows` and `osx` to specify platform
  * Override output directory by default
  * Add checks for icon format
  * Implement conversion to `.ico` for windows target
  * Support only node `0.12` onwards with `babel-polyfill`
  * Organise documentation

## [6.11.0] - 2016-03-11

  * Use local page-icon dependency instead of bestIcon server to infer icons for a target url
  * Add conversion of images from `.ico` to `.png`
  * Implement conversion of images on Linux in addition to OSX
  * Fix bug in setting icon on for a Windows app while on Windows OS
  * Trim whitespace from inferred page title
  * Remove non-ascii characters from app name to prevent weird Wine error
  * Remove dependency on `sips`
  * Fix bug where shell scripts fail silently
  * Modularize `gulpfile`

## [6.10.1] - 2016-02-26

  * Fix #117 ENOENT when infering flash

## [6.10.0] - 2016-02-25

  * Fix bug in mocha where next task is executed before mocha callback
  * Implement command line flag to start app in full screen, resolves #109
  * Implement injection of css and js

## [6.9.1] - 2016-02-25

  * Do not npm ignore binaries

## [6.9.0] - 2016-02-25

  * Preserve app data upon regeneration of app
  * Add menu option to clear the app data
  * Change flag usage
    * `--ignore-certificate` to ignore invalid certificate errors,
    * `--insecure` to disable web security to allow mixed content
  * Add flag to allow mixed content over https
  * Add preliminary flash support
  * NPM ignore everything except compiled files
  * Fix #146 Specifying `--electron-version` does not work
  * Update example api usage for `require('nativefier').default`
  * Add issue template
  * #114 Allow [x] and {x} forms of notification count
  * #112 Counter: Allow for [x] and {x} forms of notification count
  * #90 Add keyboard shortcuts for back, forward
  * Add note about not putting spaces in user defined app name
  * Merge pull request #107 from zweicoder/fix/respect-user-choice
  * Do not print done statement if app already exists and `--overwrite` is not passed
  * Respect user choice for naming
  * Allow npm publish to log to stdout

## [6.8.0] - 2016-01-30

  * Use ES6 for placeholder app
  * Massive refactor of cli code
  * Rename `--app-name` to `--name`
  * Fix #103 App name should not be capitalized
  * Remove electron prebuilt as a dev dependency to speed up ci builds
  * Fix test for non darwin platforms
  * Implement check for wine before attempting to pass icon to electron packager
  * Update gulpfile - Build tests in `gulp build` - Watch test files - Clean test files as well
  * Implement automatic retrieval of png which resolves #16

## [6.7.0] - 2016-01-28

  * Allow using png to for icon on OSX
  * Use manual compiling of mocha so that sourcemaps can be used
  * Convert app name to capitalized camel case if building for linux to prevent dock problems
  * Fix the icon parameter bug for linux and windows, fix #92, fix #53
  * Make Browserwindow always reference `app/icon.png` for the icon

## [6.6.2] - 2016-01-26

  * Fix #87, Fix #89 - Sanitize app name before packaging
  * Add command line flag to make the packaged app ignore certificate errors, fixes #69
  * Fix #32 Ability to copy and paste a URL
  * Implement right click context menu for regular href links
  * Allow es6 for app static files

## [6.6.1] - 2016-01-25

  * Remove unused files
  * Fix #76 where all placeholder app modules are treated as externals
  * Add contributing
  * Update gulp release to also run lints

## [6.6.0] - 2016-01-25
  * Add CI Integration with travis
  * Add tests and lints
  * Fixes bug where electron packager returns appPath as an array instead of a string
  * Add sourcemaps support
  * Exposes buildApp as a programmatic api for npm
  * Remove shorthand command for height and width to fix conflicts with `-h`. Closes #30, closes #64 and closes #67
  * Automatically hide the menu bar by default on Windows. Users can press `alt` to show it
  * Implement proper build system with ES6 support to facilitate development
  * App window now remembers its previous position
  * Fix #59 Fullscreen goes to a black screen when clicking close
  * Set window title immediately when the window is created, fixes #54
  * Implement navigating backward and forward from the application menu
  * Implement proper notification listeners to change the badge
  * Refactor main.js into separate files, and put static files such as preload and login.html into `app/src/static`
  * Implement changing of zoom which fixes #17

## [6.5.6] - 2016-01-22

  * Workaround for windows `mkdir -p`, fixes #57

## [6.5.5] - 2016-01-22

  * Implement script to set up dev environment
  * Fix bug in invalid parameter for link in default browser
  * App is now precompiled with browserify as a workaround for an extremely annoying npm issue
  * Reorganised folder of app

## [6.5.4] - 2016-01-22

  * Fix #46 Url is not defined
  * Override user agent by default, disable with `--honest` flag
  * Implement counter which closes #33, thanks to @jfouchard
  * Improve automatic retrieval of app name by faking a user agent to make the request

## [6.5.0] - 2016-01-22

  * Implement support for http authentication, fixes #19
  * Implement authentication that requires a new window to be opened (e.g. OAuth)
  * Under the hood changes:
    * Target web page no longer loads in a `<webview>`, the `BrowserWindow` loads the target url directly

## [6.4.0] - 2016-01-21

  * Make debug script automatically open the packaged app on OSX
  * Remove "About Electron" from app menu, add nativefier version to help, which fixes #18
  * Implement `--pretend` flag to easily simulate user agent strings, fixes #11
  * Merge branch 'master' of github.com:nativefier/nativefier
  * Fix bug in error when response is undefined
  * Add helper scripts to debug easily
  * Hide app instead of exiting on OSX to fix #14
  * Update deprecated electron loadUrl usage Remove crash reporter Remove commented code
  * Merge pull request #20 from mattchue/master
  * Merge pull request #25 from PoziWorld/patch-1
  * Merge pull request #24 from himynameisdave/master
  * Make app resource folder contain a short id string, fix #21
  * Minor copy fixes
  * Fixes the issue with "/"'s in the page title
  * Update documentation, no longer need to add the full url with the protocol
  * Fix wrong bool
  * Allow intranet URLs
  * Update readme
  * Hide the webview until it finishes loading

