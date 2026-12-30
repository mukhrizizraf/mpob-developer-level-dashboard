"""Publish a reviewed snapshot to the Codex V3 app and standalone HTML outputs."""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from .v3_config import SNAPSHOT_JSON, APP_DATA_JSON, HTML_DASHBOARD, DIST_HTML


def _query(rows, label, files, status):
    return {"rows": rows, "source": {"label": label, "files": files,
            "filters": ["Codex V3 authorised refresh"],
            "caveats": [f"{status}; no output becomes OFFICIAL through this pipeline."],
            "metricDefinitions": []}}


def validate_snapshot_contract(snapshot: dict) -> None:
    """Fail before publication if a refreshed output cannot feed the V3 HTML."""
    q = snapshot["queries"]
    checks = {
        "rq1_coefficients": ("Variable", "Coefficient"),
        "rq1_monthly": ("period", "mopsRmT", "pmeRmT", "cpoRmT", "viabilityGapRmT"),
        "rq2_scenarios_9m": ("Scenario", "solvency_prob", "cvar95_rm_m", "median_end"),
        "rq2_scenarios_60m": ("Scenario", "solvency_prob", "cvar95_rm_m", "median_end"),
        "rq2_capture": ("Savings capture", "Scenario", "Solvency prob"),
        "rq2_seed": ("Mandate", "Scenario", "Optimal F0 (RM mn)"),
        "rq2_fund_grid": ("Case", "Months", "BSL", "Capture", "Seed", "solvency_prob", "p6_months"),
        "rq3_bsl": ("Production scenario", "BSL rate (RM/t)", "Annual revenue (RM mn)"),
        "rq3_financing": ("Instrument", "Annual revenue (RM mn)"),
        "rq3_competitiveness": ("Instrument", "Levy (RM/t CPO)", "Margin reduction (%)"),
        "rq4_matrix": ("Energy", "Geopolitics", "Ceiling", "Net fiscal cost 5y (RM mn, mean)"),
        "rq4_map": ("CPO (RM/t)", "Brent (USD/bbl)", "Mandate"),
    }
    for query_id, required in checks.items():
        rows = q[query_id]["rows"]
        if not rows or any(field not in rows[0] for field in required):
            raise ValueError(f"Dashboard contract failure in {query_id}: expected {', '.join(required)}")
    summary = q["rq4_summary"]["rows"][0]
    for field in ("vol_b20", "vol_b30", "vol_dual", "mean_b20", "mean_b30", "mean_dual", "reduction_vs_b30", "b30_months_share", "switches_per_year", "cum_saving_vs_b30_rm_mn"):
        if field not in summary:
            raise ValueError(f"Dashboard contract failure in rq4_summary: missing {field}")
    if len(q["rq4_matrix"]["rows"]) != 18 or len(q["rq4_map"]["rows"]) != 18:
        raise ValueError("Dashboard contract failure: RQ4 requires 18 matrix rows and 18 map rows.")


def update_snapshot(result: dict, status: str) -> dict:
    snapshot = json.loads(SNAPSHOT_JSON.read_text(encoding="utf-8"))
    now = datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")
    latest = result["rq1"]["latest"]
    snapshot["generatedAt"] = now
    snapshot["status"] = status.lower().replace(" / ", "-")
    snapshot["buildStatus"] = "complete"
    q = snapshot["queries"]
    # WPL scenario defaults always come from the canonical master workbook.
    from proposal_engine.wpl import load_settings
    from .v3_config import MASTER_XLSX
    q["rq3_wpl"] = _query([load_settings(MASTER_XLSX)], "WPL current law and scenario controls",
                           ["MPOB_V3_Codex_Master.xlsx / WPL SETTINGS"], status)
    q["model_registry"] = _query([{"modelVersion": "Codex-V3-P1", "modelStatus": status,
        "modelMethod": "OLS-HAC cost equation; workbook Johansen diagnostics; 10,000-path BSF Monte Carlo; financing comparison; dual-trigger rule",
        "functionalForm": "Level-level", "sampleStart": str(result["sample_start"]), "dataThrough": str(result["data_through"]),
        "dataThroughLabel": str(result["data_through"]), "sampleSize": result["rq1"]["sample_size"],
        "estimatedAt": now, "estimatedAtLabel": now[:10], "refreshMode": "Codex V3 authorised Python refresh",
        "operationalMaster": "MPOB_V3_Codex_Master.xlsx", "inputVariableCount": len(latest),
        "inputScope": f"Codex V3 {len(latest)}-variable master",
        "crossSurfaceBoundary": "Do not compare H1/H2 headlines directly with dashboards built from another master or pipeline."}], "Codex V3 model registry", ["codex_pipeline/run_codex_v3.py"], status)
    q["decision_snapshot"] = _query([{"period": str(result["data_through"]), "mopsRmT": round(float(latest["mops_rm"]), 2),
        "pmeRmT": round(float(latest["pme_rm"]), 2), "viabilityGapRmT": round(float(latest["vg"]), 2),
        "fundRmMn": result["seed_rm_mn"], "bslRateRmT": result["bsl_rate"], "savingsCaptureRate": 1.0,
        "b30Authorised": "false", "dataMode": status}], "Latest Codex V3 decision inputs", ["MPOB_V3_Codex_Master.xlsx"], status)
    q["model_assumptions"] = _query([{"seedCapitalRmMn": result["seed_rm_mn"], "savingsCaptureRate": 1.0,
        "b15VolumeMt": result["rq2"]["b20_volume_mt"] * .75, "b20VolumeMt": result["rq2"]["b20_volume_mt"],
        "b30VolumeMt": result["rq2"]["b20_volume_mt"] * 1.5, "solvencyTarget": .85,
        "mcPaths": 10000, "headlineMonths": 9, "robustnessMonths": 60, "b30GapThreshold": 0,
        "b15GapFloor": -500, "fundSafetyMultiple": 3, "rolling12AvgB20DrawdownRmMn": result["rq4"]["rolling12_avg_drawdown"],
        "annualCpoProductionMt": result["rq3"]["annual_cpo_mt"]}], "Codex V3 model assumptions", ["codex_pipeline/v3_config.py"], status)
    q["rq1_coefficients"] = _query(result["rq1"]["coefficients"], "RQ1 OLS-HAC APM-Bio coefficients", ["codex_pipeline/rq1_apm_bio.py"], status)
    q["rq1_cost_johansen"] = _query([result["rq1"]["cost_johansen"]], "Supplementary Johansen: cost-equation variables",
                                    ["MPOB_V3_Codex_Master.xlsx / MONTHLY DATA", "codex_pipeline/rq1_cost_johansen.py"], status)
    q["rq1_h1_johansen"] = _query([result["rq1"]["h1_johansen"]], "H1 price system · workbook proxies",
                                   ["MPOB_V3_Codex_Master.xlsx / MONTHLY DATA", "codex_pipeline/rq1_cost_johansen.py"], status)
    export = result["rq1"]["export_johansen"]
    q["rq1_johansen"] = _query(export["rows"], "Supplementary export price system",
                              ["MPOB_V3_Codex_Master.xlsx / MONTHLY DATA", "codex_pipeline/rq1_cost_johansen.py"], status)
    q["rq1_johansen"]["source"]["filters"] = ["G, D, B × C in natural logs, from January 2012 to the first missing input",
                                          "Constant, lagged differences 1 to 8. No interpolation."]
    q["rq1_monthly"] = _query(result["rq1"]["monthly"], "RQ1 monthly price and viability history", ["MPOB_V3_Codex_Master.xlsx"], status)
    q["rq1_proposal_tests"] = _query(result["rq1"]["proposal_tests"], "RQ1 cointegration and structural-break diagnostics", ["codex_pipeline/rq1_apm_bio.py"], status)
    q["rq1_breakeven"] = _query(result["rq1"]["break_even"], "RQ1 Brent and break-even CPO grid", ["codex_pipeline/rq1_apm_bio.py"], status)
    q["rq1_apmbio_diagnostic"] = _query(result["rq1"]["diagnostic"], "RQ1 APM-Bio cost diagnostic", ["codex_pipeline/rq1_apm_bio.py"], status)
    q["rq2_scenarios_9m"] = _query(result["rq2"]["short"], "RQ2 10,000-path BSF stress simulation", ["codex_pipeline/rq2_bsf_resilience.py"], status)
    q["rq2_scenarios_60m"] = _query(result["rq2"]["long"], "RQ2 10,000-path BSF stress simulation", ["codex_pipeline/rq2_bsf_resilience.py"], status)
    q["rq2_capture"] = _query(result["rq2"]["capture"], "RQ2 savings-capture sensitivity", ["codex_pipeline/rq2_bsf_resilience.py"], status)
    q["rq2_seed"] = _query(result["rq2"]["seed"], "RQ2 minimum seed-capital search", ["codex_pipeline/rq2_bsf_resilience.py"], status)
    q["rq2_fund_grid"] = _query(result["rq2"]["fund_grid"], "RQ2 fund test for every saved money mix", ["codex_pipeline/rq2_bsf_resilience.py"], status)
    q["rq3_bsl"] = _query(result["rq3"]["bsl"], "RQ3 BSL revenue scenarios", ["codex_pipeline/rq3_financing.py"], status)
    q["rq3_financing"] = _query(result["rq3"]["financing"], "RQ3 financing comparison", ["codex_pipeline/rq3_financing.py"], status)
    q["rq3_competitiveness"] = _query(result["rq3"]["competitiveness"], "RQ3 competitiveness comparison", ["codex_pipeline/rq3_financing.py"], status)
    q["rq4_summary"] = _query([result["rq4"]["summary"]], "RQ4 dual-trigger backtest summary", ["codex_pipeline/rq4_mandate_rule.py"], status)
    q["rq4_matrix"] = _query(result["rq4"]["matrix"], "RQ4 18-combination policy matrix", ["codex_pipeline/rq4_mandate_rule.py"], status)
    q["rq4_map"] = _query(result["rq4"]["map"], "RQ4 CPO-Brent mandate map", ["codex_pipeline/rq4_mandate_rule.py"], status)
    q["b30_impact"] = _query(result["rq4"]["b30_impact"], "RQ4 B20-to-B30 impact module", ["codex_pipeline/rq4_mandate_rule.py"], status)
    from . import dashboard_evidence
    snapshot["evidence"] = dashboard_evidence.build(result, q)
    validate_snapshot_contract(snapshot)
    return snapshot


def publish(snapshot: dict) -> None:
    validate_snapshot_contract(snapshot)
    text = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    SNAPSHOT_JSON.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    APP_DATA_JSON.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    pattern = r'(<script type="application/json" id="data-app-reviewed-snapshot">)(.*?)(</script>)'
    for html_path in (HTML_DASHBOARD, DIST_HTML):
        html = html_path.read_text(encoding="utf-8")
        refreshed, count = re.subn(pattern, lambda match: match.group(1) + text + match.group(3), html, count=1, flags=re.S)
        if count != 1:
            raise RuntimeError(f"Could not find one reviewed-snapshot block in {html_path}")
        html_path.write_text(refreshed, encoding="utf-8")
