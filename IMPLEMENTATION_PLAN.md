# Master Implementation Plan — AI Career Copilot

**Objective**: Transform AI Career Copilot into a secure, reliable, thoroughly tested, production-grade SaaS platform in controlled engineering phases without breaking existing working infrastructure.

---

## Priority Order & Phase Roadmap

### Phase 1 — Complete Audit & Documentation (DONE)
- Deliver `AUDIT.md`, `ARCHITECTURE.md`, `SECURITY_REVIEW.md`, `FEATURE_STATUS.md`, `IMPLEMENTATION_PLAN.md`.
- Fix working-tree typo in `.env.example` line 1 (`f#` -> `#`).

### Phase 2 — Critical Security Fixes (Highest Priority)
1. **Service-to-Service Identity & Ownership (`backend` + `ai-service`)**:
   - Propagate `X-User-Id` & `X-User-Role` from `aiClient.service.ts` on every user-scoped call.
   - Add `get_verified_user_id` dependency in `ai-service` enforcing `X-User-Id` presence and matching `candidate_id` on all user-owned routes (`resumes`, `agent`, `rag`, `jobs/feedback`, `jobs/recommend`); eliminate `"anonymous"` fallback.
   - Fix `CORSMiddleware` / `InternalAuthMiddleware` ordering in `ai-service/app/main.py` and allow `X-User-Id` header.
2. **RBAC & Route Ordering (`backend`)**:
   - Mount `jobsDiscoveryRoutes` before `jobTrackerRoutes` (or handle `/discovery/preview` before `:id` and `requireAuth`) so `GET /api/v1/jobs/discovery/preview` is genuinely public.
   - Add `requireRole("admin")` to `/api/v1/evaluation/*` mutations (and gate reads/suite runs appropriately) and `POST /api/v1/jobs/discovery/ingest`.
   - Route `jobsDiscoveryController.ingest` and `agentController.getTools` through `aiClientService` (never unauthenticated `fetch`).
3. **Agent Confirmation & Prompt Injection Defense (`ai-service` + `backend`)**:
   - Replace LLM-controlled `confirmed=True` with server-side pending confirmation tokens (stored in Redis/Postgres keyed by `user_id`), halting `run_agent_stream` / `run_agent_turn` on `confirm_required`, and adding `POST /api/v1/agent/confirm`.
   - Restrict `AgentMessage.role` in `conversation_history` to `{"user", "assistant"}`.
   - Escape closing XML delimiters inside `delimit_untrusted()`; wrap recalled memories, job metadata, and `rag.py` tailor/cover-note chunks.
   - Enforce job-ID grounding in agent responses against `executor.retrieved_job_ids`.
4. **Auth, Session, Validation & Injection Hardening (`backend` + `frontend`)**:
   - Fix `RefreshToken` family/reuse detection (`tokenFamily` + `replacedByTokenId`) and add `tokenVersion` on `User` for immediate invalidation on password reset, logout, role change, or account deletion.
   - Add CSRF protection (double-submit cookie + `Origin` check) on cookie-based auth routes; move `accessToken` out of `localStorage` into in-memory Zustand state rehydrated via `HttpOnly` refresh cookie on boot.
   - Require `payload.email_verified === true` in `loginWithGoogle`; add resend-verification endpoint.
   - Fix `updateResumeSectionsSchema` `{ body: ... }` wrapping & whitelist fields; add ObjectId param validation middleware; escape `$regex` in `jobTracker.service.ts` and clamp pagination (`page >= 1`, `limit <= 100`).
   - Tighten DOCX signature validation (verify ZIP entry `word/document.xml` / `[Content_Types].xml`), enforce 5MB upload limit in `ai-service`, sanitize `Content-Disposition`, HTML-escape `mailer.ts`.
   - Apply `llmQuotaMiddleware` atomically (Redis Lua/INCR) to `/rag/query` and `/interview/*/answer|evaluate`, and record streamed token usage.
5. **Complete Auditable Deletion (`backend` + `ai-service`)**:
   - Update `DELETE /api/v1/settings/account` to delete `ResumeAnalysis`, `InterviewSession`, `Notification`, disk files (`uploads/resumes/<userId>`), Redis quota keys, refresh cookie, and verify Postgres cascade deletion (`DELETE /resumes/candidate/:id`) with audit logging.
   - Update `DELETE /api/v1/resumes/:id` to also remove associated `resume_chunks` in Postgres.

### Phase 3 — Backend Reliability & Persistence
1. **Real Agent Mutations**: Wire `save_job` and `update_application_status` (post-confirmation) to persist real `JobApplication` records in MongoDB and `match_feedback` in Postgres.
2. **Unified Resume & Onboarding Flow**: Expand onboarding/profile schemas to cover Module 2 academic & preference fields; create a primary `Resume` record + trigger AI parse + RAG index during onboarding upload; fix `updateBasicProfileSchema` so profile career/social fields actually save.
3. **Real Analysis, Career, GitHub, Notifications, Settings**:
   - Replace static fallbacks in `analysis`, `career`, `analytics`, `github`, `notification`, `settings`, `admin`:
     - Persist `User.preferences` (`theme`, `emailAlerts`, `weeklyReport`, notification controls) and add `PATCH /api/v1/settings/preferences`.
     - Remove fake repo/security-score fabrication in `githubParser.service.ts` (return transparent GitHub rate-limit/unconfigured status and real repo/README/language metrics).
     - Remove auto-seeded fake notifications and fake admin `aiPerformance`/`auditLogs`; connect `admin` to real Postgres `crawl_runs` & `llm_calls` telemetry.
     - Add `CareerRoadmap` persistence (weekly schedule, milestones, progress toggles) and real skill-gap comparison against live Postgres job requirements.
     - Add `Resume` tailoring (`POST /resumes/:id/tailor`) and cover-note (`POST /jobs/discovery/:jobId/cover-note`) endpoints.
     - Add `PATCH /interview/sessions/:id` / real rubric scoring persisted consistently.
4. **MongoDB Indexes, Redis Graceful Shutdown & Test Setup**:
   - Add missing compound indexes (`ResumeAnalysis`, `JobApplication`).
   - Quit `redisService` cleanly in `server.ts` shutdown.
   - Update `backend/src/modules/auth/__tests__/setup.ts` to use `wiredTiger` when `MONGOMS_SYSTEM_BINARY` is used so Jest runs reliably locally and in CI.

### Phase 4 — AI/ML Reliability
1. **Fix Crashes & Dead Code**:
   - Fix `crawler.py:453` `latest_eval.summary_metrics` crash and `memory.py:144` UUID validation error (return `400`).
   - Add `server_default="0"` in Alembic `0003_llm_calls.py` (or a new `0004` migration) and populate `agent_sessions`, `agent_messages`, `agent_tool_calls`, `candidates.parsed_profile` + `profile_embedding`.
2. **Search & Ranking Pipeline Integration**:
   - Wire `POST /api/v1/jobs/search` to `search_pipeline.search()`; deduplicate `JobChunk` results per `Job.id` in `vector_store.py`; align lexical & dense filters (`is_internship`, `salary_min`).
   - Fix `ranker.py` explanation string (`matched_required_skills` count), pass `candidate_vector` & batch-embed jobs, offload `fastembed` CPU work via `asyncio.to_thread`, guard `reranker.py` `math.exp` overflow, and use real `User.onboarding` + `Resume` profile in `jobsDiscoveryController.recommend`.
3. **Parser, RAG & Interview Evaluation Accuracy**:
   - Remove fabricated education/experience defaults in `candidate_extractor.py`; compute real YoE from date ranges; fix portfolio email regex.
   - Implement `filter_section` & hybrid dense+TSV retrieval in `rag.py`; fix `verify_claims_groundedness` `"not found"` bypass; pool `httpx.AsyncClient` in `llm_client.py` and enforce `WALL_CLOCK_TIMEOUT_SEC` with `asyncio.wait_for`.
   - Upgrade `interview_eval.py` to real LLM-grounded rubric evaluation (covering DSA, ML, Backend, Frontend, HLD, LLD, Behavioral, HR) with strict structured output and honest unavailable fallback when unconfigured.
4. **Honest & Reproducible Evals**:
   - Fix `rag_eval.py --fast` stratified sampling (include abstention cases), fix `agent_eval.py` to test real `LLMAgentOrchestrator` without rewriting adversarial prompts, read `judge_calibration_benchmark.json` in `judge_calibration.py`, and prevent pytest from dirtying tracked `latest_eval_suite.json`.

### Phase 5 — Frontend Integration
1. Fix all `http://localhost:4000` raw `fetch` calls to use `apiFetch` / `/api/v1` proxy and consistent `timeoutMs` (e.g., 120s for `/evals`).
2. Align every frontend field with backend contracts (`/resumes`, `/profile`, `/interview`, `/jobs` Kanban including `accepted`/`archived` + pagination/filters/bookmarking, `/dashboard` real `skillGap` & telemetry, `/analysis` real run/tailor flow, `/copilot` persistent sessions & confirmation modal UI, `/career` role selector + roadmap progress, `/notifications` + Header badge, `/admin` role guard + LLM costs, `/status` & `/privacy` public routes).
3. Add Google OAuth UI (gracefully gated if `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is unset) and resend-verification flow.
4. Remove all mock fallbacks and false success toasts.

### Phase 6 — Complete SaaS UX Polish
1. Responsive mobile navigation drawer in `Sidebar.tsx` + consistent `Header.tsx` & `CommandPalette.tsx` routes.
2. Fix Light/Dark mode contrast across all auth, onboarding, profile, notifications, github, and modal surfaces.
3. Standardize UI with `Button`, `Badge`, `Skeleton`, `EmptyState`, `Sheet` / accessible dialogs (`role="dialog"`, `aria-modal`, `aria-label`, `htmlFor`/`id`).

### Phase 7 — Comprehensive Testing
1. **AI Service**: Run `pytest -v` (expand unit/integration/security tests for `X-User-Id`, confirmation tokens, prompt injection, search pipeline deduplication, interview eval, parser non-fabrication).
2. **Backend**: Run full `jest` suite (expand unit/integration/security tests for auth rotation/reuse, RBAC, IDOR, ReDoS, upload validation, GDPR deletion, real agent confirmation).
3. **Frontend & E2E**: Fix and expand Playwright E2E suite in `frontend/e2e/` covering Journeys 1–10 against live/test servers (or verified mocked/local MongoDB + AI service), plus `tsc --noEmit`, `eslint`, and `next build`.

### Phase 8 — Production Readiness & DevOps
1. Fix `frontend/next.config.mjs` Docker runtime proxy (`BACKEND_URL`), make `ai-service` internal-only or protected in `docker-compose.yml`, persist `uploads/` volume, pin/harden Dockerfiles & healthchecks, document backup/restore procedures (`mongodump`/`pg_dump`), and verify CI workflow & docs.
