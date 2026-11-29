#!/usr/bin/env bash
# Installs a built package on a bare container of one distribution and runs tools/check-package.sh
# through it: as root after the install, as an ordinary user, and after the removal. The same
# script runs locally (podman or docker) and in the release workflow, so a local run is the CI run.
#
#   tools/ci/package-install-test.sh <distro>          install, check, remove
#   tools/ci/package-install-test.sh <distro> refuse   the package manager must refuse the install
#
# The KWin update is simulated by reinstalling KWin's headers after making the recorded build look
# stale: the package manager's own trigger has to notice and rebuild, with no systemd in the box.
#
# Distros: neon ubuntu fedora opensuse arch, and for `refuse` debian13 ubuntu2404 (Fedora 43 is
# not one: Fedora moves Plasma within a release, and 43 has had KWin 6.7 since mid-2026).
# Needs dist/ from tools/package.sh. IMAGE=... overrides the distro's image.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
distro="${1:?usage: package-install-test.sh <distro> [refuse]}"
mode="${2:-install}"
RUNTIME="${RUNTIME:-$(command -v podman || command -v docker)}"

case "$distro" in
  neon)       image=invent-registry.kde.org/neon/docker-images/plasma:user
              install="apt-get update && apt-get install -y --no-install-recommends ./dist/deb/kosmic_*.deb"
              update="apt-get install --reinstall -y --no-install-recommends kwin-dev"
              remove="apt-get remove -y kosmic" ;;
  ubuntu)     image=docker.io/library/ubuntu:26.04
              install="apt-get update && apt-get install -y --no-install-recommends ./dist/deb/kosmic_*.deb"
              update="apt-get install --reinstall -y --no-install-recommends kwin-dev"
              remove="apt-get remove -y kosmic" ;;
  debian13)   image=docker.io/library/debian:13-slim
              install="apt-get update && apt-get install -y --no-install-recommends ./dist/deb/kosmic_*.deb" ;;
  ubuntu2404) image=docker.io/library/ubuntu:24.04
              install="apt-get update && apt-get install -y --no-install-recommends ./dist/deb/kosmic_*.deb" ;;
  fedora)     image=registry.fedoraproject.org/fedora:latest
              install="dnf install -y --setopt=install_weak_deps=False ./dist/fedora/kosmic-*.rpm"
              update="dnf reinstall -y kwin-devel"
              remove="dnf remove -y kosmic" ;;
  opensuse)   image=registry.opensuse.org/opensuse/tumbleweed:latest
              install="zypper --non-interactive install --no-recommends --allow-unsigned-rpm ./dist/opensuse/kosmic-*.rpm"
              update="zypper --non-interactive install -f --no-recommends kwin6-devel"
              remove="zypper --non-interactive remove kosmic" ;;
  arch)       image=docker.io/library/archlinux:latest
              install="pacman -Syu --noconfirm && pacman -U --noconfirm ./dist/arch/kosmic-*.pkg.tar.zst"
              update="pacman -S --noconfirm kwin"
              remove="pacman -R --noconfirm kosmic" ;;
  *) echo "unknown distro: $distro" >&2; exit 2 ;;
esac
image="${IMAGE:-$image}"

ls "$REPO"/dist/*/kosmic* >/dev/null 2>&1 || { echo "no packages in dist/ -- run tools/package.sh first" >&2; exit 1; }

id="$("$RUNTIME" run -d --rm --user root -v "$REPO:/w:ro,z" -w /w -e DEBIAN_FRONTEND=noninteractive -e LANG=C.UTF-8 "$image" sleep 3600)"
trap '"$RUNTIME" rm -f "$id" >/dev/null 2>&1 || true' EXIT
step() { printf '\n== %s: %s\n' "$distro" "$*"; }

if [ "$mode" = refuse ]; then
  step "the package manager must refuse the install"
  if out="$("$RUNTIME" exec "$id" sh -c "$install" 2>&1)"; then
    echo "FAIL: installed on a KWin older than 6.5" >&2; exit 1
  fi
  printf '%s\n' "$out" | tail -n 12
  # Refused for the right reason, not for a missing file or a broken mirror.
  printf '%s\n' "$out" | grep -q 'kwin' || { echo "FAIL: refused, but not over KWin" >&2; exit 1; }
  echo "refused, as it should"
  exit 0
fi

step "install"
"$RUNTIME" exec "$id" sh -c "$install"
step "KWin $("$RUNTIME" exec "$id" sh -c "sed -n 's/.*KWIN_PLUGIN_VERSION_STRING \"\\(.*\\)\"/\\1/p' /usr/include/kwin/config-kwin.h")"
step "checks as root"
"$RUNTIME" exec "$id" bash tools/check-package.sh root
step "checks as a user"
"$RUNTIME" exec --user 1000:1000 -e HOME=/tmp/kosmic-home "$id" sh -c 'mkdir -p "$HOME" && bash tools/check-package.sh user'
step "a KWin update rebuilds through the package manager's trigger"
"$RUNTIME" exec "$id" sh -c 'echo "kwin=0 kosmic=0" > /var/lib/kosmic/built-for'
"$RUNTIME" exec "$id" sh -c "$update"
stamp="$("$RUNTIME" exec "$id" cat /var/lib/kosmic/built-for)"
case "$stamp" in
  "kwin=0 kosmic=0") echo "FAIL: the trigger did not run kosmic-rebuild" >&2; exit 1 ;;
  *) echo "   rebuilt: $stamp" ;;
esac
"$RUNTIME" exec "$id" bash tools/check-package.sh root
step "remove"
"$RUNTIME" exec "$id" sh -c "$remove"
"$RUNTIME" exec "$id" bash tools/check-package.sh removed
step "passed"
