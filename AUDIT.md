# Repository Engineering Audit — AI Career Copilot

**Audit Date**: December 5, 2026
**Scope**: Full-stack inspection of `frontend/` (Next.js 14 + React + TypeScript + Tailwind), `backend/` (Node.js + Express + TypeScript + MongoDB + Redis), `ai-service/` (Python + FastAPI + SQLAlchemy + PostgreSQL/pgvector + FastEmbed + Gemini), `scripts/`, CI/CD, and Docker configuration.

---

## 1. Executive Summary & Baseline Verification

AI Career Copilot already contains substantial real engineering (Alembic + pgvector HNSW/GIN schema, FastEmbed `bge-small-en-v1.5`, cross-encoder reranking, ATS adapters, 12-tool agent orchestrator, JWT auth with RefreshToken rotation, and 18+ Next.js routes). However, an end-to-end inspection reveals **critical security gaps, disconnected pipelines, frontend/backend contract mismatches, no-op agent tools, and leftover mock/hardcoded fallbacks** that prevent it from operating reliably as a production SaaS.

### Baseline Tooling & Test Execution Status (Observed)
- **`ai-service` pytest (`cd ai-service && ./venv/bin/pytest -v`)**: **44 passed, 0 failed** (uses `InMemoryAsyncVectorStore` test double for pgvector; does not exercise live Postgres/pgvector or live external APIs).
- **`backend` TypeScript (`npx tsc --noEmit`) & ESLint (`npm run lint`)**: **0 errors**, 6 unused-variable warnings (`aiClient.service.ts`, `analysis.service.ts`, `analytics.service.ts`, `ragEngine.service.ts`, `resumeComparison.service.ts`, `resumeParser.service.ts`).
- **`backend` Jest (`npm test`)**: **Blocked in current setup** — `backend/src/modules/auth/__tests__/setup.ts` calls `MongoMemoryServer.create()`, which attempts to download MongoDB 6.0.14 (blocked in offline sandbox) and defaults to `storageEngine: "ephemeralForTest"` (removed in local `/opt/homebrew/bin/mongod` v8.0.38). With `MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod` and `storageEngine: "wiredTiger"`, `MongoMemoryServer` boots cleanly in <2s.
- **`frontend` TypeScript (`npx tsc --noEmit`) & ESLint (`npm run lint`)**: **0 errors, 0 warnings**.
- **`frontend` Playwright E2E (`e2e/critical-flows.spec.ts`)**: Only 3 smoke tests exist, **2 of 3 are broken** against current UI/routes (asserts removed landing copy `"Built for verifiable AI engineering"` and expects `/evals` to render unauthenticated despite `AuthGuard` redirecting to `/login`).
- **Local Services / Docker**: No services running on ports `3000`, `4000`, `8000`, `5432`, `6379`, `27017` at audit time; Docker daemon is not running in this environment.
- **Configured External Credentials**: `GEMINI_API_KEY` is set; `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SMTP_*`, `GITHUB_TOKEN`, `SENTRY_DSN` are empty.

---

## 2. Detailed Audit by Category

### 2.1 Existing Working Features
1. **Core JWT Auth & Email/Password Lifecycle** (`backend/src/modules/auth/*`): Registration, bcrypt password hashing, login, `/auth/me`, forgot/reset password tokens (SHA-256 hashed), email verification token verification, and `RefreshToken` TTL persistence.
2. **Real PostgreSQL + pgvector Schema & Migrations** (`ai-service/app/db/models.py`, `alembic/versions/0001..0003`): 16 normalized tables with HNSW (`m=16, ef_construction=64, vector_cosine_ops`) and persisted `TSVECTOR` GIN indexes.
3. **Real Document Parsing & Skill Taxonomy** (`ai-service/app/services/parser.py`, `taxonomy.py`): `pypdf`, `python-docx`, scanned-PDF detection (`is_scanned`, `ocr_required`), and canonical skill extraction.
4. **Live ATS Ingestion Adapters** (`ai-service/app/ingestion/adapters/*`): Greenhouse, Lever, Ashby, Arbeitnow, Remotive adapters, HTML cleaning, currency/salary normalization, and 150+ seeded companies.
5. **FastEmbed Embeddings & Reranker** (`ai-service/app/services/embeddings.py`, `reranker.py`): Real `BAAI/bge-small-en-v1.5` (384-dim) embeddings and cross-encoder scoring.
6. **LLM Client with PII Redaction, Retries & Cost Logging** (`ai-service/app/services/llm_client.py`): Supports Gemini, OpenAI, and Anthropic with structured JSON repair and `llm_calls` cost logging.
7. **Redis LLM Quota & Circuit Breakers** (`backend/src/middleware/llmQuota.ts`, `utils/circuitBreaker.ts`, `utils/redis.ts`): Per-user RPM and daily token tracking in Redis; `opossum` circuit breakers around agent chat/stream.
8. **MongoDB Job Tracker CRUD** (`backend/src/modules/job-tracker/*`): Full authenticated CRUD scoped by `userId`.
9. **Settings & Active Sessions View** (`backend/src/modules/settings/*`): Lists active `RefreshToken` sessions and revokes individual sessions.

### 2.2 Partially Implemented Features
1. **Onboarding & Profile** (`frontend/src/app/onboarding`, `profile`, `backend/src/modules/profile/*`):
   - Step counts disagree (`User.model.ts` allows `0..5`, `profile.service.ts` uses `TOTAL_STEPS = 4`).
   - `onboarding` uploads resume to `User.onboarding.resumeFile` via `/profile/onboarding/resume`, **not** the `Resume` collection (`/resumes/upload`), leaving `/resumes`, `/dashboard`, `/analysis`, `/career` with no `Resume` record after onboarding.
   - `ProfilePage` sends `targetRole`, `experienceLevel`, `careerGoals`, `targetCompanies`, `githubUsername`, `linkedinUrl`, `portfolioUrl` to `PATCH /profile/basic`, which `updateBasicProfileSchema` silently strips.
   - Onboarding lacks academic fields required by Module 2 (college/university, degree, branch, graduation year, current academic year, CGPA/GPA, programming languages, remote/on-site, internship vs full-time).
2. **Resume Management & Tailoring** (`backend/src/modules/resume/*`, `frontend/src/app/resumes`, `ai-service/app/services/rag.py`):
   - Version history, primary toggle, download, and comparison exist in backend, but `PATCH /resumes/:id/sections` validation schema is unwrapped (`validate()` ignores it, passing `req.body` unvalidated).
   - Job-specific resume tailoring (`POST /api/v1/rag/tailor`) and cover note drafting (`POST /api/v1/rag/cover-note`) exist in `ai-service` but have **no backend gateway route and no frontend UI**.
3. **AI Copilot & Persistent Chat** (`frontend/src/app/copilot`, `backend/src/modules/agent/*`, `rag/*`, `ai-service/app/services/agent.py`):
   - SSE streaming works end-to-end, and memories (`GET/DELETE /agent/memories`) work.
   - However, `ai-service` `agent_sessions`, `agent_messages`, and `agent_tool_calls` tables are **never written** (`_log_tool_call` is dead code); frontend mixes `rag/history` and `agent/chat/stream` in one broken `localMessages` state.
4. **Authentication & Verification**:
   - `POST /api/v1/auth/google` exists on backend, **absent** on frontend.
   - `requireVerifiedEmail` middleware exists (`backend/src/middleware/auth.ts`) but is **unused**; no resend-verification email endpoint exists.
   - Refresh token reuse detection (`auth.service.ts:152-156`) is unreachable because `stored.revoked` is checked first (`line 147`).
5. **Skill Gap & Learning Roadmap** (`backend/src/modules/career/*`, `frontend/src/app/career`):
   - Static 6-company skill matrix and 4-phase template; ignores `selectedRole` dropdown on `/career`; lacks personalized weekly schedule, milestones, progress persistence, and live job-demand comparisons.
6. **Notifications** (`backend/src/modules/notification/*`, `frontend/src/app/notifications`):
   - Model/routes exist, but `Header.tsx` badge never fetches unread count, `PATCH /notifications/:id/read` is unused in UI, and backend auto-inserts 2 fake welcome notifications whenever empty.
7. **GitHub Intelligence** (`backend/src/modules/github/*`, `frontend/src/app/github`):
   - Fetches public `/users/:u/repos` when configured, but fabricates quality scores, test coverage, security scans, and synthetic repos when rate-limited or unconfigured.

### 2.3 Broken Features
1. **Public Job Preview Shadowed (`GET /api/v1/jobs/discovery/preview`)**: `app.ts` mounts `jobTrackerRoutes` (`/api/v1/jobs`, which applies `router.use(requireAuth)`) *before* `jobsDiscoveryRoutes` (`/api/v1/jobs/discovery`), causing unauthenticated landing-page preview calls to fail with `401`.
2. **`GET /api/v1/jobs/crawl/health` 500 Crash**: `ai-service/app/ingestion/crawler.py:453` accesses `latest_eval.metrics`, whereas `EvalRun` defines `summary_metrics`, throwing `AttributeError` whenever `eval_runs` has rows.
3. **`DELETE /api/v1/agent/memories/:memoryId` 500 Crash**: `ai-service/app/services/memory.py:144` passes unvalidated string to `uuid.UUID(memory_id)`, raising unhandled `ValueError` (HTTP 500).
4. **Resumes Page Field Mismatches (`frontend/src/app/resumes/page.tsx`)**: Reads `fileName`, `uploadedAt`, `sections.length`, `extractedText` while backend returns `fileMeta.originalName`, `fileMeta.uploadedAt`, `parsedSections` (object), `rawText` — producing missing filenames, `"Invalid Date"`, hardcoded `4` sections, and missing text preview.
5. **Interview Rubric UI Completely Dead (`frontend/src/app/interview/page.tsx`)**: Reads `rubric_scores` (`concept_coverage`, `tradeoff_analysis`, etc.), `trade_offs_detected`, `actionable_recommendations` while backend `InterviewSession` saves `feedback` (`technicalAccuracy`, `communicationClarity`, `solutionEfficiency`, `starFrameworkScore`, `strengths`, `improvements`). Rubric cards never render.
6. **Onboarding & Resumes Hardcoded `http://localhost:4000`**: `onboarding/page.tsx:81`, `profile/page.tsx:125`, `resumes/page.tsx:106`, `copilot/page.tsx:56` bypass `apiFetch` / Next.js proxy with hardcoded `http://localhost:4000/api/v1` and raw `fetch`, breaking Docker/staging/prod and skipping 401 refresh.
7. **Profile Resume Deletion Locks User Out**: Deleting onboarding resume on `/profile` resets `onboarding.completed = false`, causing `AuthGuard` to kick user back to `/onboarding`.
8. **Copilot "New Conversation" Resets Immediately**: Clearing `localMessages` triggers `useEffect` (`localMessages.length === 0`) to repopulate old `/rag/history` messages.
9. **Evals Run Aborted at 15s**: `evals/page.tsx:16` uses `apiFetch` default 15s timeout for an endpoint configured for 120s on backend.
10. **`/status` & `/privacy` Blocked by `AuthGuard`**: Neither route is in `PUBLIC_ROUTES`, breaking unauthenticated `/status` health visibility and privacy policy access.
11. **Mobile Sidebar Unusable**: `Sidebar.tsx` renders fixed `w-64` without responsive drawer/toggle, eating 65–80% of mobile viewports.

### 2.4 Mock Implementations
1. **Agent Tools `save_job` & `update_application_status`** (`ai-service/app/services/agent_tools.py:273-301`): Return `{"status": "saved"}` / `{"status": "updated"}` when `confirmed=True` without writing to PostgreSQL or MongoDB or verifying `job_id` exists.
2. **Backend Resume Fallback Parser** (`backend/src/modules/resume/services/resumeParser.service.ts:110-127`): Injects fake `"Software Engineer"`, `"Engineering Organization"`, `"B.S. in Computer Science"`, `"2022"`, `"2024"` if AI service fails; uses `buffer.toString("utf-8")` on binary PDFs.
3. **AI Service Education/Experience Fallback** (`ai-service/app/services/candidate_extractor.py:151-152,197-219`): `parse_education_blocks` always fabricates `"B.S. in Computer Science"` at `"Accredited University"` even when no education section exists; `years_of_experience` adds flat `1.5` per block.
4. **GitHub Fake Repos & Security Report** (`backend/src/modules/github/services/githubParser.service.ts:73-146`): Fabricates 2 repositories (`*-career-copilot`, `*-vector-engine`), `testCoverageEstimate`, `codeQualityScore`, and `"Zero hardcoded credentials detected"`.
5. **Interview Heuristic Scorer** (`ai-service/app/services/interview_eval.py`) & **Backend Fallback** (`interview.service.ts:114-129`): Substring keyword check against only 3 hardcoded rubrics with score floors (`>=30`, `>=25`, `>=50`), allowing keyword-stuffed gibberish to score 70+; backend returns Big-O feedback even for behavioral interviews.
6. **Agent Eval Offline Mode & Judge Calibration** (`ai-service/evals/agent_eval.py:126-175`, `judge_calibration.py:31-43`): Offline `agent_eval` bypasses `LLMAgentOrchestrator` to force 100% pass; `run_judge_calibration()` returns hardcoded 20-item arrays (`kappa=0.7619`).

### 2.5 Hardcoded Data
1. **Frontend**: `dashboard/page.tsx` (`match_score || 88`, hardcoded `["Go", "Kubernetes", "PostgreSQL", "Redis"]`, hardcoded skills & `"High-Priority Gaps"` ignoring fetched `skillGap`); `analysis/page.tsx` (hardcoded `atsScore: 88` mock report on loading/error); `notifications/page.tsx` (hardcoded 2 mock notifications on loading/error); `page.tsx` (hardcoded `"13,542 Live Jobs Indexed"` and static `seed-001` / `92% Overall` preview cards); `jobs/page.tsx` (`0.85` fallback similarity).
2. **Backend**: `admin.service.ts:52-72` (fake `auditLogs` and synthetic `aiPerformance` numbers `totalUsers * 1250 + 15000`, `modelAccuracy: 0.948`); `analytics.service.ts` (fabricated 4-week `progressTimeline` and `peerAverage: 72`); `analysisEngine.service.ts` (4 static keyword maps, fake `"Bachelor of Science"` fallback); `careerIntelligence.service.ts` (6 companies, static roadmap, `githubScore = 88`); `notification.service.ts` (auto-seeded welcome alerts); `settings.service.ts` (hardcoded preferences); `agent.controller.ts` & `jobsDiscovery.controller.ts` (hardcoded `preferred_roles`, `experience_level: "entry"`, `years_of_experience`).
3. **AI Service**: `job_ingestion.py` (`REAL_ENGINEERING_JOBS` 8-job fallback seeded on empty DB); `evaluator.py` (5 hardcoded queries); `query_understanding.py` (11 hardcoded cities); `llm_client.py` (speculative model names like `gemini-3.1-flash-lite`, `gpt-5-mini`, `claude-haiku-5-5`).

### 2.6 Missing API Integrations
1. **5-Stage `search_pipeline.py` Disconnected**: `POST /api/v1/jobs/search` in `ai-service/app/api/v1/jobs.py` calls old `vector_store.search_jobs()`, bypassing `search_pipeline.search()` (query understanding, RRF hybrid search, cross-encoder reranking, personalisation, MMR diversity).
2. **Backend `jobsDiscovery` Missing Endpoints**: No endpoint to get single live job details (`GET /jobs/discovery/:jobId`), record match feedback (`POST /jobs/discovery/feedback`), save/bookmark a discovered job directly, or tailor resume / draft cover note via backend (`POST /resumes/:id/tailor`, `POST /jobs/discovery/:jobId/cover-note`).
3. **Backend `ml` Disconnected from AI Service**: `GET /api/v1/ml/predict-fit` runs legacy local TF-IDF (`vectorizerService`); `GET /api/v1/ml/metrics` calls `runEvaluation(3)` (mutating/slow) instead of `getLatestEvaluation()`.
4. **Backend `analysis` Disconnected from AI Service**: Runs local regex heuristic instead of leveraging AI service / canonical skill taxonomy + LLM critique.
5. **Frontend Missing Integrations**: Google OAuth (`POST /auth/google`), single notification mark-read (`PATCH /notifications/:id/read`), unread count in `Header`, `GET /interview/sessions` history, `GET /admin/llm-costs`, `GET /settings/usage`, `GET /career/salary-insights`, `POST /analysis/run/:resumeId`, `PATCH /resumes/:id/sections` & `POST /resumes/compare`, `GET /jobs/discovery` pagination/sorting/date filters.

### 2.7 Missing Database Operations
1. **Dead Agent Persistence Tables**: `agent_sessions`, `agent_messages`, `agent_tool_calls` in Postgres are never written or queried.
2. **Dead Candidate Profile Columns**: `candidates.parsed_profile` and `candidates.profile_embedding` in Postgres are never populated/queried.
3. **Agent Tools Missing Persistence**: `save_job` and `update_application_status` do not write to `match_feedback` or `JobApplication`.
4. **Settings Preferences Not Persisted**: `User` model has no `preferences` (`theme`, `notifications`, `weeklyReport`) subdocument/update route.
5. **Learning Roadmap Progress Not Persisted**: No collection/table tracks completed milestones or study tasks.
6. **Incomplete Account Deletion**: `DELETE /api/v1/settings/account` omits `ResumeAnalysis`, `InterviewSession`, `Notification`, disk files (`uploads/resumes/<userId>`), Redis quota keys, and `llm_calls` / `Candidate` verification on failure.
7. **Delete Resume Missing AI Cleanup**: `DELETE /api/v1/resumes/:id` deletes MongoDB `Resume` and disk file, but **never deletes `resume_chunks` in Postgres/pgvector** (leaving stale embeddings in RAG!).
8. **Missing Indexes**: `ResumeAnalysis` lacks unique `{ resumeId: 1, userId: 1 }`; `JobApplication` lacks `{ userId: 1, status: 1, createdAt: -1 }`.

### 2.8 Frontend/Backend Mismatches
| Area | Frontend Expectation | Backend Actual | Impact |
|---|---|---|---|
| Onboarding Resume | `POST http://localhost:4000/api/v1/profile/onboarding/resume` | Relative proxy `/api/v1/resumes/upload` vs `/profile/onboarding/resume` | Fails off-localhost; no `Resume` doc created |
| Profile Basic Save | Sends `targetRole`, `experienceLevel`, `careerGoals`, `targetCompanies`, `githubUsername`, `linkedinUrl`, `portfolioUrl` | `updateBasicProfileSchema` omits all 7 fields | Silent data loss with fake success banner |
| Profile Resume Tab | Reads `user.onboarding.resume` | Backend stores `user.onboarding.resumeFile` | Never displays uploaded resume |
| Resumes List/Inspect | Reads `fileName`, `uploadedAt`, `sections.length`, `extractedText` | Backend returns `fileMeta.originalName`, `fileMeta.uploadedAt`, `parsedSections` (obj), `rawText` | Missing names, `"Invalid Date"`, hardcoded `4`, missing text |
| Interview Feedback | Reads `rubric_scores.*`, `trade_offs_detected`, `actionable_recommendations` | Backend returns `feedback.{technicalAccuracy, ...}`, `strengths`, `improvements` | Detailed rubric cards never render |
| Jobs Tracker Kanban | 5 columns (`wishlist`..`rejected`) | Backend supports `accepted` & `archived` too | Accepted/archived apps disappear from Kanban |
| Jobs Save Toast | Sets `saveSuccessMsg` synchronously before `mutate` resolves | Async mutation may fail | False success toast on backend failure |
| Career Role Selector | Local `selectedRole` dropdown | `GET /career/*` ignores query params | Dropdown does nothing |
| Evals Timeout | `apiFetch` 15s default timeout | `aiClient.runEvalSuite` 120s timeout | Evals run aborts on client |
| AuthGuard Public Routes | `PUBLIC_ROUTES` excludes `/status`, `/privacy` | `GET /api/v1/status` is public | Unauthenticated visitors bounced to `/login` |

### 2.9 Security Vulnerabilities (Summary — full details in [SECURITY_REVIEW.md](file:///Users/gummaavinash/Documents/AI-Career-Copilot-update/SECURITY_REVIEW.md))
1. **No `X-User-Id` propagation / ownership check in `ai-service`**; shared `"anonymous"` bucket.
2. **Missing `requireRole("admin")`** on `/api/v1/evaluation/*` and `/api/v1/jobs/discovery/ingest`.
3. **Unvalidated `PATCH /resumes/:id/sections`** (broken Zod schema + mass assignment).
4. **Agent confirmation bypass** (`confirmed` boolean controlled by LLM, loop continues after `confirm_required`).
5. **Prompt injection vectors** (`conversation_history` allows `role="system"`, `delimit_untrusted` doesn't escape closing tags, unwrapped metadata & RAG tailor/cover-note prompts).
6. **Incomplete GDPR user deletion & missing resume chunk cleanup**.
7. **Broken refresh-token reuse detection** (`stored.revoked` checked before `tokenHash` mismatch).
8. **XSS/Token risk**: `accessToken` stored in `localStorage`; HTML injection in `mailer.ts`; `Content-Disposition` header injection.
9. **ReDoS (`$regex` on unescaped query)**, unbounded pagination, missing ObjectId validation (500 CastError), unapplied `llmQuotaMiddleware` on RAG/Interview, and weak ZIP/PDF magic-byte checks.
10. **Google OAuth skips `email_verified === true` check** before auto-linking local accounts.

### 2.10 Performance Bottlenecks
1. **Event-loop blocking ONNX inference**: `fastembed` (`embeddings.py`, `reranker.py`) runs synchronously on FastAPI's asyncio event loop without `asyncio.to_thread`.
2. **Repeated re-embedding**: `search_pipeline.py` re-embeds candidate profile up to 50× per search; `ranker.py` runs 100 sequential single-text embeddings instead of `embed_batch`.
3. **Duplicate `JobChunk` joins**: `vector_store.search_jobs` & `hybrid_search_jobs` lack `DISTINCT ON (Job.id)` / deduplication, wasting rerank/ranking slots.
4. **Synchronous crawl & sequential DB flushes**: `crawler.py` crawls sequentially inside HTTP request lifecycle with per-job flushes.
5. **No `httpx.AsyncClient` pooling** in `llm_client.py` (new client per LLM call) and unbounded 30s×5 retries breaking 45s agent wall-clock cap.
6. **Inefficient `in-process` queues/maps**: `setImmediate` resume queue, in-memory ML `vectorCache`, non-atomic Redis quota pipeline.

### 2.11 Deployment Problems
1. `docker-compose.yml` exposes `ai-service` (`8000:8000`) publicly on `0.0.0.0` despite docs stating it should be private; `backend` mounts `./backend/.env` which overrides compose env; `worker` uses `profiles: ["prod"]` so standard `docker compose up` doesn't run scheduled crawls.
2. `backend/Dockerfile` lacks non-trivial healthcheck verification (`GET /readiness`) and `ai-service/Dockerfile` lacks Alembic auto-migration or entrypoint check.
3. Missing `.dockerignore` / runtime checks for `uploads/` persistence volume in `docker-compose.yml` (uploaded resumes are lost on container recreate!).
4. `frontend` `next.config.mjs` rewrites `/api/v1/*` to `BACKEND_URL` at runtime/build time; verify Docker runtime env handling (`next start` reads `process.env.BACKEND_URL` per-request or at build time in `next.config.mjs`! **In Next.js, `rewrites()` in `next.config.mjs` is evaluated at `next build` time unless configured dynamically or using `middleware.ts` / Route Handler** — `frontend/Dockerfile` builds without `BACKEND_URL=http://backend:4000`, so Docker frontend rewrites to `http://localhost:4000` inside the frontend container and fails!).

### 2.12 Technical Debt
1. Duplicate legacy AI modules in `backend/` (`rag/services/chunker.service.ts`, `rag/services/vectorStore.service.ts`, `ml/services/vectorizer.service.ts`) alongside `ai-service`.
2. Duplicate/stale docs under `docs/` (`API_DOCUMENTATION.md` vs `API.md`, `DATABASE_SCHEMA.md` vs `DATABASE.md` claiming SQLite when pgvector is used, `ARCHITECTURE.md` still mentioning SQLite in sections).
3. Unused UI primitives (`components/ui/Button.tsx`, `Primitives.tsx`, `Sheet.tsx`) while pages duplicate custom buttons/modals.
4. `evals/latest_eval_suite.json` poisoned with `0.0` retrieval/abstention scores from running against 8 seed jobs instead of the 500-job eval corpus; `test_fast_eval_suite_runs_cleanly` mutates tracked benchmark JSON files on every pytest run.

---

## 3. Feature-to-API-to-Database Mapping

| Frontend Route / Feature | Backend API Endpoint(s) | Backend Service(s) | Database Model(s) | AI Service Endpoint / Component | Expected Output & Current Status |
|---|---|---|---|---|---|
| `/` Landing Live Preview | `GET /api/v1/jobs/discovery/preview` | `jobsDiscoveryController.preview` | Postgres: `jobs` | `POST /api/v1/jobs/search` | 3 real indexed jobs. **Broken**: shadowed by `jobTracker` `requireAuth`. |
| `/signup`, `/login`, `/verify-email`, `/forgot-password`, `/reset-password` | `POST /auth/{register,login,google,refresh,logout,verify-email,forgot-password,reset-password}`, `GET /auth/me` | `authService` | Mongo: `User`, `RefreshToken` | — | Auth tokens + HttpOnly refresh cookie. **Partial**: Google OAuth missing on FE; no resend-verification; broken reuse detection. |
| `/onboarding` | `POST /profile/onboarding/resume` *(should also sync `Resume`)*, `PATCH /profile/onboarding/{role,companies,preferences}` | `profileService` | Mongo: `User` | — *(should parse via `resumes/parse`)* | Prepopulated & persisted onboarding. **Broken/Partial**: hardcodes `localhost:4000`; skips `Resume` collection; missing academic fields. |
| `/dashboard` | `GET /resumes/primary`, `GET /jobs/discovery/recommend`, `GET /jobs`, `GET /career/skill-gap` | `resumeService`, `jobsDiscoveryController`, `jobTrackerService`, `careerIntelligenceService` | Mongo: `Resume`, `JobApplication`, `User`; Postgres: `jobs`, `job_chunks` | `POST /api/v1/jobs/recommend` (`ranker.py`) | Real career metrics & recs. **Broken/Mocked**: ignores `skillGap`, renders hardcoded skills/gaps & `88` fallback score. |
| `/resumes` | `GET /resumes`, `POST /resumes/upload`, `PATCH /resumes/:id/primary`, `PATCH /resumes/:id/sections`, `POST /resumes/compare`, `GET /resumes/:id/download`, `DELETE /resumes/:id` | `resumeService`, `resumeParserService`, `resumeQueueService`, `resumeComparisonService`, `ragEngineService` | Mongo: `Resume`, `User`; Disk: `uploads/resumes/*`; Postgres: `candidates`, `resume_chunks` | `POST /api/v1/resumes/parse`, `POST /api/v1/rag/index` | Multi-version resume management + parsing + RAG index. **Broken**: FE field mismatches (`fileName`, `uploadedAt`, `sections`, `extractedText`); delete skips pgvector cleanup; `PATCH sections` schema broken. |
| `/analysis` | `POST /analysis/run/:resumeId`, `GET /analysis/:resumeId`, `GET /analysis/:resumeId/report` | `analysisService`, `analysisEngineService` | Mongo: `Resume`, `ResumeAnalysis` | *(Missing: AI service resume analysis/tailor)* | Grounded ATS diagnostics & tailoring. **Mocked/Broken**: FE falls back to fake `88` report; no targetRole trigger; BE uses 4 static keyword lists. |
| `/jobs` (Discovery & Tracker) | `POST /jobs/discovery/search`, `GET /jobs/discovery/recommend`, `GET/POST/PATCH/DELETE /jobs` | `jobsDiscoveryController`, `jobTrackerService` | Postgres: `jobs`, `job_chunks`, `skills`; Mongo: `JobApplication`, `Resume` | `POST /api/v1/jobs/search`, `POST /api/v1/jobs/recommend` | Split-pane search + Kanban tracker. **Partial/Broken**: `search_pipeline` unused; fake toast on save; missing `accepted`/`archived` Kanban cols; no feedback/bookmark link. |
| `/copilot` | `POST /agent/chat`, `POST /agent/chat/stream`, `GET /agent/tools`, `GET/DELETE /agent/memories`, `POST/GET/DELETE /rag/*` | `agentController`, `ragEngineService`, `llmQuota` | Mongo: `RagChat`, `Resume`; Redis: `llm_quota:*`; Postgres: `resume_chunks`, `agent_memory`, `llm_calls` | `POST /api/v1/agent/chat(/stream)`, `POST /api/v1/rag/query`, `agent.py`, `agent_tools.py` | 12-tool streaming agent + grounded RAG. **Partial/Broken**: `save_job`/`update_application_status` no-op; confirm bypass; `agent_sessions` unused; FE history reset bug. |
| `/career` | `GET /career/{score,skill-gap,roadmap,salary-insights}`, `GET /ml/predict-fit` | `careerIntelligenceService`, `recommendationService` | Mongo: `User`, `Resume`, `ResumeAnalysis`, `InterviewSession` | *(None currently)* | Skill gap matrix & weekly roadmap. **Partial/Hardcoded**: ignores `selectedRole` dropdown; static matrices/roadmap; no progress persistence. |
| `/interview` | `POST /interview/start`, `POST /interview/:sessionId/answer`, `GET /interview/sessions`, `GET /interview/sessions/:id` | `interviewService` | Mongo: `InterviewSession` | `POST /api/v1/interview/evaluate` (`interview_eval.py`) | Config + timed Q&A + LLM rubric eval + history. **Broken/Mocked**: FE rubric panel expects wrong keys & never renders; heuristic 3-rubric scorer; no history UI. |
| `/github` | `GET /github/analysis`, `POST /github/sync` | `githubParserService` | Mongo: `User` | GitHub REST API (`api.github.com`) | Real public repo/language/README analysis. **Mocked**: fabricates repos, scores, and security scans on empty/rate-limit. |
| `/notifications` | `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read` | `notificationService` | Mongo: `Notification` | — | Real persistent notifications + Header unread badge. **Mocked/Partial**: FE shows hardcoded fallback; BE auto-seeds fake items; Header badge unused. |
| `/settings` | `GET /settings`, `GET /settings/usage`, `DELETE /settings/sessions/:id`, `DELETE /agent/memories/:id` | `settingsService`, `llmQuota` | Mongo: `User`, `RefreshToken`; Redis: `llm_quota:*`; Postgres: `agent_memory` | `GET/DELETE /api/v1/agent/memories/*` | Session/memory/quota/pref management. **Partial**: prefs hardcoded (`emailAlerts`, `theme`) with no update endpoint. |
| `/privacy` | `DELETE /settings/account` | `settingsController.deleteAccount` | Mongo: all user collections; Disk; Redis; Postgres: `candidates` cascade | `DELETE /api/v1/resumes/candidate/:id` | Full GDPR deletion. **Broken**: leaves `ResumeAnalysis`, `InterviewSession`, `Notification`, disk files, Redis keys; not in `PUBLIC_ROUTES`. |
| `/admin` | `GET /admin/{users,metrics,crawl-health,llm-costs}`, `PATCH /admin/users/:id/role`, `POST /admin/crawl-trigger` | `adminService`, `adminController` | Mongo: `User`, `Resume`, `InterviewSession`, `AuditLog`, `RagChat`; Postgres: `crawl_runs`, `llm_calls` | `GET /jobs/crawl/health`, `POST /jobs/crawl/trigger`, `GET /agent/costs/daily` | Admin telemetry & crawl control. **Broken/Mocked**: `crawl/health` crashes 500; fake `aiPerformance`/`auditLogs`; no client role guard. |
| `/evals` | `GET /evaluation/suite`, `POST /evaluation/suite/run`, `GET /evaluation/latest`, `POST /evaluation/run` | `evaluationController` | Postgres: `eval_datasets`, `eval_runs` | `ai-service/evals/runner.py` | Reproducible IR/RAG/Agent benchmarks. **Fixed**: admin-gated, 120s timeout, isolated test runs. |
| `/status` | `GET /api/v1/status` | Inline `app.ts` | Mongo connection state | `GET /api/v1/jobs/crawl/health` | Public health & crawl telemetry. **Fixed**: added `/status` to `PUBLIC_ROUTES`, fixed `crawl/health` attribute bug. |

---

## 4. Post-Audit Remediation Highlights (Phases 2–8)
- Fixed all broken frontend/backend contracts (`/resumes`, `/analysis`, `/interview`, `/jobs`, `/copilot`, `/career`, `/onboarding`, `/profile`, `/settings`, `/notifications`).
- Removed fabricated defaults/mocks across `candidate_extractor.py`, `resumeParser.service.ts`, `analysisEngine.service.ts`, `githubParser.service.ts`, `analytics.service.ts`, `admin.service.ts`, `notification.service.ts`, `dashboard/page.tsx`, `analysis/page.tsx`, `notifications/page.tsx`, and `page.tsx`.
- Replaced `localStorage` access-token persistence with in-memory token + HttpOnly `/auth/refresh` bootstrap and `X-CSRF-Token` double-submit validation.
- Added runtime Next.js API Route Handler proxying (`/api/v1/[...path]`, `/api/health`) so `BACKEND_URL` resolves at container startup instead of build time, and hardened `docker-compose.yml` network isolation and upload volume persistence.
