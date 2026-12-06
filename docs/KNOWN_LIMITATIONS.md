# Known Limitations & Honest Operational Notes

1. **PostgreSQL + pgvector & Docker Daemon Environment Dependency**:
   - In local environments without a running Docker daemon or native PostgreSQL+pgvector instance, AI-service SQL/pgvector integration tests (`RUN_PG_INTEGRATION=1`) and container image builds cannot execute; automated unit/E2E harnesses in that state rely on `InMemoryAsyncVectorStore` / in-memory session adapters for vector-store operations while production requires live PostgreSQL 16 + pgvector (`alembic upgrade head`).
2. **Scanned PDF OCR Requires System Binaries**:
   - `ai-service/app/services/parser.py` detects image-only scanned PDFs reliably (`ocr_required=True`). Text extraction via OCR executes only when `pdftoppm` (`poppler-utils`) and `tesseract` (`tesseract-ocr`) are installed in the runtime image/host; otherwise the API transparently returns `ocr_required` without fabricating resume text.
3. **LLM Synthesis When Unconfigured / Degraded**:
   - When no valid LLM API key is configured for the active `LLM_PROVIDER` or when the provider circuit breaker opens after 3 consecutive errors, `/api/v1/agent/status` and `/api/v1/status` report `deterministic_fallback` or `partial`. RAG queries still return retrieved resume excerpts and scores deterministically with `groundedness_score = 0.0`, while Agent synthesis reports the exact provider/configuration state.
4. **External Feed & GitHub Rate Limits**:
   - Unauthenticated GitHub API requests are subject to GitHub's 60 req/hr IP limit unless `GITHUB_TOKEN` is configured; `githubParserService` surfaces `rate_limited` / `not_found` / `error` status transparently instead of returning fake metrics.
   - Live job discovery requires initial or scheduled execution of `POST /api/v1/jobs/discovery/crawl` (or `/api/v1/jobs/ingest`) because synthetic startup seeding has been removed.
5. **Redis Rate-Limiter Fallback**:
   - `backend` falls back to memory/skip gracefully if Redis is unavailable locally; multi-instance production deployments should configure `REDIS_URL`.
6. **Backend ML `predictRoleFit` Offline Fallback**:
   - `backend/src/modules/ml/services/recommendation.service.ts` computes local TF-IDF role benchmark similarity (`tfidf` over verified primary-resume skills/text) when queried offline, whereas live personalized job discovery uses `ai-service` dense + hybrid ranking.
