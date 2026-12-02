#!/usr/bin/env bash
#
# app/dev/install-user.sh -- build Reminder from a git ref and install it for the current user.
#
#   app/dev/install-user.sh [<ref>]        default ref: origin/main
#
# For running the app from source until a Flatpak is published. The build lives in its own
# worktree, so editing or rebuilding this checkout never breaks the installed app; run the script
# again to update. Natively, not in a sandbox, so the GNOME calendars (Evolution Data Server) work.
#
#   SRC     the build worktree     default $XDG_DATA_HOME/eu.jumplink.Reminder/src
#   PREFIX  where bin/ and share/  default ~/.local
#
# Uninstall: remove $PREFIX/bin/reminder, the .desktop file and the two icons, then
# `git worktree remove "$SRC"`. The configuration in $XDG_CONFIG_HOME/reminder stays.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
REF="${1:-origin/main}"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
SRC="${SRC:-$DATA/eu.jumplink.Reminder/src}"
PREFIX="${PREFIX:-$HOME/.local}"
GJSIFY="$ROOT/node_modules/.bin/gjsify"
[ -x "$GJSIFY" ] || { echo "install-user: run 'gjsify install' in $ROOT first" >&2; exit 1; }

case "$REF" in origin/*) git -C "$ROOT" fetch -q origin ;; esac
if [ -e "$SRC/.git" ]; then
  git -C "$SRC" checkout -q --detach "$REF"
else
  mkdir -p "$(dirname "$SRC")"
  git -C "$ROOT" worktree add -q --detach "$SRC" "$REF"
fi
echo "install-user: building $(git -C "$SRC" log --oneline -1)"

(cd "$SRC" && "$GJSIFY" install >/dev/null && "$GJSIFY" workspace reminder-cli build >/dev/null)

# What `gjsify run` would set, fixed at install time: the launcher must not print anything, since
# `reminder mcp` speaks JSON-RPC on stdout.
paths=""
for d in "$SRC"/node_modules/@gjsify/*-linux-x64/prebuilds/linux-x64; do
  [ -d "$d" ] && paths="$paths${paths:+:}$d"
done

mkdir -p "$PREFIX/bin" "$PREFIX/share/applications" \
  "$PREFIX/share/icons/hicolor/scalable/apps" "$PREFIX/share/icons/hicolor/symbolic/apps"
cat >"$PREFIX/bin/reminder" <<EOF
#!/bin/sh
# Installed by app/dev/install-user.sh; run it again to update.
export GI_TYPELIB_PATH="$paths\${GI_TYPELIB_PATH:+:\$GI_TYPELIB_PATH}"
export LD_LIBRARY_PATH="$paths\${LD_LIBRARY_PATH:+:\$LD_LIBRARY_PATH}"
exec gjs -m "$SRC/app/dist/reminder.gjs.mjs" "\$@"
EOF
chmod +x "$PREFIX/bin/reminder"

sed "s|^Exec=reminder |Exec=$PREFIX/bin/reminder |" "$SRC/app/data/eu.jumplink.Reminder.desktop" \
  >"$PREFIX/share/applications/eu.jumplink.Reminder.desktop"
cp "$SRC/app/data/icons/hicolor/scalable/apps/eu.jumplink.Reminder.svg" "$PREFIX/share/icons/hicolor/scalable/apps/"
cp "$SRC/app/data/icons/hicolor/symbolic/apps/eu.jumplink.Reminder-symbolic.svg" "$PREFIX/share/icons/hicolor/symbolic/apps/"
command -v update-desktop-database >/dev/null && update-desktop-database -q "$PREFIX/share/applications" || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t "$PREFIX/share/icons/hicolor" || true

echo "install-user: installed $PREFIX/bin/reminder and the desktop entry"
