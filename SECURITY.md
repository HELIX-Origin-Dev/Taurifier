# Security Policy

## Security Design

Taurifier builds desktop apps that load websites in the platform's native
webview (WebView2 / WKWebView / WebKitGTK). Its security posture:

- **Native platform identity.** Generated apps present the webview's stock
  platform user agent — never a spoofed or custom one — and there is no
  CDP/DevTools-protocol communication, no driving of the user's system
  browser, and no extraction of system-browser cookies anywhere in the
  builder or templates.
- **Remote content gets no IPC.** Wrapped sites run with no Tauri IPC
  capabilities; only the template's local shell page can use core APIs.
  Navigation and popup routing are allowlist-based (internal URLs, login
  pages, and configured rules), with external links handed to the system
  browser and blockable via `--block-external-urls`.
- **No secrets in the builder.** Taurifier itself stores no credentials.
  Options a user passes at build time (e.g. basic-auth credentials) are
  baked into their own generated app — treat generated apps accordingly
  and never share a build used with real credentials.
- **Your Rust toolchain, as rustup resolves it.** Builds use the user's
  own rustup/cargo homes (`RUSTUP_HOME`/`CARGO_HOME`, else `~/.rustup` +
  `~/.cargo`); Taurifier never redirects them into its cache, and
  likewise leaves npm's own cache alone. Its own cache under
  `~/.cache/taurifier/` holds only Taurifier-produced reuse
  material (compiled dependencies, templates).
- **Downloads are opt-in.** App-managed download handling and save prompts
  exist only when `--downloads-enabled` / `--save-as` are passed.

## Supported Versions

Security fixes are applied on `main` and shipped in the next tagged
release. Taurifier continues Nativefier's versioning from `52.0.0`
(first Taurifier version: `53.0.0`, not yet published).

## Reporting a Vulnerability

Please report responsibly:

- Open a **Private Security Advisory** on
  [GitHub Security Advisories](https://github.com/HELIX-Origin-Dev/Taurifier/security/advisories/new).
- Do not publicly disclose issues before a fix is available.
- Include your OS, Taurifier version, the exact command/options used,
  reproduction steps, and expected vs. actual behaviour. Verbose logs
  (`--verbose`) are helpful context.
