#!/usr/bin/env python3
"""Datendienst der Dart-App (opendash.duckdns.org/dart/), Promptliste #947.

Nur Python-Standardbibliothek. Läuft auf Oracle als dart.service auf 127.0.0.1:8818, davor nginx:
/dart/api/* -> hier, geschützt vom opendash-Login (auth_request an claudeboard). Der Dienst selbst
prüft darum keinen Login, nur dass Schreibzugriffe von der eigenen Seite kommen.

Daten: ein Dokumentspeicher (Schlüssel -> JSON) in SQLite. Jedes Dokument trägt den Zeitstempel
seiner letzten Änderung (ts, vom Gerät); der neuere gewinnt. seq zählt Änderungen auf dem Server,
damit Geräte nur holen, was neu ist.

  GET  /healthz              -> ok
  GET  /docs?since=<seq>     -> {"seq": n, "docs": [{"k","v","ts"}]}
  POST /docs  {"docs": [...]}-> {"seq": n, "applied": m}
  python3 dart_server.py backup <datei>   schreibt alle Dokumente als JSON
"""
import json
import os
import re
import sqlite3
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

DATA = os.environ.get("DART_DATA", "/srv/dart/dart.sqlite")
PORT = int(os.environ.get("PORT", "8818"))
ORIGINS = set(filter(None, os.environ.get("DART_ORIGINS", "https://opendash.duckdns.org").split(",")))
KEY_RE = re.compile(r"^((?:day|slog):\d{4}-\d{2}-\d{2}|game:[A-Za-z0-9_-]{1,40}|cfg)$")
MAX_DOC = 400_000
_lock = threading.Lock()


def db():
    con = sqlite3.connect(DATA, timeout=10)
    con.execute("CREATE TABLE IF NOT EXISTS docs (k TEXT PRIMARY KEY, v TEXT, ts INTEGER NOT NULL, seq INTEGER NOT NULL)")
    con.execute("CREATE INDEX IF NOT EXISTS docs_seq ON docs(seq)")
    return con


def max_seq(con):
    return con.execute("SELECT COALESCE(MAX(seq), 0) FROM docs").fetchone()[0]


def put_docs(docs):
    applied = 0
    with _lock, db() as con:
        seq = max_seq(con)
        for d in docs:
            k, ts = d.get("k"), d.get("ts")
            if not isinstance(k, str) or not KEY_RE.match(k) or not isinstance(ts, (int, float)):
                raise ValueError("ungültiges Dokument")
            v = d.get("v")
            raw = None if v is None else json.dumps(v, separators=(",", ":"), ensure_ascii=False)
            if raw is not None and len(raw) > MAX_DOC:
                raise ValueError("Dokument zu groß")
            row = con.execute("SELECT ts FROM docs WHERE k=?", (k,)).fetchone()
            if row and row[0] >= int(ts):
                continue
            seq += 1
            con.execute("INSERT INTO docs(k, v, ts, seq) VALUES(?,?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, ts=excluded.ts, seq=excluded.seq",
                        (k, raw, int(ts), seq))
            applied += 1
        return seq, applied


def get_docs(since):
    with db() as con:
        rows = con.execute("SELECT k, v, ts FROM docs WHERE seq > ? ORDER BY seq", (since,)).fetchall()
        return max_seq(con), [{"k": k, "v": None if v is None else json.loads(v), "ts": ts} for k, v, ts in rows]


class H(BaseHTTPRequestHandler):
    server_version = "dart"
    sys_version = ""

    def log_message(self, *a):
        pass

    def send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/healthz":
            return self.send(200, {"ok": True})
        if u.path == "/docs":
            try:
                since = int((parse_qs(u.query).get("since") or ["0"])[0])
            except ValueError:
                since = 0
            seq, docs = get_docs(since)
            return self.send(200, {"seq": seq, "docs": docs})
        return self.send(404, {"error": "?"})

    def do_POST(self):
        if urlparse(self.path).path != "/docs":
            return self.send(404, {"error": "?"})
        if self.headers.get("Origin") not in ORIGINS or self.headers.get("Content-Type", "").split(";")[0] != "application/json":
            return self.send(403, {"error": "origin"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n > 2_000_000:
                return self.send(413, {"error": "zu groß"})
            body = json.loads(self.rfile.read(n) or b"{}")
            docs = body.get("docs")
            if not isinstance(docs, list) or len(docs) > 500:
                raise ValueError("docs fehlt")
            seq, applied = put_docs(docs)
            return self.send(200, {"seq": seq, "applied": applied})
        except (ValueError, TypeError, AttributeError) as e:
            return self.send(400, {"error": str(e)})


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == "backup":
        _, docs = get_docs(0)
        tmp = sys.argv[2] + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(docs, f, ensure_ascii=False)
        os.replace(tmp, sys.argv[2])
        print(len(docs), "Dokumente")
        return
    db().close()
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()


if __name__ == "__main__":
    main()
