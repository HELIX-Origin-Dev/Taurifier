---
title: "Troubleshooting"
description: "Common Taurifier build issues: slow first builds, toolchain setup, icons, platform notes, and sign-in."
slug: "user/troubleshooting"
category: "User Guide"
weight: 4
---

## First build is slow

Expected. The first build compiles the template's dependencies (into the template's own `src-tauri/target`, reused by later builds of that template, plus your cargo registry cache). Later builds reuse those and only recompile what changed. Use `--skip-bundle` while iterating if you only need the binary.

## "Rust toolchain not found"

Taurifier uses your own rustup/cargo installation exactly as rustup resolves it (`RUSTUP_HOME`/`CARGO_HOME` env, else `~/.rustup` + `~/.cargo`, toolchain found on `PATH` or in `$CARGO_HOME/bin`) and never installs Rust itself — there is no bootstrap step. If no working toolchain is found, install Rust from <https://www.rust-lang.org/tools/install> (rustup) and re-run.

## Build locations and caches

Everything Taurifier itself caches lives under one root (`~/.cache/taurifier/`, override with `TAURIFIER_CACHE_DIR`):

- `node-modules/` — dependency trees reused across wraps, keyed by lockfile hash

Cargo's target dir is not part of this cache (it is the template's own `src-tauri/target`, or your `CARGO_TARGET_DIR`), and neither Rust homes nor the npm cache are redirected here — those toolchains keep their own.

Delete the folder to reset Taurifier's own caches; your Rust installation lives in its standard homes and is untouched.

## Icons look wrong or tiny

Icon resolution order: your `--icon` → icons catalogue → site favicon → placeholder. Some sites' favicons are tiny or non-square (LewdZone is a prime example); Taurifier force-fits them (`tauri icon --fit cover`), which can look poor. Supply a proper square source icon with `--icon`, or rely on the catalogue's official icon where available.

## Sign-in problems (Google etc.)

Native webviews present the platform's real browser user agent, which is what sign-in flows check — overriding it with `--user-agent` was removed because it breaks that identity. Sign-in must happen inside the app's own webview — a separate browser's session/cookies never transfer into the app profile. Popup/window.open sign-in flows are routed back into the app window when internal.

## Site UI looks clipped or covered in ads

Some sites assume a full browser window. Fixes, in order:

1. Template/catalogue inject presets (per-site CSS shipped with premade templates and catalogue entries).
2. Your own `--inject` CSS/JS files.
3. `--zoom`, `--min-width`/`--min-height`, `--hide-window-frame` adjustments.

Note there is no network-level ad blocking in native webviews; template injects handle cosmetic/script-level filtering per site.

## macOS DMG / cross-platform notes

Some installers only build on their own platform (a `.dmg` needs macOS tooling). Cross-arch builds require the target's Rust stdlib/linker, which the builder installs on demand via `rustup target add`; when a target or installer toolchain is unavailable the build fails loudly instead of silently producing host-arch output.

## Getting help

Run with `--verbose` for full logs. Builds invoke `cargo`, `rustup`, `git` (templates repo only), and npm lifecycle scripts (`node` must be resolvable — the builder puts its own Node directory first on the child PATH).
