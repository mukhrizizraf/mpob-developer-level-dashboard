"""RQ3: proposal-aligned financing comparison, with WPL baseline-only."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .v3_config import (
    BSL_RATES, CPO_DEMAND_ELASTICITY, CPO_SUPPLY_ELASTICITY,
    EXPORT_LEVY_BUYER_SHARE, EXPORT_LEVY_RM_T, INDONESIA_EXPORT_LEVY_USD_RANGE,
    PRODUCTION_TAX_RM_T,
)


def _annual(df: pd.DataFrame, field: str) -> pd.Series:
    return df.assign(year=df["month"].astype(str).str[:4]).groupby("year")[field].sum() / 1_000


def _cv(values: pd.Series | np.ndarray) -> float:
    values = np.asarray(values, dtype=float)
    return float(values.std(ddof=1) / values.mean()) if len(values) > 1 and values.mean() else 0.0


def _producer_share() -> float:
    return abs(CPO_DEMAND_ELASTICITY) / (CPO_SUPPLY_ELASTICITY + abs(CPO_DEMAND_ELASTICITY))


def run(df: pd.DataFrame, bsl_rates=BSL_RATES) -> dict:
    prod_year = _annual(df, "cpo_prod_kt")
    export_year = _annual(df, "cpo_exports_kt")
    # The last 12 months, the same base as the fund model. (Audit finding 1: this used the part-year 2026, Jan to Apr.)
    annual_cpo_mt = float(df["cpo_prod_kt"].tail(12).sum() / 1_000)
    annual_export_mt = float(df["cpo_exports_kt"].tail(12).sum() / 1_000)
    bsl_rows = []
    for label, multiplier in (("Low production (−10%)", .90), ("Base production", 1.00), ("High production (+10%)", 1.10)):
        for rate in bsl_rates:
            revenue = annual_cpo_mt * multiplier * rate
            bsl_rows.append({"Production scenario": label, "CPO production (MT)": f"{annual_cpo_mt * multiplier:.2f} mn",
                             "BSL rate (RM/t)": rate, "Annual revenue (RM mn)": round(revenue, 2),
                             "Meets RM500mn target": "Yes" if revenue >= 500 else "No"})

    annual_volume_mt = float(df["diesel_ml"].tail(12).mean()) * 12 * .20 * .88 / 1_000
    historical_savings = np.maximum(df["vg"], 0) * annual_volume_mt * 1_000_000 / 12 / 1_000_000
    savings_year = pd.DataFrame({"year": df["month"].astype(str).str[:4], "saving": historical_savings}).groupby("year")["saving"].sum()
    share = _producer_share()
    export_revenue = annual_export_mt * EXPORT_LEVY_RM_T
    bsl_revenue = annual_cpo_mt * 25
    production_revenue = annual_cpo_mt * PRODUCTION_TAX_RM_T
    financing = [
        {"Instrument": "Export-point levy", "Collection point": "Export transaction", "Rate (RM/t)": EXPORT_LEVY_RM_T,
         "Annual revenue (RM mn)": round(export_revenue, 2), "Revenue CV (↓=stable)": round(_cv(export_year * EXPORT_LEVY_RM_T), 3),
         "Grower burden (RM/t)": round(EXPORT_LEVY_RM_T * share * (1 - EXPORT_LEVY_BUYER_SHARE), 2),
         "Meets RM500mn": "Yes" if export_revenue >= 500 else "No", "H3 assessment": "Compare after stakeholder validation", "Note": "Export-volume-based; buyer pass-through is an assumption."},
        {"Instrument": "BSL (proposed)", "Collection point": "CPO production ring-fenced", "Rate (RM/t)": 25,
         "Annual revenue (RM mn)": round(bsl_revenue, 2), "Revenue CV (↓=stable)": round(_cv(prod_year * 25), 3),
         "Grower burden (RM/t)": round(25 * share, 2), "Meets RM500mn": "Yes" if bsl_revenue >= 500 else "No",
         "H3 assessment": "Selectable ring-fenced scenario", "Note": "Proposed BSL; it is not an existing levy."},
        {"Instrument": "Production tax", "Collection point": "CPO production", "Rate (RM/t)": PRODUCTION_TAX_RM_T,
         "Annual revenue (RM mn)": round(production_revenue, 2), "Revenue CV (↓=stable)": round(_cv(prod_year * PRODUCTION_TAX_RM_T), 3),
         "Grower burden (RM/t)": round(PRODUCTION_TAX_RM_T, 2), "Meets RM500mn": "Yes" if production_revenue >= 500 else "No",
         "H3 assessment": "Comparator with full producer incidence", "Note": "Full producer incidence is assumed. The fund test assumes this money is paid into the fund."},
        {"Instrument": "Subsidy savings", "Collection point": "When viability gap is positive", "Rate (RM/t)": None,
         "Annual revenue (RM mn)": round(float(savings_year.mean()), 2), "Revenue CV (↓=stable)": round(_cv(savings_year), 3),
         "Grower burden (RM/t)": 0.0, "Meets RM500mn": "Yes" if float(savings_year.mean()) >= 500 else "No",
         "H3 assessment": "No new levy but variable", "Note": "Calculated from the V3 historical viability-gap series."},
        {"Instrument": "Seed capital (one-off)", "Collection point": "Government appropriation", "Rate (RM/t)": None,
         "Annual revenue (RM mn)": 0.0, "Revenue CV (↓=stable)": 0.0, "Grower burden (RM/t)": 0.0,
         "Meets RM500mn": "No", "H3 assessment": "One-off capital only", "Note": "A decision parameter, not recurring revenue."},
        {"Instrument": "WPL baseline comparator", "Collection point": "Existing windfall-profit levy", "Rate (RM/t)": None,
         "Annual revenue (RM mn)": None, "Revenue CV (↓=stable)": None, "Grower burden (RM/t)": None,
         "Meets RM500mn": "Not estimated", "H3 assessment": "Baseline only - not selectable", "Note": "Not modelled because the V3 master contains no WPL revenue series."},
    ]
    base_cpo = float(df["cpo_rm"].tail(12).mean())
    myr = float(df["myr_per_usd"].tail(12).mean())
    idn_lo, idn_hi = (value * myr for value in INDONESIA_EXPORT_LEVY_USD_RANGE)
    competitiveness = []
    for rate in bsl_rates:
        burden = rate * share
        competitiveness.append({"Instrument": f"BSL RM{int(rate)}/t", "Levy (RM/t CPO)": rate,
                               "Producer burden (RM/t)": round(burden, 2), "Margin reduction (%)": round(burden / base_cpo * 100, 2),
                               "vs Indonesia levy": f"{rate / idn_lo:.1%}-{rate / idn_hi:.1%} of reference range",
                               "Competitive concern": "Yes" if burden / base_cpo > .05 else "No"})
    competitiveness.append({"Instrument": "Indonesia export levy reference", "Levy (RM/t CPO)": f"{idn_lo:.0f}-{idn_hi:.0f}",
                           "Producer burden (RM/t)": None, "Margin reduction (%)": round(idn_lo / base_cpo * 100, 2),
                           "vs Indonesia levy": "Reference", "Competitive concern": "Reference"})
    return {"savingsByYear": savings_year.to_dict(), "annual_cpo_mt": annual_cpo_mt, "annual_export_mt": annual_export_mt, "bsl": bsl_rows,
            "financing": financing, "competitiveness": competitiveness, "savings_annual_rm_mn": float(savings_year.mean())}
