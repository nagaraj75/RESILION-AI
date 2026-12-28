"""Synthetic backend + static server for the RESILION AI demo (stdlib only).

Usage:  python3 server.py [port]        # default 8000
Serves the site from this directory and:
  GET /api/health            -> {"ok": true, ...}
  GET /api/synthetic-data    -> generated synthetic dataset (JSON)
  GET /api/synthetic-data?fresh=1  -> regenerate with a new timestamp
All data is seeded synthetic data for illustration; no real systems involved.
"""
import json, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))
import generate_data  # noqa: E402
import db as turso_db  # noqa: E402


def _json_dataset():
    if not generate_data.OUT.exists():
        generate_data.OUT.write_text(json.dumps(generate_data.build_data(), indent=2))
    d = json.loads(generate_data.OUT.read_text())
    d.setdefault("source", "synthetic-json")
    return d


def _dataset(fresh=False):
    """DB first (Turso/libSQL when configured), JSON file as fallback."""
    if fresh:
        generate_data.now = generate_data.datetime.now(generate_data.timezone.utc)
        data = generate_data.build_data()
        generate_data.OUT.write_text(json.dumps(data, indent=2))
        if turso_db.configured():
            try:
                turso_db.seed(data)
            except Exception as e:
                print(f"[server] DB seed failed ({type(e).__name__}); serving JSON", file=sys.stderr)
        data["source"] = "turso-libsql" if turso_db.configured() else "synthetic-json"
        return data
    if turso_db.configured():
        try:
            data = turso_db.fetch_dataset()
            if data is None:  # first run against an empty DB: seed it
                turso_db.seed(generate_data.build_data())
                data = turso_db.fetch_dataset()
            if data is not None:
                return data
        except Exception as e:
            print(f"[server] DB fetch failed ({type(e).__name__}); serving JSON", file=sys.stderr)
    return _json_dataset()

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def _json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/api/health":
            return self._json({"ok": True, "service": "resilion-synthetic-backend",
                               "simulated": True, "seed": generate_data.SEED})
        if url.path == "/api/db/health":
            return self._json(turso_db.health())
        if url.path == "/api/synthetic-data":
            fresh = parse_qs(url.query).get("fresh") == ["1"]
            return self._json(_dataset(fresh=fresh))
        return super().do_GET()

    def do_POST(self):
        if urlparse(self.path).path == "/api/db/seed":
            if not turso_db.configured():
                return self._json({"ok": False, "error": "Turso not configured "
                                  "(set TURSO_DATABASE_URL + TURSO_AUTH_TOKEN)"}, 400)
            try:
                turso_db.seed(generate_data.build_data())
                return self._json({"ok": True, "health": turso_db.health()})
            except Exception as e:
                return self._json({"ok": False, "error": f"{type(e).__name__}: {str(e)[:160]}"}, 502)
        return self._json({"ok": False, "error": "not found"}, 404)

    def log_message(self, fmt, *args):  # keep console quiet-ish
        sys.stderr.write("[server] " + (fmt % args) + "\n")

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"RESILION AI synthetic backend on http://localhost:{port}  (Ctrl+C to stop)")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
