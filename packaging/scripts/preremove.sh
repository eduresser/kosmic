#!/bin/sh
# Upgrades keep the built files: deb passes upgrade/deconfigure, rpm the remaining count (>= 1).
# pacman runs pre_remove only on removal, with the version as $1.
case "${1:-}" in
  upgrade|failed-upgrade|deconfigure|[1-9]|[1-9][0-9]) ;;
  *)
    if [ -d /run/systemd/system ]; then
      systemctl disable --now kosmic-rebuild.path kosmic-rebuild.service >/dev/null 2>&1 || true
    fi
    /usr/bin/kosmic-rebuild --remove || true
    ;;
esac
exit 0
