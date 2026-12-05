import json
from pathlib import Path
import pytest

from evals.judge_calibration import cohens_kappa, run_judge_calibration
from evals.retrieval_eval import bootstrap_ci
from evals.runner import check_regression, run_full_eval_suite


def test_eval_datasets_meet_minimum_sizes():
    ds_dir = Path(__file__).resolve().parent.parent / "evals" / "datasets"
    ret = json.loads((ds_dir / "retrieval_benchmark.json").read_text())
    rag = json.loads((ds_dir / "rag_benchmark.json").read_text())
    ag = json.loads((ds_dir / "agent_benchmark.json").read_text())

    assert len(ret["queries"]) >= 150
    assert len(ret["profiles"]) >= 20
    assert len(rag["cases"]) >= 100
    assert len(ag["tasks"]) >= 50


def test_bootstrap_ci_and_cohens_kappa():
    mean, lo, hi = bootstrap_ci([0.8, 0.9, 0.85, 0.95, 0.88])
    assert lo <= mean <= hi

    assert cohens_kappa([1, 0, 1, 0], [1, 0, 1, 0]) == 1.0
    cal = run_judge_calibration()
    assert cal["cohens_kappa"] > 0.6


def test_regression_gate_detects_drop():
    baseline = {
        "retrieval": {"models": {"hybrid_rerank_personalisation": {"ndcg_at_10": 0.80}}},
        "agent": {"task_success_rate": 0.95},
    }
    regressed = {
        "retrieval": {"models": {"hybrid_rerank_personalisation": {"ndcg_at_10": 0.70}}},
        "agent": {"task_success_rate": 0.95},
    }
    assert check_regression(baseline, baseline) == []
    assert len(check_regression(regressed, baseline)) == 1


@pytest.mark.asyncio
async def test_fast_eval_suite_runs_cleanly(monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", None)
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", None)
    import app.services.vector_store as vs_mod
    import evals.runner as runner_mod
    monkeypatch.setattr(runner_mod, "vector_store", vs_mod.vector_store)

    report = await run_full_eval_suite(fast=True, write_report=False)
    assert "retrieval" in report
    assert "rag" in report
    assert "agent" in report
    assert "judge_calibration" in report
    assert report["rag"]["abstention_accuracy"] >= 0.0
