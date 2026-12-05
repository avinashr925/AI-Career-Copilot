# System Architecture — AI Career Copilot

## 1. High-Level Topology

AI Career Copilot is a three-tier distributed SaaS platform separating client UX, identity/business gateway logic, and compute-intensive AI/ML pipelines:

```mermaid
flowchart TD
    subgraph Client ["Frontend — Next.js 14 App Router (:3000)"]
        UI["Pages, Zustand Auth Store, TanStack Query, SSE Client"]
        Proxy["Next.js /api/v1/* Reverse Proxy"]
    end

    subgraph Gateway ["API Gateway — Node.js / Express / TypeScript (:4000)"]
        Auth["JWT Access + HttpOnly Refresh Rotation + CSRF + RBAC"]
        Quota["Redis Rate Limiter & LLM Token Quota"]
        Modules["Auth, Profile, Resumes, Analysis, Career, Tracker, Interview, GitHub, Notifications, Settings, Admin"]
        AIClient["AIClientService (INTERNAL_API_SECRET + X-User-Id + Circuit Breaker)"]
    end

    subgraph AIService ["AI Microservice — Python / FastAPI (:8000, Private)"]
        InternalAuth["InternalAuthMiddleware + Verified User Context"]
        Parser["Parser (pypdf, python-docx, OCR flag) & Canonical Skill Extractor"]
        Search["5-Stage Search Pipeline (QU + Hybrid pgvector RRF + CrossEncoder + Personalisation + MMR)"]
        RAG["Grounded RAG Engine & Claim Verification"]
        Agent["12-Tool Agent Orchestrator + Server-Side Pending Confirmation"]
        InterviewAI["LLM + Rubric Interview Evaluator"]
        Evals["IR / RAG / Agent / Calibration Evaluation Suite"]
    end

    subgraph Worker ["Background Worker (`python -m app.worker`)"]
        Crawler["ATS Crawlers (Greenhouse, Lever, Ashby, Arbeitnow, Remotive)"]
    end

    subgraph Data ["Private Data Layer"]
        Mongo[("MongoDB 7/8 (Identity, Resumes, Tracker, Interviews, Notifications, Audit)")]
        Postgres[("PostgreSQL 16 + pgvector (Jobs, Chunks, Candidates, RAG, Agent Sessions/Memory, Evals, LLM Calls)")]
        Redis[("Redis 7 (Rate Limits, LLM Quotas, Short-Lived Caches, Pending Confirmations)")]
        Files[("Volume / Object Storage (Uploaded Resume Binaries)")]
    end

    UI --> Proxy
    Proxy --> Gateway
    Gateway --> Mongo
    Gateway --> Redis
    Gateway --> Files
    Gateway --> AIClient
    AIClient --> InternalAuth
    AIService --> Postgres
    AIService --> Redis
    Worker --> Postgres
```

---

## 2. Database Ownership & Single Source of Truth

To prevent split-brain state between MongoDB and PostgreSQL, each domain has an explicit primary owner:

| Domain / Entity | Authoritative Store | Derived / Indexed Copy | Synchronization & Deletion Policy |
|---|---|---|---|
| **Users, Auth, Sessions, Preferences** | MongoDB (`User`, `RefreshToken`) | `candidates.user_ref` in Postgres (keyed by Mongo `User._id`) | Created lazily on resume/agent interaction; deleted atomically during `DELETE /settings/account`. |
| **Uploaded Resumes & Versions** | MongoDB (`Resume`) + File Storage (`uploads/resumes/<userId>/`) | `candidates.parsed_profile`, `resume_chunks` (384-d pgvector + tsvector) | Upload parses via `ai-service` and indexes chunks in Postgres; `PATCH /resumes/:id/primary` or `PATCH /resumes/:id/sections` re-indexes primary chunks; `DELETE /resumes/:id` deletes file + Mongo doc + Postgres chunks if primary/matching `document_id`. |
| **Resume Analysis & Tailoring** | MongoDB (`ResumeAnalysis`) | Generated via `ai-service` (LLM + canonical taxonomy) | Cached per `(resumeId, targetRole)` with explicit re-run; deleted on resume delete or account delete. |
| **Discovered Jobs & Companies** | PostgreSQL (`companies`, `jobs`, `job_chunks`, `skills`, `job_skills`) | None (single source of truth) | Populated by `worker` / ATS crawlers; stale/closed lifecycle managed per-company crawl status. |
| **Job Applications (Kanban)** | MongoDB (`JobApplication`) | `match_feedback` signal (`save`/`apply`) in Postgres for ranking personalisation | Agent tools (`save_job`, `update_application_status`) execute real state transitions via Node backend/MongoDB + record `match_feedback` after explicit user confirmation. |
| **Copilot Conversations & Memories** | PostgreSQL (`agent_sessions`, `agent_messages`, `agent_tool_calls`, `agent_memory`, `llm_calls`) | MongoDB `RagChat` retained only for backwards compatibility or unified under `agent_sessions` | Every agent turn persists session/messages/tool calls/LLM costs in Postgres scoped strictly by verified `X-User-Id`. |
| **Mock Interviews** | MongoDB (`InterviewSession`) | Evaluated by `ai-service` (`POST /api/v1/interview/evaluate`) | Backend persists session, rubric scores, feedback, and timestamps; deleted on account deletion. |
| **Career Roadmaps & Progress** | MongoDB (`CareerRoadmap` / `User`) | Skill gaps computed dynamically against live Postgres jobs + verified user skills | Progress milestones persisted in MongoDB. |
| **Notifications & Audit Logs** | MongoDB (`Notification`, `AuditLog`) | None | Real application/interview/system events create `Notification` docs; admin actions write `AuditLog`. |
| **Rate Limits, Quotas, Confirmations** | Redis | None | Ephemeral TTL keys (`llm_quota:*`, `agent_confirm:<userId>:<token>`). |
| **Evaluations & Crawl Telemetry** | PostgreSQL (`eval_datasets`, `eval_cases`, `eval_runs`, `eval_results`, `crawl_runs`) | JSON snapshots under `ai-service/data/benchmarks/` | Read-only `/evals` reports served from Postgres / verified JSON; mutations gated to `admin`. |

---

## 3. Core Request & Data Flows

### 3.1 Authentication & Identity Propagation
1. Browser submits credentials or Google ID token to `/api/v1/auth/*` via Next.js same-origin proxy (`/api/v1/*`).
2. Express issues a short-lived JWT access token (15m) and sets a rotated `HttpOnly`, `SameSite=Lax` refresh cookie (`cc_refresh_token`) + CSRF protection for cookie-bearing state changes.
3. For any AI operation, Node.js authenticates the user via `requireAuth`, derives `userId = req.user.sub`, and calls FastAPI with:
   - `Authorization: Bearer <INTERNAL_API_SECRET>` (service-to-service trust)
   - `X-User-Id: <userId>` (verified user identity)
   - `X-User-Role: <role>` (verified role)
   - `X-Request-Id: <requestId>` (trace correlation)
4. FastAPI rejects any user-scoped endpoint missing `X-User-Id` (never falling back to `"anonymous"`), and rejects requests where a body/path `candidate_id` does not match `X-User-Id`.

### 3.2 Resume Upload, Parsing & RAG Indexing
1. User uploads `.pdf`, `.docx`, or `.txt` (≤ 5MB) to `POST /api/v1/resumes/upload` (or during onboarding, which creates the primary `Resume` record and links `User.onboarding`).
2. Node validates file signature (PDF `%PDF-` + structure, DOCX ZIP + `[Content_Types].xml`/`word/document.xml`, UTF-8 TXT), stores safely with UUID filename, and sends buffer to FastAPI `POST /api/v1/resumes/parse`.
3. FastAPI extracts text cleanly, detects scanned PDFs (`is_scanned`, `ocr_required`), extracts structured sections **without fabricating missing education/experience**, and computes canonical skills via `taxonomy.py`.
4. Node persists `Resume` in MongoDB and indexes full `rawText` chunks into Postgres `resume_chunks` (`document_id = resume._id`) using `bge-small-en-v1.5`.

### 3.3 Job Discovery & Hybrid Personalised Ranking
1. Background worker ingests live jobs from Greenhouse, Lever, Ashby, Arbeitnow, and Remotive, deduplicating by `(source, external_id)` and storing HNSW embeddings + `tsvector` chunks.
2. `POST /api/v1/jobs/search` executes the 5-stage `search_pipeline.py`: Query Understanding → Hybrid Dense+Lexical RRF (deduplicated per `job_id`) → Cross-Encoder Reranking → Candidate Personalisation → MMR Company Diversity.
3. `POST /api/v1/jobs/recommend` computes 5 explainable signals (`semantic_score`, `required_skill_coverage`, `preferred_skill_coverage`, `experience_alignment`, `role_match`) using the candidate's real `Resume` and `User.onboarding` preferences.

### 3.4 AI Career Copilot Agent & Confirmation Gate
1. User sends chat message to `POST /api/v1/agent/chat/stream`. Node enforces `llmQuotaMiddleware` and proxies with `X-User-Id`.
2. FastAPI retrieves user-scoped `agent_memory` and `resume_chunks`, sanitizes all untrusted job/resume/memory text (escaping closing delimiters), and runs the 12-tool Gemini/OpenAI/Anthropic loop under `asyncio.wait_for(WALL_CLOCK_TIMEOUT_SEC)`.
3. Mutating tools (`save_job`, `update_application_status`) **cannot** execute directly from an LLM `confirmed=true` flag. Instead, FastAPI generates a server-signed/pending `confirmation_token` bound to `(userId, tool, args)`, pauses the turn, and emits a `confirm_required` SSE event. Execution only proceeds when the user explicitly clicks **Confirm** in the UI and submits the `confirmation_token`.

---

## 4. External Integrations & Configuration Requirements

| Integration | Env Vars | Required For | Behaviour When Unconfigured |
|---|---|---|---|
| **Google Gemini** | `GEMINI_API_KEY` | Agent, LLM RAG, Interview LLM eval, Resume Tailoring | **Currently configured** in `.env` & `ai-service/.env`. |
| **OpenAI / Anthropic** | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | Optional fallback/alternate LLM providers | Skipped in `auto` mode; explicit selection returns `503 LLM_UNCONFIGURED`. |
| **Google OAuth** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | "Continue with Google" login/signup | Endpoint returns clear `503 OAUTH_NOT_CONFIGURED`; UI hides or disables with tooltip. |
| **SMTP Email** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Email verification, password reset emails, email reminders | Logs structured notice in dev; returns clear delivery-unavailable status in prod rather than silently pretending email sent. |
| **GitHub API** | `GITHUB_TOKEN` (optional OAuth/PAT) | Higher rate-limit public repo analysis; private repo data requires user OAuth | Unauthenticated public API (60 req/hr) works for public profiles; returns explicit `429`/`503` rate-limit message instead of fake repos. |
| **Sentry** | `SENTRY_DSN` | Production error tracking | Disabled cleanly when empty. |
