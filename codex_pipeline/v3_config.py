from pathlib import Path

V3_ROOT = Path(__file__).resolve().parents[1]
MASTER_XLSX = V3_ROOT / "data" / "MPOB_V3_Codex_Master.xlsx"
SNAPSHOT_JSON = V3_ROOT / "data" / "V3_DASHBOARD_SNAPSHOT.json"
APP_DATA_JSON = V3_ROOT / "dashboard" / "V3_DASHBOARD_APP" / "src" / "data.json"
HTML_DASHBOARD = V3_ROOT / "dashboard" / "MPOB_Mandate_Decision_Studio_V3.html"
DIST_HTML = V3_ROOT / "dashboard" / "V3_DASHBOARD_APP" / "dist" / "index.html"
OUTPUT_DIR = V3_ROOT / "codex_pipeline" / "outputs"
BUILD_DIR = V3_ROOT / "_build"
EXCEL_COMPANION_BUILDER = BUILD_DIR / "build_codex_v3_excel_companion.mjs"
EXCEL_COMPANION_WORKBOOK = V3_ROOT / "dashboard" / "MPOB_Mandate_Decision_Studio_V3.xlsx"
# User and Developer studios (the active release since 22 October 2026). Their builds read the snapshot plus the
# master MONTHLY DATA trace kept in the V3 app's cell-provenance.json.
CELL_PROVENANCE_JSON = V3_ROOT / "dashboard" / "V3_DASHBOARD_APP" / "src" / "content" / "dashboard" / "cell-provenance.json"
STUDIOS = {
    "User level": (V3_ROOT / "dashboard" / "STUDIO_USER_LEVEL", V3_ROOT / "dashboard" / "MPOB_Mandate_Decision_Studio_user_level.html"),
    "Developer level": (V3_ROOT / "dashboard" / "STUDIO_DEVELOPER_LEVEL", V3_ROOT / "dashboard" / "MPOB_Mandate_Decision_Studio_developer_level.html"),
}

# Reviewed V3 policy settings. These are not data observations.
MC_PATHS = 10_000
SHORT_HORIZON = 9
LONG_HORIZON = 60
DEFAULT_SEED_RM_MN = 1000.0
DEFAULT_BSL_RM_T = 25.0
SAVINGS_CAPTURE = 1.0
SOLVENCY_TARGET = 0.85
B15_FLOOR_RM_T = -500.0
B30_THRESHOLD_RM_T = 0.0
FUND_SAFETY_MULTIPLE = 3.0
RANDOM_SEED = 20260906

# Proposal-aligned scenario settings.  They are policy/model assumptions,
# not observed data, and must be reviewed when the research specification
# is revised.
BSL_RATES = (20.0, 25.0, 30.0)
MANDATE_LEVELS = {"B15": 0.15, "B20": 0.20, "B30": 0.30}
SCENARIOS = {
    "A · Low oil": {"brent_target": 80.0, "brent_vol_mult": 0.90, "jump": None},
    "B · Base": {"brent_target": 105.0, "brent_vol_mult": 1.00, "jump": None},
    "C · High oil": {"brent_target": 135.0, "brent_vol_mult": 1.10, "jump": None},
    "D · Geopolitical shock": {"brent_target": 105.0, "brent_vol_mult": 1.25,
                                 "jump": {"size": 0.40, "reversion_months": 5, "cpo_sympathy": 0.10}},
    # A COVID-19 style crash, added 5 Nov 2026 at the user's request. Brent drops at once to USD 30 and climbs back
    # toward USD 60 over about a year. CPO falls 31%, its fall in the master from January to May 2020.
    "E · Oil price crash": {"brent_target": 60.0, "brent_vol_mult": 1.25,
                            "jump": {"to_level": 30.0, "reversion_months": 12, "cpo_sympathy": -0.31}},
}
# Saved fund test choices. The studios read these saved runs; their controls never rerun the model.
FUND_BSL_OPTIONS = (0.0, 20.0, 25.0, 30.0)     # RM/t; 0 means the BSL is switched off
FUND_SEED_OPTIONS = (0.0, 500.0, 1000.0, 2000.0, 5000.0, 10000.0, 20000.0)     # starting money, RM mn
CAPTURE_STRESS_RATES = (1.00, 0.75, 0.50, 0.25)
MATRIX_PATHS = 2_000
MATRIX_HORIZON = 60
EXPORT_LEVY_RM_T = 25.0
PRODUCTION_TAX_RM_T = 25.0
EXPORT_LEVY_BUYER_SHARE = 0.50
CPO_SUPPLY_ELASTICITY = 0.25
CPO_DEMAND_ELASTICITY = -0.10
INDONESIA_EXPORT_LEVY_USD_RANGE = (55.0, 240.0)
