"""Load the wide V3 Codex master without reading any Claude data file."""
from __future__ import annotations

import pandas as pd
from .v3_config import MASTER_XLSX

REQUIRED = {
    "MONTH": "month", "BRENT_USD_BBL": "brent_usd", "USDMYR": "myr_per_usd",
    "CPO_LOCAL_RM_T": "cpo_rm", "MEOH_RM_T": "meoh_rm", "GLY_RM_T": "gly_rm",
    "PME_FOB_RM_T": "pme_fob_rm", "MOPS_DIESEL_RM_T": "mops_rm",
    "PME_COST_RM_T": "pme_rm", "VG_RM_T": "vg", "CPO_PROD_KT": "cpo_prod_kt",
    "CPO_EXPORTS_KT": "cpo_exports_kt", "PME_PROD_KT": "pme_prod_kt",
    "PME_EXPORTS_KT": "pme_exports_kt", "PME_CAPACITY_KT": "pme_capacity_kt",
    "BLEND_MANDATE_PCT": "blend_pct", "DIESEL_CONS_ML": "diesel_ml",
    "PME_BLENDED_ML": "pme_blended_ml", "BIODIESEL_SUBSIDY_RM_MN": "biodiesel_subsidy_rm_mn",
    "BSF_BALANCE_RM_MN": "bsf_balance_rm_mn",
}


def _technical_code(label: object) -> str:
    text = str(label or "")
    return text.split("[")[-1].replace("]", "").strip() if "[" in text else text.strip()


def load_master() -> pd.DataFrame:
    raw = pd.read_excel(MASTER_XLSX, sheet_name="MONTHLY DATA", header=4)
    found_codes = {_technical_code(col) for col in raw.columns}
    rename = {col: REQUIRED[_technical_code(col)] for col in raw.columns if _technical_code(col) in REQUIRED}
    missing = sorted(set(REQUIRED) - found_codes)
    if missing:
        raise ValueError(f"Master is missing required V3 fields: {', '.join(missing)}")
    df = raw.rename(columns=rename)[list(rename.values())].copy()
    df["month"] = pd.PeriodIndex(df["month"].astype(str), freq="M")
    for col in df.columns:
        if col != "month":
            df[col] = pd.to_numeric(df[col], errors="coerce")
    df = df.dropna(subset=["month", "cpo_rm", "meoh_rm", "gly_rm", "mops_rm", "pme_rm", "brent_usd", "myr_per_usd"])
    if len(df) < 48:
        raise ValueError("At least 48 complete monthly observations are required for the V3 refresh.")
    if not df["month"].is_monotonic_increasing or df["month"].duplicated().any():
        raise ValueError("MONTHLY DATA must contain unique months in ascending order.")
    # The dashboard uses one transparent derived definition regardless of whether the source PME cost is observed or modeled.
    df["vg"] = df["mops_rm"] - df["pme_rm"]
    return df.reset_index(drop=True)
