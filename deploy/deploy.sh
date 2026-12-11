#!/usr/bin/env bash
# Dart-App auf Oracle ausrollen (Promptliste #947). Idempotent. Aus Git Bash:
#
#   bash deploy/deploy.sh
#
# https://opendash.duckdns.org/dart/ ist statisch (/var/www/dart/ aus web/), Daten über /dart/api/ ->
# dart.service (127.0.0.1:8818, /opt/dart/dart_server.py, SQLite /srv/dart/dart.sqlite). Beides hinter dem
# opendash-Login (nginx auth_request an claudeboard). Sicherung täglich 04:20 nach /srv/dart/backup/.
set -euo pipefail

HOST="${DART_HOST:-oracle}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$TMP/www"
cp "$ROOT"/web/* "$TMP/www/"
V=$(cat "$ROOT"/web/* | md5sum | cut -c1-10)
sed -i "s/__VERSION__/$V/" "$TMP/www/sw.js" "$TMP/www/index.html"
cp "$ROOT/server/dart_server.py" "$ROOT"/deploy/dart.service "$ROOT"/deploy/dart-backup.* "$ROOT/deploy/dart-locations.conf" "$TMP/"
tar czf - -C "$TMP" . | ssh -o BatchMode=yes "$HOST" 'rm -rf /tmp/dart-deploy && mkdir /tmp/dart-deploy && tar xzf - -C /tmp/dart-deploy'
ssh -o BatchMode=yes "$HOST" '
set -e
D=/tmp/dart-deploy
id dart >/dev/null 2>&1 || sudo useradd --system --no-create-home --shell /usr/sbin/nologin dart
sudo mkdir -p /opt/dart /srv/dart
sudo chown dart:dart /srv/dart && sudo chmod 700 /srv/dart
sudo install -m 644 -o root -g root $D/dart_server.py /opt/dart/dart_server.py
for u in dart.service dart-backup.service dart-backup.timer; do sudo install -m 644 -o root -g root $D/$u /etc/systemd/system/$u; done
sudo rm -rf /var/www/dart.new && sudo mkdir -p /var/www/dart.new
sudo cp $D/www/* /var/www/dart.new/ && sudo chown -R root:root /var/www/dart.new && sudo chmod 644 /var/www/dart.new/*
sudo rm -rf /var/www/dart.old; [ -d /var/www/dart ] && sudo mv /var/www/dart /var/www/dart.old
sudo mv /var/www/dart.new /var/www/dart && sudo rm -rf /var/www/dart.old
NGX=0
if ! sudo cmp -s $D/dart-locations.conf /etc/nginx/snippets/dart-locations.conf; then
  sudo install -m 644 -o root -g root $D/dart-locations.conf /etc/nginx/snippets/dart-locations.conf; NGX=1
fi
SITE=/etc/nginx/sites-available/claudeboard
if ! sudo grep -q "snippets/dart-\*.conf" $SITE; then
  sudo cp -a $SITE /root/claudeboard-site.bak-$(date +%Y%m%d-%H%M%S)
  sudo sed -i "0,/^    include snippets\/kaffee-\*.conf;/s//    include snippets\/kaffee-*.conf;\n    include snippets\/dart-*.conf;/" $SITE
  NGX=1
fi
if [ $NGX = 1 ]; then sudo nginx -t 2>&1 | tail -1; sudo systemctl reload nginx; fi
rm -rf $D
sudo systemctl daemon-reload
sudo systemctl enable dart dart-backup.timer >/dev/null 2>&1
sudo systemctl restart dart
sudo systemctl start dart-backup.timer
sleep 1
systemctl is-active dart
curl -fsS -w "  <- /dart/healthz\n" https://opendash.duckdns.org/dart/healthz
curl -sS -o /dev/null -w "/dart/ ohne Login: HTTP %{http_code} (302 erwartet)\n" https://opendash.duckdns.org/dart/
curl -sS -o /dev/null -w "/dart/api/docs ohne Login: HTTP %{http_code} (401 erwartet)\n" https://opendash.duckdns.org/dart/api/docs
curl -fsS -o /dev/null -w "opendash: HTTP %{http_code}\n" https://opendash.duckdns.org/healthz
'
