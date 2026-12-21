#!/usr/bin/env bash
# Installs the home dashboard inside a Debian container, with nightly
# self-updates from GitHub and automatic rollback.
# Usage (inside the container, as root):
#   curl -fsSL https://raw.githubusercontent.com/AshArmstrong-AI/visual-timetable/main/dashboard/install.sh | bash -s AshArmstrong-AI
# Safe to run again at any time. Data in /var/lib/homedash is never touched.
set -euo pipefail
GH_USER="${1:-}"
REPO="${2:-visual-timetable}"
BRANCH="${3:-main}"
if [ -z "$GH_USER" ]; then
  echo "Please add your GitHub name at the end:  ... | bash -s YOUR_GITHUB_NAME"; exit 1
fi

echo "Installing packages..."
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 curl ca-certificates tzdata >/dev/null

echo "Saving settings..."
printf 'GH_USER=%s\nREPO=%s\nBRANCH=%s\n' "$GH_USER" "$REPO" "$BRANCH" > /etc/homedash.conf
mkdir -p /opt/homedash /var/lib/homedash

echo "Fetching the updater..."
curl -fsSL "https://raw.githubusercontent.com/$GH_USER/$REPO/$BRANCH/dashboard/update.sh" -o /usr/local/bin/homedash-update
chmod 755 /usr/local/bin/homedash-update

echo "Setting up services..."
cat >/etc/systemd/system/homedash.service <<'EOF'
[Unit]
Description=Home dashboard
After=network-online.target

[Service]
Environment=HOMEDASH_DATA=/var/lib/homedash
Environment=HOMEDASH_PORT=80
Environment=HOMEDASH_TZ=Europe/London
ExecStart=/usr/bin/python3 /opt/homedash/server.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

cat >/etc/systemd/system/homedash-update.service <<'EOF'
[Unit]
Description=Update the home dashboard from GitHub
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/bin/homedash-update
EOF

cat >/etc/systemd/system/homedash-update.timer <<'EOF'
[Unit]
Description=Check GitHub for dashboard updates every night

[Timer]
OnCalendar=*-*-* 03:20:00
RandomizedDelaySec=10min
Persistent=true

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable homedash >/dev/null 2>&1
systemctl enable --now homedash-update.timer >/dev/null 2>&1

echo "Installing the app..."
if /usr/local/bin/homedash-update --force && curl -fsS http://localhost/health >/dev/null; then
  IP=$(hostname -I | awk '{print $1}')
  echo ""
  echo "Done. Open http://$IP/ and paste a Home Assistant token to connect."
  echo "Updates install themselves at about 3:20am. To update now: homedash-update"
else
  echo "The app did not start. Show the output of: journalctl -u homedash -n 30"; exit 1
fi
