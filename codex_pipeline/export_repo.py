"""Export a self-contained, single-level "Run All" repo folder from this project.

    py -3 -m codex_pipeline.export_repo user  <empty folder>
    py -3 -m codex_pipeline.export_repo dev   <empty folder>

The folder holds only what Run All needs for one studio: the pipeline, the master data and Johansen inputs, the
studio source and built page, the Studio Guide builder and page, the logos and the few V3 rule and asset files the
studio build and tests read. Its layout mirrors 07_Codex_Analysis, so no code changes between the two. Nothing in
this project is changed. The target must be empty or absent, so an existing clone is never overwritten.
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

from .v3_config import V3_ROOT

LEVELS = {
    "user": ("STUDIO_USER_LEVEL", "MPOB_Mandate_Decision_Studio_user_level.html", "User", "MPOB / MOF staff"),
    "dev": ("STUDIO_DEVELOPER_LEVEL", "MPOB_Mandate_Decision_Studio_developer_level.html", "Developer", "analysts and reviewers"),
}
SKIP = shutil.ignore_patterns("desktop.ini", "__pycache__", "*.pyc", ".pytest_cache", "node_modules", "outputs",
                              "shots", "export_repo.py")
V3_CONTENT = "dashboard/V3_DASHBOARD_APP/src/content"
FILES = [
    "data/MPOB_V3_Codex_Master.xlsx", "data/V3_DASHBOARD_SNAPSHOT.json",
    "data/real_world_sources/run_real_pme_cointegration.py",
    "data/real_world_sources/real_pme_cointegration_results.csv",
    "data/real_world_sources/real_pme_cointegration_results.json",
    "proposal_engine/__init__.py", "proposal_engine/wpl.py",
    "CLICK_RUN_ALL_UPDATE_DASHBOARDS.ipynb", "START_V3_DASHBOARD_UPDATER.cmd",
    f"{V3_CONTENT}/dashboard/cell-provenance.json", f"{V3_CONTENT}/dashboard/evidence-model.mjs",
    f"{V3_CONTENT}/dashboard/funding-arithmetic.mjs", f"{V3_CONTENT}/dashboard/wpl-model.mjs",
]
FOLDERS = ["codex_pipeline", "data/real_world_sources/palm", "data/real_world_sources/macro",
           f"{V3_CONTENT}/assets/lottie", "dashboard/STUDIO_GUIDE", "dashboard/brand"]
GITIGNORE = """\
# Generated on every run; not source.
__pycache__/
*.pyc
.ipynb_checkpoints/
.pytest_cache/
codex_pipeline/outputs/
data/refresh_backups/
dashboard/STUDIO_GUIDE/shots/
node_modules/
.venv/
desktop.ini
"""


def readme(level: str, name: str) -> str:
    studio, page, label, audience = LEVELS[level]
    guide = f"MPOB_Studio_Guide_{label}_level.html"
    return f"""# MPOB Mandate Decision Studio · {label} level · Run All

Self-contained copy of the {label}-level studio for {audience}, with everything needed to recompute it from the
master data on any Windows laptop: the Python pipeline (RQ1 to RQ4), the master workbook, the studio app and its
step-by-step guide.

> **Keep this repository private.** The master workbook currently holds DEMO / SIMULATED values. Once official MPOB
> data are pasted in, a public push would publish them, and git history keeps every version.

## Open the studio

Open `dashboard/{page}` in any modern browser. It works offline. The guide is `dashboard/{guide}`.

## Refresh everything from the master data

1. Install **Python 3.11+** and **Node.js 20+**. Chrome or Edge is needed only to rebuild the guide's screenshots.
2. Paste approved monthly data into `data/MPOB_V3_Codex_Master.xlsx` (sheet `MONTHLY DATA`) and close Excel.
3. Double-click `START_V3_DASHBOARD_UPDATER.cmd` (first time on a laptop), or open
   `CLICK_RUN_ALL_UPDATE_DASHBOARDS.ipynb` and choose **Run All**.

Run All saves a recovery copy of the master, reruns RQ1 to RQ4, writes `data/V3_DASHBOARD_SNAPSHOT.json`, refreshes
the master-data trace, then rebuilds and tests the studio. If any step fails, every file goes back as it was.

To rebuild the guide afterwards: in `dashboard/STUDIO_GUIDE`, run `node shots.mjs`, then `python make_guide.py`.
The builder recalculates every number and stops if one differs from the studio.

## What is where

| Path | What it is |
|---|---|
| `data/MPOB_V3_Codex_Master.xlsx` | Master monthly data, Jan 2010 to Apr 2026. The only file to edit. |
| `codex_pipeline/` | RQ1 to RQ4 models and the publish step (`run_codex_v3 --studios`). |
| `data/real_world_sources/` | Public downloads and the original audit script. Run All computes the current Johansen diagnostics from the workbook. |
| `proposal_engine/wpl.py` | Reads the WPL baseline-reference settings from the master. |
| `dashboard/{studio}/` | Studio source: `node build.mjs`, `node --test test.mjs`. |
| `dashboard/V3_DASHBOARD_APP/src/content/` | The approved V3 rule files the studio is tested against, its Lottie assets and the master-cell trace. Do not edit. |
| `dashboard/STUDIO_GUIDE/` | Guide builder. |

Exported from `{V3_ROOT.name}` as `{name}`. B15 is a proposed safeguard only; the WPL is a baseline reference only.
"""


def export(level: str, target: Path) -> Path:
    if level not in LEVELS:
        raise SystemExit(f"Level must be one of {', '.join(LEVELS)}.")
    if target.exists() and any(target.iterdir()):
        raise SystemExit(f"{target} is not empty; choose an empty folder.")
    studio, page, _, _ = LEVELS[level]
    for rel in FOLDERS + [f"dashboard/{studio}"]:
        shutil.copytree(V3_ROOT / rel, target / rel, ignore=SKIP, dirs_exist_ok=True)
    for rel in FILES + [f"dashboard/{page}"]:
        (target / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(V3_ROOT / rel, target / rel)
    (target / ".gitignore").write_text(GITIGNORE, encoding="utf-8")
    (target / "README.md").write_text(readme(level, target.name), encoding="utf-8")
    return target


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    out = export(sys.argv[1], Path(sys.argv[2]).resolve())
    files = [p for p in out.rglob("*") if p.is_file()]
    print(f"{len(files)} files, {sum(p.stat().st_size for p in files) / 1e6:.1f} MB -> {out.name}")
