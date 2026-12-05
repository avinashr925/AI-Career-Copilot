# Security Review — AI Career Copilot

**Review Date**: December 5, 2026
**Scope**: `frontend/`, `backend/`, `ai-service/`, Dockerfiles, Docker Compose, CI/CD, and data deletion workflows.

---

## 1. Critical & High-Severity Findings

### SEC-01 [CRITICAL] Missing User Identity Propagation & Ownership Verification in `ai-service`
- **Locations**: `ai-service/app/middleware/auth.py`, `ai-service/app/api/v1/{resumes,agent,rag,jobs}.py`, `ai-service/app/services/{agent.py,vector_store.py}`
- **Issue**: `ai-service` validates only the shared `INTERNAL_API_SECRET`. It never reads or verifies a propagated `X-User-Id` header, and accepts `candidate_id` directly from URL path params (`DELETE /resumes/candidate/{candidate_id}`, `GET/DELETE /agent/memories/{candidate_id}`) or JSON bodies. Furthermore, omitting `candidate_id` silently pools data into `candidate_id = "anonymous"`.
- **Impact**: Any compromised or misconfigured caller holding the shared secret (or any future endpoint passing user-supplied `candidate_id`) can read, overwrite, or delete another user's resume chunks, memories, and feedback, or cross-pollute the shared `"anonymous"` memory/chunk bucket.
- **Remediation**:
  1. `backend/src/modules/ai/aiClient.service.ts` must accept and forward `X-User-Id` (always sourced from `req.user.sub`) and `X-User-Role` on all user-scoped requests.
  2. `ai-service` must enforce `X-User-Id` on all user-scoped routes, reject missing `X-User-Id` with `401`, reject mismatches between `X-User-Id` and body/path `candidate_id` with `403`, and remove the `"anonymous"` fallback.

### SEC-02 [CRITICAL] LLM-Controlled Tool Confirmation Bypass (`save_job`, `update_application_status`)
- **Locations**: `ai-service/app/services/agent_tools.py:273-301`, `ai-service/app/services/agent.py:210-216`
- **Issue**: Confirmation is implemented as a boolean tool parameter `confirmed: bool = False` controlled by the LLM. A prompt injection inside a job description or resume can instruct the LLM to call `save_job(..., confirmed=True)` directly. In `run_agent_stream`, even when `confirm_required` is emitted, the agent loop continues executing subsequent iterations instead of halting for user confirmation.
- **Remediation**:
  1. Remove LLM authority over `confirmed`. Mutating tools must always return a server-generated `confirmation_token` stored in Redis/Postgres bound to `(user_id, tool_name, arguments, expires_at)` and **halt the agent loop** with `confirm_required`.
  2. Add a dedicated confirmation endpoint (`POST /api/v1/agent/confirm`) authenticated as the owning user that validates the token and executes the real persisted database mutation.

### SEC-03 [CRITICAL] Missing RBAC on Admin-Grade Endpoints
- **Locations**: `backend/src/modules/evaluation/evaluation.routes.ts:7-12`, `backend/src/modules/jobs-discovery/jobsDiscovery.routes.ts:14`
- **Issue**: `POST /api/v1/evaluation/run`, `POST /api/v1/evaluation/suite/run`, `GET /api/v1/evaluation/*`, and `POST /api/v1/jobs/discovery/ingest` require only `requireAuth` (any regular signed-up user can trigger expensive LLM evaluation suites and job ingestion crawls). Also `jobsDiscoveryController.ingest` calls `ai-service` without `INTERNAL_API_SECRET`.
- **Remediation**: Apply `requireRole("admin")` to `POST /evaluation/run`, `POST /evaluation/suite/run`, and `POST /jobs/discovery/ingest`; route all `ai-service` calls through `aiClientService` with `authHeaders()`.

### SEC-04 [CRITICAL] Incomplete User Data Deletion (GDPR & Data Residual Risk)
- **Locations**: `backend/src/modules/settings/settings.controller.ts:29-51`, `backend/src/modules/resume/resume.service.ts:169-189`
- **Issue**:
  - `DELETE /api/v1/settings/account` fails to delete `ResumeAnalysis`, `InterviewSession`, `Notification`, uploaded files on disk (`uploads/resumes/<userId>/`), Redis quota keys (`llm_quota:*`), and the `cc_refresh_token` cookie; it also catches and ignores `aiClientService.deleteCandidateData(userId)` failures silently.
  - `DELETE /api/v1/resumes/:id` deletes the MongoDB `Resume` record and local file, but **never deletes `resume_chunks` in Postgres/pgvector**, leaving deleted resume text searchable by RAG/Copilot.
- **Remediation**: Implement an auditable deletion workflow cleaning all MongoDB collections, disk storage directory for the user, Redis keys, and Postgres `Candidate`/`resume_chunks`/`agent_*`/`match_feedback` (propagating or tracking retryable failures via `AuditLog`/outbox instead of silent ignore).

### SEC-05 [HIGH] Prompt Injection & System-Role Spoofing Vectors
- **Locations**: `ai-service/app/models/agent.py:18`, `ai-service/app/services/agent.py:95-102`, `ai-service/app/services/agent_tools.py:21-22`, `ai-service/app/services/rag.py:290-342`
- **Issue**:
  1. `AgentMessage.role` permits `"system"`, and `_build_initial_messages` forwards caller-supplied `conversation_history` verbatim (allowing system prompt override via API payload).
  2. `delimit_untrusted()` does not escape closing tags (`</untrusted_job_data>`, `</untrusted_resume_data>`), enabling trivial delimiter breakout inside resumes or job postings.
  3. `recalled_memories`, `search_jobs`/`rank_jobs`/`compare_jobs`/`get_job` fields (`title`, `company`, `location`, `skills`), and `rag.py` `tailor_resume_for_job` / `draft_cover_note` snippets are injected without delimiters.
- **Remediation**: Restrict `conversation_history` roles to `{"user", "assistant"}` only; escape `<` / closing XML tags inside `delimit_untrusted()`; wrap all untrusted job metadata, resume chunks, and recalled memories; validate cited `job_id`s against `executor.retrieved_job_ids`.

### SEC-06 [HIGH] Broken Validation & Mass Assignment on `PATCH /api/v1/resumes/:id/sections`
- **Locations**: `backend/src/modules/resume/resume.validation.ts:3-7`, `backend/src/middleware/validate.ts:8-13`, `backend/src/modules/resume/resume.service.ts:164`
- **Issue**: `updateResumeSectionsSchema` is not wrapped in `z.object({ body: ... })`, so `validate()` sets `req.body = undefined` or passes unvalidated keys; `resume.service.ts` spreads arbitrary fields onto `parsedSections`.
- **Remediation**: Wrap schema in `{ body: z.object({...}).strict() }` and explicitly whitelist editable section keys (`summary`, `skills`, `experience`, `education`, `projects`, `certifications`, `achievements`, `links`).

### SEC-07 [HIGH] Broken Refresh-Token Reuse Detection & Unrevoked Access Tokens
- **Locations**: `backend/src/modules/auth/auth.service.ts:138-167`, `backend/src/modules/auth/auth.routes.ts`
- **Issue**:
  1. `authService.refresh` checks `stored.revoked` at line 147 before checking `stored.tokenHash !== incomingHash` at line 152. Because rotation marks the old record `revoked = true` and creates a new record, replaying a stolen old refresh token returns `REFRESH_REVOKED` without triggering `TOKEN_REUSE_DETECTED` family revocation!
  2. `POST /api/v1/auth/refresh`, `/logout`, and `/verify-email` lack `authLimiter`.
  3. Password reset, role change, logout, and account deletion do not invalidate active short-lived access tokens (no Redis `jti`/user `tokenVersion` check).
- **Remediation**: Track `tokenFamily` + `replacedByTokenId` on `RefreshToken`; if a revoked token in an active family is presented, revoke the entire family (`RefreshToken.updateMany({ user, family }, { revoked: true })`). Add `tokenVersion` on `User` checked or cached in Redis for immediate session invalidation on password reset / account deletion / role downgrade. Add rate limiting on `/refresh` and `/verify-email`.

### SEC-08 [HIGH] Missing CSRF Protection on Cookie-Authenticated Endpoints & Access Token in `localStorage`
- **Locations**: `frontend/src/lib/api.ts`, `frontend/src/store/useStore.ts`, `backend/src/modules/auth/auth.controller.ts`
- **Issue**: Refresh token lives in `cc_refresh_token` cookie (`sameSite: "lax"`), while `POST /auth/refresh` and `POST /auth/logout` have no CSRF token or `Origin`/`Referer` validation. Meanwhile, `accessToken` is persisted in `localStorage`, exposing it to any XSS payload.
- **Remediation**: Store access token in memory only (rehydrating via `HttpOnly` refresh cookie on page load instead of `localStorage`), and enforce double-submit CSRF token + strict `Origin`/`Referer` validation on `/auth/refresh` and `/auth/logout` (and any cookie-authenticated endpoints).

### SEC-09 [HIGH] NoSQL ReDoS, Unbounded Pagination, Header/HTML Injection, & Weak Upload Checks
- **Locations**:
  - `backend/src/modules/job-tracker/jobTracker.service.ts:32-50`: Unescaped `$regex` on `filters.search`; negative `page` crashes `skip`; unbounded `limit`.
  - `backend/src/modules/profile/upload/fileSignature.ts:19-27` & `ai-service/app/api/v1/resumes.py:18`: DOCX check accepts any `PK\x03\x04` ZIP archive; `ai-service` `/resumes/parse` has no file size limit.
  - `backend/src/modules/profile/profile.controller.ts:33`, `resume.controller.ts:40`: Raw `originalName` in `Content-Disposition` header allows header injection.
  - `backend/src/utils/mailer.ts:30-46`: Unescaped `user.name` interpolated into HTML email templates.
  - `backend/src/modules/auth/auth.service.ts:109-129`: Google OAuth checks `payload.email` without requiring `payload.email_verified === true` before linking to an existing local account.
- **Remediation**: Escape regex special chars + cap `limit <= 100`, `page >= 1`; sanitize `Content-Disposition` filename (`RFC 5987` / strip quotes, CR/LF, path separators); validate DOCX contains `word/document.xml` / `[Content_Types].xml`; enforce 5MB stream cap in `ai-service`; HTML-escape `name` in `mailer.ts`; enforce `payload.email_verified === true` for Google OAuth.

---

## 2. Medium & Low Severity Findings

- **SEC-10 [MEDIUM] Middleware Ordering in `ai-service/app/main.py:65-75`**: `InternalAuthMiddleware` executes before `CORSMiddleware`, rejecting CORS preflight `OPTIONS` with 401 and omitting `X-User-Id` from `allow_headers`. Also `/metrics` and `/docs` are unauthenticated (`PUBLIC_PATHS`).
- **SEC-11 [MEDIUM] LLM Quota Gaps & Race Condition (`backend/src/middleware/llmQuota.ts`)**: `llmQuotaMiddleware` is omitted on `/rag/query`, `/interview/*/evaluate`, `/interview/*/answer`, `/evaluation/*`, and `streamChat` never increments daily token usage. Non-atomic `GET` then `INCR` permits concurrent burst bypass, and Redis errors fail open.
- **SEC-12 [MEDIUM] Unvalidated MongoDB ObjectIds & Raw Error Leakage**: Invalid `:id` params cause Mongoose `CastError` -> 500; several controllers catch errors and return `err.message` directly even in production (`agent.controller.ts`, `evaluation.controller.ts`, `jobsDiscovery.controller.ts`).
- **SEC-13 [MEDIUM] SSRF / URL Injection Hardening (`crawler.py`, `adapters/*`)**: `board_token` should be `urllib.parse.quote`-encoded and adapter HTTP fetches should validate scheme/host against allowlisted ATS domains (`boards-api.greenhouse.io`, `api.lever.co`, `api.ashbyhq.com`, `www.arbeitnow.com`, `remotive.com`) with `follow_redirects=False` or verified redirect hosts.
- **SEC-14 [LOW] Container & Secret Hygiene**: `docker-compose.yml` exposes `ai-service:8000` on `public` network; `ai-service/app/api/v1/agent.py` cost endpoint is global across all users; `frontend` `/admin` route is shown in sidebar to non-admin users.

---

## 3. Dependency & Secret Scan Baseline
- `.gitignore` and `.gitleaks.toml` exist; `.env` files are excluded from git.
- `ai-service/requirements.txt` uses `>=` floor pins without upper bounds or lockfile (`pip-compile`/pinned requirements recommended for reproducible builds).
- CI runs `npm audit --audit-level=high || true`, `pip-audit || true`, and `trivy || exit-code: 0` (currently non-blocking; should be reviewed and tightened).

---

## 4. Remediation & Verification Status

| ID | Control Implemented | Files Updated | Verification |
|---|---|---|---|
| **SEC-01** | Enforced `X-User-Id` & `assert_user_owns` across `ai-service`; propagated `X-User-Id` & `X-User-Role` from `aiClient.service.ts`; removed `"anonymous"` fallback | `ai-service/app/middleware/auth.py`, `ai-service/app/api/v1/{resumes,agent,rag,jobs}.py`, `ai-service/app/services/agent.py`, `backend/src/modules/ai/aiClient.service.ts` | Verified in `tests/test_auth.py` & `tests/test_prompt_injection.py` |
| **SEC-02** | Added server-issued single-use `PendingConfirmationStore` (`confirmation_token` bound to user & 300s TTL); halted agent loop on `confirm_required`; wired `POST /api/v1/agent/confirm` to MongoDB tracker + frontend UI | `ai-service/app/services/{agent_tools.py,agent.py}`, `backend/src/modules/agent/agent.controller.ts`, `frontend/src/app/copilot/page.tsx` | Verified in `tests/test_agent.py` & `tests/test_prompt_injection.py` |
| **SEC-03** | Added `requireRole("admin")` on `/evaluation/run`, `/evaluation/suite/run`, `/jobs/discovery/ingest`, and `require_admin_role` in `ai-service`; hid `/admin` route & nav link from non-admins | `backend/src/modules/evaluation/evaluation.routes.ts`, `backend/src/modules/jobs-discovery/jobsDiscovery.routes.ts`, `ai-service/app/api/v1/{evaluation,jobs,agent}.py`, `frontend/src/components/{AuthGuard,Navigation/Sidebar,CommandPalette}.tsx` | Verified in `backend/src/__tests__/unit/securityPhase2.test.ts` & `tests/test_auth.py` |
| **SEC-04** | Full GDPR deletion in `settings.controller.ts` across all MongoDB collections, disk uploads dir, Redis quota keys, cookies, & `ai-service`; `DELETE /resumes/:id` cleans pgvector chunks | `backend/src/modules/settings/settings.controller.ts`, `backend/src/modules/resume/resume.service.ts`, `ai-service/app/api/v1/resumes.py`, `frontend/src/app/privacy/page.tsx` | Verified in `settings.test.ts` & E2E `/privacy` deletion flow |
| **SEC-05** | Restricted `AgentMessage.role` to `Literal["user", "assistant"]`; escaped closing tags in `delimit_untrusted`; wrapped memories & RAG tailoring/cover-note job/resume blocks | `ai-service/app/models/agent.py`, `ai-service/app/services/{agent_tools,agent,memory,rag}.py` | Verified in `tests/test_prompt_injection.py` |
| **SEC-06** | Fixed `updateResumeSectionsSchema` Zod `{ body }` wrapper & `.strict()` whitelist | `backend/src/modules/resume/resume.validation.ts` | Verified in `securityPhase2.test.ts` |
| **SEC-07** | Fixed `RefreshToken` family reuse revocation, added `tokenVersion` check in `requireAuth`, & rate-limited `/auth/refresh`, `/logout`, `/verify-email` | `backend/src/modules/auth/{auth.service,auth.routes}.ts`, `backend/src/modules/auth/models/{User,RefreshToken}.model.ts`, `backend/src/middleware/auth.ts` | Verified in `auth.test.ts` |
| **SEC-08** | Moved frontend access token from `localStorage` into memory + `/auth/refresh` bootstrap; added `verifyCsrfOrigin` (`Origin`/`Referer` + `X-CSRF-Token` cookie match) | `frontend/src/lib/api.ts`, `frontend/src/store/useStore.ts`, `backend/src/middleware/csrf.ts` | Verified in `auth.test.ts` & Playwright E2E reload persistence check |
| **SEC-09** | Escaped `$regex` & clamped pagination; tightened DOCX ZIP & TXT upload validation + 5MB `ai-service` parse cap; sanitized `Content-Disposition`; HTML-escaped mailer templates; enforced `email_verified === true` for Google OAuth | `backend/src/modules/job-tracker/*`, `backend/src/modules/profile/upload/fileSignature.ts`, `backend/src/utils/mailer.ts`, `backend/src/modules/auth/auth.service.ts`, `ai-service/app/api/v1/resumes.py` | Verified in `securityPhase2.test.ts`, `test_parser.py` |
| **SEC-10** | Fixed middleware order (`CORSMiddleware` wraps `InternalAuthMiddleware`), gated `/docs` & `/openapi.json` to dev only, added `X-User-Id` & `X-Request-Id` CORS headers | `ai-service/app/main.py`, `ai-service/app/middleware/auth.py` | Verified in `tests/test_auth.py` |
| **SEC-11..14** | Atomic Redis `INCR` quota checks, ObjectId param validation (`validateObjectId`), URL-encoded `board_token` in ATS adapters, internal-only `ai-service` network in `docker-compose.yml` | `backend/src/middleware/{llmQuota,objectId}.ts`, `ai-service/app/ingestion/adapters/*`, `docker-compose.yml` | Verified across `securityPhase2.test.ts` & `test_ingestion.py` |
