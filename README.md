# Dart

Dart-App mit Training (Serie, kalter Pfeil, offen/blind), Spracheingabe, Stats und der Spielsimulation
„Finden sich vier“ gegen einstellbar starke Bots (Verlierer trinkt einen Shot, Gesamtspiel-Tabelle).

Läuft unter https://opendash.duckdns.org/dart/ hinter dem opendash-Login (Master-Passwort).

| Teil | Wo |
|---|---|
| Seite | `web/` → Oracle `/var/www/dart/` |
| Datendienst | `server/dart_server.py` → `dart.service`, 127.0.0.1:8818, SQLite `/srv/dart/dart.sqlite` |
| nginx | `deploy/dart-locations.conf` → `/etc/nginx/snippets/`, eingebunden in der Site `claudeboard` |
| Sicherung | `dart-backup.timer`, täglich 04:20 nach `/srv/dart/backup/` (60 Tage) |
| Spracheingabe | `web/speech.js` (Text → Pfeile), Tests `node test/speech.test.js` |
| Ausrollen | `bash deploy/deploy.sh` (Git Bash) |

`index.html` im Wurzelordner ist nur noch die Umzugsseite auf GitHub Pages (henruw.github.io/dart20):
sie schickt die alten Browser-Daten per `postMessage` an die neue Seite und leitet sonst weiter.

## Regeln „Finden sich vier“

- Mindestens 4 Spieler, jeder wirft nacheinander 3 Pfeile, nur auf 20 oder 19.
- Wer in einer Runde 25 oder weniger wirft: alle, die in dieser Runde danach dran sind, werfen mit geschlossenen Augen.
- Wenigste Punkte verliert die Runde und trinkt einen Shot. Gleichstand: Ausbullen, ein Pfeil, wer näher an der Mitte ist.
- Der Verlierer ist in der nächsten Runde Letzter.

## Bots

Streuung um T20 als Normalverteilung auf der echten Scheibengeometrie, so geeicht, dass der eingestellte Schnitt
je 3 Pfeile herauskommt. Blind wird die Streuung mit dem Blind-Faktor (Standard ×1,8) multipliziert.

## Lokal testen

`.claude/launch.json`: `dart-api` (Datendienst auf 8819) und `dart-web` (Seite + Proxy auf 8820, Skript im Scratchpad).
