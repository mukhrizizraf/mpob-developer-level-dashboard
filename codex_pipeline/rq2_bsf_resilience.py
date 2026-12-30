"""RQ2: proposal-aligned BSF feasibility and stress testing.

The fund identity is F_t = F_(t-1) + savings_t + BSL_t - drawdown_t.
Price paths are calibrated from the Codex V3 master only. This module is
independent and does not import legacy 05_Analysis code.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from .v3_config import (
    CAPTURE_STRESS_RATES, DEFAULT_BSL_RM_T, EXPORT_LEVY_RM_T, FUND_BSL_OPTIONS, FUND_SEED_OPTIONS,
    MANDATE_LEVELS, PRODUCTION_TAX_RM_T, RANDOM_SEED, SCENARIOS, SOLVENCY_TARGET,
)


def calibrate(df: pd.DataFrame) -> dict:
    """Estimate transparent reduced-form price relationships from V3 history."""
    cpo = df["cpo_rm"].to_numpy(float)
    brent = df["brent_usd"].to_numpy(float)
    myr = df["myr_per_usd"].to_numpy(float)
    pme = df["pme_rm"].to_numpy(float)
    mops = df["mops_rm"].to_numpy(float)
    cpo_ret = np.diff(np.log(cpo))
    brent_ret = np.diff(np.log(brent))
    mops_slope, mops_intercept = np.polyfit(brent, mops / np.maximum(myr, 1e-6), 1)
    pme_slope, pme_intercept = np.polyfit(cpo, pme, 1)
    # _price_paths uses years (dt=1/12). Convert monthly log-return
    # estimates to annual GBM parameters before applying that time step.
    cpo_monthly_sigma = float(max(cpo_ret.std(ddof=1), 0.01))
    brent_monthly_sigma = float(max(brent_ret.std(ddof=1), 0.01))
    return {
        "cpo_mu": float(12 * (cpo_ret.mean() + 0.5 * cpo_monthly_sigma ** 2)),
        "cpo_sigma": float(np.sqrt(12) * cpo_monthly_sigma),
        "brent_mu": float(12 * (brent_ret.mean() + 0.5 * brent_monthly_sigma ** 2)),
        "brent_sigma": float(np.sqrt(12) * brent_monthly_sigma),
        "cpo_last": float(cpo[-1]), "brent_last": float(brent[-1]),
        "myr_last": float(myr[-1]), "myr_sigma": float(max(np.diff(myr).std(ddof=1), 0.01)),
        "mops_slope_usd": float(mops_slope), "mops_intercept_usd": float(mops_intercept),
        "pme_slope_cpo": float(pme_slope), "pme_intercept": float(pme_intercept),
    }


def mandate_volume_mt(df: pd.DataFrame, mandate: str) -> float:
    """Annual blend tonnage derived from recent domestic diesel use in the V3 master."""
    diesel_ml = float(df["diesel_ml"].tail(12).mean())
    return max(0.01, diesel_ml * 12 * MANDATE_LEVELS[mandate] * 0.88 / 1_000)


def fixed_income_rm_mn(df: pd.DataFrame) -> float:
    """Yearly money from the sources the fund test always counts: the export-point levy and the production tax.

    Both use the last 12 months of the master. The RM/t rates are placeholders, and counting the money assumes the
    government pays it into the fund.
    """
    export_mt = float(df["cpo_exports_kt"].tail(12).sum() / 1_000)
    production_mt = float(df["cpo_prod_kt"].tail(12).sum() / 1_000)
    return export_mt * EXPORT_LEVY_RM_T + production_mt * PRODUCTION_TAX_RM_T


def _price_paths(params: dict, scenario: dict, months: int, paths: int, seed_offset: int) -> dict:
    rng = np.random.default_rng(RANDOM_SEED + seed_offset)
    dt = 1 / 12
    cpo = np.full((paths, months + 1), params["cpo_last"], dtype=float)
    brent = np.full((paths, months + 1), params["brent_last"], dtype=float)
    myr = np.full((paths, months), params["myr_last"], dtype=float)
    jump = scenario.get("jump")
    if jump:
        cpo[:, 0] *= 1 + jump["cpo_sympathy"]
        if "to_level" in jump:
            brent[:, 0] = jump["to_level"]
        else:
            brent[:, 0] *= 1 + jump["size"]
    target_log = np.log(scenario["brent_target"])
    for t in range(months):
        z_cpo = rng.standard_normal(paths)
        z_brent = rng.standard_normal(paths)
        cpo[:, t + 1] = cpo[:, t] * np.exp((params["cpo_mu"] - 0.5 * params["cpo_sigma"] ** 2) * dt + params["cpo_sigma"] * np.sqrt(dt) * z_cpo)
        if jump:
            kappa = 1 / jump["reversion_months"]
            log_next = np.log(brent[:, t]) + kappa * (target_log - np.log(brent[:, t])) + params["brent_sigma"] * scenario["brent_vol_mult"] * np.sqrt(dt) * z_brent
            brent[:, t + 1] = np.exp(log_next)
        else:
            drift = (target_log - np.log(params["brent_last"])) / max(months * dt, 1e-6)
            vol = params["brent_sigma"] * scenario["brent_vol_mult"]
            brent[:, t + 1] = brent[:, t] * np.exp((drift - 0.5 * vol ** 2) * dt + vol * np.sqrt(dt) * z_brent)
        myr[:, t] = np.clip(params["myr_last"] + rng.standard_normal(paths) * params["myr_sigma"], 3.0, 5.5)
    pme = params["pme_intercept"] + params["pme_slope_cpo"] * cpo[:, 1:]
    mops = (params["mops_intercept_usd"] + params["mops_slope_usd"] * brent[:, 1:]) * myr
    return {"vg": mops - pme, "cpo": cpo[:, 1:], "brent": brent[:, 1:]}


def simulate_bsf(paths: dict, annual_volume_mt: float, seed_rm_mn: float, bsl_rate: float, annual_cpo_mt: float, capture: float = 1.0,
                 fixed_income_year_rm_mn: float = 0.0) -> dict:
    vg = paths["vg"]
    monthly_blend_t = annual_volume_mt * 1_000_000 / 12
    monthly_income_rm_mn = (bsl_rate * annual_cpo_mt + fixed_income_year_rm_mn) / 12
    savings = np.maximum(vg, 0) * monthly_blend_t / 1_000_000 * capture
    drawdown = np.maximum(-vg, 0) * monthly_blend_t / 1_000_000
    fund = np.empty((vg.shape[0], vg.shape[1] + 1), dtype=float)
    fund[:, 0] = seed_rm_mn
    for t in range(vg.shape[1]):
        fund[:, t + 1] = np.maximum(0, fund[:, t] + savings[:, t] + monthly_income_rm_mn - drawdown[:, t])
    return {"fund": fund[:, 1:], "drawdown": drawdown, "savings": savings}


def summary(sim: dict) -> dict:
    fund = sim["fund"]
    positive = (fund > 0).all(axis=1)
    drawdown = sim["drawdown"].sum(axis=1)
    var95 = float(np.quantile(drawdown, 0.95))
    tail = drawdown[drawdown >= var95]
    return {
        "solvency_prob": float(positive.mean()),
        "p6_months": float((fund[:, : min(6, fund.shape[1])] > 0).all(axis=1).mean()),
        "var95_rm_m": var95, "cvar95_rm_m": float(tail.mean()) if len(tail) else var95,
        "mean_min_fund": float(np.min(fund, axis=1).mean()), "median_end": float(np.median(fund[:, -1])),
    }


def _result_row(name: str, sim: dict) -> dict:
    return {"Scenario": name, **{key: round(value, 4) for key, value in summary(sim).items()}}


def distribution_evidence(sim: dict) -> dict:
    """Compact actual operands for explaining the saved simulation statistics."""
    fund = sim["fund"]
    ordered = np.sort(sim["drawdown"].sum(axis=1))
    position = .95 * (len(ordered) - 1)
    lo, hi = int(np.floor(position)), int(np.ceil(position))
    var = float(np.quantile(ordered, .95))
    tail = ordered[ordered >= var]
    endings = np.sort(fund[:, -1])
    return {"paths": len(ordered), "lower": float(ordered[lo]), "upper": float(ordered[hi]),
            "weight": float(position - lo), "tail_sum": float(tail.sum()), "tail_count": len(tail),
            "median_low": float(endings[(len(endings)-1)//2]), "median_high": float(endings[len(endings)//2]),
            "minimum_sum": float(np.min(fund, axis=1).sum())}


def _seed_search(paths: dict, annual_volume_mt: float, bsl_rate: float, annual_cpo_mt: float, fixed_income_year_rm_mn: float = 0.0) -> float:
    for seed in np.arange(0.0, 5000.1, 25.0):
        if summary(simulate_bsf(paths, annual_volume_mt, seed, bsl_rate, annual_cpo_mt, 1.0, fixed_income_year_rm_mn))["solvency_prob"] >= SOLVENCY_TARGET:
            return float(seed)
    return 5000.0


def fund_grid_rows(case: str, paths: dict, months: int, annual_volume_mt: float, annual_cpo_mt: float, fixed_income_year_rm_mn: float) -> list[dict]:
    """Survival for every saved mix of BSL rate, savings share and starting money, for one case and period.

    A path that never hits zero is just F0 + its running total, so it survives exactly when F0 is above the deepest
    point of that running total. simulate_bsf gives the same answer; tests/test_fund_grid.py checks that.
    """
    tonnes = annual_volume_mt * 1_000_000 / 12 / 1_000_000
    gain = np.maximum(paths["vg"], 0) * tonnes
    loss = np.maximum(-paths["vg"], 0) * tonnes
    elapsed = np.arange(1, paths["vg"].shape[1] + 1)
    first6 = min(6, paths["vg"].shape[1])
    rows = []
    for capture in CAPTURE_STRESS_RATES:
        base = np.cumsum(gain * capture - loss, axis=1)
        for bsl in FUND_BSL_OPTIONS:
            running = base + elapsed * (bsl * annual_cpo_mt + fixed_income_year_rm_mn) / 12
            need_all, need_6 = -running.min(axis=1), -running[:, :first6].min(axis=1)
            for seed in FUND_SEED_OPTIONS:
                rows.append({"Case": case, "Months": months, "BSL": bsl, "Capture": capture, "Seed": seed,
                             "solvency_prob": round(float((seed > need_all).mean()), 4), "p6_months": round(float((seed > need_6).mean()), 4)})
    return rows


def run(df: pd.DataFrame, seed_rm_mn: float, paths: int, short_horizon: int, long_horizon: int, bsl_rate: float = DEFAULT_BSL_RM_T) -> dict:
    params = calibrate(df)
    annual_cpo_mt = float(df["cpo_prod_kt"].tail(12).sum() / 1_000)
    b20_mt = mandate_volume_mt(df, "B20")
    fixed = fixed_income_rm_mn(df)
    output = {"short": [], "long": [], "capture": [], "seed": [], "fund_grid": [], "parameters": params, "annual_cpo_mt": annual_cpo_mt,
              "b20_volume_mt": b20_mt, "fixed_income_year_rm_mn": fixed}
    output["distribution_evidence"] = {"short": {}, "long": {}}
    long_paths = {}
    for idx, (name, scenario) in enumerate(SCENARIOS.items()):
        short_prices = _price_paths(params, scenario, short_horizon, paths, 100 + idx)
        long_prices = _price_paths(params, scenario, long_horizon, paths, 200 + idx)
        short_sim = simulate_bsf(short_prices, b20_mt, seed_rm_mn, bsl_rate, annual_cpo_mt, 1.0, fixed)
        long_sim = simulate_bsf(long_prices, b20_mt, seed_rm_mn, bsl_rate, annual_cpo_mt, 1.0, fixed)
        output["short"].append(_result_row(name, short_sim))
        output["long"].append(_result_row(name, long_sim))
        output["distribution_evidence"]["short"][name] = distribution_evidence(short_sim)
        output["distribution_evidence"]["long"][name] = distribution_evidence(long_sim)
        output["fund_grid"] += fund_grid_rows(name[0], short_prices, short_horizon, b20_mt, annual_cpo_mt, fixed)
        output["fund_grid"] += fund_grid_rows(name[0], long_prices, long_horizon, b20_mt, annual_cpo_mt, fixed)
        long_paths[name] = long_prices
        for capture in CAPTURE_STRESS_RATES:
            st = summary(simulate_bsf(long_prices, b20_mt, seed_rm_mn, bsl_rate, annual_cpo_mt, capture, fixed))
            output["capture"].append({"Savings capture": capture, "Scenario": name, "Horizon (months)": long_horizon, "Solvency prob": round(st["solvency_prob"], 4), "P(survive ≥6m)": round(st["p6_months"], 4), "Meets target": "Yes" if st["solvency_prob"] >= SOLVENCY_TARGET else "No"})
    for name in ("A · Low oil", "D · Geopolitical shock"):
        for mandate in MANDATE_LEVELS:
            seed = _seed_search(long_paths[name], mandate_volume_mt(df, mandate), bsl_rate, annual_cpo_mt, fixed)
            output["seed"].append({"Mandate": mandate, "Scenario": name, "BSL rate (RM/t)": bsl_rate, "Horizon (months)": long_horizon, "Optimal F0 (RM mn)": seed})
    return output
