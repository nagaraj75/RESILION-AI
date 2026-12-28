"""Turso / libSQL persistence layer for the RESILION AI synthetic backend.

Configuration (never hard-code the token):
  TURSO_DATABASE_URL   libsql://resilion-ai-yekkala.aws-ap-south-1.turso.io
  TURSO_AUTH_TOKEN     read-write token from the Turso dashboard / CLI
Set them as real environment variables, or in backend/.env (see .env.example).
Real env vars take precedence over .env.

Uses the Turso HTTPS pipeline API with the Python standard library only.
Without configuration (or if the DB is unreachable) callers fall back to
backend/synthetic-data.json, so the demo always works.

CLI:  python3 backend/db.py --init --seed     # create schema + load synthetic data
"""
import json, os, sys, urllib.request, urllib.error
from pathlib import Path

BACKEND = Path(__file__).resolve().parent
TIMEOUT = 8

def _load_dotenv():
    f = BACKEND / ".env"
    if not f.exists():
        return
    for line in f.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

_load_dotenv()
URL = os.environ.get("TURSO_DATABASE_URL", "").strip()
TOKEN = os.environ.get("TURSO_AUTH_TOKEN", "").strip()

def configured():
    return bool(URL and TOKEN)

def _endpoint():
    u = URL
    if u.startswith("libsql://"):
        u = "https://" + u[len("libsql://"):]
    return u.rstrip("/") + "/v2/pipeline"

def _arg(v):
    return {"type": "null"} if v is None else {"type": "text", "value": str(v)}

def _pipeline(statements):
    """statements: list of (sql, [args]) -> list of result dicts (rows as value lists)."""
    reqs = [{"type": "execute", "stmt": {"sql": sql, "args": [_arg(a) for a in args]}}
            for sql, args in statements]
    reqs.append({"type": "close"})
    req = urllib.request.Request(
        _endpoint(), data=json.dumps({"requests": reqs}).encode(),
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"},
        method="POST")
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        data = json.loads(r.read().decode())
    out = []
    for res in data.get("results", []):
        if res.get("type") != "ok":
            raise RuntimeError(f"Turso error: {str(res)[:200]}")
        result = res.get("response", {}).get("result") or {}
        cols = [c.get("name") for c in result.get("cols", [])]
        rows = [[cell.get("value") for cell in row] for row in result.get("rows", [])]
        out.append((cols, rows))
    return out[:-1] if out else out  # drop the close result

SCHEMA = [
    """CREATE TABLE IF NOT EXISTS services(
         id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL,
         rto_target INTEGER, rto_measured INTEGER, rpo_target INTEGER, rpo_measured INTEGER,
         evidence_age_days INTEGER, dimensions TEXT NOT NULL DEFAULT '{}', gaps TEXT NOT NULL DEFAULT '[]')""",
    """CREATE TABLE IF NOT EXISTS drill_runs(
         run_id TEXT PRIMARY KEY, service_id TEXT, scenario TEXT, outcome TEXT,
         duration_min INTEGER, started_at TEXT, evidence_items INTEGER, hash TEXT)""",
    """CREATE TABLE IF NOT EXISTS evidence_items(
         idx INTEGER PRIMARY KEY, item TEXT NOT NULL, source TEXT, captured_at TEXT, hash TEXT)""",
    """CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT)""",
]

def ensure_schema():
    _pipeline([(s, []) for s in SCHEMA])

def seed(data):
    """Insert/replace the full synthetic dataset."""
    ensure_schema()
    stmts = [
        ("INSERT OR REPLACE INTO services VALUES (?,?,?,?,?,?,?,?,?,?)",
         [s["id"], s["name"], s["status"], s["rtoT"], s["rtoM"], s["rpoT"], s["rpoM"],
          s["age"], json.dumps(s["dimensions"]), json.dumps(s["gaps"])])
        for s in data["services"]]
    stmts += [
        ("INSERT OR REPLACE INTO drill_runs VALUES (?,?,?,?,?,?,?,?)",
         [r["runId"], r["serviceId"], r["scenario"], r["outcome"], r["durationMin"],
          r["startedAt"], r["evidenceItems"], r["hash"]])
        for r in data["drillRuns"]]
    stmts += [
        ("INSERT OR REPLACE INTO evidence_items VALUES (?,?,?,?,?)",
         [i, e["item"], e["source"], e["capturedAt"], e["hash"]])
        for i, e in enumerate(data["evidenceItems"])]
    stmts += [
        ("INSERT OR REPLACE INTO meta VALUES (?,?)", ["generatedAt", data["generatedAt"]]),
        ("INSERT OR REPLACE INTO meta VALUES (?,?)", ["seed", str(data["seed"])]),
        ("INSERT OR REPLACE INTO meta VALUES (?,?)", ["simulated", "true"]),
    ]
    # Turso pipeline accepts many statements per request; chunk to stay safe.
    for i in range(0, len(stmts), 50):
        _pipeline(stmts[i:i+50])

def _as_int(v):
    return None if v is None else int(float(v))

def fetch_dataset():
    """Return the dataset in the same shape as synthetic-data.json, or None if empty."""
    (_, svc), (_, runs), (_, ev), (_, meta) = _pipeline([
        ("SELECT id,name,status,rto_target,rto_measured,rpo_target,rpo_measured,"
         "evidence_age_days,dimensions,gaps FROM services ORDER BY rowid", []),
        ("SELECT run_id,service_id,scenario,outcome,duration_min,started_at,evidence_items,hash "
         "FROM drill_runs ORDER BY started_at DESC", []),
        ("SELECT item,source,captured_at,hash FROM evidence_items ORDER BY idx", []),
        ("SELECT key,value FROM meta", []),
    ])
    if not svc:
        return None
    m = dict(meta)
    return {
        "source": "turso-libsql", "simulated": True,
        "generatedAt": m.get("generatedAt", ""), "seed": _as_int(m.get("seed")) or 0,
        "services": [dict(id=r[0], name=r[1], status=r[2], rtoT=_as_int(r[3]), rtoM=_as_int(r[4]),
                          rpoT=_as_int(r[5]), rpoM=_as_int(r[6]), age=_as_int(r[7]),
                          dimensions=json.loads(r[8] or "{}"), gaps=json.loads(r[9] or "[]")) for r in svc],
        "drillRuns": [dict(runId=r[0], serviceId=r[1], scenario=r[2], outcome=r[3],
                           durationMin=_as_int(r[4]), startedAt=r[5], evidenceItems=_as_int(r[6]),
                           hash=r[7]) for r in runs],
        "evidenceItems": [dict(item=r[0], source=r[1], capturedAt=r[2], hash=r[3]) for r in ev],
        "agents": [],
    }

def health():
    if not configured():
        return {"configured": False, "reachable": False,
                "hint": "set TURSO_DATABASE_URL + TURSO_AUTH_TOKEN (see .env.example)"}
    try:
        (_, rows), = _pipeline([("SELECT COUNT(*) FROM services", [])])
        return {"configured": True, "reachable": True, "services": _as_int(rows[0][0]) if rows else 0}
    except Exception as e:  # never leak the token; surfaces stay generic
        return {"configured": True, "reachable": False,
                "error": f"{type(e).__name__}: {str(e)[:160]}"}

def seed_cmd():
    """Seed the Turso DB with the deterministic synthetic dataset."""
    if not configured():
        print("Not configured. Set TURSO_DATABASE_URL + TURSO_AUTH_TOKEN.")
        raise SystemExit(1)
    sys.path.insert(0, str(BACKEND))
    import generate_data
    generate_data.now = generate_data.datetime.now(generate_data.timezone.utc)
    data = generate_data.build_data()
    print(f"Seeding Turso/libSQL: {URL}")
    seed(data)
    d = fetch_dataset()
    print(f"OK: {len(d['services'])} services, {len(d['drillRuns'])} drill runs, "
          f"{len(d['evidenceItems'])} evidence items stored.")


if __name__ == "__main__":
    if "--seed" in sys.argv:
        seed_cmd()
    elif not configured():
        print("Not configured. Copy .env.example to backend/.env and set TURSO_AUTH_TOKEN first.")
        raise SystemExit(1)
    else:
        import generate_data
        generate_data.now = generate_data.datetime.now(generate_data.timezone.utc)
        data = generate_data.build_data()
        print("Seeding Turso/libSQL:", URL)
        seed(data)
        d = fetch_dataset()
        print(f"OK: {len(d['services'])} services, {len(d['drillRuns'])} drill runs, "
              f"{len(d['evidenceItems'])} evidence items stored.")
