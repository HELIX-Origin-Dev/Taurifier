#!/bin/sh
# Post-install / post-upgrade hook for Debian (.deb) and RPM (.rpm) packages.
# Refreshes system desktop-entry and icon caches after package changes.
set -u

if command -v update-desktop-database >/dev/null 2>&1; then
  for sys_apps in /usr/share/applications /usr/local/share/applications; do
    if [ -d "$sys_apps" ]; then
      update-desktop-database "$sys_apps" >/dev/null 2>&1 || true
    fi
  done
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1 && [ -d /usr/share/icons/hicolor ]; then
  gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor >/dev/null 2>&1 || true
fi

exit 0
