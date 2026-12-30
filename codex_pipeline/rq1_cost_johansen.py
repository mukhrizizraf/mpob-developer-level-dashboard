"""Supplementary Johansen diagnostic for the *cost-regression* variable set.

This is not the proposal H1 test and does not prove the OLS coefficients or
pairwise relationships. The test uses a fixed, disclosed specification.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from statsmodels.tsa.stattools import adfuller
from statsmodels.tsa.vector_ar.vecm import coint_johansen

VARIABLES = ("pme_rm", "cpo_lag1", "meoh_rm", "gly_rm")


def run(df: pd.DataFrame) -> dict:
    data = df[["month", "pme_rm", "cpo_rm", "meoh_rm", "gly_rm"]].copy()
    data["cpo_lag1"] = data["cpo_rm"].shift(1)
    return trace(data.iloc[1:], VARIABLES, "PME cost, CPO(t−1), methanol, glycerol")


def trace(sample, columns, label, lag=1, logs=False):
    """Trace rank on a complete monthly system. Rank is withheld on failed checks."""
    result = {"status": "Not available", "reason": "", "rows": [], "adf": [],
              "variables": label, "detOrder": 0, "lagDifferences": lag,
              "form": "natural logs" if logs else "levels", "sampleStart": None,
              "sampleEnd": None, "observations": 0, "selectedRank": None}
    try:
        months = pd.PeriodIndex(sample["month"], freq="M")
        if len(months) < 41 or not np.all(np.diff(months.asi8) == 1):
            raise ValueError("At least 41 consecutive monthly observations are required. Check gaps in the workbook.")
        values = sample[list(columns)].astype(float)
        if logs:
            if (values <= 0).any().any():
                raise ValueError("Log prices require strictly positive observations.")
            values = np.log(values)
        if not np.isfinite(values.to_numpy()).all():
            raise ValueError("The price inputs must be finite and complete.")
        result.update(sampleStart=str(sample["month"].iloc[0]), sampleEnd=str(sample["month"].iloc[-1]), observations=len(sample))
        for name in columns:
            level = adfuller(values[name], maxlag=12, regression="c", autolag="BIC")
            difference = adfuller(values[name].diff().dropna(), maxlag=12, regression="c", autolag="BIC")
            result["adf"].append({"variable": name, "levelP": float(level[1]), "differenceP": float(difference[1])})
        fit = coint_johansen(values, det_order=0, k_ar_diff=lag)
        roots = fit.eig
        if not np.isfinite(roots).all() or np.any(roots < 0) or np.any(roots >= 1):
            raise ValueError("The eigenvalues are outside the admissible range.")
        result.update(eigenvalues=roots.tolist(), effectiveN=len(values) - lag - 1)
        rank = 0
        sequential = True
        for i, (stat, critical) in enumerate(zip(fit.lr1, fit.cvt[:, 1])):
            if not np.isfinite(stat) or not np.isfinite(critical):
                raise ValueError("Johansen produced a non-finite statistic or critical value.")
            reject = bool(stat > critical)
            if sequential and reject:
                rank += 1
            else:
                sequential = False
            result["rows"].append({"nullRank": f"r ≤ {i}", "statistic": float(stat),
                                   "critical5Pct": float(critical), "rejectAt5Pct": reject})
        result["selectedRank"] = rank
        passes = all(row["levelP"] >= .05 and row["differenceP"] < .05 for row in result["adf"])
        result["status"] = "Exploratory — review required" if passes else "Integration screen failed — do not interpret as cointegration"
        result["reason"] = ("ADF constant/BIC screen is consistent with I(1); check specification, residuals, breaks and independent data."
                            if passes else "At least one series fails the ADF level/first-difference screen; raw trace results are diagnostic only.")
        if not passes or rank == len(columns):
            result.update(selectedRank=None, status="Rank withheld",
                          reason="The integration checks or full rank prevent a long-run interpretation.")
        if np.max(fit.eig) >= 1 - 1e-8:
            result.update(status="Rank withheld · numerical instability", selectedRank=None, rows=[],
                          reason="An eigenvalue is almost one. Trace statistics and rank are withheld because they are numerically unstable. Check the construction of the price series.")
    except (ValueError, KeyError, np.linalg.LinAlgError, FloatingPointError, ZeroDivisionError) as exc:
        result.update(status="Not available", reason=str(exc), rows=[], selectedRank=None)
    return result


def proposal_test(df):
    """Written H1. The master supplies PME cost and MOPS proxies for the demo."""
    return trace(df, ("pme_rm", "mops_rm", "brent_usd"), "PME cost, MOPS Diesel, Brent (USD)")


def export_tests(df):
    """Preserve the original proxy study window. Extend only through consecutive data."""
    sample = df.loc[df["month"].astype(str) >= "2012-01"].copy()
    sample["brent_rm"] = sample["brent_usd"] * sample["myr_per_usd"]
    columns = ("pme_fob_rm", "cpo_rm", "brent_rm")
    complete = sample[list(columns)].notna().all(axis=1)
    if not complete.all():
        sample = sample.iloc[:int(np.flatnonzero(~complete.to_numpy())[0])]
    tests = [trace(sample, columns, "PME export unit value, CPO, Brent (MYR)", lag, logs=True)
             for lag in range(1, 9)]
    rows = []
    for test in tests:
        for i, row in enumerate(test["rows"]):
            rows.append({**row, "kArDiff": test["lagDifferences"],
                         "nullRank": "r = 0" if i == 0 else f"r <= {i}",
                         "selectedRank": test["selectedRank"]})
    return {"tests": tests, "rows": rows, "through": str(df["month"].iloc[-1]),
            "rejectCount": sum(row["rejectAt5Pct"] for row in rows if row["nullRank"] == "r = 0"),
            "rankCounts": {str(k): sum(test["selectedRank"] == k for test in tests) for k in range(3)}}
