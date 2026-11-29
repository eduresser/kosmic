# Runs inside the Neon image: a real kwin_wayland --virtual with Kosmic loaded,
# three Qt windows, then asks KWin over D-Bus where it put them.
set -u
W=1280 H=800 N=3
export QT_QUICK_BACKEND=software QT_FORCE_STDERR_LOGGING=1 HOME=/tmp/home XDG_RUNTIME_DIR=/tmp/xdg LANG=C.UTF-8
mkdir -p $HOME $XDG_RUNTIME_DIR; chmod 700 $XDG_RUNTIME_DIR

kpackagetool6 --type KWin/Script --install /src/src/comp/script >/dev/null || { echo "FAIL: script install"; exit 1; }
kwriteconfig6 --file kwinrc --group Plugins --key kosmic-tilingEnabled true

cat > /tmp/client.sh <<C
export QT_QPA_PLATFORM=wayland
QML=\$(command -v qml6 || command -v qml || echo /usr/lib/qt6/bin/qml)
sleep 3
for i in \$(seq 1 $N); do
  echo "import QtQuick; import QtQuick.Window; Window { visible: true; title: 'kosmic-probe-\$i'; color: 'red' }" > /tmp/w\$i.qml
  \$QML /tmp/w\$i.qml > /tmp/q\$i.log 2>&1 &
  sleep 1
done
sleep 4
bash /src/tools/ci/kwin-window-geometry.sh > /tmp/geo.txt 2> /tmp/geo.err
C

timeout 60 dbus-run-session -- kwin_wayland --virtual --width $W --height $H --no-lockscreen \
  --exit-with-session "bash /tmp/client.sh" > /tmp/kwin.log 2>&1
echo "kwin_exit=$?"
grep -aiE "kosmic|js:|qml:" /tmp/kwin.log | grep -viE "locale|portal" | head -20
cat /tmp/geo.err
echo "--- geometry (caption x y w h)"; cat /tmp/geo.txt

awk -v W=$W -v H=$H -v N=$N '
  { c[NR]=$1; x[NR]=$2; y[NR]=$3; w[NR]=$4; h[NR]=$5; area+=$4*$5 }
  END {
    bad = 0
    if (NR != N) { print "FAIL: expected " N " windows, got " NR; exit 1 }
    for (i=1;i<=NR;i++) {
      if (w[i] <= 0 || h[i] <= 0) { print "FAIL: " c[i] " has no size"; bad=1 }
      if (x[i] < 0 || y[i] < 0 || x[i]+w[i] > W || y[i]+h[i] > H) { print "FAIL: " c[i] " leaves the screen"; bad=1 }
      for (j=i+1;j<=NR;j++)
        if (x[i] < x[j]+w[j] && x[j] < x[i]+w[i] && y[i] < y[j]+h[j] && y[j] < y[i]+h[i]) { print "FAIL: " c[i] " overlaps " c[j]; bad=1 }
    }
    if (area < 0.8*W*H) { printf "FAIL: windows cover %.0f%% of the screen\n", 100*area/(W*H); bad=1 }
    if (!bad) printf "PASS: %d windows tiled, %.0f%% covered, no overlap\n", NR, 100*area/(W*H)
    exit bad
  }' /tmp/geo.txt
