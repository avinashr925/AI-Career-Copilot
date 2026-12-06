# Feature Status Tracker — AI Career Copilot

**Allowed States**: `NOT_STARTED` | `IN_PROGRESS` | `IMPLEMENTED` | `TESTED` | `VERIFIED_IN_STAGING` | `VERIFIED_IN_PRODUCTION` | `BLOCKED_BY_EXTERNAL_CONFIGURATION`

*Verification Summary*:
- `ai-service` pytest (`cd ai-service && ./venv/bin/pytest -v`): **69 passed, 0 failed** (uses `InMemoryAsyncVectorStore` for pgvector unit tests; live external LLM & ATS HTTP calls mocked in unit suite).
- `backend` tsc + lint + Jest (`cd backend && npx tsc --noEmit && npm run lint && npm test`): **16 suites passed, 58 tests passed, 0 failed** (`mongod` v8.0.38 with `wiredTiger`; 0 TS errors, 0 ESLint errors).
- `frontend` tsc + lint + Next.js build (`cd frontend && npx tsc --noEmit && npm run lint && npm run build`): **0 errors, 0 warnings, 26/26 routes compiled**.
- `frontend` Playwright E2E (`e2e/critical-flows.spec.ts` against compiled `node backend/dist/server.js` + `next start` + `mongod` + in-memory FastAPI `ai-service` E2E harness): **2 passed, 0 failed** (covers public routes/status, signup/login/cookie reload, onboarding, resumes, Copilot streamed Markdown + RAG abstention, jobs Kanban, GitHub, interview, and privacy GDPR delete).
- Docker daemon & native PostgreSQL 16+pgvector are not running locally; container compose build and live Postgres SQL integration (`RUN_PG_INTEGRATION=1`) remain `BLOCKED_BY_EXTERNAL_CONFIGURATION` locally.

---

## Module 1: Authentication & User Management

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Register & Email Verification Token | `TESTED` | `/signup`, `/verify-email`, `/login` (resend) | `POST /auth/register`, `POST /auth/verify-email`, `POST /auth/resend-verification` | `authService` | Mongo: `User` | Jest `auth.test.ts`; Playwright E2E | **SMTP** empty locally (`mailer.ts` logs/skips real email delivery in non-SMTP env) |
| Login, Logout & Session Rotation | `TESTED` | `/login`, `useStore.ts`, `api.ts` | `POST /auth/{login,logout,refresh}`, `GET /auth/me` | `authService`, `verifyCsrfOrigin`, `requireAuth` | Mongo: `User`, `RefreshToken` | Jest `auth.test.ts`; Playwright E2E reload persistence | Verified no `accessToken` in `localStorage`; HttpOnly cookie + CSRF double-submit active |
| Forgot & Reset Password | `TESTED` | `/forgot-password`, `/reset-password` | `POST /auth/{forgot,reset}-password` | `authService` | Mongo: `User`, `RefreshToken` | Jest `auth.test.ts` | Invalidates active `tokenVersion` & sessions; **SMTP** needed for outbound mail |
| Google OAuth | `TESTED` | `/login`, `/signup`, `/auth/callback` | `GET /auth/providers`, `GET /auth/google`, `GET /auth/google/callback`, `POST /auth/google` | `authService.loginWithGoogle`, `loginWithGoogleCode` | Mongo: `User`, `RefreshToken` | Jest `auth.test.ts` (mocked Google OAuth2Client); Playwright E2E `/auth/callback` error handling | Local `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` configured in `backend/.env` & `.env`; full live interactive consent flow requires browser sign-in against Google Console |
| Account Settings & Session Revocation | `TESTED` | `/settings` | `GET /settings`, `PATCH /settings/preferences`, `GET /settings/usage`, `DELETE /settings/sessions/:id` | `settingsService`, `llmQuota` | Mongo: `User`, `RefreshToken`; Redis | Jest `settings.test.ts` | Preferences (`theme`, alert flags) now persist to `User.preferences` |
| Account Deletion (GDPR) | `TESTED` | `/privacy` | `DELETE /settings/account` | `settingsController.deleteAccount` | Mongo (all), Disk, Redis, Postgres | Jest `settings.test.ts`; Playwright E2E deletion flow | Cleans all user collections, disk uploads dir, Redis quota keys, cookies, & `ai-service` cascade |
| RBAC & Admin Console | `TESTED` | `/admin` | `GET /admin/*`, `PATCH /admin/users/:id/role`, `POST /admin/crawl-trigger` | `adminService`, `requireRole("admin")` | Mongo: `User`, `AuditLog`, etc.; Postgres | Jest `admin.test.ts`, `securityPhase2.test.ts`; `test_auth.py` | Admin guard on both API & client `AuthGuard`/`Sidebar`; live metrics only (no fake telemetry) |

## Module 2: Smart Onboarding

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Multi-step Onboarding & Resume Prepopulate | `TESTED` | `/onboarding` | `POST /profile/onboarding/resume`, `PATCH /profile/onboarding/{role,companies,preferences}` | `profileService`, `resumeService` | Mongo: `User`, `Resume` | Jest `profile.test.ts`; Playwright E2E | Prepopulates editable AI-extracted skills/education/contact without fabricating missing values |
| Profile Management | `TESTED` | `/profile` | `GET /profile/me`, `PATCH /profile/basic` | `profileService` | Mongo: `User` | Jest `profile.test.ts` | Exposes academic/career/work-mode/location fields; resume delete no longer resets completed onboarding |

## Module 3: AI Resume Intelligence

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Resume Upload & Parsing (PDF/DOCX/TXT) | `TESTED` | `/resumes` | `POST /resumes/upload` | `resumeService`, `resumeParserService` | Mongo: `Resume`, Disk; AI: `/resumes/parse` | Pytest `test_parser.py` (4 passed); Jest `resume.test.ts`, `securityPhase2.test.ts` | Magic-byte DOCX `[Content_Types].xml`/`word/` & TXT checks; scanned PDF `ocr_required` flag |
| Resume Version Management & Comparison | `TESTED` | `/resumes` | `GET/DELETE /resumes/*`, `PATCH /resumes/:id/{primary,sections}`, `POST /resumes/compare`, `GET /resumes/:id/download` | `resumeService`, `resumeComparisonService` | Mongo: `Resume`; Postgres: `resume_chunks` | Jest `resume.test.ts`, `securityPhase2.test.ts`; Playwright E2E | `DELETE` cleans pgvector chunks; `PATCH sections` Zod validated; version diff & download wired |
| Compatibility Diagnostics & Report | `TESTED` | `/analysis` | `POST /analysis/run/:resumeId`, `GET /analysis/:resumeId(/report)` | `analysisService`, `analysisEngineService` | Mongo: `ResumeAnalysis`, `Resume` | Jest `analysis.test.ts` | Mock `88` fallback removed; transparent `scoringMethodology` & `?targetRole=` selector added |
| Job-Specific Resume Tailoring & Cover Note | `IMPLEMENTED` | `/resumes` (Tailor), `/jobs` (Cover Note) | `POST /resumes/:id/tailor`, `POST /jobs/discovery/:jobId/cover-note` | `resumeService`, `aiClientService` | AI: `POST /rag/tailor`, `POST /rag/cover-note` | Route wiring & prompt injection delimiters verified | Live LLM execution depends on external Gemini/OpenAI network access outside sandbox |

## Module 4: Real-Time Job Discovery

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Scheduled ATS Ingestion (Greenhouse, Lever, Ashby, Arbeitnow, Remotive) | `TESTED` | `/admin`, `/status` | `POST /jobs/discovery/ingest`, `POST /admin/crawl-trigger`, `GET /admin/crawl-health`, `GET /api/v1/status` | `jobsDiscoveryController`, `adminController` | Postgres: `companies`, `jobs`, `job_chunks`, `crawl_runs`; AI: `crawler.py` | Pytest `test_ingestion.py` (4 passed with mock transport); Jest `securityPhase2.test.ts` | Fixed `crawl/health` `summary_metrics` crash & URL-encoded `board_token`; live network crawl requires non-sandbox env |
| Hybrid Job Search & Filtering | `TESTED` | `/jobs`, `/` | `GET /jobs/discovery/preview`, `POST /jobs/discovery/search`, `GET /jobs/discovery/:jobId` | `jobsDiscoveryController` | Postgres: `jobs`, `job_chunks`, `skills` | Pytest `test_search_pipeline.py` (5 passed); Jest `securityPhase2.test.ts` | Unshadowed `/preview`; `search_jobs` wired to 5-stage `search_pipeline` with chunk deduplication |

## Module 5: AI Job Recommendation Engine

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Multi-Signal Personalised Job Ranking | `TESTED` | `/dashboard`, `/jobs` | `GET /jobs/discovery/recommend`, `POST /jobs/discovery/feedback` | `jobsDiscoveryController`, `resumeService` | Mongo: `Resume`; Postgres: `jobs`, `job_chunks` | Pytest `test_ranker.py` (1 passed), `test_search_pipeline.py` | Removed hardcoded controller roles/experience; fixed `ranker.py` explanation & batched embeddings |
| Offline IR Ranking Benchmarks | `TESTED` | `/evals` | `GET /evaluation/suite`, `POST /evaluation/suite/run`, `GET /ml/metrics` | `evaluationController`, `recommendationService` | Postgres: `eval_datasets`, `eval_runs`; AI: `evals/runner.py` | Pytest `test_evals_suite.py` (4 passed), `test_evaluation.py` (1 passed); Jest `ml.test.ts` (2 passed) | Admin-gated `POST`; FE uses `120s` timeout; stratified `--fast` RAG eval sampling; `judge_calibration` reads 40-item dataset |

## Module 6: AI Career Copilot Agent

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| 12-Tool Streaming Agent, Sessions & Confirm Gate | `TESTED` | `/copilot` | `POST /agent/chat`, `POST /agent/chat/stream`, `POST /agent/confirm`, `GET/POST/DELETE /agent/sessions`, `GET /agent/status`, `GET /agent/tools` | `agentController`, `llmQuota` | Postgres: `agent_*`, `llm_calls`, `jobs`, `resume_chunks`; Mongo: `JobApplication`; Redis | Pytest `test_agent.py` (6 passed), `test_llm_client.py` (8 passed), `test_prompt_injection.py` (7 passed); Playwright E2E Markdown & RAG | Persisted session CRUD, Markdown rendering via `<MarkdownRenderer />`, circuit breaker & strict explicit `LLM_PROVIDER` checks |
| Long-Term Agent Memory | `TESTED` | `/settings`, `/copilot` | `GET/DELETE /agent/memories` | `agentController` | Postgres: `agent_memory` | Pytest `test_agent.py`, `test_prompt_injection.py`, `test_auth.py` | Enforces `X-User-Id` isolation & invalid UUID 400 handling; pooled `httpx.AsyncClient` in `llm_client.py` |

## Module 7: Advanced RAG System

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Resume Chunking, Hybrid Retrieval, Groundedness & Citations | `TESTED` | `/copilot` | `POST /rag/query`, `POST /rag/index`, `GET/DELETE /rag/history` | `ragEngineService`, `resumeQueueService` | Mongo: `RagChat`, `Resume`; Postgres: `resume_chunks`, `candidates` | Pytest `test_rag.py` (6 passed), `test_search_pipeline.py`; Jest `rag.test.ts`; Playwright E2E RAG & abstention | Section-aware chunker, hybrid dense+TSVECTOR RRF, document_id isolation, validated `[n]` citations & synchronous `indexingStatus` tracking |

## Module 8: Skill Gap Analysis & Learning Roadmap

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Skill Gap Engine & Persistent Roadmap | `TESTED` | `/career`, `/dashboard` | `GET /career/{score,skill-gap,roadmap,salary-insights}`, `PATCH /career/roadmap/milestone`, `GET /ml/predict-fit` | `careerIntelligenceService`, `recommendationService` | Mongo: `User`, `Resume`, `CareerRoadmapProgress`, `InterviewSession` | Jest `career.test.ts`, `ml.test.ts` | Wired `?role=` selector & milestone checkboxes; `/dashboard` displays real `skillGap` data with zero hardcoded fallbacks |

## Module 9: AI Mock Interview Platform

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Sessions, LLM/Rubric Evaluation, Timer & History | `TESTED` | `/interview` | `POST /interview/start`, `POST /interview/:id/answer`, `GET /interview/sessions(/*)` | `interviewService`, `interview_eval.py` | Mongo: `InterviewSession`; AI: `/interview/evaluate` | Pytest `test_interview.py` (3 passed); Jest `interview.test.ts`; Playwright E2E | Added `evaluate_interview_answer_async` with behavioral/HR STAR rubric; fixed FE `feedback.*` mapping, added timer & history panel |

## Module 10: Application Tracker

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Kanban + List Tracker | `TESTED` | `/jobs` | `GET/POST/PATCH/DELETE /jobs` | `jobTrackerService` | Mongo: `JobApplication` | Jest `jobTracker.test.ts`, `securityPhase2.test.ts`; Playwright E2E | Fixed pre-settlement fake toast; added `oa`/`accepted`/`archived` columns + List View + ReDoS `$regex` escape + pagination clamp |

## Module 11: GitHub Profile Intelligence

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Public GitHub Repo & Profile Analysis | `TESTED` | `/github` | `GET /github/analysis`, `POST /github/sync` | `githubParserService` | Mongo: `User`; Ext: GitHub REST API | Jest `github.test.ts` | Removed synthetic repos & fake security scans; Light Mode contrast fixed; **`GITHUB_TOKEN` optional** (unauthenticated public rate limit applies) |

## Module 12: Personalized Career Dashboard

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| Live Telemetry Dashboard | `TESTED` | `/dashboard` | `GET /resumes/primary`, `GET /jobs/discovery/recommend`, `GET /jobs`, `GET /career/skill-gap`, `GET /analytics/overview` | Multiple | Mongo & Postgres | Jest `analytics.test.ts`; Playwright E2E reload flow | Removed hardcoded `88`, fake skills/gaps, and fabricated analytics timeline |

## Module 13: Notifications & Reminders

| Feature | State | Frontend | API Endpoint | Backend Service | DB / AI Deps | Tests & Result | Outstanding Defects & Config |
|---|---|---|---|---|---|---|---|
| In-App Notifications, Reminders & Preferences | `TESTED` | `/notifications`, `Header.tsx`, `Settings` | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/{read-all,:id/read}` | `notificationService` | Mongo: `Notification` | Jest `notification.test.ts` | Removed auto-seeded welcome alerts & FE mock fallback; wired real unread badge & interview reminder sync; **SMTP** empty for email |

---

## Infrastructure & Deployment Readiness

| Component | State | Verification | Notes |
|---|---|---|---|
| Docker & Compose Topology | `IMPLEMENTED` | Static config inspection + local compiled build test | `docker-compose.yml` hardened (`ai-service` internal-only, `backend_uploads` volume, runtime proxy `/api/v1/[...path]`, `resolve-aliases.js`); Docker daemon not running locally so full `docker compose up` runtime is `BLOCKED_BY_EXTERNAL_CONFIGURATION` here |
| PostgreSQL + pgvector & Alembic Migrations | `IMPLEMENTED` | Pytest (`test_vector_store.py`) + Alembic schema inspection | `psql` & Postgres server not installed natively locally; migrations updated (`0003_llm_calls.py` server defaults) |
