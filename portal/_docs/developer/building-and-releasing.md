---
title: "Building & Releasing"
description: "Development setup, verification gates, versioning and changelog policy for Taurifier contributors."
slug: "developer/building-and-releasing"
category: "Developer Guide"
weight: 2
---

## Development setup

```bash
git clone https://github.com/HELIX-Origin-Dev/taurifier.git
cd taurifier
npm install
npm run build        # tsc: shared + src  (app template builds at wrap time)
npm run lint
npm run test:unit    # jest unit tests on compiled lib/
```

Notes:

- Run tests on the **built** output (`lib/`), not `src/` directly.
- Coverage instrumentation currently crashes on Node 26
  (babel-plugin-istanbul/test-exclude) — run `npx jest --coverage=false`
  for a clean signal.
- Wrapping an app needs the managed Rust toolchain (auto-bootstrapped into
  `~/.cache/taurifier/` on first build) — see
  [Getting started](/user/getting-started/).

## Verification gate

Static checks are hygiene only; every runtime change needs live proof:

1. `npm run build && npm run lint && npx jest --coverage=false`
2. Wrap a real site end-to-end and **launch the produced binary**,
   clicking through it in the real window (leave it open for the user).
   CDP attachment is prohibited for Taurifier apps (bot-flagged) —
   verification is the launched binary plus real interaction, never
   direct-call probes alone.
3. For template changes, build the template itself and launch it.

## Versioning & changelog

Taurifier continues Nativefier's versioning system (semver from `52.0.0`);
the first Taurifier version is `53.0.0`. The changelog history is
**preserved in full** — new sections are prepended, old entries are never
rewritten or dropped, and every future version carries the Taurifier name.

## Releasing

No package release exists yet and none should be cut until the revival is
finished and the premade templates are proven. Distribution will use
GitHub Packages (scoped `@helix-origin-dev/taurifier`) rather than npmjs.
