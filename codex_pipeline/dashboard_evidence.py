"""Python records for the Developer walkthrough. Browser code selects and formats these records."""
from __future__ import annotations

import inspect
import sys
import math
from . import rq1_apm_bio, rq1_cost_johansen, rq2_bsf_resilience, rq3_financing, rq4_mandate_rule, v3_config
from proposal_engine import wpl

PROPOSAL = {
    "cost": ("Component 1 · Theoretical Foundation: Core Pricing Equation (APM-Bio)",
             "Pᵦᵢₒ,ₜ = α + β₁ CPOₜ₋₁ + β₂ MeOHₜ + β₃ OPEXₜ − γ Glyₜ + εₜ",
             "Pᵦᵢₒ is biodiesel cost. CPO is crude palm oil, MeOH is methanol, Gly is the glycerol credit and OPEX covers catalyst and energy. The fit uses column I and omits a separate OPEX coefficient."),
    "gap": ("Component 1 · Empirical Estimation and Viability Gap Analysis",
            "VGₜ = Pᴅɪᴇꜱᴇʟ,ₜ − Pᵦᵢₒ,ₜ",
             "Notation bridge: the proposal's P_DIESEL is represented by P_MOPS (MOPS diesel, workbook column H), and its P_BIO is represented by P_PME (palm methyl ester biodiesel cost, column I). Thus VG = P_MOPS − P_PME, in RM per tonne. The operation and sign convention are unchanged; the fitted PME estimate is available as a scenario."),
    "fund": ("Component 2 · BSF Mathematical Model",
             "Fₜ = Fₜ₋₁ + Sₜ − Dₜ\nSₜ = max(0, VGₜ) × Qₘₐₙdₐₜₑ\nDₜ = max(0, −VGₜ) × Qₘₐₙdₐₜₑ",
             "Q is the mandated volume in tonnes. The simulation adds levy and tax receipts, applies the savings share and floors the balance at zero."),
    "rule": ("Component 3 · Dual-Trigger Mechanism",
             "VGₜ > 0 and Fₜ > 3 × D̄₁₂  →  B30 eligible\nVGₜ < −500 or Fₜ < D̄₁₂  →  B20",
             "D̄₁₂ is the rolling average of 12 monthly drawdowns. The dashboard adds an approval check and a proposed B15 safeguard. Its backtest uses the blend selected in each month."),
    "levy": ("Component 2 · WPL Reform Simulation & Biodiesel Stability Levy (BSL) Proposal",
             "Annual BSL = rate × annual CPO production",
             "This is the arithmetic of the proposal’s example. The dashboard uses the last 12 months of production and a selectable rate."),
    "survival": ("Component 2 · Monte Carlo Simulation (10,000 iterations)",
                 "Pr(solvent) = count(min Fₜ > 0) / number of paths",
                 "The proposal defines survival over nine months. The dashboard also reports the first six months and a separate five-year run."),
    "volatility": ("Component 3 · Historical Backtesting (2010–2025) · H4",
                   "Reduction = 1 − σ(rule) / σ(fixed blend)",
                   "The proposal describes annual cost volatility. The dashboard compares monthly costs with scaled fixed-blend costs."),
    "trace": ("Component 1 · Empirical Estimation and Viability Gap Analysis",
              "J(r) = −T Σᵢ₌ᵣ₊₁ᵐ ln(1 − λᵢ)",
              "The proposal names Johansen. This is the trace statistic used in Python. T is the effective sample and λ denotes the ordered eigenvalues. The diagnostic does not drive the mandate."),
}


def source(module, function, marker, length):
    """Capture the exact lines from the Python version that generated the snapshot."""
    lines, start = inspect.getsourcelines(function)
    pos = next(i for i, line in enumerate(lines) if marker in line)
    return {"type": "code", "file": module.__name__.replace(".", "/") + ".py",
            "start": start + pos, "lines": [s.rstrip() for s in lines[pos:pos + length]]}


def sources():
    return {
        "cost": source(rq1_apm_bio, rq1_apm_bio.run, 'sample["cpo_lag1"]', 4),
        "gap": source(rq4_mandate_rule, rq4_mandate_rule.run, 'latest = rq1', 2),
        "breakEven": source(rq1_apm_bio, rq1_apm_bio.run, "mops = (mops_intercept", 3),
        "priceDistance": source(sys.modules[__name__], build, 'distance=abs(', 1),
        "trace": source(rq1_cost_johansen, rq1_cost_johansen.trace, "fit = coint_johansen", 2),
        "rank": source(rq1_cost_johansen, rq1_cost_johansen.trace, "reject = bool", 6),
        "adf": source(rq1_cost_johansen, rq1_cost_johansen.trace, "level = adfuller", 3),
        "fund": source(rq2_bsf_resilience, rq2_bsf_resilience.simulate_bsf, 'vg = paths', 10),
        "survival": source(rq2_bsf_resilience, rq2_bsf_resilience.summary, 'positive =', 8),
        "grid": source(rq2_bsf_resilience, rq2_bsf_resilience.fund_grid_rows, "running = base", 5),
        "prices": source(rq2_bsf_resilience, rq2_bsf_resilience._price_paths, "pme = params", 3),
        "seed": source(rq2_bsf_resilience, rq2_bsf_resilience._seed_search, "for seed in", 4),
        "levy": source(rq3_financing, rq3_financing.run, "annual_cpo_mt = ", 7),
        "savings": source(rq3_financing, rq3_financing.run, "annual_volume_mt =", 3),
        "incidence": source(rq3_financing, rq3_financing._producer_share, "return abs", 1),
        "cv": source(rq3_financing, rq3_financing._cv, "return float", 1),
        "wpl": source(wpl, wpl.sensitivity, "excess = ", 5),
        "rule": source(rq4_mandate_rule, rq4_mandate_rule._decision, "safe =", 6),
        "limit": source(rq4_mandate_rule, rq4_mandate_rule.run, "backtest, avg_drawdown", 2),
        "history": source(rq4_mandate_rule, rq4_mandate_rule._backtest, "rolling =", 10),
        "volatility": source(rq4_mandate_rule, rq4_mandate_rule.run, "fixed = {}", 5),
        "matrix": source(rq4_mandate_rule, rq4_mandate_rule._matrix, "rows.append", 8),
        "map": source(rq4_mandate_rule, rq4_mandate_rule._decision_map, "pme = cpo_intercept", 4),
        "impact": source(rq4_mandate_rule, rq4_mandate_rule.run, "avg_gap =", 4),
        "scenario": source(sys.modules[__name__], scenario, "terms = [", 6),
        "reconcile": source(sys.modules[__name__], scenario, 'reconciliation=values["pme"]', 2),
        "gapScenario": source(sys.modules[__name__], scenario, 'gap = values["mops"]', 2),
        "money": source(sys.modules[__name__], money, "production =", 8),
    }


def money(inputs, base):
    production = base["production"] * inputs["productionPct"] / 100
    tax = base["tax"] * inputs["productionPct"] / 100
    levy = production * inputs["bslRate"]
    savings = base["savings"] * inputs["capture"]
    annual = base["exports"] + tax + levy + savings
    return dict(production=production, tax=tax, levy=levy, savings=savings,
                annual=annual, combined=annual + inputs["governmentSeed"],
                subtotal=levy + savings)


def scenario(base, inputs, overrides):
    """Explain a slider setting using the published coefficients and funding inputs."""
    if not set(inputs) == set(base["defaults"]) or not set(overrides) <= set(inputs):
        raise ValueError("Unexpected scenario fields")
    for key, value in {**inputs, **overrides}.items():
        if key == "pmeMode":
            if value not in ("latest", "formula"):
                raise ValueError("Unknown cost mode")
        elif key in ("bslOn", "b30Auth"):
            if type(value) is not bool:
                raise ValueError("Expected a switch")
        elif type(value) not in (float, int) or not math.isfinite(value) or abs(value) > 1e8:
            raise ValueError("Invalid scenario number")
    k, a, b, g = base["coefficients"]
    terms = [k, a * inputs["cpoLag"], b * inputs["methanol"], g * inputs["glycerol"]]
    fitted = sum(terms)
    shared = dict(inputs)
    if inputs["pmeMode"] == "formula":
        shared["pme"] = fitted
    if not inputs["bslOn"]:
        shared["bslRate"] = 0
    result = dict(terms=terms, fitted=fitted, residual=base["defaults"]["pme"] - fitted)
    for name, values in (("objective", shared), ("decision", {**shared, **overrides})):
        gap = values["mops"] - values["pme"]
        fund = values["fund"]
        mandate, reason = rq4_mandate_rule._decision(gap, fund, base["limit"], values["b30Auth"])
        result[name] = dict(values=values, gap=gap, reconciliation=values["pme"] - fitted, mandate=mandate, reason=reason,
                            pricePass=gap > v3_config.B30_THRESHOLD_RM_T, fundSafe=fund > base["limit"],
                            checks=sum([gap > v3_config.B30_THRESHOLD_RM_T, fund > base["limit"], values["b30Auth"]]),
                            money=money(values, base))
    settings = base["wpl"]
    for zone in ("PEN", "EAST"):
        result[zone] = wpl.sensitivity(inputs["wplCpo"], settings[f"WPL_THRESHOLD_{zone}_RM_T"],
                                       inputs["wplRate"] / 100, baseline_rate=settings["WPL_BASELINE_RATE"])
    return result


def build(result, q):
    rq1, rq2, rq3, rq4 = (result[key] for key in ("rq1", "rq2", "rq3", "rq4"))
    latest = rq1["latest"]
    decision = q["decision_snapshot"]["rows"][0]
    assumptions = q["model_assumptions"]["rows"][0]
    settings = q["rq3_wpl"]["rows"][0]
    defaults = dict(mops=decision["mopsRmT"], pme=decision["pmeRmT"], pmeMode="latest",
                    cpoLag=rq1["monthly"][-2]["cpoRmT"], methanol=latest["meoh_rm"], glycerol=latest["gly_rm"],
                    fund=decision["fundRmMn"], b30Auth=False, bslOn=True, bslRate=decision["bslRateRmT"],
                    capture=decision["savingsCaptureRate"], productionPct=100, governmentSeed=assumptions["seedCapitalRmMn"],
                    wplRate=settings["WPL_SCENARIO_RATE"] * 100, wplCpo=settings["WPL_SCENARIO_CPO_RM_T"])
    revenue = [r["Annual revenue (RM mn)"] for r in rq3["financing"]]
    base = dict(defaults=defaults, coefficients=[r["Coefficient"] for r in rq1["coefficients"]],
                production=rq3["annual_cpo_mt"], exports=revenue[0], tax=revenue[2], savings=revenue[3],
                limit=assumptions["rolling12AvgB20DrawdownRmMn"] * assumptions["fundSafetyMultiple"], wpl=settings)
    gaps = [row["viabilityGapRmT"] for row in rq1["monthly"]]
    short, long = rq2["short"], rq2["long"]
    summary = rq4["summary"]
    seeds = {r["Mandate"]: r["Optimal F0 (RM mn)"] for r in rq2["seed"] if r["Scenario"].startswith("A")}
    counts = dict(positive=sum(g > 0 for g in gaps), deep=sum(g < v3_config.B15_FLOOR_RM_T for g in gaps),
                  lowest=min(gaps), highest=max(gaps), months=len(gaps),
                  shortPass=sum(r["p6_months"] >= .9 for r in short), shortMin=min(r["p6_months"] for r in short),
                  longMax=max(r["solvency_prob"] for r in long), longPass=sum(r["solvency_prob"] >= v3_config.SOLVENCY_TARGET for r in long),
                  seedDifference=seeds["B30"] - seeds["B20"], seedMax=5000,
                  reduction20=1 - summary["vol_dual"] / summary["vol_b20"] if summary["vol_b20"] else 0)
    prices = [dict(difference=r["Break-even CPO (RM/t)"] - r["MOPS diesel (RM/t)"],
                   distance=abs(r["Break-even CPO (RM/t)"] - rq1["monthly"][-1]["cpoRmT"])) for r in rq1["break_even"]]
    runs = {}
    for key in ("rq2_scenarios_9m", "rq2_scenarios_60m", "rq2_fund_grid", "rq2_capture"):
        runs[key] = [dict(whole=round(r.get("solvency_prob", r.get("Solvency prob")) * v3_config.MC_PATHS),
                          six=round(r.get("p6_months", r.get("P(survive ≥6m)")) * v3_config.MC_PATHS))
                     for r in q[key]["rows"]]
    return dict(proposal=PROPOSAL, sources=sources(), base=base, saved=scenario(base, defaults, {}),
                counts=counts, prices=prices, runs=runs, export=rq1["export_johansen"],
                history=rq4["history"], calibration=rq2["parameters"], distributions=rq2["distribution_evidence"], matrixEvidence=rq4["matrix_evidence"], breakEven=rq1["break_even_evidence"], annualExports=rq3["annual_export_mt"],
                annualSavings=rq3["savingsByYear"], scenarios=v3_config.SCENARIOS)
