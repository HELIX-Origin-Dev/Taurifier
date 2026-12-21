---
title: "Troubleshooting"
description: "Common Taurifier build issues: slow first builds, toolchain bootstrap, icons, platform notes, and sign-in."
slug: "user/troubleshooting"
category: "User Guide"
weight: 4
---

## First build is slow

Expected. The first build bootstraps Taurifier's managed Rust toolchain
into `~/.cache/taurifier/.rustup` + `~/.cache/taurifier/.cargo` and compiles
the template's dependencies into the shared cargo target cache. Later builds
reuse both and only recompile the app crate. Use `--skip-bundle` while
iterating if you only need the binary.

## "Rust toolchain not found"

Taurifier manages its own toolchain in its cache root — you should never
need to install Rust yourself. If bootstrap fails (network restrictions),
install Rust manually from <https://www.rust-lang.org/tools/install> and
re-run; or point `RUSTUP_HOME`/`CARGO_HOME` at an existing toolchain, which
Taurifier will then respect. A system-installed Rust is otherwise ignored
by Taurifier (it uses its isolated managed versions) but keeps working for
everything else.

## Build locations and caches

Everything Taurifier caches lives under one root
(`~/.cache/taurifier/`, override with `TAURIFIER_CACHE_DIR`):

- `npm/` — npm cache
- `.rustup/`, `.cargo/` — managed Rust toolchain
- `tauri-target/<hash>/` — shared compiled dependencies, keyed by template lockfile
- `templates/` — locally placed templates
- `templates-repo/` — pulled templates repository clone

Delete the folder to reset everything (next build re-bootstraps).

## Icons look wrong or tiny

Icon resolution order: your `--icon` → icons catalogue → site favicon →
placeholder. Some sites' favicons are tiny or non-square (LewdZone is a
prime example); Taurifier force-fits them (`tauri icon --fit cover`), which
can look poor. Supply a proper square source icon with `--icon`, or rely on
the catalogue's official icon where available.

## Sign-in problems (Google etc.)

Native webviews present the platform's real browser user agent, which is
what sign-in flows check — overriding it with `--user-agent` was removed
because it breaks that identity. If a provider still refuses embedded
sign-in on your platform, `--system-browser-auth` (on by default) routes
Google sign-in to your default browser. Popup/window.open sign-in flows
are routed back into the app window when internal.

## Site UI looks clipped or covered in ads

Some sites assume a full browser window. Fixes, in order:

1. Template/catalogue inject presets (per-site CSS shipped with premade
   templates and catalogue entries).
2. Your own `--inject` CSS/JS files.
3. `--zoom`, `--min-width`/`--min-height`, `--hide-window-frame` adjustments.

Note there is no network-level ad blocking in native webviews; template
injects handle cosmetic/script-level filtering per site.

## macOS DMG / cross-platform notes

Some installers only build on their own platform (a `.dmg` needs macOS
tooling). Cross-arch builds require the target's Rust stdlib/linker, which
the builder installs on demand via `rustup target add`; when a target or
installer toolchain is unavailable the build fails loudly instead of
silently producing host-arch output.

## Getting help

Run with `--verbose` for full logs. Builds invoke `cargo`, `rustup`,
`git` (templates repo only), and npm lifecycle scripts (`node` must be
resolvable — the builder puts its own Node directory first on the child
PATH).
