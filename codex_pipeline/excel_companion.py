"""Stage and publish the Codex V3 Excel companion from a reviewed snapshot."""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

from .v3_config import BUILD_DIR, EXCEL_COMPANION_BUILDER, EXCEL_COMPANION_WORKBOOK, V3_ROOT
from .portable_excel_companion import build_portable_excel_companion


def _runtime() -> tuple[Path, Path]:
    """Locate the Codex-provided Node runtime without using project dependencies."""
    explicit_node = os.environ.get("CODEX_NODE_EXE")
    explicit_modules = os.environ.get("CODEX_RUNTIME_NODE_MODULES") or os.environ.get("RUNTIME_NODE_MODULES")
    if explicit_node and explicit_modules:
        node, modules = Path(explicit_node), Path(explicit_modules)
    else:
        user_home = Path(os.environ.get("USERPROFILE") or Path.home())
        runtime_node = user_home / ".cache" / "codex-runtimes" / "codex-primary-runtime" / "dependencies" / "node"
        node = runtime_node / "bin" / ("node.exe" if os.name == "nt" else "node")
        # Current Codex runtime stores the spreadsheet package beneath the Node
        # runtime; retain the older location only for copied legacy runtimes.
        modules = runtime_node / "node_modules"
        if not modules.is_dir():
            modules = runtime_node.parent / "node_modules"
    if not node.is_file() or not modules.is_dir():
        raise RuntimeError(
            "Cannot rebuild the Excel companion because the Codex spreadsheet runtime is unavailable. "
            "Run the publication in Codex, or set CODEX_NODE_EXE and CODEX_RUNTIME_NODE_MODULES. "
            "No HTML or Excel release was published by this command."
        )
    return node, modules


def _stage_portable_excel_companion(snapshot: dict, reason: str) -> tuple[Path, Path]:
    """Stage the openpyxl fallback for laptops without the Codex runtime."""
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    stage_dir = Path(tempfile.mkdtemp(prefix="codex_v3_portable_publish_", dir=BUILD_DIR))
    output_dir = stage_dir / "excel"
    try:
        workbook = build_portable_excel_companion(snapshot, output_dir)
        if not workbook.is_file() or workbook.stat().st_size < 10_000:
            raise RuntimeError("Portable Excel build produced no valid workbook.")
        with zipfile.ZipFile(workbook) as archive:
            bad_entry = archive.testzip()
        if bad_entry:
            raise RuntimeError(f"Portable Excel ZIP validation failed at {bad_entry}.")
        (stage_dir / "portable_build.log").write_text(
            "Portable openpyxl Excel builder used because the Codex spreadsheet runtime was unavailable.\n"
            + reason,
            encoding="utf-8",
        )
        return stage_dir, workbook
    except Exception:
        shutil.rmtree(stage_dir, ignore_errors=True)
        raise


def stage_excel_companion(snapshot: dict) -> tuple[Path, Path]:
    """Build a fresh workbook in a temporary staging directory from *snapshot*."""
    if not EXCEL_COMPANION_BUILDER.is_file():
        raise RuntimeError(f"Excel companion builder is missing: {EXCEL_COMPANION_BUILDER}")
    if os.environ.get("CODEX_V3_FORCE_PORTABLE_EXCEL") == "1":
        return _stage_portable_excel_companion(snapshot, "Forced portable build for validation.")
    try:
        node, modules = _runtime()
    except RuntimeError as exc:
        return _stage_portable_excel_companion(snapshot, str(exc))
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    stage_dir = Path(tempfile.mkdtemp(prefix="codex_v3_publish_", dir=BUILD_DIR))
    staged_snapshot = stage_dir / "V3_DASHBOARD_SNAPSHOT.json"
    staged_snapshot.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    output_dir, render_dir = stage_dir / "excel", stage_dir / "renders"
    env = os.environ.copy()
    env["RUNTIME_NODE_MODULES"] = str(modules)
    # Rendering is retained for manual visual QA. It is intentionally skipped
    # during the automated publication transaction because a native renderer
    # shutdown failure must not block a structurally valid workbook release.
    env["CODEX_V3_SKIP_RENDER"] = "1"
    command = [str(node), str(EXCEL_COMPANION_BUILDER), str(output_dir), str(render_dir), str(staged_snapshot)]
    try:
        completed = subprocess.run(command, cwd=V3_ROOT, env=env, text=True, capture_output=True, check=True)
    except subprocess.CalledProcessError as exc:
        shutil.rmtree(stage_dir, ignore_errors=True)
        detail = (exc.stderr or exc.stdout or "unknown Node build failure").strip()
        raise RuntimeError(f"Excel companion staging failed; dashboard release aborted. {detail}") from exc
    workbook = output_dir / EXCEL_COMPANION_WORKBOOK.name
    if not workbook.is_file() or workbook.stat().st_size < 10_000:
        shutil.rmtree(stage_dir, ignore_errors=True)
        raise RuntimeError("Excel companion staging produced no valid workbook; dashboard release aborted.")
    with zipfile.ZipFile(workbook) as archive:
        bad_entry = archive.testzip()
    if bad_entry:
        shutil.rmtree(stage_dir, ignore_errors=True)
        raise RuntimeError(f"Excel companion ZIP validation failed at {bad_entry}; dashboard release aborted.")
    (stage_dir / "node_build.log").write_text(completed.stdout, encoding="utf-8")
    return stage_dir, workbook


def publish_excel_companion(stage_dir: Path, staged_workbook: Path) -> str:
    """Atomically replace the canonical workbook after a successful stage build."""
    EXCEL_COMPANION_WORKBOOK.parent.mkdir(parents=True, exist_ok=True)
    pending = EXCEL_COMPANION_WORKBOOK.with_suffix(".pending.xlsx")
    try:
        shutil.copy2(staged_workbook, pending)
        os.replace(pending, EXCEL_COMPANION_WORKBOOK)
        return hashlib.sha256(EXCEL_COMPANION_WORKBOOK.read_bytes()).hexdigest()
    finally:
        if pending.exists():
            pending.unlink(missing_ok=True)
        shutil.rmtree(stage_dir, ignore_errors=True)
