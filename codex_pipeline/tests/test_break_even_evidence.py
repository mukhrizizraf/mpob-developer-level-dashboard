"""Break-even walkthrough must use the same unrounded inputs as Python's results."""
import math

from codex_pipeline import rq1_apm_bio, v3_data


def test_break_even_explanation_reproduces_published_grid():
    result = rq1_apm_bio.run(v3_data.load_master())
    b = result['break_even_evidence']
    c = b['coefficients']
    assert len(b['rows']) == len(result['break_even']) == 9
    for detail, published in zip(b['rows'], result['break_even']):
        mops = (b['mops_intercept'] + b['mops_slope'] * detail['brent']) * b['fx']
        cpo = (mops - c['const'] - c['meoh_rm'] * b['methanol'] - c['gly_rm'] * b['glycerol']) / c['cpo_lag1']
        assert math.isclose(mops, detail['mops'], abs_tol=1e-9)
        assert math.isclose(cpo, detail['cpo'], abs_tol=1e-9)
        assert round(mops, 1) == published['MOPS diesel (RM/t)']
        assert round(cpo, 1) == published['Break-even CPO (RM/t)']
