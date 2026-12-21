#!/usr/bin/env bash
# Updates the home dashboard from GitHub, with automatic rollback.
# Installed as /usr/local/bin/homedash-update and run nightly by homedash-update.timer.
#   homedash-update          install the latest version if GitHub has a newer one
#   homedash-update --force  reinstall the latest version even if it is the same
# Settings come from /etc/homedash.conf (GH_USER, REPO, BRANCH).
# Data in /var/lib/homedash is never touched.
set -uo pipefail

CONF=/etc/homedash.conf
APP=/opt/homedash
PREV=/opt/homedash.prev
LOG_TAG=homedash-update
FORCE=0
[ "${1:-}" = "--force" ] && FORCE=1

say() { echo "$*"; logger -t "$LOG_TAG" "$*" 2>/dev/null || true; }

[ -f "$CONF" ] || { say "Missing $CONF. Run install.sh first."; exit 1; }
# shellcheck disable=SC1090
. "$CONF"
BRANCH="${BRANCH:-main}"

# 1. Which commit is the latest on GitHub?
LATEST=$(curl -fsS -H "Accept: application/vnd.github.sha" \
  "https://api.github.com/repos/$GH_USER/$REPO/commits/$BRANCH" 2>/dev/null || true)
REF="$LATEST"
if ! [[ "$LATEST" =~ ^[0-9a-f]{40}$ ]]; then
  if [ "$FORCE" = 1 ] || [ ! -f "$APP/server.py" ]; then
    say "Could not ask GitHub for the latest commit; installing the $BRANCH branch as it is now."
    LATEST="$BRANCH"; REF="$BRANCH"
  else
    say "Could not reach GitHub to check for updates. Nothing changed."
    exit 0
  fi
fi
CURRENT=$(sed -n 's/^commit=//p' "$APP/VERSION" 2>/dev/null || true)
if [ "$LATEST" = "$CURRENT" ] && [ "$FORCE" = 0 ]; then
  say "Already up to date (${CURRENT:0:7})."
  exit 0
fi
BAD=/var/lib/homedash-update/bad-commit
if [ "$FORCE" = 0 ] && [ "$(cat "$BAD" 2>/dev/null)" = "$LATEST" ]; then
  say "Skipping ${LATEST:0:7}: it failed before. Push a fix, or run homedash-update --force."
  exit 0
fi

# 2. Download that exact commit.
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
if ! curl -fsSL "https://github.com/$GH_USER/$REPO/archive/$REF.tar.gz" | tar xz -C "$TMP"; then
  say "Download failed. Nothing changed."
  exit 1
fi
SRC=$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -1)/dashboard
if ! [ -f "$SRC/server.py" ] || ! [ -f "$SRC/static/app.js" ] || ! python3 -m py_compile "$SRC/server.py" 2>/dev/null; then
  say "The new version looks broken (missing files or a Python error). Nothing changed."
  exit 1
fi

# 3. Keep the current version, then swap in the new one.
rm -rf "$PREV"
[ -d "$APP" ] && cp -a "$APP" "$PREV"
mkdir -p "$APP"
rm -rf "$APP/static"
cp "$SRC/server.py" "$APP/"
cp -r "$SRC/static" "$APP/"
[ -f "$SRC/update.sh" ] && install -m 755 "$SRC/update.sh" /usr/local/bin/homedash-update
printf 'commit=%s\ninstalled=%s\n' "$LATEST" "$(date -Is)" > "$APP/VERSION"

# 4. Restart and check it works; roll back if not.
healthy() {
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    sleep 1
    curl -fsS http://localhost/health >/dev/null 2>&1 \
      && curl -fsS http://localhost/static/app.js >/dev/null 2>&1 \
      && curl -fsS http://localhost/api/view >/dev/null 2>&1 \
      && return 0
  done
  return 1
}
systemctl restart homedash
if healthy; then
  say "Updated to ${LATEST:0:7}."
  exit 0
fi

say "Version ${LATEST:0:7} did not start. Rolling back."
mkdir -p "$(dirname "$BAD")" && echo "$LATEST" > "$BAD"
if [ -d "$PREV" ]; then
  rm -rf "$APP"
  cp -a "$PREV" "$APP"
  systemctl restart homedash
  if healthy; then
    say "Rolled back to the previous version. The dashboard is unchanged."
  else
    say "Rollback did not start either. Check: journalctl -u homedash -n 30"
  fi
fi
exit 1
