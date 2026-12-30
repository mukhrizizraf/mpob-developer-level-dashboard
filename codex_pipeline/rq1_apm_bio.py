"""RQ1: APM-Bio OLS-HAC, proposal diagnostics and break-even grid."""
from __future__ import annotations

import numpy as np
import pandas as pd
import statsmodels.api as sm
from itertools import product
from statsmodels.tsa.stattools import adfuller, zivot_andrews
from statsmodels.tsa.ardl import ARDL, UECM
from statsmodels.stats.diagnostic import acorr_ljungbox
from . import rq1_cost_johansen


def bounds_decision(stat: float, lower: float, upper: float) -> str:
    """Keep the PSS indeterminate region, including boundary equality."""
    if stat > upper:
        return "Reject no level relationship"
    if stat < lower:
        return "Do not reject no level relationship"
    return "Inconclusive"


def _pesaran_bounds_spec(
    df: pd.DataFrame,
    *,
    label: str,
    dependent: str,
    regressors: list[str],
    units_note: str,
    h1_specification: bool,
) -> list[dict]:
    """Run one pre-specified PSS Case III test, with no variable search.

    BIC selects contiguous ARDL orders 1..4 on a common hold-back of four
    months. Every candidate retains both regressors and their level terms.
    The test uses conventional homoskedastic PSS asymptotic bounds.
    """
    columns = [dependent, *regressors]
    data = df[columns].astype(float).reset_index(drop=True)
    if not np.isfinite(data.to_numpy()).all():
        raise ValueError("Bounds test requires complete finite monthly prices; gaps cannot be compressed.")
    months = pd.PeriodIndex(df["month"], freq="M")
    if len(months) < 40 or not np.all(np.diff(months.asi8) == 1):
        raise ValueError("Bounds test requires at least 40 consecutive monthly observations.")
    rows = []
    admissible = True
    for column in columns:
        level = adfuller(data[column], maxlag=12, regression="c", autolag="BIC")
        diff = adfuller(data[column].diff().dropna(), maxlag=12, regression="c", autolag="BIC")
        passed = diff[1] < .05
        admissible &= passed
        rows.append({"test": f"ADF integration screen: {column}", "specification": label,
                     "statistic": round(float(diff[0]), 4), "threshold": round(float(diff[4]["5%"]), 4),
                     "result": "First difference stationary at 5%" if passed else "I(2) not ruled out: review required",
                     "interpretation": f"Level p={level[1]:.4g}; first-difference p={diff[1]:.4g}. Constant, BIC lags up to 12. Screening evidence only; no proof of integration order."})
    y, x = data[dependent], data[regressors]
    candidates = [(ARDL(y, p, x, dict(zip(regressors, (q1, q2))), trend="c", hold_back=4).fit(), (p, q1, q2))
                  for p, q1, q2 in product(range(1, 5), repeat=3)]
    selected, order = min(candidates, key=lambda item: item[0].bic)
    # Refit on the selected order's available sample, matching bounds_test,
    # which reconstructs the UECM with its natural hold-back internally.
    selected = ARDL(y, order[0], x, dict(zip(regressors, order[1:])), trend="c").fit()
    fitted = UECM.from_ardl(selected.model).fit()
    bounds = fitted.bounds_test(case=3, cov_type="nonrobust", asymptotic=True)
    lower, upper = map(float, bounds.crit_vals.loc[95.0, ["lower", "upper"]])
    decision = bounds_decision(float(bounds.stat), lower, upper)
    if not admissible:
        decision = "Withheld: integration screen failed"
    # The equivalent ARDL has the same innovations. Use its residuals because
    # statsmodels 0.14 UECMResults.resid subtracts differenced predictions from
    # level endog, which is not the innovation required for this diagnostic.
    diagnostic = acorr_ljungbox(selected.resid, lags=[12], return_df=True)
    lb_p = float(diagnostic["lb_pvalue"].iloc[0])
    h1_note = ("This is the written H1 specification. " if h1_specification else
               "Supplementary APM-Bio operational price-system screen; it is not the written H1 test. ")
    note = (f"{dependent} dependent; {', '.join(regressors)} regressors. {units_note} ARDL{order}, BIC over 64 candidates, "
            f"selection hold-back=4; final refit hold-back={max(order)}; n={int(fitted.nobs)}. Case III: unrestricted constant, no trend. "
            f"Asymptotic bounds; lower/upper p={bounds.p_values['lower']:.4g}/{bounds.p_values['upper']:.4g}. "
            f"Residual Ljung-Box(12), unadjusted p={lb_p:.4g}. "
            "Conditional level-relationship screen; proxy PME/MOPS and residual assumptions limit inference. "
            f"{h1_note}No soybean added. Does not establish causality or the proposal's named structural breaks.")
    if lb_p < .05:
        note += " Residual autocorrelation flagged: review lag specification before relying on nominal bounds inference."
    return [{"test": "Pesaran-Shin-Smith bounds F (Case III)", "specification": label, "statistic": round(float(bounds.stat), 4),
             "threshold": f"I(0) {lower:.4f} / I(1) {upper:.4f}", "result": decision,
             "interpretation": note, "lowerBound5Pct": lower, "upperBound5Pct": upper,
             "ardlOrder": list(order), "observations": int(fitted.nobs), "integrationScreenPassed": bool(admissible),
             "residualLjungBoxP12": lb_p, "dependent": dependent, "regressors": regressors,
             "isH1Specification": h1_specification}] + rows


def pesaran_bounds(df: pd.DataFrame) -> list[dict]:
    """PSS bounds for the written H1 and a clearly separated supplementary screen.

    H1 is tested as a documented proxy: simulated PME cost on a simulated
    diesel benchmark (MOPS proxy) and observed Brent crude.
    The older PME/CPO/MOPS price system is retained only as supplementary
    operational context, rather than being represented as the H1 test.
    """
    h1 = _pesaran_bounds_spec(
        df, label="H1 proxy: simulated PME cost ~ simulated diesel benchmark (MOPS proxy) + Brent crude",
        dependent="pme_rm", regressors=["mops_rm", "brent_usd"],
        units_note="PME and MOPS are RM/t; Brent is USD/bbl as supplied in the master.",
        h1_specification=True,
    )
    operational = _pesaran_bounds_spec(
        df, label="Supplementary: PME cost ~ CPO + MOPS diesel",
        dependent="pme_rm", regressors=["cpo_rm", "mops_rm"],
        units_note="All prices are RM/t in levels.", h1_specification=False,
    )
    return h1 + operational


def run(df: pd.DataFrame) -> dict:
    sample = df[["month", "pme_rm", "cpo_rm", "meoh_rm", "gly_rm"]].copy()
    sample["cpo_lag1"] = sample["cpo_rm"].shift(1)
    sample = sample.dropna()
    x = sm.add_constant(sample[["cpo_lag1", "meoh_rm", "gly_rm"]])
    fit = sm.OLS(sample["pme_rm"], x).fit(cov_type="HAC", cov_kwds={"maxlags": 12})
    ci = fit.conf_int()
    coefficients = []
    for variable in ["const", "cpo_lag1", "meoh_rm", "gly_rm"]:
        p_value = float(fit.pvalues[variable])
        coefficients.append({
            "Variable": variable, "Coefficient": round(float(fit.params[variable]), 4),
            "p-value": round(p_value, 4), "Sig": "***" if p_value < .01 else "**" if p_value < .05 else "*" if p_value < .10 else "",
            "CI 95% lo": round(float(ci.loc[variable, 0]), 4), "CI 95% hi": round(float(ci.loc[variable, 1]), 4),
        })
    monthly = [{"period": str(row.month), "mopsRmT": round(float(row.mops_rm), 2),
                "pmeRmT": round(float(row.pme_rm), 2), "cpoRmT": round(float(row.cpo_rm), 2),
                "viabilityGapRmT": round(float(row.vg), 2), "zeroGapRmT": 0, "deepStressFloorRmT": -500}
               for row in df.itertuples()]
    latest = df.iloc[-1]
    # The fitted equation uses CPO(t-1), so the diagnostic must use the same
    # final modelling row rather than the current-month CPO shown in the
    # decision series.  Keeping these separate makes the build-up reconcilable.
    latest_model = sample.iloc[-1]
    tests = []
    try:
        tests.extend(pesaran_bounds(df))
    except Exception as exc:
        tests.append({"test": "Pesaran-Shin-Smith bounds F (Case III)", "statistic": "Not available", "threshold": "Not available",
                      "result": "Review required", "interpretation": f"Diagnostic did not run: {type(exc).__name__}: {exc}"})
    for label, series in (("PME cost", df["pme_rm"]), ("MOPS Diesel", df["mops_rm"])):
        try:
            za_stat, _, crit, _, bp = zivot_andrews(series.to_numpy(float), maxlag=12, regression="ct")
            tests.append({"test": f"Zivot-Andrews {label}", "statistic": round(float(za_stat), 3),
                          "threshold": round(float(crit["5%"]), 3), "result": f"Break candidate {str(df['month'].iloc[int(bp)])}",
                          "interpretation": "Single endogenous-break screen; review alongside the specified 2021-2026 episodes."})
        except Exception as exc:
            tests.append({"test": f"Zivot-Andrews {label}", "statistic": "Not available", "threshold": "Not available",
                          "result": "Review required", "interpretation": f"Diagnostic did not run: {type(exc).__name__}."})
    mops_slope, mops_intercept = np.polyfit(df["brent_usd"], df["mops_rm"] / df["myr_per_usd"], 1)
    break_even = []
    break_even_details = []
    for brent in (60, 70, 80, 90, 100, 110, 120, 130, 140):
        mops = (mops_intercept + mops_slope * brent) * float(latest.myr_per_usd)
        cpo = (mops - float(fit.params["const"]) - float(fit.params["meoh_rm"]) * float(latest.meoh_rm) - float(fit.params["gly_rm"]) * float(latest.gly_rm)) / float(fit.params["cpo_lag1"])
        break_even.append({"Brent (USD/bbl)": brent, "MOPS diesel (RM/t)": round(mops, 1), "Break-even CPO (RM/t)": round(cpo, 1)})
        break_even_details.append({"brent": brent, "mops": float(mops), "cpo": float(cpo)})
    intercept = float(fit.params["const"])
    cpo_term = float(fit.params["cpo_lag1"]) * float(latest_model.cpo_lag1)
    meoh_term = float(fit.params["meoh_rm"]) * float(latest_model.meoh_rm)
    gly_term = float(fit.params["gly_rm"]) * float(latest_model.gly_rm)
    fitted_pme = float(np.asarray(fit.predict(x.iloc[[-1]]))[0])
    master_pme = float(latest.mops_rm) - float(latest.vg)
    diagnostic = [
        {"component": "OLS-HAC intercept", "rmTonne": round(intercept, 2), "type": "Fitted equation term"},
        {"component": "Lagged CPO feedstock term (CPO t−1)", "rmTonne": round(cpo_term, 2), "type": "Fitted equation term"},
        {"component": "Methanol term", "rmTonne": round(meoh_term, 2), "type": "Fitted equation term"},
        {"component": "Glycerol term", "rmTonne": round(gly_term, 2), "type": "Fitted equation term"},
        {"component": "Fitted PME (sum of OLS-HAC terms)", "rmTonne": round(fitted_pme, 2), "type": "Fitted model output"},
        {"component": "Master-series PME cost (= MOPS − viability gap)", "rmTonne": round(master_pme, 2), "type": "Separate decision-series value"},
        {"component": "Master-series MOPS Diesel", "rmTonne": round(float(latest.mops_rm), 2), "type": "Decision-series reference"},
        {"component": "Master-series viability gap (= MOPS − PME)", "rmTonne": round(float(latest.vg), 2), "type": "Decision-series input"},
    ]
    return {"coefficients": coefficients, "monthly": monthly, "latest": latest.to_dict(), "proposal_tests": tests,
            "cost_johansen": rq1_cost_johansen.run(df),
            "h1_johansen": rq1_cost_johansen.proposal_test(df),
            "export_johansen": rq1_cost_johansen.export_tests(df),
            "break_even": break_even, "break_even_evidence": {"mops_intercept": float(mops_intercept), "mops_slope": float(mops_slope),
                "fx": float(latest.myr_per_usd), "methanol": float(latest.meoh_rm), "glycerol": float(latest.gly_rm),
                "coefficients": {key: float(fit.params[key]) for key in ("const", "cpo_lag1", "meoh_rm", "gly_rm")}, "rows": break_even_details},
            "diagnostic": diagnostic, "sample_size": int(fit.nobs), "r_squared": float(fit.rsquared)}
