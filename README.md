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

Wie echte Leute (abgeglichen mit Hennings Würfen, Dez. 2026): Ziel 20, seitliche Abweichung in Feldern normalverteilt,
die 3 Pfeile eines Wurfs ziehen in dieselbe Richtung, 5 % Ausreißer irgendwohin, meist Single, Triple erst ab Ø 35,
daneben 3–15 %. Die Streuung wird so gewählt, dass der eingestellte Schnitt je 3 Pfeile herauskommt (Ø 40: etwa die
Hälfte in die 20, ein gutes Drittel in 5/1). Unter Ø 30 reicht breitere Streuung nicht, dann gehen mehr Pfeile daneben.
Blind verteilen sich die Pfeile über die ganze Scheibe (Streuung × Blind-Faktor × 3,4), bleiben aber meist drauf.

Im Spiel steht dein letzter Wurf oben in deiner Zeile, bis du in der neuen Runde wirfst; bis dahin nimmt „Zurück“ die
letzte Runde wieder auf (die neue fällt weg, wer nach dir dran war, wirft neu). Die Spracheingabe geht bei Ziffernketten
alle Lesarten durch („1406“ = vierzehn sechs wie 14:06, „13“ = eins drei, „2025“ = 20 20 5) und nimmt die, die genau die
fehlenden Pfeile ergibt; bei mehreren Google-Erkennungen ebenso. Zwischenergebnisse werden früh eingetragen und
korrigiert, wenn das Endergebnis abweicht. Was Google geliefert hat, steht je Tag im Dokument `slog:JJJJ-MM-TT`.

## Lokal testen

`.claude/launch.json`: `dart-api` (Datendienst auf 8819) und `dart-web` (Seite + Proxy auf 8820, Skript im Scratchpad).
