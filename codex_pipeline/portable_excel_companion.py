"""Pure-Python Excel companion builder for laptops without the Codex runtime.

The portable builder deliberately uses only openpyxl, which is already a V3
pipeline dependency. It produces the same eight-sheet meeting companion from
the reviewed snapshot, including the governing equations, RQ tables and native
Excel charts. It is used automatically when the Codex spreadsheet runtime is
not available on a copied V3 package.
"""
from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any

from openpyxl import Workbook
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from .v3_config import EXCEL_COMPANION_WORKBOOK


NAVY = "12324B"
BLUE = "1565B0"
TEAL = "007F73"
AMBER = "C66A00"
PURPLE = "6A2FCE"
RUST = "C84312"
SLATE = "667085"
TEXT = "1C2733"
MUTED = "5D6C7B"
LINE = "D7E0E7"
WHITE = "FFFFFF"
PALE_BLUE = "EAF3F9"
PALE_TEAL = "DDF2EE"
PALE_AMBER = "FFF0C9"
PALE_PURPLE = "EFE5FF"
PALE_RUST = "FCE3D6"
PALE_RED = "FCE8E6"
PALE_GREEN = "E5F4EA"

THIN = Side(style="thin", color=LINE)
MEDIUM_NAVY = Side(style="medium", color=NAVY)


def _value(value: Any) -> Any:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if isinstance(value, (str, int, float)):
        return value
    return str(value)


def _rows(snapshot: dict, key: str) -> list[dict]:
    return list(snapshot.get("queries", {}).get(key, {}).get("rows", []))


def _one(snapshot: dict, key: str) -> dict:
    rows = _rows(snapshot, key)
    return rows[0] if rows else {}


def _rq1_coefficient(snapshot: dict, variable: str) -> float:
    row = next((item for item in _rows(snapshot, "rq1_coefficients") if item.get("Variable") == variable), {})
    return float(row.get("Coefficient") or 0)


def _style_title(ws, title: str, subtitle: str, tab_color: str) -> None:
    ws.sheet_view.showGridLines = False
    ws.sheet_properties.tabColor = tab_color
    ws.merge_cells("A1:J1")
    ws["A1"] = title
    ws["A1"].font = Font(name="Arial", size=18, bold=True, color=WHITE)
    ws["A1"].fill = PatternFill("solid", fgColor=NAVY)
    ws["A1"].alignment = Alignment(vertical="center")
    ws.row_dimensions[1].height = 32
    ws.merge_cells("A2:J2")
    ws["A2"] = subtitle
    ws["A2"].font = Font(name="Arial", size=10, italic=True, color=MUTED)
    ws["A2"].fill = PatternFill("solid", fgColor=PALE_BLUE)
    ws["A2"].alignment = Alignment(wrap_text=True, vertical="center")
    ws.row_dimensions[2].height = 26
    for col in range(1, 11):
        ws.column_dimensions[get_column_letter(col)].width = 18


def _section(ws, row: int, title: str, color: str = NAVY, end_col: int = 10) -> None:
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=end_col)
    cell = ws.cell(row, 1, title)
    cell.fill = PatternFill("solid", fgColor=color)
    cell.font = Font(name="Arial", size=10, bold=True, color=WHITE)
    cell.alignment = Alignment(vertical="center")
    ws.row_dimensions[row].height = 20


def _note(ws, row: int, text: str, fill: str = PALE_BLUE, color: str = MUTED, end_col: int = 10) -> int:
    ws.merge_cells(start_row=row, start_column=1, end_row=row + 1, end_column=end_col)
    cell = ws.cell(row, 1, text)
    cell.fill = PatternFill("solid", fgColor=fill)
    cell.font = Font(name="Arial", size=10, italic=True, color=color)
    cell.alignment = Alignment(wrap_text=True, vertical="center")
    cell.border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
    ws.row_dimensions[row].height = 32
    return row + 3


def _write_table(ws, row: int, title: str, rows: list[dict], color: str = NAVY, start_col: int = 1) -> int:
    if not rows:
        return row
    headers = list(rows[0].keys())
    end_col = start_col + len(headers) - 1
    ws.merge_cells(start_row=row, start_column=start_col, end_row=row, end_column=end_col)
    title_cell = ws.cell(row, start_col, title)
    title_cell.fill = PatternFill("solid", fgColor=color)
    title_cell.font = Font(name="Arial", size=10, bold=True, color=WHITE)
    title_cell.alignment = Alignment(vertical="center")
    ws.row_dimensions[row].height = 20
    for index, header in enumerate(headers, start_col):
        cell = ws.cell(row + 1, index, header)
        cell.fill = PatternFill("solid", fgColor=NAVY)
        cell.font = Font(name="Arial", size=9, bold=True, color=WHITE)
        cell.alignment = Alignment(wrap_text=True, horizontal="center", vertical="center")
        cell.border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
    ws.row_dimensions[row + 1].height = 30
    for r_index, source_row in enumerate(rows, row + 2):
        for c_index, key in enumerate(headers, start_col):
            cell = ws.cell(r_index, c_index, _value(source_row.get(key)))
            cell.font = Font(name="Arial", size=9, color=TEXT)
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            cell.border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
            if r_index % 2 == 0:
                cell.fill = PatternFill("solid", fgColor="F7F9FB")
            if isinstance(cell.value, float):
                cell.number_format = "#,##0.00"
        ws.row_dimensions[r_index].height = 24
    for col in range(start_col, end_col + 1):
        current = ws.column_dimensions[get_column_letter(col)].width or 12
        ws.column_dimensions[get_column_letter(col)].width = max(current, min(28, max(len(str(ws.cell(r, col).value or "")) for r in range(row + 1, min(row + len(rows) + 2, row + 8))) + 2))
    ws.freeze_panes = "A4"
    return row + len(rows) + 3


def _metric(ws, row: int, col: int, label: str, value: Any, fill: str = PALE_BLUE, number_format: str | None = None) -> None:
    accent = TEAL if fill == PALE_TEAL else AMBER if fill == PALE_AMBER else PURPLE if fill == PALE_PURPLE else BLUE
    top = ws.cell(row, col, label)
    top.fill = PatternFill("solid", fgColor=accent)
    top.font = Font(name="Arial", size=9, bold=True, color=WHITE)
    top.alignment = Alignment(wrap_text=True)
    top.border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
    bottom = ws.cell(row + 1, col, _value(value))
    bottom.fill = PatternFill("solid", fgColor=fill)
    bottom.font = Font(name="Arial", size=15, bold=True, color=accent)
    bottom.alignment = Alignment(horizontal="right")
    bottom.border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
    if number_format:
        bottom.number_format = number_format
    ws.column_dimensions[get_column_letter(col)].width = max(ws.column_dimensions[get_column_letter(col)].width or 12, 19)


def _line_chart(ws, min_col: int, max_col: int, min_row: int, max_row: int, category_col: int, title: str, anchor: str) -> None:
    chart = LineChart()
    chart.title = title
    chart.style = 13
    chart.height = 8
    chart.width = 17
    chart.y_axis.title = "RM / tonne"
    data = Reference(ws, min_col=min_col, max_col=max_col, min_row=min_row, max_row=max_row)
    cats = Reference(ws, min_col=category_col, min_row=min_row + 1, max_row=max_row)
    chart.add_data(data, titles_from_data=True)
    chart.set_categories(cats)
    chart.legend.position = "b"
    ws.add_chart(chart, anchor)


def _bar_chart(ws, min_col: int, max_col: int, min_row: int, max_row: int, category_col: int, title: str, anchor: str, percent: bool = False) -> None:
    chart = BarChart()
    chart.type = "col"
    chart.style = 10
    chart.title = title
    chart.height = 8
    chart.width = 17
    data = Reference(ws, min_col=min_col, max_col=max_col, min_row=min_row, max_row=max_row)
    cats = Reference(ws, min_col=category_col, min_row=min_row + 1, max_row=max_row)
    chart.add_data(data, titles_from_data=True)
    chart.set_categories(cats)
    chart.legend = None
    if percent:
        chart.y_axis.numFmt = "0%"
    chart.dLbls = DataLabelList()
    chart.dLbls.showVal = True
    ws.add_chart(chart, anchor)


def _write_summary_pairs(ws, row: int, data: dict, title: str, color: str = NAVY) -> int:
    pairs = [{"Field": key, "Value": value} for key, value in data.items()]
    return _write_table(ws, row, title, pairs, color)


def _build_start(ws, snapshot: dict) -> None:
    registry = _one(snapshot, "model_registry")
    _style_title(ws, "MPOB V3 Biodiesel Decision Studio — Excel companion", "Portable build: same reviewed snapshot as the HTML dashboard; no econometric model runs inside Excel.", NAVY)
    _section(ws, 4, "START HERE — THREE STEPS")
    steps = [
        {"Step": "1", "What to do": "Read DECISION STUDIO first.", "Why": "See the reviewed position and its boundaries."},
        {"Step": "2", "What to do": "Use RQ1 to RQ4 to explain the evidence.", "Why": "The decision chain remains RQ1 → RQ2 → RQ3 → RQ4."},
        {"Step": "3", "What to do": "To refresh after data changes, open CLICK_RUN_ALL_UPDATE_DASHBOARDS.ipynb and select Run All.", "Why": "It publishes HTML and Excel from one reviewed snapshot."},
    ]
    row = _write_table(ws, 5, "HOW TO USE THIS WORKBOOK", steps, TEAL)
    row = _note(ws, row, "REFRESH BOUNDARY — pale-gold meeting inputs and ordinary Excel edits do not rerun OLS-HAC, Johansen cointegration or the 10,000-path Monte Carlo. Only the Click-Run-All notebook refreshes the research evidence.", PALE_AMBER, AMBER)
    _write_summary_pairs(ws, row, registry, "CURRENT MODEL PROVENANCE", NAVY)


def _build_decision(ws, snapshot: dict) -> None:
    decision, registry = _one(snapshot, "decision_snapshot"), _one(snapshot, "model_registry")
    _style_title(ws, "Decision Studio", "Committee summary. Use RQ1–RQ4 before changing any policy position.", TEAL)
    _section(ws, 4, "CURRENT REVIEWED POSITION", TEAL)
    _metric(ws, 5, 1, "Data through", decision.get("period"), PALE_BLUE)
    _metric(ws, 5, 3, "Viability gap (RM/t)", decision.get("viabilityGapRmT"), PALE_TEAL, "#,##0.00")
    _metric(ws, 5, 5, "BSF balance (RM mn)", decision.get("fundRmMn"), PALE_AMBER, "#,##0")
    _metric(ws, 5, 7, "B30 authorised", decision.get("b30Authorised"), PALE_PURPLE)
    _section(ws, 9, "TRANSPARENT DECISION GATES", NAVY)
    rows = [
        {"Gate": "RQ1 Price viability", "Current reading": decision.get("viabilityGapRmT"), "Meaning": "Positive gap indicates indicative savings."},
        {"Gate": "RQ2 Fund resilience", "Current reading": decision.get("fundRmMn"), "Meaning": "Read RQ2 stress results before relying on a fund conclusion."},
        {"Gate": "RQ3 Financing", "Current reading": decision.get("bslRateRmT"), "Meaning": "BSL scenario; WPL remains baseline-only."},
        {"Gate": "RQ4 Authority", "Current reading": decision.get("b30Authorised"), "Meaning": "A workbook cannot grant B30 authorisation."},
    ]
    row = _write_table(ws, 10, "GATES", rows, TEAL)
    _note(ws, row, f"Evidence status: {registry.get('modelStatus', snapshot.get('status', 'DEMO / SIMULATED'))}. This companion is a meeting surface, not a live model engine.", PALE_RED, "B42318")


def _build_rq1(ws, snapshot: dict) -> None:
    _style_title(ws, "RQ1 — APM-Bio price signal", "Read the governing price relationship before viewing the scenario evidence.", BLUE)
    _section(ws, 4, "READ-ONLY MODEL", BLUE)
    ws.merge_cells("A5:J6")
    intercept = _rq1_coefficient(snapshot, "const")
    cpo = _rq1_coefficient(snapshot, "cpo_lag1")
    methanol = _rq1_coefficient(snapshot, "meoh_rm")
    glycerol = abs(_rq1_coefficient(snapshot, "gly_rm"))
    ws["A5"] = f"PMEₜ = {intercept:.4f} + {cpo:.4f}·CPOₜ₋₁ + {methanol:.4f}·Methanolₜ − {glycerol:.4f}·Glycerolₜ"
    ws["A5"].font = Font(name="Georgia", size=18, color=NAVY)
    ws["A5"].alignment = Alignment(wrap_text=True, vertical="center")
    row = _note(ws, 8, "Interpret coefficients in RM/t, not as percentages. They are conditional associations within this level-level specification; meeting controls do not re-estimate them.", PALE_BLUE, BLUE)
    row = _write_table(ws, row, "LOCKED FITTED COEFFICIENTS", _rows(snapshot, "rq1_coefficients"), BLUE)
    breakeven_start = row
    row = _write_table(ws, row, "BRENT AND BREAK-EVEN CPO GRID", _rows(snapshot, "rq1_breakeven"), BLUE)
    monthly = _rows(snapshot, "rq1_monthly")
    monthly_start = row
    row = _write_table(ws, row, "MONTHLY PRICE AND VIABILITY HISTORY", monthly, BLUE)
    johansen = [
        {
            "Lag differences": item.get("kArDiff"),
            "Null rank": item.get("nullRank"),
            "Trace statistic": item.get("statistic"),
            "5% critical value": item.get("critical5Pct"),
            "Conclusion": item.get("rejectAt5PctLabel"),
        }
        for item in _rows(snapshot, "rq1_johansen")
        if item.get("nullRank") == "r = 0"
    ]
    if johansen:
        row = _write_table(ws, row, "JOHANSEN COINTEGRATION EVIDENCE — SEPARATE FROM THE COST EQUATION", johansen, BLUE)
        row = _note(ws, row, "Johansen rejects rank zero at 5% in every tested lag-difference setting for the real PME-export-unit-value / local-CPO / Brent-MYR proxy system. This supports a long-run proxy relationship; it does not supply the OLS-HAC cost-equation coefficients or fully confirm the proposal’s exact PME–MOPS–Brent H1.", PALE_BLUE, BLUE)
    if monthly:
        _line_chart(ws, 2, 4, monthly_start + 1, monthly_start + len(monthly) + 1, 1, "MOPS Diesel, PME and CPO", "L4")
        _line_chart(ws, 5, 5, monthly_start + 1, monthly_start + len(monthly) + 1, 1, "Viability gap", "L20")


def _build_rq2(ws, snapshot: dict) -> None:
    _style_title(ws, "RQ2 — Biodiesel Stabilisation Fund resilience", "Pre-run simulation evidence. Scenario selection does not start a new Monte Carlo run.", NAVY)
    _section(ws, 4, "READ-ONLY MODEL", NAVY)
    ws.merge_cells("A5:J6")
    ws["A5"] = "Fₜ = Fₜ₋₁ + captured savingsₜ + financing inflowₜ − mandate drawdownₜ"
    ws["A5"].font = Font(name="Georgia", size=18, color=NAVY)
    ws["A5"].alignment = Alignment(wrap_text=True, vertical="center")
    row = _note(ws, 8, "Solvency is the share of reviewed pre-run paths in which the fund remains viable. Read solvency, tail loss and median ending fund together.", PALE_BLUE, BLUE)
    start9 = row
    row = _write_table(ws, row, "9-MONTH STRESS SCENARIOS", _rows(snapshot, "rq2_scenarios_9m"), NAVY)
    start60 = row
    row = _write_table(ws, row, "60-MONTH STRESS SCENARIOS", _rows(snapshot, "rq2_scenarios_60m"), NAVY)
    row = _write_table(ws, row, "SEED CAPITAL EVIDENCE", _rows(snapshot, "rq2_seed"), NAVY)
    if _rows(snapshot, "rq2_scenarios_60m"):
        _bar_chart(ws, 2, 2, start60 + 1, start60 + len(_rows(snapshot, "rq2_scenarios_60m")) + 1, 1, "60-month solvency by scenario", "I4", percent=True)


def _build_rq3(ws, snapshot: dict) -> None:
    _style_title(ws, "RQ3 — Financing", "Compare recurring revenue, burden and volatility. WPL is retained as a baseline only.", AMBER)
    _section(ws, 4, "READ-ONLY MODEL", AMBER)
    ws.merge_cells("A5:J6")
    ws["A5"] = "Recurring inflow = BSL rate × CPO production + captured subsidy savings"
    ws["A5"].font = Font(name="Georgia", size=18, color=NAVY)
    ws["A5"].alignment = Alignment(wrap_text=True, vertical="center")
    row = _note(ws, 8, "Financing values are reviewed scenarios, not automatic tax recommendations. Do not add instruments unless a reviewed package explicitly combines them.", PALE_AMBER, AMBER)
    finance_start = row
    row = _write_table(ws, row, "FINANCING COMPARISON", _rows(snapshot, "rq3_financing"), AMBER)
    bsl_start = row
    row = _write_table(ws, row, "BSL REVENUE SURFACE", _rows(snapshot, "rq3_bsl"), AMBER)
    row = _write_table(ws, row, "COMPETITIVENESS EVIDENCE", _rows(snapshot, "rq3_competitiveness"), AMBER)
    if _rows(snapshot, "rq3_bsl"):
        _bar_chart(ws, 4, 4, bsl_start + 1, bsl_start + len(_rows(snapshot, "rq3_bsl")) + 1, 1, "BSL annual revenue (RM mn)", "L4")


def _build_rq4(ws, snapshot: dict) -> None:
    _style_title(ws, "RQ4 — Dynamic mandate rule", "A rule with price, fund and authority gates—not a pre-selected mandate percentage.", PURPLE)
    _section(ws, 4, "READ-ONLY POLICY RULE", PURPLE)
    ws.merge_cells("A5:J6")
    ws["A5"] = "B30 if VG > 0 AND fund safe AND authorised; proposed B15 if VG < −500 AND fund stressed; otherwise B20"
    ws["A5"].font = Font(name="Georgia", size=15, color=NAVY)
    ws["A5"].alignment = Alignment(wrap_text=True, vertical="center")
    row = _note(ws, 8, "B15 remains a proposed deep-stress safeguard. B30 authorisation must be formal; a workbook input cannot create policy authority.", PALE_PURPLE, PURPLE)
    summary = _one(snapshot, "rq4_summary")
    row = _write_summary_pairs(ws, row, summary, "FIVE-YEAR STRATEGY SUMMARY", PURPLE)
    map_start = row
    row = _write_table(ws, row, "CPO–BRENT MANDATE DECISION MAP", _rows(snapshot, "rq4_map"), PURPLE)
    matrix_start = row
    row = _write_table(ws, row, "FIVE-YEAR STRESS MATRIX", _rows(snapshot, "rq4_matrix"), PURPLE)
    if summary:
        summary_rows = [{"Strategy": "B15", "Volatility": summary.get("vol_b15")}, {"Strategy": "B20", "Volatility": summary.get("vol_b20")}, {"Strategy": "B30", "Volatility": summary.get("vol_b30")}, {"Strategy": "Dual trigger", "Volatility": summary.get("vol_dual")}]
        chart_row = row + 1
        _write_table(ws, chart_row, "FISCAL-COST VOLATILITY", summary_rows, PURPLE)
        _bar_chart(ws, 2, 2, chart_row + 1, chart_row + len(summary_rows) + 1, 1, "Fiscal-cost volatility — lower is better", "L4")


def _build_workflow(ws, snapshot: dict) -> None:
    _style_title(ws, "Codex V3 workflow", "The two layers protect research integrity while keeping the meeting experience simple.", RUST)
    _section(ws, 4, "1. AUTHORISED RESEARCH REFRESH", RUST)
    ws.merge_cells("A5:J8")
    ws["A5"] = "Approved master data → CLICK_RUN_ALL_UPDATE_DASHBOARDS.ipynb → Python RQ1–RQ4 models → reviewed snapshot → HTML dashboard + Excel companion.\n\nOnly the authorised refresh changes research evidence. Status remains DEMO / SIMULATED unless the designated authority certifies another status."
    ws["A5"].alignment = Alignment(wrap_text=True, vertical="center")
    ws["A5"].fill = PatternFill("solid", fgColor=PALE_RUST)
    ws["A5"].font = Font(name="Arial", size=11, color=TEXT)
    _section(ws, 10, "2. MEETING WHAT-IF", TEAL)
    ws.merge_cells("A11:J14")
    ws["A11"] = "Pale-gold controls → local scenario calculation → meeting recommendation.\n\nMeeting users can explore assumptions, but cannot re-estimate RQ1, rerun RQ2 Monte Carlo, overwrite reviewed evidence, or create B30 authority."
    ws["A11"].alignment = Alignment(wrap_text=True, vertical="center")
    ws["A11"].fill = PatternFill("solid", fgColor=PALE_TEAL)
    ws["A11"].font = Font(name="Arial", size=11, color=TEXT)
    _section(ws, 16, "RESEARCH LOGIC", NAVY)
    flow = [{"Stage": "RQ1", "Question": "Price viability"}, {"Stage": "RQ2", "Question": "Fund resilience"}, {"Stage": "RQ3", "Question": "Financing"}, {"Stage": "RQ4", "Question": "Mandate rule"}, {"Stage": "Decision", "Question": "Policy position"}]
    _write_table(ws, 17, "RQ1 → RQ2 → RQ3 → RQ4", flow, NAVY)


def _build_evidence(ws, snapshot: dict) -> None:
    _style_title(ws, "V3 reviewed evidence snapshot", "Portable, read-only evidence supporting the Excel companion. It is not the operational master data file.", SLATE)
    row = 4
    colors = [NAVY, TEAL, BLUE, PURPLE, AMBER]
    for index, (key, payload) in enumerate(snapshot.get("queries", {}).items()):
        rows = list(payload.get("rows", [])) if isinstance(payload, dict) else []
        if key == "model_registry" and rows:
            rows = [{**row,
                     "reviewedSnapshotGeneratedAt": snapshot.get("generatedAt", "not reported"),
                     "reviewedSnapshotFingerprint": snapshot.get("releaseFingerprint", "not reported")} for row in rows]
        if rows:
            row = _write_table(ws, row, key.replace("_", " ").upper(), rows, colors[index % len(colors)])


def build_portable_excel_companion(snapshot: dict, output_dir: Path) -> Path:
    """Create the V3 meeting workbook without Node or the Codex runtime."""
    output_dir.mkdir(parents=True, exist_ok=True)
    workbook_path = output_dir / EXCEL_COMPANION_WORKBOOK.name
    workbook = Workbook()
    workbook.remove(workbook.active)
    sheet_specs = [
        ("START HERE", NAVY, _build_start),
        ("RQ1 PRICE", BLUE, _build_rq1),
        ("RQ2 FUND", NAVY, _build_rq2),
        ("RQ3 FINANCING", AMBER, _build_rq3),
        ("RQ4 MANDATE", PURPLE, _build_rq4),
        ("DECISION STUDIO", TEAL, _build_decision),
        ("WORKFLOW MAP", RUST, _build_workflow),
        ("EVIDENCE DATA", SLATE, _build_evidence),
    ]
    for name, tab, builder in sheet_specs:
        sheet = workbook.create_sheet(name)
        builder(sheet, snapshot)
        sheet.sheet_properties.tabColor = tab
    workbook.properties.title = "MPOB V3 Biodiesel Mandate Decision Studio"
    workbook.properties.subject = "Portable Excel companion generated from reviewed V3 snapshot"
    workbook.properties.creator = "Codex V3 portable refresh"
    workbook.properties.created = datetime.now()
    workbook.save(workbook_path)
    return workbook_path
