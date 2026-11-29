# Rendered by tools/package.sh. A spec, not nfpm, because nfpm cannot write file triggers.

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

%post
@POSTINSTALL@

%preun
@PREREMOVE@

%transfiletriggerin -- /usr/include/kwin
/usr/bin/kosmic-rebuild || :

%files
/usr/bin/kosmic-setup
/usr/bin/kosmic-open
/usr/bin/kosmic-rebuild
/usr/bin/kosmic-firstrun
/usr/share/applications/kosmic-activate.desktop
%config(noreplace) /etc/xdg/autostart/kosmic-firstrun.desktop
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
