import numpy as np

from codex_pipeline.rq2_bsf_resilience import distribution_evidence, summary


def test_distribution_operands_reproduce_simulation_statistics():
    sim = {"fund": np.array([[1., 4.], [3., 2.], [5., 8.], [2., 7.]]),
           "drawdown": np.array([[1., 2.], [3., 5.], [5., 6.], [8., 9.]])}
    evidence, result = distribution_evidence(sim), summary(sim)
    assert np.isclose(evidence["lower"] + evidence["weight"] * (evidence["upper"] - evidence["lower"]), result["var95_rm_m"])
    assert np.isclose(evidence["tail_sum"] / evidence["tail_count"], result["cvar95_rm_m"])
    assert np.isclose((evidence["median_low"] + evidence["median_high"]) / 2, result["median_end"])
    assert np.isclose(evidence["minimum_sum"] / evidence["paths"], result["mean_min_fund"])
