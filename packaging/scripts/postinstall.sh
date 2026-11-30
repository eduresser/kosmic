#!/bin/sh
# Must never fail the install.
/usr/bin/kosmic-rebuild --install || true
if [ -d /run/systemd/system ]; then
  systemctl daemon-reload >/dev/null 2>&1 || true
  systemctl enable kosmic-rebuild.path kosmic-rebuild.service >/dev/null 2>&1 || true
  systemctl start kosmic-rebuild.path >/dev/null 2>&1 || true
fi
# From a terminal (sudo), the user who ran it is set up in their running session: on a first install
# when KOSMIC is off for them or an older ./install.sh copy would shadow the package's. An upgrade
# only hides Activate KOSMIC from a user who has it on; it never re-enables what a user turned off.
# Discover sets no SUDO_USER.
first_install=0
case "${1:-}" in
  configure) [ -z "${2:-}" ] && first_install=1 ;;  # deb: no previously configured version
  1) first_install=1 ;;                             # rpm: the only copy is this one
  [0-9]*.*) [ -z "${2:-}" ] && first_install=1 ;;   # pacman: post_install gets the new version only
esac
user="${SUDO_USER:-}"
uid="$(id -u "$user" 2>/dev/null)"
home="$(getent passwd "$user" 2>/dev/null | cut -d: -f6)"
as_user() {
  runuser -u "$user" -- env HOME="$home" XDG_RUNTIME_DIR="/run/user/$uid" \
    DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$uid/bus" "$@"
}
if [ -n "$user" ] && [ "$user" != root ] && [ -n "$uid" ] && [ -S "/run/user/$uid/bus" ]; then
  on="$(as_user kreadconfig6 --file kwinrc --group Plugins --key kosmic-tilingEnabled 2>/dev/null)"
  old=0
  for f in .local/share/kwin/scripts/kosmic-tiling .config/environment.d/10-kosmic.conf \
           .config/systemd/user/kosmic-rebuild.path .local/bin/kosmic-stated; do
    [ -e "$home/$f" ] && old=1
  done
  if [ "$first_install" = 1 ] && { [ "$on" != true ] || [ "$old" = 1 ]; }; then
    echo "KOSMIC: activating for $user"
    as_user kosmic-setup || echo "KOSMIC: activation failed; run kosmic-setup as $user to see why"
  elif [ "$on" = true ]; then
    as_user sh -c 'd="$HOME/.local/share/applications"; mkdir -p "$d" &&
      { grep -v "^NoDisplay=" /usr/share/applications/kosmic-activate.desktop; echo NoDisplay=true; } \
        > "$d/kosmic-activate.desktop" && { kbuildsycoca6 >/dev/null 2>&1 || true; }' || true
  fi
elif [ "$first_install" = 1 ]; then
  echo "KOSMIC: run Activate KOSMIC from the application menu (or kosmic-setup), or log out and back in."
fi
exit 0
