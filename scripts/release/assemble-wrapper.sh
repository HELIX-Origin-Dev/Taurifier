#!/usr/bin/env bash
# Assemble the publishable Node wrapper package from the per-platform
# Rust binary artifacts produced by build-{linux,macos,windows}.yml.
# Usage: assemble-wrapper.sh <artifacts-dir>
# Expects <artifacts-dir>/taurifier-<platform>-<arch>/taurifier-<platform>-<arch>[.exe]
# and writes node-wrapper/bin/<platform>-<arch>/taurifier[.exe] plus
# node-wrapper/template/app (build output excluded).
set -euo pipefail

ARTIFACTS="${1:?usage: assemble-wrapper.sh <artifacts-dir>}"
WRAPPER="node-wrapper"

place() {
  local platform="$1" arch="$2" src_name="$3" dest_name="$4"
  local src="$ARTIFACTS/taurifier-${platform}-${arch}/${src_name}"
  local dest_dir="$WRAPPER/bin/${platform}-${arch}"
  test -f "$src" || { echo "ERROR: missing binary artifact $src" >&2; exit 1; }
  mkdir -p "$dest_dir"
  cp "$src" "$dest_dir/$dest_name"
  chmod +x "$dest_dir/$dest_name" || true
}

place linux x64 taurifier-linux-x64 taurifier
place linux arm64 taurifier-linux-arm64 taurifier
place darwin x64 taurifier-darwin-x64 taurifier
place darwin arm64 taurifier-darwin-arm64 taurifier
place win32 x64 taurifier-win32-x64.exe taurifier.exe
place win32 arm64 taurifier-win32-arm64.exe taurifier.exe

mkdir -p "$WRAPPER/template"
rm -rf "$WRAPPER/template/app"
cp -r template/app "$WRAPPER/template/app"
rm -rf "$WRAPPER/template/app/src-tauri/target" "$WRAPPER/template/app/src-tauri/gen" \
       "$WRAPPER/template/app/adblock/target"

if [ -f VERSION ]; then
  PKG_VER="$(tr -d '[:space:]' < VERSION)"
  node -e "const fs=require('fs'),p='$WRAPPER/package.json',d=JSON.parse(fs.readFileSync(p,'utf8'));d.version=process.argv[1];fs.writeFileSync(p,JSON.stringify(d,null,2)+'\n');" "$PKG_VER"
  echo "Stamped $WRAPPER/package.json version to $PKG_VER"
  if [ -f CHANGELOG.md ] && [ -f "$WRAPPER/README.md" ]; then
    node -e "
      const fs = require('fs');
      const ver = process.argv[1];
      const cl = fs.readFileSync('CHANGELOG.md', 'utf8');
      const escaped = ver.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
      const re = new RegExp('## \\\\[' + escaped + '\\\\][^\\n]*\\n([\\s\\S]*?)(?=\\n## \\\\[|$)');
      const m = cl.match(re);
      const readmePath = '$WRAPPER/README.md';
      let readme = fs.readFileSync(readmePath, 'utf8');
      const marker = '## Release Notes';
      const idx = readme.indexOf(marker);
      if (idx !== -1 && m) {
        const body = '## Release Notes (' + ver + ')\n\n' + m[1].trim() + '\n';
        fs.writeFileSync(readmePath, readme.slice(0, idx) + body, 'utf8');
      }
    " "$PKG_VER"
    echo "Populated $WRAPPER/README.md release notes for $PKG_VER"
  fi
fi

echo "Assembled $WRAPPER/bin + $WRAPPER/template/app"
