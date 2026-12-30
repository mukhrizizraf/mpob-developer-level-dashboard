"""RQ4: Dynamic Hybrid Mandate Model for B15/B20/B30 policy decisions."""
from __future__ import annotations

import numpy as np
import pandas as pd

from . import rq2_bsf_resilience as rq2
from .v3_config import (
    B15_FLOOR_RM_T, B30_THRESHOLD_RM_T, FUND_SAFETY_MULTIPLE, MATRIX_HORIZON,
    MATRIX_PATHS, MANDATE_LEVELS, RANDOM_SEED, SCENARIOS,
)


def _decision(gap: float, fund: float, safety_threshold: float, authorised: bool) -> tuple[str, str]:
    safe = fund > safety_threshold
    if gap > B30_THRESHOLD_RM_T and safe and authorised:
        return "B30", "Positive price gap, safe fund and formal B30 authority pass."
    if gap < B15_FLOOR_RM_T and not safe:
        return "B15", "Deep stress and fund pressure activate the proposed safeguard."
    return "B20", "Default position until all B30 gates pass."


def _backtest(df: pd.DataFrame, seed_rm_mn: float, bsl_rate: float) -> tuple[pd.DataFrame, float]:
    annual_cpo_mt = float(df["cpo_prod_kt"].tail(12).sum() / 1_000)
    fixed = rq2.fixed_income_rm_mn(df)      # export-point levy and production tax, the same money as the fund test
    fund = seed_rm_mn
    history = []
    drawdowns = []
    previous = None
    for row in df.itertuples():
        annual_diesel_mt = float(row.diesel_ml) * 12 * .88 / 1_000
        vg = float(row.vg)
        estimated_drawdown = max(-vg, 0) * annual_diesel_mt * MANDATE_LEVELS["B20"] / 12
        rolling = float(np.mean(drawdowns[-12:])) if drawdowns else estimated_drawdown
        threshold = FUND_SAFETY_MULTIPLE * rolling
        mandate, _ = _decision(vg, fund, threshold, authorised=True)
        monthly_volume_t = annual_diesel_mt * MANDATE_LEVELS[mandate] * 1_000_000 / 12
        savings = max(vg, 0) * monthly_volume_t / 1_000_000
        drawdown = max(-vg, 0) * monthly_volume_t / 1_000_000
        levy = (bsl_rate * annual_cpo_mt + fixed) / 12
        fund = max(0.0, fund + savings + levy - drawdown)
        history.append({"period": str(row.month), "vg": vg, "mandate": mandate, "fund": fund,
                        "fiscal_cost": drawdown, "cpo_absorbed_mt": monthly_volume_t / 1_000_000,
                        "switch": int(previous is not None and previous != mandate)})
        previous = mandate
        drawdowns.append(drawdown)
    return pd.DataFrame(history), float(np.mean(drawdowns[-12:]))


def _decision_map(df: pd.DataFrame, safety_threshold: float) -> list[dict]:
    latest = df.iloc[-1]
    cpo_slope, cpo_intercept = np.polyfit(df["cpo_rm"], df["pme_rm"], 1)
    mops_slope, mops_intercept = np.polyfit(df["brent_usd"], df["mops_rm"] / df["myr_per_usd"], 1)
    rows = []
    # A zero historical drawdown is possible in a simulated series. Use a small
    # positive, explicitly hypothetical safe balance so the authorised B30
    # branch remains visible on the policy surface rather than becoming a
    # mathematical impossibility at the zero threshold.
    map_fund = max(safety_threshold * 1.1, 1.0)
    for brent in (80, 110, 140):
        for cpo in (2000, 2500, 3000, 3500, 4000, 4500):
            pme = cpo_intercept + cpo_slope * cpo
            mops = (mops_intercept + mops_slope * brent) * float(latest.myr_per_usd)
            vg = mops - pme
            mandate, _ = _decision(vg, map_fund, safety_threshold, authorised=True)
            rows.append({"CPO (RM/t)": int(cpo), "Brent (USD/bbl)": int(brent), "PME (RM/t)": round(pme, 1),
                         "MOPS (RM/t)": round(mops, 1), "VG (RM/t)": round(vg, 1), "Mandate": mandate})
    return rows


def _matrix(df: pd.DataFrame, params: dict, seed_rm_mn: float, bsl_rate: float, safety_threshold: float, evidence_out: list | None = None) -> list[dict]:
    fixed = rq2.fixed_income_rm_mn(df)
    annual_cpo_mt = float(df["cpo_prod_kt"].tail(12).sum() / 1_000)
    rows = []
    energy_cases = (("Low", 80.0, .90), ("Baseline", 105.0, 1.00), ("High", 135.0, 1.10))
    geo_cases = (("Normal", 1.00, None), ("RU level-shift", 1.25, None),
                 ("ME spike/decay", 1.00, SCENARIOS["D · Geopolitical shock"]["jump"]))
    scenario_number = 0
    for energy, target, vol_mult in energy_cases:
        for geopolitics, shift, jump in geo_cases:
            scenario_number += 1
            scenario = {"brent_target": target * shift, "brent_vol_mult": vol_mult, "jump": jump}
            paths = rq2._price_paths(params, scenario, MATRIX_HORIZON, MATRIX_PATHS, 500 + scenario_number)
            for ceiling in ("B20", "B30"):
                fund = np.full(MATRIX_PATHS, seed_rm_mn, dtype=float)
                costs = np.zeros(MATRIX_PATHS, dtype=float)
                absorbed = np.zeros(MATRIX_PATHS, dtype=float)
                switches = np.zeros(MATRIX_PATHS, dtype=float)
                prior = np.full(MATRIX_PATHS, 20, dtype=int)
                for t in range(MATRIX_HORIZON):
                    vg = paths["vg"][:, t]
                    mandate = np.full(MATRIX_PATHS, 20, dtype=int)
                    if ceiling == "B30":
                        mandate[(vg > B30_THRESHOLD_RM_T) & (fund > safety_threshold)] = 30
                    mandate[(vg < B15_FLOOR_RM_T) & (fund <= safety_threshold)] = 15
                    volume = (float(df["diesel_ml"].tail(12).mean()) * 12 * .88 / 1_000) * mandate / 100
                    savings = np.maximum(vg, 0) * volume / 12
                    drawdown = np.maximum(-vg, 0) * volume / 12
                    fund = np.maximum(0, fund + savings + (bsl_rate * annual_cpo_mt + fixed) / 12 - drawdown)
                    costs += drawdown
                    absorbed += volume / 12
                    switches += mandate != prior
                    prior = mandate
                if evidence_out is not None:
                    ordered, endings = np.sort(costs), np.sort(fund)
                    position = .95 * (len(ordered) - 1)
                    lo, hi = int(np.floor(position)), int(np.ceil(position))
                    evidence_out.append({"energy": energy, "geopolitics": geopolitics, "ceiling": ceiling,
                        "paths": len(costs), "cost_sum": float(costs.sum()),
                        "squared_deviation_sum": float(np.square(costs - costs.mean()).sum()),
                        "p95_low": float(ordered[lo]), "p95_high": float(ordered[hi]), "p95_weight": float(position-lo),
                        "end_low": float(endings[(len(endings)-1)//2]), "end_high": float(endings[len(endings)//2]),
                        "absorbed_sum": float(absorbed.sum()), "switches_sum": float(switches.sum()),
                        "years": MATRIX_HORIZON/12, "brent_sum": float(paths["brent"].sum()), "brent_count": paths["brent"].size})
                rows.append({"Energy": energy, "Geopolitics": geopolitics, "Ceiling": ceiling,
                             "Brent mean (USD/bbl)": round(float(paths["brent"].mean()), 0),
                             "Net fiscal cost 5y (RM mn, mean)": round(float(costs.mean()), 1),
                             "Net fiscal cost 5y (RM mn, p95)": round(float(np.quantile(costs, .95)), 1),
                             "Fiscal cost sigma (RM mn)": round(float(costs.std()), 1),
                             "Switches per year": round(float(switches.mean() / 5), 2),
                             "CPO absorbed (mn t/5y)": round(float(absorbed.mean()), 3),
                             "End fund median (RM mn)": round(float(np.median(fund)), 1)})
    return rows


def run(df: pd.DataFrame, rq1: dict, rq2_result: dict, seed_rm_mn: float, bsl_rate: float, b30_authorised: bool = False) -> dict:
    backtest, avg_drawdown = _backtest(df, seed_rm_mn, bsl_rate)
    safety_threshold = FUND_SAFETY_MULTIPLE * avg_drawdown
    latest = rq1["latest"]
    mandate, reason = _decision(float(latest["vg"]), seed_rm_mn, safety_threshold, b30_authorised)
    fixed = {}
    for blend in ("B15", "B20", "B30"):
        multiplier = MANDATE_LEVELS[blend] / MANDATE_LEVELS["B20"]
        fixed[blend] = backtest["fiscal_cost"] * multiplier
    dual_cost = backtest["fiscal_cost"]
    matrix_evidence = []
    matrix = _matrix(df, rq2_result["parameters"], seed_rm_mn, bsl_rate, safety_threshold, matrix_evidence)
    b20_volume = rq2.mandate_volume_mt(df, "B20")
    b30_volume = rq2.mandate_volume_mt(df, "B30")
    avg_gap = float(df["vg"].tail(12).mean())
    b30_extra_cost = max(-avg_gap, 0) * (b30_volume - b20_volume)
    annual_diesel_ml = float(df["diesel_ml"].tail(12).mean()) * 12
    extra_biofuel_bl = annual_diesel_ml * (MANDATE_LEVELS["B30"] - MANDATE_LEVELS["B20"]) / 1_000
    summary = {
        "vol_b15": round(float(fixed["B15"].std()), 4), "vol_b20": round(float(fixed["B20"].std()), 4),
        "vol_b30": round(float(fixed["B30"].std()), 4), "vol_dual": round(float(dual_cost.std()), 4),
        "mean_b15": round(float(fixed["B15"].mean()), 4), "mean_b20": round(float(fixed["B20"].mean()), 4),
        "mean_b30": round(float(fixed["B30"].mean()), 4), "mean_dual": round(float(dual_cost.mean()), 4),
        "reduction_vs_b30": round(float(1 - dual_cost.std() / max(fixed["B30"].std(), 1e-9)), 4),
        "b30_months_share": round(float((backtest["mandate"] == "B30").mean()), 4),
        "switches_per_year": round(float(backtest["switch"].sum() / max(len(backtest) / 12, 1)), 2),
        "cum_saving_vs_b30_rm_mn": round(float((fixed["B30"] - dual_cost).sum()), 2),
    }
    b30_impact = [
        {"dimension": "Fiscal: incremental support if current gap is negative", "value": round(b30_extra_cost, 2), "unit": "RM mn/year", "interpretation": "Conditional scenario using the latest 12-month average viability gap."},
        {"dimension": "Industry: additional domestic CPO use", "value": round(b30_volume - b20_volume, 3), "unit": "mn t/year", "interpretation": "Derived from recent diesel consumption and the B20-to-B30 blend increment."},
        {"dimension": "Green energy: incremental fossil diesel displaced", "value": round(extra_biofuel_bl, 3), "unit": "bn litres/year", "interpretation": "One-for-one B30 blend displacement based on recent diesel use. CO₂ avoided is not estimated until an approved lifecycle-emission factor is supplied."},
        {"dimension": "Operations: B30 requirement relative to recent PME output", "value": round(b30_volume / max(float(df["pme_prod_kt"].tail(12).sum() / 1_000), .001), 2), "unit": "times annual output", "interpretation": "A ratio above 1 indicates that recent PME output is below the implied requirement."},
    ]
    return {"history": backtest.tail(12).to_dict("records"), "mandate": mandate, "reason": reason, "gap": round(float(latest["vg"]), 2), "fund_safe": seed_rm_mn > safety_threshold,
            "authority": bool(b30_authorised), "rolling12_avg_drawdown": round(avg_drawdown, 4), "safety_threshold": round(safety_threshold, 4),
            "summary": summary, "matrix": matrix, "matrix_evidence": matrix_evidence, "map": _decision_map(df, safety_threshold), "b30_impact": b30_impact}
