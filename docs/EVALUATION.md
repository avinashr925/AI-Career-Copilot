# Retrieval & Ranking Evaluation Framework

## 1. Evaluation Methodology

The evaluation pipeline (`ai-service/app/services/evaluator.py`) measures retrieval quality using exact `job_id` matching against `BENCHMARK_DATASET`.

> **Note:** Previous fabricated claims (10 candidates, 30 jobs, 300 judgments, P@3 = 0.867) have been removed. Phase 5 will expand this into a 150+ query graded-relevance benchmark over live PostgreSQL/pgvector jobs.

---

## 2. Current Baseline Dataset

- **Queries**: 5 benchmark queries (`q1`–`q5`) in `BENCHMARK_DATASET`
- **Corpus**: 8 curated seed engineering jobs (or whatever jobs are currently indexed)
- **Models compared**:
  1. `keyword_lexical_baseline`
  2. `dense_semantic_embedding` (`BAAI/bge-small-en-v1.5`)
  3. `hybrid_retrieval_production` (0.65 dense similarity + 0.35 skill overlap)

---

## 3. Reproducing the Evaluation

```bash
cd ai-service
pytest tests/test_evaluation.py -v -s
```

The latest output is written to `ai-service/data/benchmarks/latest_evaluation_report.json`.
