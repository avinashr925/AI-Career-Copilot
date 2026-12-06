# AI Career Copilot

An LLM-powered job-matching and career intelligence platform. It ingests live job postings from public ATS boards, matches candidates using hybrid retrieval, cross-encoder reranking, and personalisation, answers questions about a candidate's resume with cited RAG, and provides a tool-using streaming agent with long-term memory—backed by a built-in evaluation suite.

![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.19-000000?logo=express&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-pgvector-4169E1?logo=postgresql&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue.svg)

---

## Table of Contents

- [Screenshots](#screenshots)
- [Core Capabilities](#core-capabilities)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [Evaluation Suite](#evaluation-suite)
- [Testing & CI](#testing--ci)
- [Repository Layout](#repository-layout)
- [Documentation](#documentation)
- [License](#license)

---

## Screenshots

| Landing Page | Core Capabilities & Live Preview | Workspace Sign-In |
| :---: | :---: | :---: |
| ![Landing Page](docs/screenshots/landing-hero.png) | ![Capabilities Preview](docs/screenshots/landing-capabilities.png) | ![Workspace Login](docs/screenshots/login.png) |

---

## Core Capabilities

### 1. Multi-Source Job Ingestion (`ai-service/app/ingestion/`)
- Adapters for **Greenhouse**, **Lever**, **Ashby**, **Remotive** (rate-limited with a 31 s minimum interval), and **Arbeitnow**, seeded with 150+ employers in `companies_seed.py`.
- `content_hash` change detection so unchanged postings are not re-embedded.
- `last_seen_at` tracking with automatic **stale** (`>24 h` unseen) and **closed** (`>72 h` unseen) lifecycle transitions.
- Daily scheduled crawling via APScheduler (`app/worker.py`).

### 2. Hybrid Search, Reranking & Personalisation (`ai-service/app/services/search_pipeline.py`)
1. **Query understanding**: Structured LLM output with a rule-based fallback.
2. **Hybrid retrieval**: `pgvector` HNSW dense search + PostgreSQL `ts_rank_cd` full-text search fused via Reciprocal Rank Fusion (top 100).
3. **Reranking & scoring**: Cross-encoder rerank (`Xenova/ms-marco-MiniLM-L-6-v2`) combined with a 6-signal explainable ranker (weights `35 / 30 / 10 / 10 / 10 / 5`).
4. **Personalisation & diversity**: Match feedback and long-term memory personalisation with Maximal Marginal Relevance (MMR) diversity.

### 3. Streaming Tool-Using Agent with Memory (`ai-service/app/services/agent.py`)
- **12 tools**: `search_jobs`, `get_job`, `rank_jobs_for_candidate`, `explain_match`, `skill_gap`, `compare_jobs`, `query_resume`, `save_job`, `update_application_status`, `draft_cover_note`, `set_preference`, `recall_memory`.
- **Execution safeguards**: Bounded loop (iteration, tool-call, token, and wall-clock limits), duplicate-call detection, untrusted-data delimiters for job and resume text, explicit confirmation before state-changing tools, and `pgvector` long-term memory (`agent_memory`).
- **SSE streaming**: Emits `token`, `tool_start`, `tool_end`, `citation`, `confirm_required`, `error`, and `done` events.
- **Provider-agnostic `LLMClient`**: Supports **Gemini**, **OpenAI**, and **Anthropic** with native tool calling, Pydantic-validated structured outputs with repair-retry, and per-call token/cost/latency logging (`llm_calls`).

### 4. Grounded Resume RAG (`ai-service/app/services/rag.py`)
- Section-aware resume chunking and constrained synthesis with `[n]` inline citations.
- Explicit `"Not found in your resume."` abstention path when evidence is missing.
- Claim-level LLM-judge faithfulness verification, resume tailoring, and cover-note drafting.

### 5. Evaluation Suite (`ai-service/evals/` & `/evals`)
- Benchmarks for retrieval, RAG, and agent tasks.
- LLM-judge calibration (Cohen's kappa), bootstrap confidence intervals, and an automated CI regression gate.

### 6. Full-Stack Product Features (`backend/` & `frontend/`)
- **Authentication & onboarding**: JWT access/refresh tokens, email verification, password reset, and Google OAuth.
- **Career workspace**: Resume upload and parsing, job discovery, application tracker, career score and skill-gap views, GitHub analysis, mock-interview evaluation, notifications, settings, privacy page, admin view, and `/status` health page.

---

## Architecture

```mermaid
flowchart LR
    Client["Next.js 14 Frontend (:3000)"]
    Gateway["Express + TS Gateway (:4000)\nJWT Auth · Request IDs · Rate Limiting"]
    AIService["FastAPI AI Service (:8000)\nBGE-small · Cross-Encoder · LLMClient · Agent"]
    Worker["APScheduler Worker\nDaily ATS Crawl"]

    Mongo[("MongoDB 7\nUsers · Resumes · Tracker")]
    Redis[("Redis 7\nRate Limiting")]
    PG[("PostgreSQL 16 + pgvector\nJobs · HNSW Chunks · Memory · Evals")]

    Client -->|REST + SSE| Gateway
    Gateway -->|Bearer INTERNAL_API_SECRET| AIService
    Gateway --> Mongo
    Gateway --> Redis
    AIService -->|async SQLAlchemy 2.0| PG
    Worker -->|async SQLAlchemy 2.0| PG
```

**PostgreSQL tables** (`ai-service/app/db/models.py`, Alembic migrations in `ai-service/alembic/versions/`):
`companies`, `jobs`, `job_chunks`, `skills`, `job_skills`, `candidates`, `resume_chunks`, `agent_sessions`, `agent_messages`, `agent_tool_calls`, `agent_memory`, `match_feedback`, `eval_datasets`, `eval_cases`, `eval_runs`, `eval_results`, `crawl_runs`, `llm_calls`.

Index rationale and `EXPLAIN ANALYZE` query plans are documented in [`docs/DATABASE.md`](docs/DATABASE.md).

---

## Quick Start

### Prerequisites

- **Docker Desktop** (running)
- **Node.js** 18+
- **Python** 3.11+
- **LLM API key** from **Gemini**, **OpenAI**, or **Anthropic** *(search, ranking, and the tracker work without a key; chat, structured query understanding, claim-level RAG checks, and LLM-judge evals use one)*

### Setup & Run

```bash
git clone <your-repo-url> && cd AI-Career-Copilot-main

# 1. Generate .env files and shared secrets
make setup

# 2. Add your LLM key to ai-service/.env (GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY)

# 3. Start infrastructure containers, run migrations, seed data, and launch all services
make dev
# Or run the full stack in Docker Compose:
# make docker

# 4. Run the self-check (env, Postgres + pgvector, migrations, Mongo, Redis, services, LLM call)
make doctor
```

Run a one-off crawl to populate the jobs index (the worker also runs daily at `02:00 UTC`):

```bash
cd ai-service && python -m app.worker --once
```

Stop all local processes and containers:

```bash
make stop
```

### Service Endpoints

| Service | URL |
| --- | --- |
| **Frontend** | http://localhost:3000 |
| **Gateway API** | http://localhost:4000/api/v1 |
| **AI Service Docs (OpenAPI)** | http://localhost:8000/docs |

---

## Environment Variables

`make setup` generates the required 32+ character secrets automatically.

| Variable | Service | Purpose |
| --- | --- | --- |
| `INTERNAL_API_SECRET` | `backend`, `ai-service` | Shared bearer secret (min 32 chars). |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | `backend` | Token signing secrets (min 32 chars each). |
| `MONGO_URI`, `REDIS_URL` | `backend` | MongoDB and Redis connection strings. |
| `DATABASE_URL` | `ai-service` | `postgresql+asyncpg://...` connection string with `pgvector` enabled. |
| `LLM_PROVIDER` | `ai-service` | `auto`, `gemini`, `openai`, or `anthropic`. |
| `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | `ai-service` | API key for LLM-powered features. |
| `NEXT_PUBLIC_API_URL`, `BACKEND_URL` | `frontend` | API base path (default `/api/v1`, proxied to the gateway). |
| `SMTP_*`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `backend` | Optional email delivery and Google OAuth. |

---

## Evaluation Suite

Run the evaluation runner locally or trigger the full suite from the `/evals` UI:

```bash
cd ai-service && python evals/runner.py
```

**Datasets** (`ai-service/evals/datasets/`):
- **150** retrieval queries across **20** candidate profiles
- **102** RAG cases across **2** resumes
- **52** agent tasks (including prompt-injection and fabricated-job-ID adversarial cases)
- **20** judge-calibration items (Cohen's kappa `0.76`, `90%` raw agreement)

**Recorded Fast-Mode Benchmark** (`ai-service/data/benchmarks/latest_eval_suite.json`):

| Retrieval Config | nDCG@10 | 95% CI | MRR |
| --- | --- | --- | --- |
| BM25 only | 0.7695 | `[0.690, 0.844]` | 0.747 |
| Dense only | 0.9178 | `[0.847, 0.958]` | 0.928 |
| Hybrid (RRF) | 0.9063 | `[0.836, 0.956]` | 0.911 |
| Hybrid + rerank | 0.8495 | `[0.776, 0.920]` | 0.833 |
| Hybrid + rerank + personalisation | 0.8277 | `[0.753, 0.900]` | 0.817 |

---

## Testing & CI

| Suite | Command | Scope |
| --- | --- | --- |
| **AI Service** | `make test-ai` | 40 `pytest` cases across 15 files (auth, LLM client, ingestion, search, agent, RAG, evals, ranker, parser, taxonomy, vector store, interview) |
| **Gateway** | `make test-backend` | 42 `jest` cases across 14 files |
| **Frontend** | `cd frontend && npx tsc --noEmit && npm run lint && npm run build` | Type-check, lint, and Next.js production build (22 page routes) |
| **End-to-End** | `cd frontend && npm run test:e2e` | 3 Playwright flows in `e2e/critical-flows.spec.ts` |
| **Auth Flow** | `node scripts/test_auth_flow.mjs` | Signup, login, refresh, and protected endpoint verification |
| **Index Verification** | `python scripts/verify_phase_b.py` | Index stats, idempotent re-crawl, stale/closed transitions, `EXPLAIN ANALYZE` |
| **Load Test** | `locust -f ai-service/loadtest/locustfile.py` | Locust load test ([`docs/LOAD_TEST.md`](docs/LOAD_TEST.md)) |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs `pytest`, the eval regression gate, backend type-check and Jest tests, and frontend type-check, lint, and build on pushes to `main` / `staging` and PRs to `main`.

---

## Repository Layout

```text
.
├── ai-service/            # FastAPI service: ingestion, search, agent, RAG, evals, Alembic migrations
│   ├── app/ingestion/     # ATS adapters, crawler, normaliser, company seed
│   ├── app/services/      # llm_client, agent, agent_tools, search_pipeline, reranker, rag, memory
│   └── evals/             # Datasets, runners, judge calibration
├── backend/               # Express + TypeScript gateway: auth, profile, resume, tracker, analytics, admin
├── frontend/              # Next.js 14 app (22 routes) and Playwright E2E specs
├── scripts/               # setup_env.sh, doctor.py, auth-flow and index verification scripts
├── docs/                  # Architecture, database, evals, deployment, and design documentation
├── docker-compose.yml     # Full stack
└── docker-compose.dev.yml # Exposes local database ports for development
```

---

## Documentation

- [`docs/REMEDIATION_AUDIT.md`](docs/REMEDIATION_AUDIT.md) — Production reliability audit, root causes, fixes, and test proofs
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System design and service boundaries
- [`docs/RAG_DESIGN.md`](docs/RAG_DESIGN.md) — Resume chunking, hybrid retrieval (RRF), version isolation, and grounded citations
- [`docs/RESUME_PARSING.md`](docs/RESUME_PARSING.md) — Column-aware PDF/DOCX/TXT extraction, OCR fallback, and canonical profile schema
- [`docs/JOB_DATA_PROVENANCE.md`](docs/JOB_DATA_PROVENANCE.md) — Live ATS ingestion, lifecycle provenance, and MMR diversification
- [`docs/AI_EVALUATION.md`](docs/AI_EVALUATION.md) — Retrieval/RAG evaluation metrics and test isolation scope
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — Environment configuration, migrations, and Compose topology
- [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) — Honest operational constraints and fallback behaviors
- [`docs/DATABASE.md`](docs/DATABASE.md) — Schema, index rationale, and `EXPLAIN ANALYZE` plans
- [`docs/AGENT_DESIGN.md`](docs/AGENT_DESIGN.md) — Tooling, memory, safety limits, and SSE protocol
- [`docs/RETRIEVAL_AND_RANKING.md`](docs/RETRIEVAL_AND_RANKING.md) — Hybrid retrieval, RRF, reranking, and 6-signal scoring
- [`docs/EVAL_LOG.md`](docs/EVAL_LOG.md) — Evaluation methodology and experiment history
- [`docs/INTERVIEW_NOTES.md`](docs/INTERVIEW_NOTES.md) — Engineering design notes

---

## License

This project is licensed under the [MIT License](LICENSE).
