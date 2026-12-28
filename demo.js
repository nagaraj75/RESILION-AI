"use strict";
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------- Drill simulator ---------------- */
const STAGES = ["Understand","Decompose","Plan","Execute","Challenge","Verify","Refine","Final Gate"];
const STAGE_AGENTS = ["Context & Inventory Agent","Scenario Architect Agent","Recovery Plan Agent",
  "Drill Execution Agent","Adversarial Challenge Agent","Verification & Evidence Agent",
  "Remediation Planner Agent","Assurance & Reporting Agent"];

/* Service id -> scenario key (PRD scenario reuse) */
const SERVICE_TO_SCENARIO = {order:"region", pay:"restore", claims:"corruption", identity:"identity", billing:"billing", warehouse:"warehouse", hrportal:"hrportal", network:"network", mobileapi:"mobileapi", docs:"docs", supply:"supply", crm:"crm"};

const SCENARIOS = {
  region: {
    meta: "Isolated recovery rehearsal in the secondary region · production traffic unaffected · Tier 2 autonomy (pre-approved template + owner approval)",
    targetRTO: 90, targetRPO: 15, measuredRTO: 74, measuredRPO: 8, totalChecks: 6,
    serviceLines: ["Service: Customer Order Management (Tier 1), owner confirmed", "BIA targets loaded: RTO 90 min, RPO 15 min", "Prior drill evidence: 47 days old — stale, refresh required"],
    decomposeLines: ["Dependency graph closed: DB, identity, DNS, queue, payment SaaS, secondary region", "6 testable assertions defined; blast radius = isolated secondary region only"],
    planLines: ["Runbook v14 selected; recovery point = last replicated snapshot", "Preflight passed: capacity ✓ abort path ✓ rollback ✓ notifications ✓"],
    executeLines: ["Secondary-region resources provisioned in dependency order", "Database restored and replaying replication log", "Service started; synthetic order journey traffic injected"],
    challengeLines: ["Attempting to falsify success… checking untested dependencies", "COUNTEREXAMPLE: DNS record for the order API is not in runbook v14"],
    verifyLines: ["Evidence chain complete: 31 items, hashes valid", "Data integrity + consistency checks passed; journey checks 6/6"],
    refineLines: ["Remediation created: add DNS step to runbook (owner: Service Owner, due 7 days)", "Retest of the DNS step scheduled; runbook v15 in draft"],
    gateLines: ["All objectives met in this scenario; one material gap remains open"],
    verdict: "conditions", verdictTitle: "● Ready with Conditions",
    verdictSub: "Measured RTO 74 min (target 90) · RPO 8 min (target 15) · DNS gap owned, dated and queued for retest. Scoped to this scenario and evidence window."
  },
  restore: {
    meta: "Isolated restore target, no production overwrite · Tier 2 autonomy · recovery point selected by Data Protection lead",
    targetRTO: 120, targetRPO: 30, measuredRTO: 96, measuredRPO: 12, totalChecks: 5,
    serviceLines: ["Service: Payments Database (Tier 1)", "BIA targets loaded: RTO 120 min, RPO 30 min", "Candidate recovery points listed from backup catalog"],
    decomposeLines: ["Restore scope bounded to the isolated payments-restore VPC", "Assertions: integrity, encryption-key availability, completeness, application usability"],
    planLines: ["Approved recovery point selected (point-in-time, pre-change snapshot)", "Preflight passed: isolated target ✓ keys via vault reference ✓ abort path ✓"],
    executeLines: ["Restore started from selected recovery point", "Encryption keys fetched via short-lived vault credential", "Database mounted in isolated target; consistency checks running"],
    challengeLines: ["Attempting to falsify success… sampled row counts vs source manifest", "No credible counterexample found; sampled coverage stated in evidence"],
    verifyLines: ["Checksums match source manifest; application consistency passed", "Journey checks 5/5; evidence chain complete"],
    refineLines: ["No material gaps. Restore duration trend recorded for the next drill window"],
    gateLines: ["All assertions pass; evidence valid and current"],
    verdict: "proven", verdictTitle: "● Proven Ready",
    verdictSub: "Measured RTO 96 min (target 120) · RPO 12 min (target 30). Scoped to this recovery point and validation method."
  },
  ransomware: {
    meta: "Isolated clean-room environment · security approval required · secrets rotation in scope",
    targetRTO: 300, targetRPO: 60, measuredRTO: 248, measuredRPO: 45, totalChecks: 7,
    serviceLines: ["Service: Customer Data Platform (Tier 1)", "Assumed-compromise scenario authorised by Security", "Clean recovery point must pre-date the assumed compromise window"],
    decomposeLines: ["Clean-room boundary defined: no route back to production", "Trust-rebuild sequence: identity → secrets → data → services"],
    planLines: ["Clean point selected before compromise window; key rotation plan attached", "Preflight passed: clean-room isolation ✓ rollback = destroy clean room ✓"],
    executeLines: ["Clean systems provisioned in clean room", "Data restored from clean point; malware scan of restored set running", "Secrets rotated; service rebuilt and journey checks injected"],
    challengeLines: ["Attempting to falsify success… checking trust-rebuild completeness", "WEAK EVIDENCE: one service-account secret rotation relied on a stale attestation"],
    verifyLines: ["Clean restore verified; journey checks 6/7 fully evidenced, 1 partial (above)", "Evidence chain complete except the stale attestation noted by Challenge"],
    refineLines: ["Finding created: re-attest secret rotation with fresh evidence (owner: IAM Lead, due 3 days)", "Clean-room drill to be repeated after evidence refresh"],
    gateLines: ["Core recovery proven; one evidence weakness keeps status conditional"],
    verdict: "conditions", verdictTitle: "● Ready with Conditions",
    verdictSub: "Measured RTO 248 min (target 300) · RPO 45 min (target 60). Recovery worked; assurance waits on one refreshed attestation."
  },
  corruption: {
    meta: "Synthetic / cloned data only · Tier 2 autonomy · point-in-time recovery boundary under test",
    targetRTO: 180, targetRPO: 60, measuredRTO: 212, measuredRPO: 58, totalChecks: 5,
    serviceLines: ["Service: Claims Service (Tier 2)", "Scenario: logical corruption deletes claims batch #4417", "BIA targets loaded: RTO 180 min, RPO 60 min"],
    decomposeLines: ["Corruption boundary hypothesised at transaction T-2200", "Assertions include post-recovery reconciliation of downstream claims"],
    planLines: ["Recovery point before corruption boundary selected (cloned data)", "Preflight passed: isolated clone ✓ no production mutation possible ✓"],
    executeLines: ["Clone rolled back to pre-corruption point", "Claims replayed; downstream reconciliation running"],
    challengeLines: ["Attempting to falsify success… reconciling downstream notifications", "COUNTEREXAMPLE: 3 downstream notifications exist for transactions after the recovery point"],
    verifyLines: ["Data integrity check FAILED: downstream state inconsistent with recovered point", "Journey checks 4/5 — reconciliation assertion failed"],
    refineLines: ["Remediation: extend recovery sequence with downstream compensation step (owner: Claims Owner, due 5 days)", "Failed assertion converted into a permanent regression check; retest scheduled"],
    gateLines: ["Infrastructure recovered, business state did not — this must not be reported green"],
    verdict: "failed", verdictTitle: "● Recovery Failed",
    verdictSub: "Measured RTO 212 min (target 180 — missed) · RPO 58 min (target 60 — met, reported independently). The honest red result is the product working as designed."
  },

  identity: {
    meta: "Non-production or tabletop (isolation) \u00b7 Tier 2 autonomy \u00b7 break-glass and least-privilege path under test",
    targetRTO: null, targetRPO: null, measuredRTO: null, measuredRPO: null, totalChecks: 6,
    serviceLines: ["Service: Identity & Access Platform (Tier 1)", "Scenario: IdP / privileged access path failure", "BIA targets loaded: RTO 60 min, RPO 15 min"],
    decomposeLines: ["Identity, certificate, token and break-glass flows mapped", "Assertions cover sign-in, claims, MFA and privilege separation"],
    planLines: ["Tabletop / isolated identity-rehearsal scope selected", "Preflight passed: break-glass procedure \u2713 auditability \u2713 isolation \u2713"],
    executeLines: ["Break-glass path exercised in non-production identity environment", "Privileged access re-issued and credential audit trails compared"],
    challengeLines: ["Attempting to falsify success\u2026 checking credential scope across the whole identity chain", "No credible counterexample found; least-privilege preserved in drill scope"],
    verifyLines: ["Identity checks passed: authentication, entitlements and break-glass proven", "Audit trail reproduced end-to-end; evidence chain complete"],
    refineLines: ["No material gaps. Privileged-path rehearsal cadence recorded for next cycle"],
    gateLines: ["Core identity recovery proven; signed off by IAM owner"],
    verdict: "proven", verdictTitle: "\u25cf Proven Ready",
    verdictSub: "Measured RTO 49 min (target 60) \u00b7 RPO 11 min (target 15). Break-glass path proven in an isolated identity environment."
  },
  billing: {
    meta: "Synthetic journeys / non-financial transactions \u00b7 Tier 2 autonomy \u00b7 order-to-cash journey under test",
    targetRTO: null, targetRPO: null, measuredRTO: null, measuredRPO: null, totalChecks: 6,
    serviceLines: ["Service: Customer Billing (Tier 1)", "Scenario: order-to-cash and payment journey unavailable", "BIA targets loaded: RTO 120 min, RPO 30 min"],
    decomposeLines: ["Journey decomposed: order intake \u2192 payment \u2192 reconciliation", "Assertions cover invoice creation, payment status and reconciliation"],
    planLines: ["Isolated, non-financial synthetic account set selected", "Preflight passed: synthetic-only \u2713 rollback \u2713 notifications \u2713"],
    executeLines: ["Synthetic order intake and payment flow driven in isolated recovery target", "Reconciliation running against downstream ledger state"],
    challengeLines: ["Attempting to falsify success\u2026 reconciling synthetic transactions against the replayed ledger", "WEAK EVIDENCE: one assertion relied on a stale invoice-generation attestation (counterexample)"],
    verifyLines: ["Order and payment checks passed; reconciliation still open per Challenge findings", "Journey checks 5/6 \u2014 reconciliation assertion unresolved"],
    refineLines: ["Remediation created: refresh stale attestation and re-run reconciliation in the next drill window (owner: Billing Owner, due 3 days)", "Retest of the reconciliation assertion scheduled"],
    gateLines: ["Core recovery proven; one reconciliation caveat keeps status conditional"],
    verdict: "conditions", verdictTitle: "\u25cf Ready with Conditions",
    verdictSub: "Measured RTO 68 min (target 120) \u00b7 RPO 14 min (target 30). Recovery proven; assurance waits on one refreshed reconciliation attestation."
  },
  warehouse: {
    meta: "Isolated recovery target \u00b7 Tier 2 autonomy \u00b7 restore integrity and business-consistent warehouse state",
    targetRTO: null, targetRPO: null, measuredRTO: null, measuredRPO: null, totalChecks: 5,
    serviceLines: ["Service: Data Warehouse (Tier 2)", "Scenario: restore from the last replicated recovery point", "BIA targets loaded: RTO 480 min, RPO 240 min"],
    decomposeLines: ["Warehouse restore boundary mapped: storage, metadata and job-pipeline dependencies", "Assertions cover checksums, pipeline consistency and downstream trust"],
    planLines: ["Approved recovery point selected (pre-drift snapshot)", "Preflight passed: isolated warehouse target \u2713 retention \u2713 rollback \u2713"],
    executeLines: ["Warehouse restored to the approved recovery point", "Metadata and job-pipeline integrity checks running"],
    challengeLines: ["Attempting to falsify success\u2026 sampling warehouse row counts and segment freshness", "COUNTEREXAMPLE: one restored segment is missing expected rows vs source manifest"],
    verifyLines: ["Integrity check FAILED: missing rows in one restored segment (evidence preserved)", "Journey checks 4/5 \u2014 consistency assertion failed"],
    refineLines: ["Remediation: re-pull the missing segment from source and complete reconciliation (owner: Data Protection Lead, due 5 days)", "Failed assertion converted into a permanent regression check; retest scheduled"],
    gateLines: ["Infrastructure restored, the business warehouse state did not \u2014 this must not be reported green"],
    verdict: "failed", verdictTitle: "\u25cf Recovery Failed",
    verdictSub: "Measured RTO 598 min (target 480 \u2014 missed) \u00b7 RPO 196 min (target 240 \u2014 met, reported independently). The honest red result is the product working as designed."
  },
  hrportal: {
    meta: "Simulated infrastructure loss (isolated replacement resources) \u00b7 Tier 2 autonomy \u00b7 regional continuity rehearsal",
    targetRTO: null, targetRPO: null, measuredRTO: null, measuredRPO: null, totalChecks: 6,
    serviceLines: ["Service: HR Shared Services Portal (Tier 3)", "Scenario: primary infrastructure resources fail", "BIA targets loaded: RTO 1440 min, RPO 720 min"],
    decomposeLines: ["HR portal dependencies decomposed: compute, app services, data store, IdP", "Assertions cover portal availability and HR self-service journey"],
    planLines: ["Simulated loss scope selected (isolated secondary resources)", "Preflight passed: capacity \u2713 capacity \u2713 abort path \u2713 notification \u2713"],
    executeLines: ["Replacement resources provisioned in dependency order", "Portal service started; synthetic HR journey (self-service lookup) injected"],
    challengeLines: ["Attempting to falsify success\u2026 checking the service-to-identity and network path", "No credible counterexample found; capacity claims recorded in evidence"],
    verifyLines: ["Portal health and synthetic journey checks passed", "Evidence chain complete"],
    refineLines: ["No material gaps. Capacity-trend record kept for the next drill window"],
    gateLines: ["Core infrastructure recovery proven; signed off by Platform owner"],
    verdict: "proven", verdictTitle: "\u25cf Proven Ready",
    verdictSub: "Measured RTO 1049 min (target 1440) \u00b7 RPO 428 min (target 720). Portal and self-service journey proven in replacement resources."
  },
  network: {
    meta: "Fault injection in isolated environment \u00b7 Tier 2 autonomy \u00b7 connectivity loss to a critical dependency",
    targetRTO: null, targetRPO: null, measuredRTO: null, measuredRPO: null, totalChecks: 7,
    serviceLines: ["Service: Network Core Services (Tier 1)", "Scenario: connectivity loss to critical dependency", "BIA targets loaded: RTO 240 min, RPO 60 min"],
    decomposeLines: ["Network dependencies decomposed: routing, DNS, firewalling, endpoint reachability", "Assertions cover segment reachability and fallback path health"],
    planLines: ["Fault-injection scope selected (isolated segment)", "Preflight passed: injection window \u2713 abort path \u2713 isolation \u2713"],
    executeLines: ["Fault injected in the isolated segment", "Routing, DNS and firewall fallbacks exercised; reachability measured"],
    challengeLines: ["Attempting to falsify success\u2026 checking every fallback path and secondary route", "No credible counterexample found; all critical reachability assertions passed"],
    verifyLines: ["Routing/DNS/firewall checks passed; reachability verified for every critical dependency", "Evidence chain complete"],
    refineLines: ["No material gaps. Fault-injection cadence recorded for the next drill window"],
    gateLines: ["Connectivity recovery proven; signed off by Network owner"],
    verdict: "proven", verdictTitle: "\u25cf Proven Ready",
    verdictSub: "Measured RTO 158 min (target 240) \u00b7 RPO 24 min (target 60). Network and DNS recovery proven via fault injection."
  },
  mobileapi: {
    meta: "Isolated replacement resources \u00b7 Tier 2 autonomy \u00b7 API availability rehearsal",
    targetRTO: null, targetRPO: null, measuredRTO: null, measuredRPO: null, totalChecks: 6,
    serviceLines: ["Service: Mobile Banking API (Tier 1)", "Scenario: mobile API endpoints unavailable", "BIA targets loaded: RTO 180 min, RPO 45 min"],
    decomposeLines: ["API dependencies decomposed: service tier, data tier, identity, rate-limit/call-source tier", "Assertions cover API health, synthetic flows and throttling behavior"],
    planLines: ["Isolated secondary-region rehearsal selected", "Preflight passed: capacity \u2713 abort path \u2713 rollback \u2713"],
    executeLines: ["Replacement resources provisioned; API endpoints re-established", "Synthetic API journeys injected and measured"],
    challengeLines: ["Attempting to falsify success\u2026 checking gateway behaviour and client retry semantics under induced failures", "WEAK EVIDENCE: gateway retry-loop assertion relied on an unverified client attestation (counterexample)"],
    verifyLines: ["API health and synthetic journey checks passed; gateway behavior still open per Challenge", "Journey checks 5/6 \u2014 client-attestation assertion unresolved"],
    refineLines: ["Remediation: re-attest client retry behavior and re-run the gateway journey (owner: Mobile API Owner, due 4 days)", "Retest scheduled"],
    gateLines: ["Core recovery proven; one client-attestation caveat keeps status conditional"],
    verdict: "conditions", verdictTitle: "\u25cf Ready with Conditions",
    verdictSub: "Measured RTO 118 min (target 180) \u00b7 RPO 29 min (target 45). Recovery proven; assurance waits on one refreshed client attestation."
  },
  docs: {
    meta: "Baseline isolated restore \u00b7 Tier 1/Tier 2 autonomy \u00b7 evidence stale, a proven first restore required",
    targetRTO: null, targetRPO: null, measuredRTO: null, measuredRPO: null, totalChecks: 4,
    serviceLines: ["Service: Document Management (Tier 2)", "Scenario: restore from the last replicated recovery point", "BIA targets loaded: RTO 480 min, RPO 240 min"],
    decomposeLines: ["Document restore boundary mapped: storage, metadata, audit trail", "Assertions cover checksums, completeness and document usability"],
    planLines: ["No prior isolated restore exists \u2014 baseline isolated restore selected", "Preflight passed: isolated target \u2713 abort path \u2713 isolation \u2713"],
    executeLines: ["Baseline isolated restore started \u2014 no service evidence in the last 289 days", "Restore completeness checks running; journey can only be proven after the restore completes"],
    challengeLines: ["Attempting to falsify success\u2026 auditing the stale 214-day-old evidence record", "Evidence is stale: confidence has decayed; a baseline drill is required before any green can be reported"],
    verifyLines: ["Evidence pack incomplete \u2014 this drill cannot be reported proven", "Journey checks 0/4 \u2014 restore not yet completed in this simulated drill"],
    refineLines: ["Remediation: run the baseline isolated restore and re-attest evidence (owner: Document Management Owner, due 10 days)", "Retest of the full restore sequence scheduled"],
    gateLines: ["Assurance cannot be issued \u2014 evidence stale; the Final Gate stays closed"],
    verdict: "notproven", verdictTitle: "\u25cf Not Proven",
    verdictSub: "No measured RTO/RPO yet \u2014 the last valid drill evidence is 289 days old. A baseline isolated restore is the first remediation."
  },
  supply: {
    meta: "Simulation / mock dependency by default \u00b7 Tier 2 autonomy \u00b7 vendor-endpoint continuity under test",
    targetRTO: null, targetRPO: null, measuredRTO: null, measuredRPO: null, totalChecks: 6,
    serviceLines: ["Service: Supply Chain Planning (Tier 2)", "Scenario: critical vendor endpoint unavailable", "BIA targets loaded: RTO 720 min, RPO 360 min"],
    decomposeLines: ["Vendor dependency mapped: vendor endpoint, integration tier, manual continuity process", "Assertions cover fallback process, alternate channel and queue behavior"],
    planLines: ["Simulation/mock dependency path selected (default for vendor failures)", "Preflight passed: simulation \u2713 isolation \u2713 abort path \u2713"],
    executeLines: ["Vendor endpoint unavailable in the simulated environment", "Fallback channel and queue behavior exercised"],
    challengeLines: ["Attempting to falsify success\u2026 auditing the 170-day-old evidence record on this vendor path", "Evidence is stale: the last valid check predates the current runbook"],
    verifyLines: ["Fallback process has not been proven since the stale record \u2014 journey cannot be marked green", "Journey checks 0/6 \u2014 vendor fallback not yet evidenced"],
    refineLines: ["Remediation: re-attest the vendor fallback with fresh evidence (owner: Supply Chain Owner, due 7 days)", "Retest scheduled after the fallback proves"],
    gateLines: ["Assurance cannot be issued \u2014 vendor fallback evidence is stale; the Final Gate stays closed"],
    verdict: "notproven", verdictTitle: "\u25cf Not Proven",
    verdictSub: "No measured RTO/RPO yet \u2014 the last valid evidence is 170 days old. A fresh vendor-fallback drill is the first remediation."
  },
  crm: {
    meta: "Baseline isolated restore \u00b7 Tier 2 autonomy \u00b7 stale evidence and unmeasured objectives \u2014 baseline drill required",
    targetRTO: null, targetRPO: null, measuredRTO: null, measuredRPO: null, totalChecks: 4,
    serviceLines: ["Service: CRM Platform (Tier 2)", "Scenario: recover from the last replicated recovery point", "BIA targets loaded: RTO 120 min, RPO 45 min"],
    decomposeLines: ["CRM restore boundary mapped: storage, metadata, record count", "Assertions cover record completeness and post-recovery journey"],
    planLines: ["No prior isolated restore exists \u2014 baseline restore selected", "Preflight passed: isolated target \u2713 abort path \u2713 isolation \u2713"],
    executeLines: ["Baseline isolated restore started \u2014 the last successful drill was 214 days ago", "Record-count and completeness checks running"],
    challengeLines: ["Attempting to falsify success\u2026 auditing the 214-day-old evidence record", "Evidence is stale: confidence has decayed; a baseline drill is required before any green can be reported"],
    verifyLines: ["Evidence pack incomplete \u2014 this drill cannot be reported proven", "Journey checks 0/4 \u2014 restore not yet completed in this simulated drill"],
    refineLines: ["Remediation: run the baseline isolated restore and re-attest evidence (owner: CRM Owner, due 10 days)", "Retest of the full restore sequence scheduled"],
    gateLines: ["Assurance cannot be issued \u2014 evidence stale; the Final Gate stays closed"],
    verdict: "notproven", verdictTitle: "\u25cf Not Proven",
    verdictSub: "No measured RTO/RPO yet \u2014 the last valid drill evidence is 214 days old. A baseline isolated restore is the first remediation."
  }
};

// stepper
$("stepper").innerHTML = STAGES.map((s,i)=>`<li data-stage="${i}"><span class="n">STAGE ${i+1}</span>${s}</li>`).join("");
const stepEls = [...document.querySelectorAll("#stepper li")];

const sim = { running:false, aborted:false, approveResolver:null, evidence:0, checksPassed:0 };
function clockText(mins){ const h=String(Math.floor(mins/60)).padStart(2,"0"), m=String(Math.floor(mins%60)).padStart(2,"0"); return `${h}:${m}`; }
function log(html, cls=""){
  const p=document.createElement("p"); if(cls) p.className=cls;
  p.innerHTML=html; $("consoleLog").appendChild(p); $("consoleLog").scrollTop=1e9;
}
function stamp(){ return `<span class="t">[${clockText(sim.clock)}]</span>`; }
async function tick(ms){
  const start=Date.now();
  while(Date.now()-start<ms){
    if(sim.aborted) throw new Error("aborted");
    await sleep(60);
  }
  if(sim.aborted) throw new Error("aborted");
}
function setStage(i, state){
  stepEls.forEach((el,j)=>{
    el.classList.toggle("active", j===i && state==="active");
    if(j<i || (j===i && state==="done")){ el.classList.add("done"); el.classList.remove("blocked"); }
    if(j===i && state==="blocked"){ el.classList.remove("active"); el.classList.add("blocked"); }
  });
}
function setVerdict(kind, title, sub){
  const v=$("verdict"); v.className="verdict"+(kind==="idle"?" is-idle":" is-"+kind);
  v.innerHTML = title + (sub?`<span class="sub">${sub}</span>`:"");
}
function statusVerdictKey(status){
  switch(status){
    case "Proven Ready": return "proven";
    case "Ready with Conditions": return "conditions";
    case "Recovery Failed": return "failed";
    default: return "notproven";
  }
}
function genericScenario(svc){
  const verdict=statusVerdictKey(svc.status);
  return {
    meta: `Isolated, reversible drill for ${svc.name} · ${svc.status} · command center↔dashboard data from the synthetic backend`,
    targetRTO: svc.rtoT ?? 60, targetRPO: svc.rpoT ?? 30,
    measuredRTO: svc.rtoM ?? 0, measuredRPO: svc.rpoM ?? 0,
    totalChecks: 6,
    serviceLines: [`Service: ${svc.name}`, `BIA targets loaded: RTO ${svc.rtoT} min, RPO ${svc.rpoT} min`, `Evidence age: ${svc.age} days`],
    decomposeLines: [`Dependency graph closed for ${svc.name}`, `Testable assertions defined; blast radius = isolated recovery target`],
    planLines: [`Isolated recovery target selected`, `Preflight passed: capacity ✓ abort path ✓ rollback ✓`],
    executeLines: [`Recovery actions executed in the isolated target`, `Restore/conversion completed where supported`],
    challengeLines: [`Attempting to falsify success… checking evidence sufficiency`, `No credible counterexample found (simulated)`],
    verifyLines: [`Evidence chain complete`, `Service journey checks passing`],
    refineLines: [`Remediation plan created — open gaps tracked on the dashboard`],
    gateLines: [`Assurance result published from the selected service record`],
    verdict, verdictTitle:`● ${svc.status}`,
    verdictSub:`Simulated result for ${svc.name} · RTO ${svc.rtoM ?? "not measured"}/${svc.rtoT} min · RPO ${svc.rpoM ?? "not measured"}/${svc.rpoT} min`
  };
}
function activeScenario(){
  const sel=$("scenario").value;
  const svc = SERVICES.find(x=>x.id===sel);
  if (svc){
    const k = SERVICE_TO_SCENARIO[svc.id];
    if (k && SCENARIOS[k]){
      const sc=SCENARIOS[k];
      return Object.assign({}, sc, {
        targetRTO: svc.rtoT ?? sc.targetRTO,
        targetRPO: svc.rpoT ?? sc.targetRPO,
        measuredRTO: svc.rtoM === undefined ? sc.measuredRTO : svc.rtoM,
        measuredRPO: svc.rpoM === undefined ? sc.measuredRPO : svc.rpoM
      });
    }
    return genericScenario(svc);
  }
  if (SCENARIOS[sel]) return SCENARIOS[sel];
  return null;
}
function updateScenarioMeta(){
  const s=activeScenario();
  if(!s){ $("scenarioMeta").textContent=""; $("mRtoTarget").textContent=""; return; }
  $("scenarioMeta").textContent = s.meta;
  $("mRtoTarget").textContent = `(target ${s.targetRTO} min)`;
  $("mChecks").textContent = `0 / ${s.totalChecks}`;
}
function resetSim(msg){
  sim.running=false; sim.evidence=0; sim.checksPassed=0; sim.clock=0;
  if(sim.approveResolver){ sim.approveResolver(); sim.approveResolver=null; }
  stepEls.forEach(el=>el.classList.remove("active","done","blocked"));
  $("consoleLog").innerHTML=""; $("liveDot").classList.remove("on");
  $("mClock").textContent="00:00"; $("mRto").textContent="—"; $("mRpo").textContent="—";
  $("mChecks").textContent=`0 / ${(activeScenario()||{}).totalChecks ?? 0}`;
  $("mEvidence").textContent="0"; $("mAgent").textContent="—";
  $("rtoBar").style.width="0"; document.querySelector(".bar").classList.remove("over");
  $("runBtn").disabled=false; $("approveBtn").disabled=true; $("abortBtn").disabled=true;
  setVerdict("idle","Not started — choose a scenario and press “Start drill”.");
  if(msg) log(msg,"dim");
}
$("scenario").addEventListener("change", ()=>{ if(!sim.running){ updateScenarioMeta(); resetSim(); }});
$("resetBtn").addEventListener("click", ()=>{ sim.aborted=true; resetSim('<span class="dim">Simulator reset.</span>'); });
$("abortBtn").addEventListener("click", ()=>{
  if(!sim.running) return;
  sim.aborted=true;
  if(sim.approveResolver){ sim.approveResolver(); sim.approveResolver=null; }
});

async function runStage(i, lines, s, isExec){
  setStage(i,"active");
  $("mAgent").textContent = STAGE_AGENTS[i];
  log(`${stamp()} <span class="agent">${STAGE_AGENTS[i]}</span> — ${STAGES[i]}`,"dim");
  for(const line of lines){
    const isBad = /COUNTEREXAMPLE|FAILED|WEAK EVIDENCE/.test(line);
    const isGood = /passed|complete|✓|met/i.test(line) && !isBad;
    log(`${stamp()} ${line}`, isBad?"err":(isGood?"ok":""));
    sim.evidence++; $("mEvidence").textContent=sim.evidence;
    if(isExec){
      sim.clock += s.measuredRTO/Math.max(1,lines.length);
      $("mClock").textContent=clockText(sim.clock);
      const pct=Math.min(100, sim.clock/s.targetRTO*100);
      $("rtoBar").style.width=pct+"%";
      document.querySelector(".bar").classList.toggle("over", sim.clock>s.targetRTO);
      $("mRto").textContent=`${Math.round(sim.clock)} min elapsed`;
    }
    await tick(650);
  }
  setStage(i,"done");
}

async function runDrill(){
  if(sim.running) return;
  resetSim();
  const s=activeScenario();
  if(!s){ log(`<span class="err">No simulated drill defined for the selected service.</span>`,"err"); $("scenario").disabled=false; return; }
  sim.running=true; sim.aborted=false;
  $("runBtn").disabled=true; $("abortBtn").disabled=false; $("scenario").disabled=true;
  $("liveDot").classList.add("on");
  log(`<span class="agent">Resilience Orchestrator</span> — drill created. Policy plane: Tier 2 actions permitted inside declared boundary.`,"dim");
  log(`Scope boundary locked. Emergency stop armed (Abort button).`,"dim");
  try{
    await runStage(0, s.serviceLines, s, false); await tick(300);
    await runStage(1, s.decomposeLines, s, false); await tick(300);
    await runStage(2, s.planLines, s, false);
    // approval gate
    log(`${stamp()} <span class="warn">GATE: awaiting human approval — Risk &amp; Governance Agent requires sign-off before Execute.</span>`,"warn");
    $("approveBtn").disabled=false;
    await new Promise(res=>{ sim.approveResolver=res; });
    sim.approveResolver=null; $("approveBtn").disabled=true;
    if(sim.aborted) throw new Error("aborted");
    log(`${stamp()} <span class="ok">Approval recorded (role: Service Owner, time-bounded). Executing approved plan only.</span>`,"ok");
    sim.evidence+=2; $("mEvidence").textContent=sim.evidence;
    await runStage(3, s.executeLines, s, true);
    $("mRto").textContent=s.measuredRTO ? `${s.measuredRTO} min (target ${s.targetRTO})` : `not measured (target ${s.targetRTO} min)`;
    $("mRpo").textContent=s.measuredRPO ? `${s.measuredRPO} min (target ${s.targetRPO})` : `not measured (target ${s.targetRPO} min)`;
    await runStage(4, s.challengeLines, s, false);
    const checks = s.verdict==="failed" ? s.totalChecks-1 : (s.verdict==="notproven" ? 0 : s.totalChecks);
    await runStage(5, s.verifyLines, s, false);
    sim.checksPassed=checks; $("mChecks").textContent=`${checks} / ${s.totalChecks}`;
    await runStage(6, s.refineLines, s, false);
    await runStage(7, s.gateLines, s, false);
    $("mAgent").textContent="—";
    setVerdict(s.verdict, s.verdictTitle, s.verdictSub);
    log(`${stamp()} <span class="agent">Final Gate</span> — assurance result published with evidence pack. Next validation scheduled.`,"ok");
  }catch(e){
    const idx=stepEls.findIndex(el=>el.classList.contains("active"));
    if(idx>=0) setStage(idx,"blocked");
    $("mAgent").textContent="—";
    setVerdict("blocked","● Drill Blocked / Aborted",
      `Aborted by operator at simulated ${clockText(sim.clock)}. Agent activity halted, temporary credentials revoked, evidence preserved (${sim.evidence} items). A remediation/re-test record was created.`);
    log(`${stamp()} <span class="err">■ ABORTED by operator. Emergency stop: execution halted, credentials revoked, incident record preserved.</span>`,"err");
  }finally{
    sim.running=false; sim.clock=sim.clock||0;
    $("runBtn").disabled=false; $("abortBtn").disabled=true; $("approveBtn").disabled=true;
    $("scenario").disabled=false; $("liveDot").classList.remove("on");
    if(!sim.aborted) $("mClock").textContent=clockText((activeScenario()||{}).measuredRTO||0);
  }
}
$("runBtn").addEventListener("click", runDrill);
$("approveBtn").addEventListener("click", ()=>{ if(sim.approveResolver){ const r=sim.approveResolver; sim.approveResolver=null; r(); }});
updateScenarioMeta();

/* ---------------- Pipeline ---------------- */
const PIPELINE = [
  ["Trigger","Risk rank, evidence ageing, a change event or the agreed cadence starts the cycle. No drift, no drill — the loop also runs on schedule (PRD §9, FR-15)."],
  ["Discover & reconcile","Inventory is refreshed from CMDB, cloud, backup, database, IAM and monitoring sources. Duplicates are reconciled; conflicts and unknowns are flagged, not guessed away (FR-01)."],
  ["Risk & criticality rank","Services are ranked by business tier, impact profile and evidence freshness, so drill effort goes where failure hurts most (FR-02)."],
  ["Scenario select","A failure scenario (region loss, corruption, ransomware…) is chosen from the approved library with its blast radius and safety posture (FR-04)."],
  ["Dependency closure","The full dependency set — data, identity, network, DNS, SaaS, business workflow — is closed out before planning. Open gaps lower confidence (FR-03)."],
  ["Readiness preflight","Scope, capacity, credentials readiness, change window, abort path, rollback and notifications are verified. Any miss blocks the drill and creates a gap (FR-05, FR-13)."],
  ["Policy / approval gate","The deterministic policy plane classifies the action. Tier 2 needs owner approval; high-impact work needs formal change approval and dual control (FR-13)."],
  ["Isolated or approved drill","Only authorised actions run, inside the declared boundary, through allowlisted connectors with scoped credentials and a kill switch (FR-07)."],
  ["Technical + data + business checks","Infrastructure health, restore integrity/consistency, then synthetic business journeys. A green server with a broken journey is a failed recovery (FR-06, FR-09)."],
  ["Measure RTO / RPO","Elapsed time and data-loss window are computed from recorded timestamps and compared independently against targets, with method and caveats (FR-08)."],
  ["Challenge → Verify","An independent agent tries to falsify the result; a verification agent then checks evidence provenance, completeness and reproducibility. Either can stop a green (FR-10, FR-14)."],
  ["Remediate → Final Gate → Publish","Gaps become owned, dated fixes with retests. The Final Gate publishes the assurance result and evidence pack — then schedules the next validation (FR-11, FR-12)."]
];
$("pipePills").innerHTML = PIPELINE.map((p,i)=>
  `<button type="button" class="pill" role="tab" data-i="${i}" aria-selected="${i===0}">${i+1}. ${p[0]}</button>`).join("");
function showPipe(i){
  document.querySelectorAll("#pipePills .pill").forEach((b,j)=>b.setAttribute("aria-selected", String(j===i)));
  $("pipeDetail").innerHTML=`<h3>${i+1} · ${PIPELINE[i][0]}</h3><p>${PIPELINE[i][1]}</p>`;
}
$("pipePills").addEventListener("click", e=>{ const b=e.target.closest(".pill"); if(b) showPipe(+b.dataset.i); });
showPipe(0);

/* ---------------- Agents ---------------- */
const AGENTS = [
  ["Resilience Orchestrator","Coordination","Owns workflow state, assigns tasks, manages retries and escalation.","Execution plan, status, agent handoffs","Cannot override policy or approve its own high-risk action."],
  ["Context & Inventory Agent","Understand","Reconciles systems, service maps, owners, regions and recovery dependencies.","Current service context, uncertainty list","Read-only discovery; conflicting sources are flagged, never silently merged."],
  ["Business Impact & Objective Agent","Understand","Translates BIA and business commitments into scenario-specific RTO/RPO targets.","Criticality model, acceptance criteria","Ambiguous business targets require service-owner confirmation."],
  ["Scenario Architect Agent","Design","Decomposes failure scenarios into scoped tests with prerequisites and safety conditions.","Scenario matrix, scope boundary, test design","Design only — no execution authority; approved templates only."],
  ["Recovery Plan Agent","Design","Checks runbooks, recovery order, access readiness, capacity and plan drift.","Runbook readiness score, prerequisite blockers","No credential extraction; vault references only."],
  ["Drill Execution Agent","Execute","Executes approved test actions through controlled connectors.","Action ledger, logs, timings, artifacts","Allowlist, sandbox, scoped credentials, kill switch."],
  ["Backup & Data Integrity Agent","Execute","Validates recovery points: integrity, consistency, completeness, usability.","Restore evidence, data-quality findings","Isolated restore by default; read-only validation where possible."],
  ["Service Validation Agent","Execute","Verifies recovered applications and business workflows end to end.","Health checks, transaction evidence, acceptance result","Synthetic / non-production transactions by default."],
  ["RTO/RPO Measurement Agent","Execute","Calculates actual recovery timing and data-loss window from recorded events.","Objective metrics, deviations, confidence notes","Clock source and measurement method recorded with every number."],
  ["Adversarial Challenge Agent","Assure","Tries to falsify readiness claims; hunts missed dependencies and weak evidence.","Challenge findings, counterexamples, coverage gaps","Independent from execution and from final approval."],
  ["Verification & Evidence Agent","Assure","Validates test integrity, provenance, completeness and reproducibility.","Evidence manifest, quality score, verification status","Can reject unsupported claims; cannot alter source evidence."],
  ["Risk & Governance Agent","Assure","Evaluates blast radius, policy, approvals, change windows and exceptions.","Risk decision, required approval, stop/continue","Fail-closed; the independent policy engine remains authoritative."],
  ["Remediation Planner Agent","Assure","Prioritises gaps and proposes safe corrective work with owners and impact estimates.","Remediation backlog, impact estimate","Recommendations only, unless separately approved."],
  ["Assurance & Reporting Agent","Assure","Builds service and portfolio reports and audit-ready assurance packs.","Assurance scorecards, evidence packs","Explainability and caveats required on every score."],
  ["Learning & Refinement Agent","Assure","Analyses drill outcomes and proposes updated scenarios and runbooks.","Improvement proposals, regression tests","Changes are versioned and human-reviewed before publishing."]
];
$("agentBtns").innerHTML = AGENTS.map((a,i)=>
  `<button type="button" class="agent-btn" data-i="${i}" aria-pressed="${i===0}">${a[0]}</button>`).join("");
function showAgent(i){
  const a=AGENTS[i];
  document.querySelectorAll(".agent-btn").forEach((b,j)=>b.setAttribute("aria-pressed", String(j===i)));
  $("agentDetail").innerHTML=`<span class="tag">${a[1]}</span><h3>${a[0]}</h3>
    <p>${a[2]}</p><p class="out"><strong>Outputs:</strong> ${a[3]}</p>
    <p class="guard">Guardrail: ${a[4]}</p>`;
}
$("agentBtns").addEventListener("click", e=>{ const b=e.target.closest(".agent-btn"); if(b){ showAgent(+b.dataset.i); $("agentDetail").focus({preventScroll:true}); }});
showAgent(0);

/* ---------------- Dependency graph ---------------- */
const NODES = {
  order:{label:"Order Service",sub:"Tier 1 · the journey",x:320,y:200,detail:"<strong>Order Service (Tier 1).</strong> Creates, prices and tracks customer orders. Recovery is only “done” when a synthetic order can be created, paid-for state reconciled, and status looked up — not when its servers are merely up."},
  db:{label:"Orders Database",sub:"recovery point source",x:120,y:65,detail:"<strong>Orders Database.</strong> Restore validated by checksums, consistency and row-count sampling against the source manifest. Encryption keys come from the vault by reference — never copied into evidence."},
  identity:{label:"Identity Provider",sub:"⚠ single point of failure",spof:true,x:110,y:205,detail:"<strong>Identity Provider ⚠ single point of failure.</strong> If sign-in and privileged access don’t recover, nothing else matters. Isolation drills test the break-glass path with least privilege and a clean audit trail."},
  dns:{label:"DNS",sub:"⚠ missed in PRD example",spof:true,x:530,y:205,detail:"<strong>DNS ⚠ the gap from the PRD example.</strong> The region drill recovered the service — but the Challenge agent found the order API’s DNS step missing from the runbook. Result stayed “Ready with Conditions” until fixed and retested."},
  queue:{label:"Fulfilment Queue",sub:"downstream async",x:520,y:65,detail:"<strong>Fulfilment Queue.</strong> Downstream systems must agree with the recovered point. The corruption scenario fails precisely here: notifications were sent for transactions the recovered database no longer contains."},
  saas:{label:"Payment SaaS",sub:"third-party dependency",x:525,y:345,detail:"<strong>Payment SaaS.</strong> A vendor dependency outside your walls. Drills simulate its outage with mocks by default and prove the fallback/queueing/manual continuity process."},
  region:{label:"Secondary Region",sub:"recovery target",x:320,y:350,detail:"<strong>Secondary Region.</strong> The isolated recovery target. Capacity, replication lag, DNS, identity and network must all be proven there — rehearsals start as tabletop/simulation before anything isolated is switched on."},
  monitor:{label:"Monitoring",sub:"evidence observer",x:115,y:345,detail:"<strong>Monitoring.</strong> Correlates health signals with the drill timeline, so “recovered” is judged on service signals and synthetic journeys — not on a single green host light."}
};
const EDGES = [["order","db"],["order","identity"],["order","dns"],["order","queue"],["order","saas"],["order","region"],["order","monitor"],["db","region"],["identity","region"],["dns","region"]];
const NS="http://www.w3.org/2000/svg";
function svgEl(tag,attrs){ const e=document.createElementNS(NS,tag); for(const k in attrs) e.setAttribute(k,attrs[k]); return e; }
const graph=$("depGraph");
EDGES.forEach(([a,b])=>{
  const A=NODES[a],B=NODES[b];
  graph.appendChild(svgEl("line",{x1:A.x,y1:A.y,x2:B.x,y2:B.y,class:"edge","data-a":a,"data-b":b}));
});
Object.entries(NODES).forEach(([id,n])=>{
  const g=svgEl("g",{class:"node"+(n.spof?" spof":""),"data-id":id,tabindex:"0",role:"button","aria-label":n.label});
  g.appendChild(svgEl("rect",{x:n.x-78,y:n.y-26,width:156,height:52,rx:10}));
  const t=svgEl("text",{x:n.x,y:n.y+1}); t.textContent=n.label; g.appendChild(t);
  const s=svgEl("text",{x:n.x,y:n.y+19,class:"sub"}); s.textContent=n.sub; g.appendChild(s);
  g.addEventListener("click",()=>selectNode(id));
  g.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); selectNode(id);} });
  graph.appendChild(g);
});
$("nodeBtns").innerHTML = Object.entries(NODES).map(([id,n])=>
  `<button type="button" class="pill" data-id="${id}" aria-pressed="false">${n.label}</button>`).join("");
function selectNode(id){
  document.querySelectorAll("#depGraph .node").forEach(g=>g.classList.toggle("sel", g.dataset.id===id));
  document.querySelectorAll("#depGraph .edge").forEach(e=>e.classList.toggle("hot", e.dataset.a===id||e.dataset.b===id));
  document.querySelectorAll(".node-btns .pill").forEach(b=>b.setAttribute("aria-pressed", String(b.dataset.id===id)));
  $("depDetail").innerHTML=`<h3>${NODES[id].label}</h3><p style="color:var(--muted)">${NODES[id].detail}</p>
    <p style="font-size:.9rem;color:var(--muted)">Highlighted paths must recover together for the order journey to work.</p>`;
}
$("nodeBtns").addEventListener("click", e=>{ const b=e.target.closest(".pill"); if(b) selectNode(b.dataset.id); });

/* ---------------- Dashboard ---------------- */
const SERVICES = [
  { id:"order", name:"Customer Order Management · Tier 1", status:"Ready with Conditions", cls:"conditions",
    rtoT:90, rtoM:74, rpoT:15, rpoM:8, age:12,
    dims:{ "Recovery execution":86, "Data recoverability":92, "Service recovery":88, "RTO attainment":82, "RPO attainment":95, "Dependency coverage":64, "Evidence freshness":90, "Governance readiness":85 },
    gaps:["DNS step missing from runbook v14 — fix owned, retest scheduled (due 7 days)."] },
  { id:"pay", name:"Payments Database · Tier 1", status:"Proven Ready", cls:"proven",
    rtoT:120, rtoM:96, rpoT:30, rpoM:12, age:6,
    dims:{ "Recovery execution":97, "Data recoverability":98, "Service recovery":94, "RTO attainment":90, "RPO attainment":96, "Dependency coverage":93, "Evidence freshness":95, "Governance readiness":96 },
    gaps:["No material gaps. Next validation scheduled inside the assurance cadence."] },
  { id:"claims", name:"Claims Service · Tier 2", status:"Recovery Failed", cls:"failed",
    rtoT:180, rtoM:212, rpoT:60, rpoM:58, age:3,
    dims:{ "Recovery execution":55, "Data recoverability":40, "Service recovery":62, "RTO attainment":38, "RPO attainment":72, "Dependency coverage":70, "Evidence freshness":96, "Governance readiness":80 },
    gaps:["Downstream reconciliation failed after point-in-time recovery — compensation step to be added (due 5 days).","RTO missed: 212 min vs 180 target. RPO met (58/60) — reported independently."] },
  { id:"crm", name:"CRM Platform · Tier 2", status:"Not Proven", cls:"notproven",
    rtoT:120, rtoM:null, rpoT:45, rpoM:null, age:214,
    dims:{ "Recovery execution":30, "Data recoverability":35, "Service recovery":30, "RTO attainment":0, "RPO attainment":0, "Dependency coverage":45, "Evidence freshness":5, "Governance readiness":50 },
    gaps:["Last successful drill evidence is 214 days old — confidence has decayed below the assurance cadence.","RTO/RPO have never been measured for this service. A baseline isolated restore drill is the first remediation."] }
];
$("svcBtns").innerHTML = SERVICES.map((s,i)=>
  `<button type="button" class="svc-btn" data-i="${i}" aria-pressed="${i===0}">${s.name.split("·")[0].trim()}</button>`).join("");
function barRow(label, val){
  const pct = val===null?0:val;
  return `<div class="dim-row"><span>${label}</span><div class="bar"><span style="width:${pct}%"></span></div><b>${val===null?"—":val+"%"}</b></div>`;
}
function showService(i){
  const s=SERVICES[i];
  document.querySelectorAll(".svc-btn").forEach((b,j)=>b.setAttribute("aria-pressed", String(j===i)));
  const rtoTxt = s.rtoM===null ? "Not measured (no valid drill evidence)" : `${s.rtoM} min measured vs ${s.rtoT} min target`;
  const rpoTxt = s.rpoM===null ? "Not measured" : `${s.rpoM} min vs ${s.rpoT} min target`;
  const rtoPct = s.rtoM===null?0:Math.min(100,s.rtoM/s.rtoT*100);
  $("dashCard").innerHTML = `
    <h3>${s.name} &nbsp;<span class="status-chip sc-${s.cls}">${s.status}</span></h3>
    <div class="dash-grid">
      <div>
        <p class="mrow" style="display:flex;justify-content:space-between"><span style="color:var(--muted)">RTO</span><b>${rtoTxt}</b></p>
        <div class="bar ${s.rtoM!==null&&s.rtoM>s.rtoT?"over":""}"><span style="width:${rtoPct}%"></span></div>
        <p class="mrow" style="display:flex;justify-content:space-between"><span style="color:var(--muted)">RPO</span><b>${rpoTxt}</b></p>
        <p class="mrow" style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Evidence age</span><b>${s.age} days ${s.age>90?"· ⚠ stale — confidence decayed":"· within cadence"}</b></p>
        <h3 style="font-size:1rem;margin-top:1rem">Open gaps</h3>
        <ul class="gap-list">${s.gaps.map(g=>`<li>${g}</li>`).join("")}</ul>
      </div>
      <div>
        <h3 style="font-size:1rem">Assurance dimensions</h3>
        ${Object.entries(s.dims).map(([k,v])=>barRow(k,v)).join("")}
        <p style="font-size:.85rem;color:var(--muted)">Dimensions, not one opaque score. Each links to evidence, its age and stated limitations (PRD §12).</p>
      </div>
    </div>`;
}
$("svcBtns").addEventListener("click", e=>{ const b=e.target.closest(".svc-btn"); if(b) showService(+b.dataset.i); });
showService(0);

/* ---------------- Synthetic backend ---------------- */
let backendConnected=false, backendEvidence=null;
const STATUS_CLS={"Proven Ready":"proven","Ready with Conditions":"conditions","Recovery Failed":"failed","Not Proven":"notproven"};
function setBackendStatus(t){ const el=$("backendStatus"); if(el) el.textContent=t; }
function applyBackendData(d, via){
  backendConnected=true; backendEvidence=d.evidenceItems||null;
  SERVICES.length=0;
  (d.services||[]).forEach(s=>SERVICES.push({id:s.id,name:s.name,status:s.status,
    cls:STATUS_CLS[s.status]||"notproven",rtoT:s.rtoT,rtoM:s.rtoM,rpoT:s.rpoT,rpoM:s.rpoM,
    age:s.age,dims:s.dimensions,gaps:s.gaps}));
  $("svcBtns").innerHTML = SERVICES.map((s,i)=>
    `<button type="button" class="svc-btn" data-i="${i}" aria-pressed="${i===0}">${s.name.split("·")[0].trim()}</button>`).join("");
  // Populate the simulator scenario dropdown from the backend services
  $("scenario").innerHTML = SERVICES.map(s=>
    `<option value="${s.id}">${s.name} — ${s.status}</option>`).join("");
  updateScenarioMeta();
  resetSim();
  showService(0);
  const when=d.generatedAt?new Date(d.generatedAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"}):"";
  setBackendStatus(`Synthetic backend connected (${via}${d.source?` · source: ${d.source}`:""}) · ${SERVICES.length} services · ${(d.drillRuns||[]).length} drill runs · generated ${when} · seed ${d.seed}`);
  renderEvidence();
}
async function loadBackend(){
  for(const u of ["/api/synthetic-data","backend/synthetic-data.json"]){
    try{
      const r=await fetch(u,{cache:"no-store"}); if(!r.ok) continue;
      const d=await r.json(); if(!d || !d.services) continue;
      applyBackendData(d, u.startsWith("/api")?"server.py API":"synthetic-data.json"); return;
    }catch(e){ /* try next source, then embedded fallback */ }
  }
  setBackendStatus("Synthetic backend offline — embedded fallback data shown. Serve via: python3 server.py 8000");
}
loadBackend();

/* ---------------- Autonomy tiers ---------------- */
const TIERS = [
  ["Tier 0 — Observe","Reads inventory, monitors evidence age, analyses past drills.","Connector read permissions only. No actions are taken."],
  ["Tier 1 — Recommend","Drafts scenarios, runbooks, remediation lists and drill plans.","A human reviews everything before execution or publishing."],
  ["Tier 2 — Execute bounded test","Runs approved, isolated, reversible drills inside allowlisted scope and a change window.","Pre-approved template + service-owner approval. This is the simulator’s gate."],
  ["Tier 3 — Controlled production rehearsal","Limited production-adjacent or failover rehearsals.","Formal change approval, dual control, active supervision, verified rollback."],
  ["Tier 4 — Emergency recovery support","Guided actions and evidence capture during a real incident.","Incident-commander authorisation. No unsupervised destructive actions, ever."]
];
$("tierTrack").innerHTML = TIERS.map((t,i)=>`<span data-i="${i}">TIER ${i}</span>`).join("");
function showTier(i){
  document.querySelectorAll("#tierTrack span").forEach((el,j)=>el.classList.toggle("on", j===i));
  $("tierName").textContent = TIERS[i][0];
  $("tierDetail").innerHTML=`<h3>${TIERS[i][0]}</h3><p>${TIERS[i][1]}</p><p class="guard" style="color:var(--teal);font-weight:700">Approval: ${TIERS[i][2]}</p>`;
}
$("tierRange").addEventListener("input", e=>showTier(+e.target.value));
showTier(2);

/* ---------------- Evidence ---------------- */
const EV_ITEMS = [
  ["Drill plan v14 + policy decision","Recovery Plan Agent"],
  ["Approval record (Service Owner, time-bounded)","Governance workflow"],
  ["Preflight checklist result","Risk & Governance Agent"],
  ["Action ledger with timestamps","Drill Execution Agent"],
  ["Restore integrity & consistency results","Backup & Data Integrity Agent"],
  ["Business journey acceptance checks (6/6)","Service Validation Agent"],
  ["RTO/RPO calculation (method + clock source)","RTO/RPO Measurement Agent"],
  ["Challenge report — DNS counterexample","Adversarial Challenge Agent"],
  ["Remediation record + retest schedule","Remediation Planner Agent"],
  ["Final Gate sign-off + assurance report","Assurance & Reporting Agent"]
];
function fakeHash(){ let h=""; const c="0123456789abcdef"; for(let i=0;i<16;i++) h+=c[Math.floor(Math.random()*16)]; return "sha256:"+h+"…"; }
function renderEvidence(){
  const now=new Date();
  $("evBody").innerHTML = EV_ITEMS.map(([item,src],i)=>{
    const ev = backendEvidence && backendEvidence[i];
    const d = ev ? new Date(ev.capturedAt) : new Date(now.getTime()-i*47000);
    return `<tr><td>${ev?ev.item:item}</td><td>${ev?ev.source:src}</td><td>${d.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"})}</td><td class="hash">${ev?ev.hash:fakeHash()}</td><td><span class="yes">✓ verified</span></td></tr>`;
  }).join("");
  $("evCaption").textContent = `Evidence manifest — Order Management region drill · run ${fakeHash().slice(7,13).toUpperCase()} · regenerated ${now.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`;
}
$("evRegen").addEventListener("click", async ()=>{
  try{
    const r=await fetch("/api/synthetic-data?fresh=1",{cache:"no-store"});
    if(r.ok){ applyBackendData(await r.json(), "server.py API"); return; }
  }catch(e){ /* backend offline: re-render local simulated manifest */ }
  renderEvidence();
});
renderEvidence();
