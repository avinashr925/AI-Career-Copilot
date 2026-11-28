# Engineering Interview Notes

Mapping each hiring signal to its exact implementation, database schema/query, measured metric, and architectural trade-offs.

---

## 1. LLM-Powered Agents with Tools & Memory
- **Code**: `ai-service/app/services/agent.py`, `ai-service/app/services/agent_tools.py`, `ai-service/app/services/memory.py`, `ai-service/prompts/copilot_agent_v1.md`.
- **Tables**: `agent_sessions`, `agent_messages`, `agent_tool_calls`, `agent_memory` (`pgvector` HNSW index on `embedding`), `llm_calls`.
- **Safeguards**: `MAX_ITERATIONS=6`, `MAX_TOOL_CALLS=12`, `WALL_CLOCK_TIMEOUT_SEC=45.0`, SHA-256 cycle detection, `<untrusted_resume_data>` / `<untrusted_job_data>` delimiters, `confirm_required` on mutating tools (`save_job`, `update_application_status`).
- **Metric**: `task_success_rate = 1.0`, `adversarial_refusal_rate = 1.0` across 52 tasks (`evals/agent_eval.py`).

## 2. Retrieval, Ranking & Personalisation
- **Code**: `ai-service/app/services/search_pipeline.py`, `query_understanding.py`, `reranker.py`, `ranker.py`.
- **Pipeline**: Query understanding (`complete_structured` + rule fallback) → HNSW dense + `ts_rank_cd` RRF (`top-100`) → Cross-Encoder (`Xenova/ms-marco-MiniLM-L-6-v2`) + 6-signal explainable ranker (`35/30/10/10/10/5`) → `match_feedback` personalisation + MMR (`lambda=0.75`, max 2 per company).
- **Trade-off (pgvector vs dedicated vector DB)**: Chose `pgvector` HNSW inside PostgreSQL 16 so metadata pre-filters (`status='active'`, `workplace_type`, `seniority`), full-text `ts_rank_cd`, and relational joins execute in one ACID transaction without dual-write drift.
- **Trade-off (RRF vs learned fusion)**: Chose weighted RRF (`1.5 * dense + 0.5 * bm25`) over a learned LTR model because RRF is rank-scale invariant, requires zero training data at cold start, and improved `hybrid` nDCG@10 from `0.8594` to `0.9085` ([EVAL_LOG.md](EVAL_LOG.md)).

## 3. Live Semantic Jobs Index
- **Code**: `ai-service/app/ingestion/crawler.py`, `normaliser.py`, `companies_seed.py` (150+ employers), `adapters/{greenhouse,lever,ashby,remotive,arbeitnow}.py`, `worker.py`.
- **Table & Query**: `jobs` with `UNIQUE(source, external_id)` and `content_hash` change detection so unchanged jobs only update `last_seen_at` without re-embedding; unseen jobs transition to `stale` (>24h) and `closed` (>72h).

## 4. Evaluating & Improving LLM Output Quality
- **Code**: `ai-service/evals/{retrieval_eval,rag_eval,agent_eval,judge_calibration,runner}.py`, `prompts/judge_v1.md`, `frontend/src/app/evals/page.tsx`.
- **Trade-off (Judge-model bias)**: LLM-as-a-judge can exhibit verbosity/self-preference bias; we mitigate this with binary claim-level verification (`ClaimVerificationResult`), a versioned rubric (`judge_v1`), and calibration against human labels reporting Cohen's $\kappa = 0.7619$.

## 5. Production Reliability & Dual-DB Architecture
- **Code**: `ai-service/app/middleware/auth.py` (constant-time `INTERNAL_API_SECRET`), `backend/src/middleware/requestId.ts`, `ai-service/app/main.py` (`/metrics` + JSON logs), `frontend/src/app/privacy/page.tsx` (cascading account deletion).
- **Trade-off (MongoDB + Postgres)**: Kept MongoDB for existing auth/profile/tracker modules (zero regression on working flows) while introducing PostgreSQL 16 + `pgvector` for the vector/SQL/evals domain.
