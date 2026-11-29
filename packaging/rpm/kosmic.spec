# Built by tools/package.sh, which defines kosmic_version, kosmic_stage (the staged /usr tree) and
# kosmic_repo, and writes the target's Requires and the shared scriptlets in place of the markers.
# rpmbuild rather than nfpm because only a spec has file triggers, and the rebuild on a KWin update
# depends on one.

Name:           kosmic
Version:        %{kosmic_version}
Release:        1
Summary:        COSMIC-style tiling for KDE Plasma 6
License:        GPL-3.0-only
URL:            https://github.com/eduresser/kosmic
BuildArch:      noarch
AutoReqProv:    no
@REQUIRES@
@RECOMMENDS@

%description
The KWin script, the two effects, the panel applet and kosmic-setup, which enables them for a user,
plus the sources of the compiled components (chordhold, outline, swipe and the session service
behind the applet's switch). KWin loads a plugin only if it was built for exactly its own version,
so kosmic-rebuild compiles them on this machine when the package is installed and again whenever
KWin is updated.

%install
cp -a %{kosmic_stage}/. %{buildroot}/
install -Dm644 %{kosmic_repo}/LICENSE %{buildroot}%{_datadir}/doc/kosmic/copyright

# The same scripts as the deb and the Arch package, pasted in by tools/package.sh. preremove.sh
# reads $1, the number of copies that remain, and acts only on a removal.
%post
@POSTINSTALL@

%preun
@PREREMOVE@

# Runs once at the end of any transaction that installed KWin's headers, so a KWin update
# rebuilds the plugins in the same dnf or zypper run. kosmic-rebuild skips when nothing changed.
%transfiletriggerin -- /usr/include/kwin
/usr/bin/kosmic-rebuild || :

%files
/usr/bin/kosmic-setup
/usr/bin/kosmic-open
/usr/bin/kosmic-rebuild
/usr/share/kosmic
/usr/share/kwin/scripts/kosmic-tiling
/usr/share/kwin/effects/kosmic-tiling-anim
/usr/share/kwin/effects/kosmic-focusdim
/usr/share/plasma/plasmoids/io.github.eduresser.kosmic-tiling
/usr/share/icons/hicolor/scalable/apps/kosmic-tiling-symbolic.svg
/usr/share/icons/hicolor/scalable/apps/kosmic-tiling-on-symbolic.svg
/usr/share/icons/hicolor/scalable/apps/kosmic-tiling-off-symbolic.svg
/usr/lib/systemd/system/kosmic-rebuild.service
/usr/lib/systemd/system/kosmic-rebuild.path
/usr/share/doc/kosmic
