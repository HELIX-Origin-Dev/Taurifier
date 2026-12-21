# App Catalogue

The prebuilt app catalogue — curated entries with the exact options, injects, and icon/filter configuration each site needs — now lives in its own repository: [taurifier-catalog](https://github.com/HELIX-Origin-Dev/taurifier-catalog) (served at https://taurifier-catalog.helix-origin.club/).

This file previously held the upstream community build-command recipes. Those Electron-era recipes used removed options (`--widevine`, `--browserwindow-options`, `--extension`, …) and are superseded by the catalogue repo's per-site entries for the Tauri v2 builder. Only add a site to the catalogue when it needs something special beyond a plain `taurifier <url>` wrap, and keep each entry to the strict necessary configuration.
