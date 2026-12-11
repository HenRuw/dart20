# Übergabe 955 · Schnell gesprochene Zahlenfolgen sicher erkennen · 11.12. · von innovation

**Ziel:** Henning: „mach das schneller gesprochene eingaben gut erkannt werden, also die zahlen direkt nacheinander gesagt“.

**Stand:** Dart-App live unter https://opendash.duckdns.org/dart/ (Aufbau, Deploy, Regeln: `README.md`, Memory
`project_dart_opendash`). Alles committet und gepusht (main, d3540d0). Spiel: 3 Pfeile pro Wurf (`ND=3` in `web/app.js`).

**Wo die Spracheingabe sitzt (`web/app.js`, Abschnitt „Sprache“):**
- `splitDigits(s)`: zerlegt Ziffernketten wie „2020“ → „20 20“, „6020“ → „60 20“ (erlaubte Teile: 0–20, 25, 38, 40, 50, 57, 60; wenigste Teile gewinnen).
- `parse(text)`: Wörter → Codes (S20, T20, D19, 0 …), Zahlwörter in `W`, Triple/Doppel als Vorsilbe, Befehle (zurück, weiter, blind …).
- `apply(text)` führt aus; Dauer-Zuhören mit webkitSpeechRecognition (`startRec`, continuous, interimResults, de-DE).
- Eigene Rückansage wird über `hearing()` ignoriert.

**Ideen für die Umsetzung:**
1. Typische Google-Ausgaben bei schnellem Sprechen sammeln/abdecken: „20 20 5“ als „20205“, „202051“, „Triple 2020“, „zwanzig zwanzig fünf“
   zusammengeschrieben („zwanzigzwanzigfünf“), „2020 und 5“, „T 20“, „dreifach zwanzig“, Zahlwörter wie „neunzehnzwanzig“.
2. Zusammengeschriebene Zahlwörter zerlegen (Wortliste longest-match), mehrdeutige Ziffernketten mit Vorliebe für 20/19/5/1/7/3 (Ziel-Keil).
3. Beim Dauer-Zuhören evtl. Zwischenergebnisse (interim) schon auswerten, wenn eine Ziffernfolge 3 Pfeile ergibt, statt aufs Satzende zu warten; nichts doppelt eintragen.
4. Kleine Testsuite für `parse` (node, Fälle als Tabelle) anlegen und laufen lassen.

**Testen/Ausrollen:** lokal `.claude/launch.json` (dart-api 8819, dart-web 8820; Proxy-Skript liegt im Scratchpad des alten Chats,
ggf. neu schreiben: /dart/ → web/, /dart/api/ → 8819). Ausrollen `bash deploy/deploy.sh`, dann commit + push.

**Fallen:** Master-Passwort nie selbst eingeben (Login live nicht testbar). Datei-Edits an `app.js` am besten per Python mit eindeutigen Ersetzungen.

**Offen bei Henning:** keine.
