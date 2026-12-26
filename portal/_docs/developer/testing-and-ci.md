---
title: "Testing and CI"
description: "Development setup, verification gates, CI, versioning and changelog policy for Taurifier contributors."
slug: "developer/testing-and-ci"
category: "Developer Guide"
weight: 2
---

## Development setup

```bash
git clone https://github.com/HELIX-Origin-Dev/Taurifier.git
cd taurifier
npm install
npm run build        # tsc: shared + src  (app template builds at wrap time)
npm run lint
npm run test:unit    # jest unit tests on compiled lib/
```

Notes:

- Run tests on the **built** output (`lib/`), not `src/` directly.
- Coverage collection is disabled in the Jest config (the babel-plugin-istanbul instrumentation currently crashes on Node 26); `npx jest --coverage=false` is belt-and-suspenders.
- Wrapping an app needs a Rust toolchain from the user's own rustup installation (the builder never installs Rust itself) — see [Getting started](/user/getting-started/).

## Verification gate

Static checks are hygiene only; every runtime change needs live proof:

1. `npm run build && npm run lint && npx jest --coverage=false`
2. Wrap a real site end-to-end and **launch the produced binary**, clicking through it in the real window (leave it open for the user). CDP attachment is prohibited for Taurifier apps (bot-flagged) — verification is the launched binary plus real interaction, never direct-call probes alone.
3. For template changes, build the template itself and launch it.

CI is a thin trigger into the org test gate (`helix-forge` test-matrix, `node` profile: install → org-standards audit → test suite) on Windows + Linux legs, path-scoped to source/config/workflow changes so docs-only changes don't pay the multi-OS gate.

## Versioning & changelog

Taurifier continues Nativefier's versioning system (semver from `52.0.0`); the first Taurifier version is `53.0.0`. The changelog history is **preserved in full** — new sections are prepended, old entries are never rewritten or dropped, and every future version carries the Taurifier name.

## Releasing

Releases are cut by pushing a `v<version>` tag (or dispatching `.github/workflows/release.yml` with a tag). Per-platform workflows (`build-{linux,macos,windows}.yml`) compile the native Rust builder binaries, `scripts/release/assemble-wrapper.sh` bundles them with `node-wrapper/` and `template/app/`, and the release workflow publishes notes rendered from the matching `CHANGELOG.md` section, attaches the binaries and `SHA256SUMS.txt`, and publishes `@helix-origin-dev/taurifier` to GitHub Packages.
