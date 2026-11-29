#!/bin/sh
# Must never fail the install.
/usr/bin/kosmic-rebuild || true
if [ -d /run/systemd/system ]; then
  systemctl daemon-reload >/dev/null 2>&1 || true
  systemctl enable kosmic-rebuild.path kosmic-rebuild.service >/dev/null 2>&1 || true
  systemctl start kosmic-rebuild.path >/dev/null 2>&1 || true
fi
exit 0
