# Deployment & Configuration Guide

## 1. Service Topology
1. **Frontend (`frontend/`, port 3000)**: Next.js 14 App Router UI. Proxies `/api/v1/*` requests to `BACKEND_URL` via `src/app/api/v1/[...path]/route.ts`.
2. **Backend Gateway (`backend/`, port 4000)**: Express + TypeScript REST/SSE API. Connects to MongoDB (`MONGO_URI`), optional Redis (`REDIS_URL` for rate limiting / token accounting; falls back gracefully when absent), and AI microservice (`AI_SERVICE_URL`).
3. **AI Microservice (`ai-service/`, port 8000)**: FastAPI + asyncpg + SQLAlchemy + pgvector (`DATABASE_URL`). Requires Alembic migrations (`alembic upgrade head`) before boot (`app/main.py` checks `alembic_version` and `jobs` tables at startup).

## 2. Required Environment Variables
See root `.env.example`, `backend/.env.example`, and `ai-service/.env.example`:
- **Secrets (min 32 chars)**: `INTERNAL_API_SECRET` (shared between `backend` and `ai-service`), `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`.
- **Databases**: `MONGO_URI`, `DATABASE_URL` (`postgresql+asyncpg://...`), optional `REDIS_URL`.
- **LLM Configuration**:
  - `LLM_PROVIDER`: `auto` | `gemini` | `openai` | `anthropic`. When set to an explicit provider name, the matching API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) MUST be present; the service never silently switches providers.
  - `LLM_MODEL` (optional global override) or provider defaults: `GEMINI_MODEL=gemini-3.5-flash-lite`, `OPENAI_MODEL=gpt-4o-mini`, `ANTHROPIC_MODEL=claude-3-5-haiku-20241022`.

## 3. Startup Commands
With Docker Compose (`docker-compose.yml`):
```bash
cp .env.example .env
# Populate INTERNAL_API_SECRET, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, and at least one LLM key
docker compose config -q
docker compose up --build
```
Local development:
1. Start MongoDB, PostgreSQL 16 (with `pgvector` extension), and optionally Redis.
2. Run database migrations: `cd ai-service && alembic upgrade head`.
3. Start AI service: `cd ai-service && uvicorn app.main:app --port 8000`.
4. Build & start Backend: `cd backend && npm run build && node dist/server.js`.
5. Build & start Frontend: `cd frontend && npm run build && npm run start`.
6. Trigger live job crawl (admin account): `POST /api/v1/jobs/discovery/crawl` or check `/status`.
