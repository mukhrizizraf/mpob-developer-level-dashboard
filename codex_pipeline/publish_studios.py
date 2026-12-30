"""Publish a reviewed snapshot to the User and/or Developer studios in this folder.

The studios are the active release. The older V3 HTML and Excel companion were redesigned by hand in October 2026
and no script here rebuilds them, so this route leaves both untouched. One transaction: the snapshot, the master
trace and both studio pages are written together, each studio is rebuilt and tested, and any failure puts every
file back exactly as it was.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

from openpyxl import load_workbook

from .v3_config import CELL_PROVENANCE_JSON, MASTER_XLSX, SNAPSHOT_JSON, STUDIOS, V3_ROOT

FIRST_MONTH_ROW, HEADER_ROW = 6, 5
STUDIO_DATA_FILES = ("data/ingredients.json", "data/master-trace.json")


def _node() -> str:
    """System Node.js first; the Codex runtime's Node as a fallback."""
    found = shutil.which("node")
    if found:
        return found
    home = Path(os.environ.get("USERPROFILE") or Path.home())
    codex = home / ".cache" / "codex-runtimes" / "codex-primary-runtime" / "dependencies" / "node" / "bin" / ("node.exe" if os.name == "nt" else "node")
    if codex.is_file():
        return str(codex)
    raise RuntimeError("Node.js is needed to rebuild the User and Developer studios. Install Node.js 20 or later "
                       "(nodejs.org), then run again. No studio file was changed.")


def refresh_master_trace() -> int:
    """Rewrite the MONTHLY DATA part of cell-provenance.json from the master workbook.

    The studios take the snapshot month's methanol and glycerol, and the last six master rows, from this trace.
    Result-cell links into the frozen V3 Excel companion are kept as they are.
    """
    trace = json.loads(CELL_PROVENANCE_JSON.read_text(encoding="utf-8"))
    columns = list(trace["monthlyHeaders"])
    sheet = load_workbook(MASTER_XLSX, read_only=True, data_only=True)["MONTHLY DATA"]
    try:
        headers = {}
        monthly = {}
        for row_number, row in enumerate(sheet.iter_rows(min_row=HEADER_ROW, max_col=len(columns), values_only=True), HEADER_ROW):
            cells = dict(zip(columns, row))
            if row_number == HEADER_ROW:
                headers = cells
                continue
            month = cells["A"]
            if month is None or str(month).strip() == "":
                break
            if any(cells[col] is None for col in "BCDEFHI"):
                continue  # a month still waiting for MPOB: load_master() leaves it out too
            monthly[str(month)[:7]] = {"row": row_number, "values": {col: cells[col] for col in columns[1:]}}
    finally:
        sheet.parent.close()
    if headers != trace["monthlyHeaders"]:
        raise RuntimeError("MONTHLY DATA headers differ from the studio trace; check the master workbook layout.")
    trace["monthly"] = monthly
    CELL_PROVENANCE_JSON.write_text(json.dumps(trace, ensure_ascii=False, indent=2), encoding="utf-8")
    return len(monthly)


def _present() -> dict[str, tuple[Path, Path]]:
    """The studios in this folder: both in the project, one in a single-level repo copy."""
    present = {name: paths for name, paths in STUDIOS.items() if (paths[0] / "build.mjs").is_file()}
    if not present:
        raise RuntimeError("No studio source found under dashboard/ (STUDIO_USER_LEVEL or STUDIO_DEVELOPER_LEVEL).")
    return present


def _files() -> list[Path]:
    paths = [SNAPSHOT_JSON, CELL_PROVENANCE_JSON]
    for folder, page in _present().values():
        paths.append(page)
        paths.extend(folder / name for name in STUDIO_DATA_FILES if (folder / name).exists())
    return paths


def publish_studios(snapshot: dict) -> dict:
    """Write the snapshot, refresh the master trace, rebuild and test each studio here; roll back on any failure."""
    node = _node()
    backup = {path: path.read_bytes() if path.exists() else None for path in _files()}
    try:
        SNAPSHOT_JSON.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
        months = refresh_master_trace()
        built = {}
        for name, (folder, page) in _present().items():
            for step in (["build.mjs"], ["--test", "test.mjs"]):
                run = subprocess.run([node, *step], cwd=folder, text=True, capture_output=True, encoding="utf-8")
                if run.returncode != 0:
                    detail = (run.stderr or run.stdout or "no output").strip()[-3000:]
                    raise RuntimeError(f"{name} studio: node {' '.join(step)} failed.\n{detail}")
            built[name] = str(page.relative_to(V3_ROOT)).replace("\\", "/")
    except Exception:
        for path, content in backup.items():
            if content is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(content)
        raise
    return {"studios": built, "master_months": months}
