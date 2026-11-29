# Prints "caption x y w h" for each window whose caption starts with $1, asking
# KWin over D-Bus: the windows runner lists ids, getWindowInfo gives geometry.
set -u
prefix=${1:-kosmic-probe}
call() { gdbus call --session --dest org.kde.KWin "$@"; }
# An empty query lists every window as ('0_{uuid}', 'caption', ...).
all=$(call --object-path /WindowsRunner --method org.kde.krunner1.Match "")
ids=$(echo "$all" | grep -oE "\{[0-9a-f-]{36}\}', '$prefix" | cut -c1-38 | sort -u)
[ -n "$ids" ] || { echo "no '$prefix' windows; runner saw: $(echo "$all" | grep -oE "\}', '[^']*" | cut -c6- | tr '\n' '|')" >&2; exit 1; }
field() { grep -oE "'$1': <[^>]*>" | head -1 | sed -E "s/.*<'?([^'>]*)'?>/\1/"; }
for id in $ids; do
  info=$(call --object-path /KWin --method org.kde.KWin.getWindowInfo "$id")
  printf '%s %s %s %s %s\n' "$(echo "$info" | field caption)" "$(echo "$info" | field x)" \
    "$(echo "$info" | field y)" "$(echo "$info" | field width)" "$(echo "$info" | field height)"
done
