"""Local development only. Serve public assets plus a persistent SQLite API."""

import asyncio
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sqlite3
from contextlib import closing
import sys
from urllib.parse import urlsplit

from service import CLEAN, HEADERS, LIMIT, handle

ROOT = Path(__file__).resolve().parent
DATA = ROOT.parent / ".local" / "relay.sqlite3"


class SQLite:
    name = "SQLite"

    def __init__(self, target):
        self.target = target
        target.parent.mkdir(exist_ok=True, parents=True)
        with closing(sqlite3.connect(target)) as db, db:
            db.execute("PRAGMA journal_mode=WAL")
            for migration in sorted((ROOT / "migrations").glob("*.sql")):
                db.executescript(migration.read_text(encoding="utf-8"))
            db.execute(CLEAN)

    async def first(self, query, *args):
        with closing(sqlite3.connect(self.target)) as db, db:
            row = db.execute(query, args).fetchone()
        return row[0] if row else None


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT.parent / "public"), **kwargs)

    def log_message(self, fmt, *args):
        # Keep capability IDs and request bodies out of logs.
        pass

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self.api()
        return super().do_GET()

    def api(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 <= size <= LIMIT:
                status, result = 413, {"error": "Request exceeds 64 KiB."}
            else:
                body = self.rfile.read(size).decode("utf-8") if size else ""
                status, result = asyncio.run(
                    handle(
                        self.server.db,
                        self.command,
                        urlsplit(self.path).path,
                        self.headers.get("Content-Type", ""),
                        body,
                    )
                )
        except (UnicodeError, ValueError):
            status, result = 400, {"error": "Invalid request."}
        except sqlite3.Error:
            status, result = 503, {"error": "Database temporarily unavailable."}
        payload = json.dumps(result).encode()
        self.send_response(status)
        for key, value in HEADERS.items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    do_POST = api


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8940
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        server.db = SQLite(DATA)
        print(f"Relay running at http://127.0.0.1:{port}", flush=True)
        server.serve_forever()
