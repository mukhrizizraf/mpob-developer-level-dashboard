"""One-command independent Codex V3 refresh runner."""
from __future__ import annotations

import argparse, hashlib, json, re, shutil
from datetime import datetime
from pathlib import Path
from .v3_config import (OUTPUT_DIR, DEFAULT_SEED_RM_MN, DEFAULT_BSL_RM_T, MC_PATHS, SHORT_HORIZON, LONG_HORIZON,
                        SNAPSHOT_JSON, APP_DATA_JSON, HTML_DASHBOARD, DIST_HTML, EXCEL_COMPANION_WORKBOOK)
from .v3_data import load_master
from . import rq1_apm_bio, rq2_bsf_resilience, rq3_financing, rq4_mandate_rule
from .publish_dashboard import update_snapshot, publish
from .excel_companion import stage_excel_companion, publish_excel_companion
from .publish_studios import publish_studios


def _sha256(path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _snapshot_fingerprint(snapshot: dict) -> str:
    """Stable ID for the reviewed snapshot before it is published."""
    payload = json.dumps(snapshot, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _verify_html_snapshot(path, expected: dict) -> None:
    html = path.read_text(encoding="utf-8")
    match = re.search(r'<script type="application/json" id="data-app-reviewed-snapshot">(.*?)</script>', html, re.S)
    if not match or json.loads(match.group(1)) != expected:
        raise RuntimeError(f"Published HTML does not contain the reviewed snapshot: {path}")


def _backup_release_files(paths: tuple[Path, ...]) -> dict[Path, bytes | None]:
    """Keep the prior release in memory until both dashboard formats verify."""
    return {path: path.read_bytes() if path.exists() else None for path in paths}


def _restore_release_files(backup: dict[Path, bytes | None]) -> None:
    """Return every published file to its exact pre-publication state."""
    for path, content in backup.items():
        if content is None:
            path.unlink(missing_ok=True)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)


def _verify_excel_snapshot(path: Path, expected: dict) -> None:
    """Confirm the released companion identifies the same reviewed model run."""
    from openpyxl import load_workbook

    registry = expected["queries"]["model_registry"]["rows"][0]
    required_sheets = {
        "START HERE", "DECISION STUDIO", "RQ1 PRICE", "RQ2 FUND",
        "RQ3 FINANCING", "RQ4 MANDATE", "WORKFLOW MAP", "EVIDENCE DATA",
    }
    workbook = load_workbook(path, read_only=True, data_only=False)
    try:
        missing_sheets = required_sheets.difference(workbook.sheetnames)
        if missing_sheets:
            raise RuntimeError(f"Published Excel companion is missing sheet(s): {', '.join(sorted(missing_sheets))}")
        expected_tokens = {
            str(registry["modelStatus"]), str(registry["modelVersion"]),
            str(registry["dataThroughLabel"]), str(expected["releaseFingerprint"]),
        }
        found_tokens: set[str] = set()
        for sheet in workbook.worksheets:
            for row in sheet.iter_rows(values_only=True):
                for value in row:
                    if value is not None:
                        text = str(value)
                        found_tokens.update(token for token in expected_tokens if token == text)
        absent = expected_tokens.difference(found_tokens)
        if absent:
            raise RuntimeError("Published Excel companion does not identify the reviewed snapshot: " + ", ".join(sorted(absent)))
    finally:
        workbook.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Independent Codex V3 MPOB dashboard refresh")
    parser.add_argument("--publish", action="store_true", help="Legacy V3 route: update snapshot, both V3 HTML outputs and the V3 Excel companion. "
                        "Not used since the October 2026 hand redesign of the V3 HTML and Excel; use --studios.")
    parser.add_argument("--studios", action="store_true", help="Update the reviewed snapshot and master trace, then rebuild and test the "
                        "User and Developer studios. The V3 HTML and Excel companion are left unchanged.")
    parser.add_argument("--status", default="ANALYTICAL SNAPSHOT", choices=["ANALYTICAL SNAPSHOT", "VALIDATED"], help="Never permits OFFICIAL status automatically.")
    parser.add_argument("--seed-rm-mn", type=float, default=DEFAULT_SEED_RM_MN)
    parser.add_argument("--bsl-rate", type=float, default=DEFAULT_BSL_RM_T)
    args = parser.parse_args()
    df = load_master()
    result = {"run_at": datetime.now().isoformat(timespec="seconds"), "sample_start": df["month"].iloc[0], "data_through": df["month"].iloc[-1],
              "seed_rm_mn": args.seed_rm_mn, "bsl_rate": args.bsl_rate}
    result["rq1"] = rq1_apm_bio.run(df)
    result["rq2"] = rq2_bsf_resilience.run(df, args.seed_rm_mn, MC_PATHS, SHORT_HORIZON, LONG_HORIZON, args.bsl_rate)
    result["rq3"] = rq3_financing.run(df)
    result["rq4"] = rq4_mandate_rule.run(df, result["rq1"], result["rq2"], args.seed_rm_mn, args.bsl_rate)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    receipt = OUTPUT_DIR / "latest_run_receipt.json"
    serialisable = json.loads(json.dumps(result, default=str))
    receipt.write_text(json.dumps(serialisable, indent=2), encoding="utf-8")
    print(f"Codex V3 run complete: {receipt}")
    print(f"Decision: {result['rq4']['mandate']} | {result['rq4']['reason']}")
    if args.studios:
        snapshot = update_snapshot(result, args.status)
        snapshot["releaseFingerprint"] = _snapshot_fingerprint(snapshot)
        published = publish_studios(snapshot)
        studios = " and ".join(published["studios"])
        result["publication"] = {**published, "snapshot_sha256": _sha256(SNAPSHOT_JSON),
                                 "release_fingerprint": snapshot["releaseFingerprint"],
                                 "source": f"one Codex master -> one reviewed snapshot -> {studios} studio"}
        receipt.write_text(json.dumps(json.loads(json.dumps(result, default=str)), indent=2), encoding="utf-8")
        print(f"Published and tested together: reviewed snapshot, master trace, {studios} studio.")
        if HTML_DASHBOARD.exists():
            print("The V3 HTML and Excel companion were left unchanged.")
    elif args.publish:
        snapshot = update_snapshot(result, args.status)
        snapshot["releaseFingerprint"] = _snapshot_fingerprint(snapshot)
        stage_dir, staged_workbook = stage_excel_companion(snapshot)
        release_files = (SNAPSHOT_JSON, APP_DATA_JSON, HTML_DASHBOARD, DIST_HTML, EXCEL_COMPANION_WORKBOOK)
        backup = _backup_release_files(release_files)
        try:
            publish(snapshot)
            excel_sha256 = publish_excel_companion(stage_dir, staged_workbook)
            if json.loads(SNAPSHOT_JSON.read_text(encoding="utf-8")) != snapshot:
                raise RuntimeError("Published snapshot differs from the staged reviewed snapshot.")
            if json.loads(APP_DATA_JSON.read_text(encoding="utf-8")) != snapshot:
                raise RuntimeError("Published app data differs from the staged reviewed snapshot.")
            _verify_html_snapshot(HTML_DASHBOARD, snapshot)
            _verify_html_snapshot(DIST_HTML, snapshot)
            _verify_excel_snapshot(EXCEL_COMPANION_WORKBOOK, snapshot)
        except Exception:
            _restore_release_files(backup)
            if stage_dir.exists():
                shutil.rmtree(stage_dir, ignore_errors=True)
            raise
        result["publication"] = {
            "snapshot_sha256": _sha256(SNAPSHOT_JSON),
            "app_data_sha256": _sha256(APP_DATA_JSON),
            "standalone_html_sha256": _sha256(HTML_DASHBOARD),
            "dist_html_sha256": _sha256(DIST_HTML),
            "excel_companion_sha256": excel_sha256,
            "release_fingerprint": snapshot["releaseFingerprint"],
            "source": "one Codex master -> one reviewed snapshot -> HTML and Excel release",
        }
        receipt.write_text(json.dumps(json.loads(json.dumps(result, default=str)), indent=2), encoding="utf-8")
        print("Published and cross-verified together: reviewed snapshot, app data, standalone HTML, dist HTML and Excel companion.")
        print(f"Excel companion: {excel_sha256}")
    else:
        print("Dry run only: no dashboard file was changed. Use --studios only after review.")


if __name__ == "__main__":
    main()
