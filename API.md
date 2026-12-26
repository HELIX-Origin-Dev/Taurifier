# Taurifier API

Taurifier can be used two ways, with identical options through the same normalization/build path:

- **CLI (`54.x`):** `taurifier --scaffold <out> --url <url> [options...]` / `taurifier --build <dir> [options...]` (classic positional forms `<targetUrl> [outputDirectory]` and `"<Name>" <targetUrl> [outputDirectory]` also map to `--scaffold`). Flags are single-word-first — see the [CLI reference](https://taurifier.helix-origin.club/user/cli-reference/).
- **Programmatic:** the `@helix-origin-dev/taurifier` package exports `runTaurifier()` from `node-wrapper/` to invoke the bundled native Rust builder binary (`builder/`, `taurifier-builder`). Legacy `src/` TypeScript exports (`buildTaurifierApp`) remain in the repository for 53.x reference only.

```ts
import { buildTaurifierApp } from 'taurifier';

const appPath = await buildTaurifierApp({
  targetUrl: 'https://example.com',
  name: 'Example',
  tray: 'true',
});
```

## Options

The Rust builder's `parse_raw_options` (`builder/src/options/cli.rs`) maps single-word-first flags (`--targets`, `--nobundle`, `--options`, `--mode`, `--identity`, `--titlebar`, `--shortcuts`, `--bookmarks`, `--envs`, `--downloads`, `--extensions`, `--internal`, `--strict`, `--top`, `--fullscreen`, `--frameless`, `--menubar`, `--single`, `--nocontext`, `--nodevtools`, `--nogpu`, `--clear`, `--discord`, `--crash`) into `RawOptions`. See the full annotated list in the [CLI reference](https://taurifier.helix-origin.club/user/cli-reference/). The legacy 53.x TypeScript option model lives in `shared/src/options/model.ts`.

### Identity & output

- `name` — app name (defaults to the site host when omitted; never named after Taurifier).
- `icon` — source icon image (`.png` preferred; Windows `.ico` accepted and PNG-extracted for `tauri icon`). Resolution order when omitted: icons catalogue → site favicon → bundled placeholder.
- `identifier` — reverse-domain bundle/app id. Stable across rebuilds so upgrades keep app data; generated from name+URL by default.
- `out` / positional output directory, `overwrite` — output location and replacement policy.
- `platform` (`win32`/`darwin`/`linux`/`android`/`ios`), `arch` (`x64`/`arm64`/`ia32`/`arm`) — target OS/architecture; mapped to the correct Rust target triple, failing loudly when a cross toolchain is unavailable. iOS builds require a macOS host; Android builds require the Android SDK/NDK.
- `appVersion` / `buildVersion` — version stamped into `tauri.conf.json`.
- `portable` — keep app data in the app folder (security warning applies: shared builds leak logins).

### Window & shell

`width` (1280), `height` (800), `minWidth`, `minHeight`, `maxWidth`, `maxHeight`, `x`, `y`, `maximize`, `fullScreen`, `alwaysOnTop`, `hideWindowFrame`, `showMenuBar`, `backgroundColor`, `tray` (`'true'`/`'false'`/`'start-in-tray'`), `singleInstance`, `disableContextMenu`, `disableDevTools`, `zoom` (1.0), `titleBarStyle`, `counter`, `bounce`, `fastQuit`, `bookmarksMenu`, `processEnvs`, `accessibilityPrompt` (internal default), and `tauriOptions` — a JSON object deep-merged into the generated `tauri.conf.json`, replacing the removed `--browserwindow-options`.

### URL routing & auth

- `internalUrls` — regex of URLs considered internal (default: same base domain). Login pages (including Google and Cloudflare challenge domains) always stay in-app.
- `strictInternalUrls` — exact-URL internal matching only.
- `blockExternalUrls` — block external navigation instead of opening the system browser.
- `proxy` — single proxy URL; `proxyRules` — Chromium-style proxy rules.
- `browserExtensions` — unpacked extension directory (repeatable via CLI); best-effort on Windows/WebView2, ignored elsewhere.
- `cloudflare` — keep Cloudflare challenge/Turnstile/Access flows in-app (challenge and Access domains treated as internal). Does not bypass challenges.

### Browser behavior

- `inject` — CSS/JS files injected into every page (JS verbatim; CSS wrapped in a style element), applied at document start.
- `adguard` / `adguardEnabled` — built-in adblock engine (bundled EasyList + EasyPrivacy + HELIX supplement) plus optional extra rules files layered over it; passing any `adguard` file also enables the engine.
- `lang` — locale passed to the webview.
- `clearCache` — clear browsing data on startup.
- `diskCacheSize` — webview disk cache size (Windows browser arg).
- `fileDownloadOptions` — presence enables app-managed downloads, saved silently to the system Downloads folder; `{ "saveAs": true }` prompts per download. Omit entirely to disable downloads.
- `enableEs3Apis` — force WebGL 2.0 activation (browser arg).
- `disableGpu`, `ignoreGpuBlacklist`, `ignoreCertificate`, `insecure` — browser-args pass-throughs (Windows/WebView2 surface; ignored where the platform webview has no equivalent).

### Frameworks & recipes

- `framework` — frontend scaffold for the generated workspace: `vanilla` (default, the Tauri v2 default), `svelte`, `react`, or `vue`. The Rust core is always the bundled scripted core; installers are the stock Tauri v2 bundle installers, built only when `bundleTargets` is given.
- `catalogue` (alias `catalog`) — catalogue profile id (taurifier-catalog): supplies target URL, name, options and remote injects; explicit args override. CLI: `taurifier --catalogue "<app>"`. Programmatic (the primary path for catalogue apps): `await buildTaurifierApp({ catalogue: 'lewdzone' })` — profiles are plain `RawOptions`-shaped objects merged by `getOptions`, identical for CLI and API callers.
- `optionsFile` — JSON file of option values merged under explicit CLI args.
- `template` — path to a user-provided app template directory (containing `src-tauri/` plus your frontend); replaces the bundled Taurifier template and framework scaffold while the builder still stamps options, injects, icon and `tauri.conf.json`. The template must build on Taurifier's runtime methods for Taurifier features. Templates need not carry `@tauri-apps/cli` themselves — the builder bundles it and falls back to its own copy when the workspace install lacks it.
- `scaffold` — path to emit a usable template into (canonical Rust core + `adblock/` + `--framework` frontend + complete `package.json` with taurifier pinned as a devDependency at the running builder's version and no `@tauri-apps/cli` of its own — Taurifier bundles and satisfies it — + generated `scripts/build-app.mjs` with every scaffold-time arg baked in as defaults + identity frozen in `tauri.conf.json`). With a target URL also given, builds from the scaffold afterwards; with none, emits and exits. CLI forms: `taurifier --scaffold <path>`, `taurifier --scaffold <path> "<Name>" "<URL>" [options]`. Mutually exclusive with `template`.
- `bundleTargets` — comma-separated Tauri bundle targets, **opt-in**: without it (or with `skipBundle`) the build produces only the loose binary under `src-tauri/target/build/<channel>/`, assembled in place with its loader DLLs and loose `resources/` internals (staged frontend served via the runtime `app://` protocol) and mirrored to the output directory — never a portable self-contained exe, since the installer (including its Portable mode) is what ships the app structure; `installMode` — NSIS `currentUser`/`perMachine`; `signingIdentity` — macOS codesigning identity.

### Global shortcuts

`globalShortcuts` — a JSON file path (CLI) or parsed array (API): `[{ "key": "Control+Shift+K", "inputEvents": [...] }]`.

## Removed Nativefier options

Removed outright (no compatibility shims): `--electron-version`, `--widevine`, `--flash`/`--flash-path`, `--chromium`, `--user-agent`, `--user-agent-honest`, `--extension`, `--browserwindow-options`, `--downloads-enabled`/`--save-as`, `--upgrade`, `--conceal`, `--win32metadata`, `--app-copyright`, `--darwin-dark-mode-support`, `--disable-old-build-warning-yesiknowitisinsecure`, `--basic-auth-username`/`--basic-auth-password`, `--app-template`, `--installer-template`, `--system-browser-auth`.

| Removed | Replacement |
|---|---|
| `--browserwindow-options` | `--tauri-options` |
| `--downloads-enabled` + `--save-as` | `--file-download-options <json>` (e.g. `{"saveAs":true}`) |
| `--user-agent` / `--user-agent-honest` | None — the native webview serves the correct platform UA by construction |
| `--widevine` | Platform webview CDM support (WebView2/WKWebView native DRM) |
| `--extension` | `--browser-extensions` (Windows/WebView2 best-effort via load-extension; ignored elsewhere) |
| `--upgrade` | Rebuild with the same `--identifier` (profile continuity) |

## Template contract

The builder copies its canonical Rust core to a scratch workspace, stamps the `--framework` frontend scaffold, then writes `src-tauri/taurifier-options.json` (the normalized options above, camelCase) and `src-tauri/src/generated_inject.rs` (`INJECT_SCRIPT` raw string), stamps `tauri.conf.json` (productName/version/identifier, installer mode/signing, deep-link/updater plugin config, then your `tauriOptions` merge) and arg-gated capabilities, generates icons from the resolved source icon, and builds. Binaries land in `src-tauri/target/build/<channel>/` (release/debug); loader DLLs and the staged loose frontend (`resources/frontend`, refreshed via the template hash-gate when present) are assembled beside the binary there, and that tree is mirrored to the output directory. The generated app is yours to redesign afterwards. Runtime code is modular: shared helpers for shared logic and per-OS modules under `platform/{windows,macos,linux}`.

## Return value & errors

`buildTaurifierApp` resolves to the output directory path containing the binary and bundles. It rejects on: missing framework scaffold, missing Rust toolchain, unsupported platform, existing output with `noOverwrite` enabled (`--no-overwrite`), and any child-process failure (npm/tauri/cargo output tail included in the error). The CLI exits `1` on build failure. Nothing is returned silently on partial output — an empty result is an error.
