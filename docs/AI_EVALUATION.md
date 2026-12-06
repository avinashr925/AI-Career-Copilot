# AI Evaluation & Telemetry

## 1. Offline RAG Evaluation (`ai-service/evals/rag_eval.py`)
Evaluates chunking, hybrid retrieval, grounded generation, citation filtering, and unanswerable abstention against `ai-service/evals/datasets/rag_benchmark.json`:
- `retrieval_hit_rate` / `recall_at_k`
- `mrr` (Mean Reciprocal Rank over ranked evidence)
- `ndcg` (Normalized Discounted Cumulative Gain over ranked evidence)
- `citation_precision` & `citation_recall`
- `answer_correctness` & `answer_faithfulness`
- `abstention_accuracy` (verifies unanswerable questions produce `"Not found..."` rather than hallucinated claims)

In headless CI without live LLM API keys (`llm_judge_active: false`), retrieval, RRF ranking, abstention, and deterministic excerpt fallback metrics are evaluated; full LLM synthesis and claim-level faithfulness judging run when `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` is configured.

## 2. Retrieval & Ranking Benchmark (`ai-service/evals/`)
`evals/runner.py` benchmarks dense/hybrid search ranking against benchmark queries and checks for regressions in CI (`--fast` mode on feature branches, full mode on `main`).

## 3. Unit & Integration Verification Scope
- **Python (`ai-service`)**: `pytest -v` exercises parser fixtures (TXT, scanned PDF, corrupt PDF, 1-page, 2-page multi-degree, 2-column PDF, employment gaps/unusual dates, DOCX), hybrid RAG indexing/retrieval/citation validation/abstention/isolation/deletion, LLM client model validation/no-silent-fallback/circuit-breaker, agent tool confirmation/session persistence, ATS ingestion adapters via `httpx.MockTransport`, MMR diversification, and auth/prompt-injection guards. Unless `RUN_PG_INTEGRATION=1` with a live PostgreSQL+pgvector database is set, vector store calls use `InMemoryAsyncVectorStore` in `tests/conftest.py`.
- **Node.js (`backend`)**: Jest suite uses `MongoMemoryServer` and `supertest` to exercise Express routes, Zod validation, cookie/CSRF auth, resume versioning, job tracker CRUD, interview sessions, analytics, and circuit-breaker logic. External AI/GitHub network calls are unexercised in offline unit tests unless live services are attached.
- **Frontend (`frontend`)**: Next.js TypeScript check (`tsc --noEmit`), ESLint (`next lint`), production build (`next build`), and Playwright Chromium E2E (`e2e/critical-flows.spec.ts`).
