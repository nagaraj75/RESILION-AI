"""Generate deterministic synthetic backend data for the RESILION AI demo.

Seeded RNG -> same dataset every run. This is SIMULATED data for illustration
only (seed noted in output); it is not telemetry from any real system.
Run: python3 backend/generate_data.py   (writes backend/synthetic-data.json)
"""
import hashlib, json, random
from datetime import datetime, timedelta, timezone
from pathlib import Path

SEED = 20261227
OUT = Path(__file__).with_name("synthetic-data.json")
rng = random.Random(SEED)

def h(*parts):
    return "sha256:" + hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:20] + "…"

DIMS = ["Recovery execution","Data recoverability","Service recovery","RTO attainment",
        "RPO attainment","Dependency coverage","Evidence freshness","Governance readiness"]

def dims_for(status):
    base = {"Proven Ready":(88,98), "Ready with Conditions":(62,88),
            "Recovery Failed":(30,62), "Not Proven":(0,45)}[status]
    d = {}
    for k in DIMS:
        v = rng.randint(*base) + rng.randint(-6, 6)
        if status == "Not Proven" and k in ("RTO attainment","RPO attainment","Evidence freshness"):
            v = rng.randint(0, 8)
        d[k] = max(0, min(99, v))
    return d

GAPS = {
  "Proven Ready": ["No material gaps. Next validation scheduled inside the assurance cadence."],
  "Ready with Conditions": ["One scoped caveat remains open with an owner and due date; retest scheduled."],
  "Recovery Failed": ["A critical assertion failed in the last drill; remediation and retest are tracked."],
  "Not Proven": ["Evidence is stale or missing; a baseline isolated drill is the first remediation."],
}
def measured(status, target, lo, hi):
    return None if status == "Not Proven" else round(target * rng.uniform(lo, hi))

# First four services mirror the PRD example + dashboard narrative exactly.
services = [
  dict(id="order", name="Customer Order Management · Tier 1", status="Ready with Conditions",
       rtoT=90, rtoM=74, rpoT=15, rpoM=8, age=12,
       gaps=["DNS step missing from runbook v14 — fix owned, retest scheduled (due 7 days)."]),
  dict(id="pay", name="Payments Database · Tier 1", status="Proven Ready",
       rtoT=120, rtoM=96, rpoT=30, rpoM=12, age=6, gaps=GAPS["Proven Ready"]),
  dict(id="claims", name="Claims Service · Tier 2", status="Recovery Failed",
       rtoT=180, rtoM=212, rpoT=60, rpoM=58, age=3,
       gaps=["Downstream reconciliation failed after point-in-time recovery — compensation step to be added (due 5 days).",
             "RTO missed: 212 min vs 180 target. RPO met (58/60) — reported independently."]),
  dict(id="crm", name="CRM Platform · Tier 2", status="Not Proven",
       rtoT=120, rtoM=None, rpoT=45, rpoM=None, age=214,
       gaps=["Last successful drill evidence is 214 days old — confidence has decayed below the assurance cadence.",
             "RTO/RPO have never been measured for this service. A baseline isolated restore drill is the first remediation."]),
]
extra = [
  ("identity","Identity & Access Platform · Tier 1","Proven Ready",60,15),
  ("billing","Customer Billing · Tier 1","Ready with Conditions",120,30),
  ("warehouse","Data Warehouse · Tier 2","Recovery Failed",480,240),
  ("hrportal","HR Shared Services Portal · Tier 3","Proven Ready",1440,720),
  ("network","Network Core Services · Tier 1","Proven Ready",240,60),
  ("mobileapi","Mobile Banking API · Tier 1","Ready with Conditions",180,45),
  ("docs","Document Management · Tier 2","Not Proven",480,240),
  ("supply","Supply Chain Planning · Tier 2","Not Proven",720,360),
]
for sid, name, status, rtoT, rpoT in extra:
    if status == "Recovery Failed":
        rtoM, rpoM, age = measured(status, rtoT, 1.05, 1.3), measured(status, rpoT, 0.7, 0.98), rng.randint(2, 20)
    elif status == "Not Proven":
        rtoM, rpoM, age = None, None, rng.randint(120, 320)
    else:
        rtoM = measured(status, rtoT, 0.55, 0.82); rpoM = measured(status, rpoT, 0.3, 0.75); age = rng.randint(3, 40)
    services.append(dict(id=sid, name=name, status=status, rtoT=rtoT, rtoM=rtoM,
                         rpoT=rpoT, rpoM=rpoM, age=age, gaps=GAPS[status]))
for s in services:
    s["dimensions"] = dims_for(s["status"])

SCENARIOS = ["Backup restore test","Data corruption recovery","Infrastructure loss","Regional outage",
             "Ransomware recovery (clean room)","Identity disruption","Network / DNS failure",
             "Business process continuity","Third-party / SaaS failure"]
OUTCOMES = (["Proven Ready"]*55 + ["Ready with Conditions"]*25 +
            ["Recovery Failed"]*12 + ["Not Proven"]*8)
now = datetime.now(timezone.utc)
drill_runs = []
for i in range(40):
    svc = rng.choice(services)
    drill_runs.append(dict(
        runId=f"DR-{now.strftime('%Y%m%d')}-{1000+i}",
        serviceId=svc["id"], scenario=rng.choice(SCENARIOS),
        outcome=rng.choice(OUTCOMES),
        durationMin=rng.randint(20, 300),
        startedAt=(now - timedelta(days=rng.randint(0, 180), hours=rng.randint(0,23))).isoformat(timespec="seconds"),
        evidenceItems=rng.randint(8, 42),
        hash=h("run", i, SEED)))

EV_ITEMS = ["Drill plan v14 + policy decision","Approval record (Service Owner, time-bounded)",
  "Preflight checklist result","Action ledger with timestamps",
  "Restore integrity & consistency results","Business journey acceptance checks (6/6)",
  "RTO/RPO calculation (method + clock source)","Challenge report — DNS counterexample",
  "Remediation record + retest schedule","Final Gate sign-off + assurance report"]
EV_SOURCES = ["Recovery Plan Agent","Governance workflow","Risk & Governance Agent","Drill Execution Agent",
  "Backup & Data Integrity Agent","Service Validation Agent","RTO/RPO Measurement Agent",
  "Adversarial Challenge Agent","Remediation Planner Agent","Assurance & Reporting Agent"]
evidence = [dict(item=EV_ITEMS[i], source=EV_SOURCES[i],
                 capturedAt=(now - timedelta(minutes=i*7)).isoformat(timespec="seconds"),
                 hash=h("evidence", i, SEED)) for i in range(len(EV_ITEMS))]

AGENTS = ["Resilience Orchestrator","Context & Inventory Agent","Business Impact & Objective Agent",
  "Scenario Architect Agent","Recovery Plan Agent","Drill Execution Agent","Backup & Data Integrity Agent",
  "Service Validation Agent","RTO/RPO Measurement Agent","Adversarial Challenge Agent",
  "Verification & Evidence Agent","Risk & Governance Agent","Remediation Planner Agent",
  "Assurance & Reporting Agent","Learning & Refinement Agent"]

def build_data():
    return dict(
        generatedAt=now.isoformat(timespec="seconds"), seed=SEED, simulated=True,
        services=services, drillRuns=drill_runs, evidenceItems=evidence, agents=AGENTS)

if __name__ == "__main__":
    data = build_data()
    OUT.write_text(json.dumps(data, indent=2))
    print(f"wrote {OUT}  services={len(data['services'])} runs={len(data['drillRuns'])} evidence={len(data['evidenceItems'])}")
