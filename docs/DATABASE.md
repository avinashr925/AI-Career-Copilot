# PostgreSQL 16 + pgvector Database Architecture

## Overview

All jobs, vector embeddings, resume chunks, agent sessions/messages/tool calls/memories, match feedback, and evaluation datasets/runs live in **PostgreSQL 16 with `pgvector`**, managed via **async SQLAlchemy 2.0** (`ai-service/app/db/models.py`) and **Alembic** (`ai-service/alembic/versions/0001_initial_pgvector_schema.py`).

MongoDB 7 remains the store for existing auth, user profiles, and job tracker modules.

---

## Schema & Index Justifications

### 1. `companies`
- **Columns**: `id` (UUID PK), `name`, `ats_type`, `board_token`, `careers_url`, `last_crawled_at`
- **Constraints**: `UNIQUE(ats_type, board_token)` prevents duplicate board entries across crawls.
- **Index**: `idx_companies_ats_last_crawled (ats_type, last_crawled_at)` — used by the scheduled crawler to pick the stalest companies per ATS adapter without a full table scan.

### 2. `jobs`
- **Columns**: `id` (UUID PK), `company_id` (FK → `companies.id` ON DELETE SET NULL), `source`, `external_id`, `title`, `location`, `country`, `workplace_type`, `employment_type`, `seniority`, `salary_min/max/currency`, `description_text`, `apply_url`, `posted_at`, `first_seen_at`, `last_seen_at`, `status`, `content_hash`, `extraction_method`, `raw_metadata` (JSONB)
- **Constraints**:
  - `UNIQUE(source, external_id)` enables idempotent `INSERT ... ON CONFLICT DO UPDATE` upserts.
  - `CHECK(status IN ('active', 'stale', 'closed'))` enforces valid lifecycle states.
- **Indexes**:
  - `idx_jobs_active_filters (status, workplace_type, seniority, posted_at)` — supports metadata pre-filtering on active postings sorted by recency.
  - `idx_jobs_company_status (company_id, status)` — supports company-level job lookups and deduplication/diversity queries.
  - `idx_jobs_source_last_seen (source, last_seen_at)` — used by the stale/closed sweep job after each crawl pass.

### 3. `job_chunks`
- **Columns**: `id` (UUID PK), `job_id` (FK → `jobs.id` ON DELETE CASCADE), `chunk_index`, `text`, `embedding vector(384)`, `tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', text)) STORED`
- **Constraints**: `UNIQUE(job_id, chunk_index)` enables idempotent chunk upserts.
- **Indexes**:
  - `idx_job_chunks_embedding_hnsw` (`HNSW` with `m=16, ef_construction=64, vector_cosine_ops`) — fast approximate nearest-neighbor dense retrieval over 384-d `BAAI/bge-small-en-v1.5` embeddings.
  - `idx_job_chunks_tsv_gin` (`GIN` on `tsv`) — fast lexical BM25-style full-text search via `ts_rank_cd`.
  - `idx_job_chunks_job_id` — fast join/cascade lookup by `job_id`.

### 4. `skills` & `job_skills`
- `skills`: `id`, `canonical_name` (`UNIQUE`), `aliases` (`TEXT[]`).
- `job_skills`: composite PK `(job_id, skill_id)`, `required` (bool), plus `idx_job_skills_skill_req (skill_id, required)` for reverse skill-to-job filtering.

### 5. `candidates` & `resume_chunks`
- `candidates`: `id`, `user_ref` (`UNIQUE`), `parsed_profile` (JSONB), `profile_embedding vector(384)`, `updated_at`.
- `resume_chunks`: `id`, `candidate_id` (FK CASCADE), `document_id`, `source_name`, `section`, `chunk_index`, `text`, `embedding vector(384)`, `tsv tsvector` (generated).
  - `idx_resume_chunks_cand_doc (candidate_id, document_id)` — isolates per-candidate RAG queries and fast document re-indexing.
  - `idx_resume_chunks_embedding_hnsw` (`HNSW`) & `idx_resume_chunks_tsv_gin` (`GIN`).

### 6. Agent & Personalisation Tables
- `agent_sessions` (`idx_agent_sessions_cand_updated`), `agent_messages` (`idx_agent_messages_session_created`), `agent_tool_calls` (`idx_agent_tool_calls_session_created`).
- `agent_memory` (`CHECK(kind IN ('preference', 'fact', 'decision'))`, `idx_agent_memory_cand_kind`, `idx_agent_memory_embedding_hnsw`).
- `match_feedback` (`CHECK(signal IN ('save', 'dismiss', 'apply', 'thumbs_up', 'thumbs_down'))`, `idx_match_feedback_cand_created`, `idx_match_feedback_job`).

### 7. Evaluation Tables
- `eval_datasets`, `eval_cases` (`idx_eval_cases_dataset`), `eval_runs` (`idx_eval_runs_dataset_created`), `eval_results` (`idx_eval_results_run_passed`).

---

## 5 Hottest Queries (`EXPLAIN ANALYZE` Verification)

Measured against the live `pgvector/pgvector:pg16` database populated with **13,542 active jobs** (~87,800 `job_chunks` rows) via `scripts/verify_phase_b.py`. All 5 queries use their target indexes with **zero sequential scans**:

```sql
-- 1. Dense HNSW job search with active status & workplace pre-filter
-- Execution Time: 6.536 ms | Uses: idx_job_chunks_embedding_hnsw + jobs_pkey
Limit  (cost=597.71..724.09 rows=20 width=71) (actual time=1.291..6.418 rows=20 loops=1)
  Buffers: shared hit=618 read=184
  ->  Nested Loop  (cost=597.71..142739.18 rows=22495 width=71) (actual time=1.291..6.415 rows=20 loops=1)
        ->  Index Scan using idx_job_chunks_embedding_hnsw on job_chunks jc  (cost=597.41..135832.59 rows=87805 width=43) (actual time=0.977..3.171 rows=21 loops=1)
              Order By: (embedding <=> '[0.01, ...]'::vector)
        ->  Memoize  (actual time=0.003..0.003 rows=1 loops=21)
              ->  Index Scan using jobs_pkey on jobs j  (actual time=0.003..0.003 rows=1 loops=15)
                    Filter: (((status)::text = 'active'::text) AND ((workplace_type)::text = 'remote'::text))

-- 2. Full-text GIN lexical search over job chunks
-- Execution Time: 116.639 ms | Uses: idx_job_chunks_tsv_gin (Bitmap Index/Heap Scan) + jobs_pkey
Limit  (cost=3034.75..3034.88 rows=50 width=59) (actual time=116.619..116.625 rows=50 loops=1)
  ->  Sort  (actual time=116.619..116.621 rows=50 loops=1)
        Sort Method: top-N heapsort  Memory: 37kB
        ->  Nested Loop  (actual time=2.550..116.477 rows=837 loops=1)
              ->  Bitmap Heap Scan on job_chunks jc  (actual time=2.248..48.337 rows=837 loops=1)
                    Recheck Cond: (tsv @@ '''python'' & ''distribut'' & ''system'''::tsquery)
              ->  Index Scan using jobs_pkey on jobs j  (actual time=0.002..0.002 rows=1 loops=837)

-- 3. Per-candidate Resume RAG chunk retrieval
-- Execution Time: 0.011 ms | Uses: candidates_user_ref_key + idx_resume_chunks_cand_doc
Nested Loop  (cost=0.29..16.34 rows=1 width=338) (actual time=0.001..0.001 rows=0 loops=1)
  ->  Index Scan using candidates_user_ref_key on candidates c  (actual time=0.001..0.001 rows=0 loops=1)
  ->  Index Scan using idx_resume_chunks_cand_doc on resume_chunks rc  (never executed)

-- 4. Stale job detection sweep after crawl
-- Execution Time: 0.007 ms | Uses: idx_jobs_source_last_seen
Index Scan using idx_jobs_source_last_seen on jobs  (cost=0.29..8.31 rows=1 width=38) (actual time=0.004..0.004 rows=0 loops=1)
  Index Cond: (((source)::text = 'greenhouse'::text) AND (last_seen_at < (now() - '24:00:00'::interval)))
  Filter: ((status)::text = 'active'::text)

-- 5. Candidate match feedback history for personalisation
-- Execution Time: 0.010 ms | Uses: idx_match_feedback_cand_created
Limit  (cost=9.51..9.52 rows=2 width=106) (actual time=0.005..0.005 rows=0 loops=1)
  ->  Bitmap Heap Scan on match_feedback  (actual time=0.001..0.001 rows=0 loops=1)
        ->  Bitmap Index Scan on idx_match_feedback_cand_created  (actual time=0.000..0.001 rows=0 loops=1)
```

> **Environment Note:** Docker Desktop was not running in the build environment when Phase 1 was authored, so live `EXPLAIN (ANALYZE, BUFFERS)` timings will be captured and appended here once Postgres is booted with the Phase 2 corpus (≥5,000 active jobs).
