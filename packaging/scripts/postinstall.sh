#!/bin/sh
# Must never fail the install.
/usr/bin/kosmic-rebuild || true
if [ -d /run/systemd/system ]; then
  systemctl daemon-reload >/dev/null 2>&1 || true
  systemctl enable kosmic-rebuild.path kosmic-rebuild.service >/dev/null 2>&1 || true
  systemctl start kosmic-rebuild.path >/dev/null 2>&1 || true
fi
# Debian and Ubuntu updaters offer a restart when this flag is set; the login after it offers setup.
echo kosmic >> /run/reboot-required.pkgs 2>/dev/null && : > /run/reboot-required 2>/dev/null
echo "KOSMIC: restart, then click Activate in the notification at login (or run kosmic-setup)."
exit 0
