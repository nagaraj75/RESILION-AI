# RESILION AI — Introduction site + interactive demo

Static introduction site (`index.html`) and interactive demo (`demo.html`) based on
`RESILION_AI_Disaster_Recovery_Business_Continuity_PRD.docx`. Pure HTML/CSS/JS, no framework, no
build step. All demo data is **simulated** (seeded synthetic data), not telemetry.

## Files
- `index.html` — introduction site (problem → how it works → agents → comparison → scenarios → safety → status model → roadmap)
- `demo.html`, `demo.css`, `demo.js` — interactive demo (drill simulator, workflow, agent architecture, dependency explorer, dashboard, autonomy slider, evidence pack)
- `styles.css` — shared styles
- `assets/` — illustrations (shield, DR-service, loop diagram)
- `backend/generate_data.py` — seeded synthetic dataset generator (also writes `backend/synthetic-data.json`)
- `backend/db.py` — Turso/libSQL (libsql://) persistence layer
- `server.py` — local static server with `/api/health`, `/api/db/health`, `/api/synthetic-data`, `/api/db/seed`
- `backend/.env.example`, `backend/.env` — Turso config (never commit a real token)

## Run without Turso (fallback)
```bash
python3 server.py 8000     # serves the site; /api/synthetic-data serves the JSON dataset
```
The demo then falls back to the embedded/JSON data automatically.

## Turso / libSQL configuration steps
1. Get a token (Turso CLI or dashboard): `turso auth signup` / `turso tokens create` — or use the Turso console to create a database.
2. Edit `backend/.env` (copy `backend/.env.example` first) and set:
   ```
   TURSO_DATABASE_URL=libsql://resilion-ai-yekkala.aws-ap-south-1.turso.io
   TURSO_AUTH_TOKEN=<your write token>
   ```
3. Seed the schema + synthetic data:
   ```bash
   python3 backend/db.py --seed
   ```
   (or `POST http://localhost:8000/api/db/seed` once the server is running).
4. Restart the server (env vars are read at startup; or they are re-read from `backend/.env` each request via `db.py`).
5. Verify: `curl http://localhost:8000/api/db/health` → `{"configured": true, "reachable": true, ...}`; then open `demo.html` and confirm the status pill says *Synthetic backend connected · source: turso-libsql*.
6. Optional: `GET /api/synthetic-data?fresh=1` regenerates the dataset with a new timestamp and reseeds the DB.

Notes:
- The token is read from environment/`backend/.env` only; `.env` is git-ignored.
- If Turso is not configured or unreachable, everything still works off the JSON dataset — the site never breaks.
- All data remains simulated synthetic data for the demo.
