import pytest
from app.services.evaluator import evaluator_service
from app.services.job_ingestion import job_ingestion_service


@pytest.mark.asyncio
async def test_benchmark_experiment_metrics():
    await job_ingestion_service.seed_initial_jobs()
    report = await evaluator_service.run_benchmark_experiment(k=3)

    assert "models_comparison" in report
    models = report["models_comparison"]
    assert "keyword_lexical_baseline" in models
    assert "dense_semantic_embedding" in models
    assert "hybrid_retrieval_production" in models

    hybrid = models["hybrid_retrieval_production"]
    assert "precision_at_3" in hybrid
    assert "recall_at_3" in hybrid
    assert "mrr" in hybrid
    assert "ndcg_at_3" in hybrid

    assert 0.0 <= hybrid["precision_at_3"] <= 1.0
    assert 0.0 <= hybrid["recall_at_3"] <= 1.0
    assert 0.0 <= hybrid["mrr"] <= 1.0
    assert 0.0 <= hybrid["ndcg_at_3"] <= 1.0
