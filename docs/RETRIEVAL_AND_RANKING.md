# Retrieval and Hybrid Ranking Architecture

## 1. Hybrid Ranking Formula (Source of Truth: `ai-service/app/services/ranker.py`)

`HybridJobRankerService.WEIGHTS` defines 6 signals summing to `1.00`:

| Signal | Weight | Description |
| :--- | :--- | :--- |
| `semantic_similarity` | **0.35** | Cosine similarity between candidate and job embeddings, rescaled from `[-1, 1]` to `[0, 1]` |
| `required_skill_coverage` | **0.30** | Fraction of canonical required skills matched by candidate |
| `preferred_skill_coverage` | **0.10** | Fraction of canonical preferred skills matched by candidate |
| `experience_compatibility` | **0.10** | Alignment between candidate `years_of_experience` and job `experience_level` |
| `role_relevance` | **0.10** | Match between candidate `preferred_roles` and job `title` |
| `location_compatibility` | **0.05** | `1.0` for remote or matching preferred location, `0.7` otherwise |

---

## 3. 5-Stage Search & Personalisation Pipeline (`search_pipeline.py`)

1. **Query Understanding** (`query_understanding.py`): Uses `llm_client.complete_structured()` to extract `ParsedQueryFilters` (`location`, `seniority`, `workplace_type`, `salary_min`, `skills`, `is_internship`), falling back to deterministic rules when no LLM is configured.
2. **Hybrid Retrieval** (`pgvector` HNSW + Postgres `ts_rank_cd`): Retrieves top-100 from each branch with metadata pre-filters and fuses via Reciprocal Rank Fusion (`1 / (60 + rank)`).
3. **Cross-Encoder Rerank + Explainable Ranker**: Reranks top-50 using `Xenova/ms-marco-MiniLM-L-6-v2` (`TextCrossEncoder`) and blends with the 6-signal explainable ranker (`ranker_v2.1`).
4. **Personalisation & MMR Diversity**: Incorporates `match_feedback` (`save`/`apply`/`thumbs_up` company boost, `dismiss`/`thumbs_down` filtering) and applies Maximal Marginal Relevance (`lambda=0.75`, max 2 jobs per company).
5. **Cold-Start Behaviour**: When a candidate has no resume or no `match_feedback`, stages 1–3 still execute using query understanding + hybrid RRF + cross-encoder + MMR diversity, without personalisation bias.

