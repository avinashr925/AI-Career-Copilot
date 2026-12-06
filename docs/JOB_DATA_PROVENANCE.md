# Job Data Provenance & Search Architecture

## 1. No Synthetic Production Seeding
- Previously, `ai-service/app/main.py` lifespan startup and `POST /api/v1/jobs/recommend` invoked `seed_initial_jobs()` to populate hardcoded `REAL_ENGINEERING_JOBS` entries.
- Those automatic production seed calls and the `"curated"` synthetic default on `POST /api/v1/jobs/ingest` have been removed (`main.py`, `app/api/v1/jobs.py`).
- `REAL_ENGINEERING_JOBS` remains strictly as a unit-test / local-eval fixture helper invoked explicitly from test files (`tests/test_agent.py`, `tests/test_search_pipeline.py`). When the live PostgreSQL job index is empty, `recommend` returns `[]` and `/jobs` displays an honest empty state.

## 2. Live Ingestion Adapters (`ai-service/app/ingestion/`)
- `crawler_service` (`crawler.py`) orchestrates scheduled/admin crawls across `greenhouse`, `lever`, `ashby`, `arbeitnow`, and `remotive` adapters (`base.py` provides bounded retry HTTP JSON fetching; `normaliser.py` strips HTML cleanly, extracts salaries/country/skills, and computes `content_hash`).
- Crawl telemetry is persisted in PostgreSQL `crawl_runs` (`started_at`, `finished_at`, `status`, `jobs_added`, `jobs_updated`, `jobs_unchanged`, `jobs_closed`, `error_count`, `error_summary`) and surfaced via `GET /api/v1/jobs/crawl/health` and the public `/status` page (`GET /api/v1/status`).

## 3. Provenance & Lifecycle Fields (`JobModel` & `jobs` table)
Every job returned by search/recommendation/detail endpoints carries:
- `source`: Upstream feed / ATS source (`greenhouse`, `lever`, `ashby`, `arbeitnow`, `remotive`).
- `status`: Lifecycle state (`active`, `stale` after 24h unseen, `closed` after 72h unseen, or `unknown`).
- `posted_date`: Upstream posting date when supplied by the source (otherwise `None`, rendered as `"Posted date unavailable"`).
- `first_seen_at` / `last_seen_at` / `last_verified_at`: First discovery timestamp and most recent crawler verification timestamp.
- `content_hash`: SHA-256 content digest for change detection and deduplication.

## 4. Hybrid Search & MMR Company Diversification
- `SearchPipelineService` (`ai-service/app/services/search_pipeline.py`) combines query understanding, PostgreSQL dense pgvector search + TSVECTOR full-text search via RRF, optional CrossEncoder reranking, and `mmr_diversify()` (`max_per_company=2`).
- Fixed tuple extraction in `mmr_diversify()` (`ai-service/app/services/reranker.py`) so pipeline 5-tuples `(job, match_result, rrf_score, dense_sim, ce_score)` extract `company` properly instead of collapsing all companies to `""` and capping results at 2 jobs.
- Frontend `jobs/page.tsx` removes fake `0.85` fallback match scores, removes `"Competitive Tech Band"` salary fabrication, and no longer mislabels `preferred_skills` as `"Missing Critical Skills"`.
