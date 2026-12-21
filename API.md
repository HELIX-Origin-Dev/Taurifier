# Taurifier API

Taurifier can be used two ways, with identical options through the same normalization/build path:

- **CLI:** `taurifier <targetUrl> [outputDirectory] [options]` (from a clone: `node lib/cli.js ...` is the developer shortcut).
- **Programmatic:** `buildNativefierApp(options)` from the package entry point (async), plus the legacy callback-style default export for compatibility with very old callers.

```ts
import { buildNativefierApp } from 'taurifier';

const appPath = await buildNativefierApp({
  targetUrl: 'https://example.com',
  name: 'Example',
  tray: 'true',
});
```

## Options

All options are `RawOptions` (see `shared/src/options/model.ts`). Defaults are applied during normalization; the full annotated list is in the [CLI reference](https://taurifier.helix-origin.club/user/cli-reference/). The most-used options:

### Identity & output

- `name` — app name (inferred from the page title when omitted).
- `icon` — source icon image (`.png` preferred; Windows `.ico` accepted and PNG-extracted for `tauri icon`). Resolution order when omitted: icons catalogue → site favicon → bundled placeholder.
- `identifier` — reverse-domain bundle/app id. Stable across rebuilds so upgrades keep app data; generated from name+URL by default.
- `out` / positional output directory, `overwrite` — output location and replacement policy.
- `platform` (`win32`/`darwin`/`linux`), `arch` (`x64`/`arm64`/`ia32`/`arm`) — target OS/architecture; mapped to the correct Rust target triple, failing loudly when a cross toolchain is unavailable.
- `appVersion` / `buildVersion` — version stamped into `tauri.conf.json`.
- `portable` — keep app data in the app folder (security warning applies: shared builds leak logins).

### Window & shell

`width` (1280), `height` (800), `minWidth`, `minHeight`, `maxWidth`, `maxHeight`, `x`, `y`, `maximize`, `fullScreen`, `alwaysOnTop`, `hideWindowFrame`, `showMenuBar`, `backgroundColor`, `tray` (`'true'`/`'false'`/`'start-in-tray'`), `singleInstance`, `disableContextMenu`, `disableDevTools`, `zoom` (1.0), `titleBarStyle`, `counter`, `bounce`, `fastQuit`, `bookmarksMenu`, `processEnvs`, `accessibilityPrompt` (internal default), and `tauriOptions` — a JSON object deep-merged into the generated `tauri.conf.json`, replacing the removed `--browserwindow-options`.

### URL routing & auth

- `internalUrls` — regex of URLs considered internal (default: same base domain). Login pages (including Google and Cloudflare challenge domains) always stay in-app.
- `strictInternalUrls` — exact-URL internal matching only.
- `blockExternalUrls` — block external navigation instead of opening the system browser.
- `systemBrowserAuth` (default `true`) — route Google sign-in (`accounts.google.*`) to the default browser; set `false` to keep it in-app.
- `basicAuthUsername` / `basicAuthPassword` — HTTP basic auth for the initial load context (credentials are baked into the generated app; never share such builds).
- `proxy` — single proxy URL; `proxyRules` — Chromium-style proxy rules.

### Browser behavior

- `inject` — CSS/JS files injected into every page (JS verbatim; CSS wrapped in a style element), applied at document start.
- `lang` — locale passed to the webview.
- `clearCache` — clear browsing data on startup.
- `diskCacheSize` — webview disk cache size (Windows browser arg).
- `downloadsEnabled` (default `false`) — app-managed downloads, saved silently to the system Downloads folder. The download *directory* is a template-level runtime setting in templates that expose one.
- `saveAs` (default `false`) — prompt with a save dialog per download (starting in the system Downloads folder). Has effect with `downloadsEnabled`.
- `enableEs3Apis` — force WebGL 2.0 activation (browser arg).
- `disableGpu`, `ignoreGpuBlacklist`, `ignoreCertificate`, `insecure` — browser-args pass-throughs (Windows/WebView2 surface; ignored where the platform webview has no equivalent).

### Templates

- `appTemplate` — full path or name (searched in package templates, cwd templates, sibling templates repo, shared cache, then pulled from the templates repo). Default: bundled Svelte template.
- `installerTemplate` — full path or name under a templates `installer/` dir (e.g. `helix-modernxp`). Default: bundled generic `stock` installer template. A template's paired `installer/` directory applies when its app template provides one.
- `bundleTargets` — comma-separated Tauri bundle targets; `skipBundle` — binary only; `installMode` — NSIS `currentUser`/`perMachine`; `signingIdentity` — macOS codesigning identity.

### Global shortcuts

`globalShortcuts` — a JSON file path (CLI) or parsed array (API): `[{ "key": "Control+Shift+K", "inputEvents": [...] }]`.

## Removed Nativefier options

Removed outright (no compatibility shims): `--electron-version`, `--widevine`, `--flash`/`--flash-path`, `--chromium`, `--user-agent`, `--user-agent-honest`, `--extension`, `--browserwindow-options`, `--file-download-options`, `--upgrade`, `--conceal`, `--win32metadata`, `--app-copyright`, `--darwin-dark-mode-support`, `--disable-old-build-warning-yesiknowitisinsecure`.

| Removed | Replacement |
|---|---|
| `--browserwindow-options` | `--tauri-options` |
| `--file-download-options` | `--downloads-enabled` + `--save-as` |
| `--user-agent` / `--user-agent-honest` | None — the native webview serves the correct platform UA by construction |
| `--widevine` | Platform webview CDM support (WebView2/WKWebView native DRM) |
| `--extension` | No unpacked-extension loading in Tauri/WebView2 (a future `--browser-extensions` toggle covers the Windows capability flag only) |
| `--upgrade` | Rebuild with the same `--identifier` (profile continuity) |

## Template contract

A template is any Tauri v2 project. The builder copies it to a scratch workspace, then writes `src-tauri/nativefier-options.json` (the normalized options above, camelCase) and `src-tauri/src/generated_inject.rs` (`INJECT_SCRIPT` raw string), stamps `tauri.conf.json` (productName/version/identifier, installer mode/signing, installer template/hooks/images wiring, then your `tauriOptions` merge), generates icons from the resolved source icon, and builds. Your Rust opts in by reading those files; templates that don't consume them still build. Templates should be modular: shared helpers for shared logic and per-OS modules under `platform/{windows,macos,linux}`.

## Return value & errors

`buildNativefierApp` resolves to the output directory path containing the binary and bundles. It rejects on: missing/invalid template, missing Rust toolchain bootstrap failure, unsupported platform, existing output without `--overwrite`, and any child-process failure (npm/tauri/cargo output tail included in the error). The CLI exits `1` on build failure. Nothing is returned silently on partial output — an empty result is an error.
