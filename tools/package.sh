#!/usr/bin/env bash
# Builds the distribution packages, one per target in packaging/targets/. Nothing is compiled here:
# a package carries the KWin script, the two effects, the applet, kosmic-setup, the sources of the
# four compiled components and kosmic-rebuild. KWin loads a plugin only if it was built for exactly
# its own version, so the plugins cannot be shipped as binaries; kosmic-rebuild compiles them on the
# machine, when the package is installed and again when KWin changes (see packaging/kosmic-rebuild).
# What differs between targets is only the package format and the names of the dependencies.
#
#   tools/package.sh                  every target
#   tools/package.sh deb arch         the named targets
#   VERSION=1.1.1 tools/package.sh    an explicit version (default: the VERSION file)
#
# Needs cmake, nfpm (https://nfpm.goreleaser.com) for the deb and Arch targets and rpmbuild for the
# rpm ones: an rpm is built from packaging/rpm/kosmic.spec because nfpm cannot write file triggers.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${VERSION:-$(head -1 "$REPO/VERSION")}"
VERSION="${VERSION#v}"
export VERSION

command -v cmake >/dev/null 2>&1 || { echo "cmake not found" >&2; exit 1; }

if [ "$#" -gt 0 ]; then targets=("$@"); else
  targets=(); for f in "$REPO"/packaging/targets/*.env; do targets+=("$(basename "$f" .env)"); done
fi

STAGE="$REPO/dist/stage"
rm -rf "$STAGE"
cmake -S "$REPO" -B "$REPO/dist/cmake" -DCMAKE_INSTALL_PREFIX=/usr \
      -DINSTALL_PACKAGES=ON -DINSTALL_SETUP=ON -DINSTALL_SOURCES=ON \
      -DBUILD_STATED=OFF -DBUILD_CHORDHOLD=OFF -DBUILD_OUTLINE=OFF -DBUILD_SWIPE=OFF >/dev/null
DESTDIR="$STAGE" cmake --install "$REPO/dist/cmake" >/dev/null

for target in "${targets[@]}"; do
  conf="$REPO/packaging/targets/$target.env"
  [ -f "$conf" ] || { echo "unknown target: $target" >&2; exit 1; }
  unset FORMAT DEPENDS RECOMMENDS
  # shellcheck disable=SC1090
  . "$conf"
  out="$REPO/dist/$target"
  rm -rf "$out"; mkdir -p "$out"

  if [ "$FORMAT" = rpm ]; then
    command -v rpmbuild >/dev/null 2>&1 || { echo "rpmbuild not found (package rpm-build, or rpm on Debian/Ubuntu)" >&2; exit 1; }
    reqs=""
    for d in "${DEPENDS[@]}"; do reqs+="Requires:       $d"$'\n'; done
    recs=""
    for d in "${RECOMMENDS[@]}"; do recs+="Recommends:     $d"$'\n'; done
    REQS="${reqs%$'\n'}" RECS="${recs%$'\n'}" POST="$(cat "$REPO/packaging/scripts/postinstall.sh")" \
    PRE="$(cat "$REPO/packaging/scripts/preremove.sh")" awk '
      $0 == "@REQUIRES@"    { print ENVIRON["REQS"]; next }
      $0 == "@RECOMMENDS@"  { print ENVIRON["RECS"]; next }
      $0 == "@POSTINSTALL@" { print ENVIRON["POST"]; next }
      $0 == "@PREREMOVE@"   { print ENVIRON["PRE"]; next }
      { print }' "$REPO/packaging/rpm/kosmic.spec" > "$out/kosmic.spec"
    echo "== $target (rpm)"
    rpmbuild -bb --quiet "$out/kosmic.spec" \
      --define "_topdir $out/rpmbuild" --define "_rpmdir $out" --define "_build_name_fmt %%{NAME}-%%{VERSION}-%%{RELEASE}.%%{ARCH}.rpm" \
      --define "kosmic_version $VERSION" --define "kosmic_stage $STAGE" --define "kosmic_repo $REPO" \
      --define "_binary_payload w19.zstdio" --define "__brp_mangle_shebangs %{nil}"
    rm -rf "$out/rpmbuild"
    ls "$out"/*.rpm
    continue
  fi

  command -v nfpm >/dev/null 2>&1 || { echo "nfpm not found: https://nfpm.goreleaser.com/install/" >&2; exit 1; }
  deps=""
  for d in "${DEPENDS[@]}"; do deps+="  - \"$d\""$'\n'; done
  recs=""
  for d in "${RECOMMENDS[@]}"; do recs+="  - \"$d\""$'\n'; done
  # nfpm expands the environment in most fields but not in a content's src, so that one is filled in here.
  awk -v deps="${deps%$'\n'}" -v recs="${recs%$'\n'}" -v stage="$STAGE" '
    $0 == "@DEPENDS@" { print deps; next }
    $0 == "@RECOMMENDS@" { print recs; next }
    { gsub(/\$\{STAGE\}/, stage); print }' "$REPO/packaging/nfpm.yaml" > "$out/nfpm.yaml"
  echo "== $target ($FORMAT)"
  ( cd "$REPO" && nfpm package --config "$out/nfpm.yaml" --packager "$FORMAT" --target "$out/" )
done

( cd "$REPO/dist" && sha256sum ./*/*.deb ./*/*.rpm ./*/*.pkg.tar.zst 2>/dev/null > SHA256SUMS || true )
ls -lh "$REPO"/dist/*/*.deb "$REPO"/dist/*/*.rpm "$REPO"/dist/*/*.pkg.tar.zst 2>/dev/null || true
