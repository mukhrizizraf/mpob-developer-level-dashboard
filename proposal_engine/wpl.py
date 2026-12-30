"""WPL current-law reference and explicitly hypothetical rate sensitivity.

Price: MPOB national monthly CPO reference. Volume: eligible oil palm fruit
(FFB) tonnes, NOT national CPO production. No automatic BSF earmarking.
"""
from math import isfinite
import pandas as pd


def load_settings(master):
    table = pd.read_excel(master, sheet_name='WPL SETTINGS', header=2)
    settings = {r['Parameter']: r['Value'] for _, r in table.iterrows()
                if isinstance(r['Parameter'], str) and r['Parameter'].startswith('WPL_')}
    return {k: None if pd.isna(v) else v for k, v in settings.items()}


def sensitivity(price, threshold, rate=.03, enabled=True, volume=None, baseline_rate=.03):
    if any(not isfinite(float(v)) for v in (price, threshold, rate, baseline_rate)) or min(price, threshold, rate, baseline_rate) < 0:
        raise ValueError('WPL prices, thresholds and rates must be finite and nonnegative.')
    if volume is not None and (not isfinite(float(volume)) or volume < 0):
        raise ValueError('Eligible FFB volume must be nonnegative or missing.')
    excess = max(price-threshold, 0)
    current = excess*baseline_rate
    selected = excess*rate if enabled else 0
    return dict(excess_rm_t=excess, baseline_rm_per_ffb_t=current,
                selected_rm_per_ffb_t=selected, change_rm_per_ffb_t=selected-current,
                monthly_collection_rm=0 if not enabled else None if volume is None else selected*volume,
                monthly_change_rm=None if volume is None else (selected-current)*volume)
