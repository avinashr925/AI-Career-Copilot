# Production & Staging Deployment Runbook

## 1. Topology

| Service | Host | Notes |
| :--- | :--- | :--- |
| `frontend/` | Vercel | Next.js 14 App Router (`NEXT_PUBLIC_API_URL`) |
| `backend/` | Render / Fly.io / Railway | Express API Gateway (`:4000`), only public backend |
| `ai-service/` | Render / Fly.io / Railway (private) | FastAPI + FastEmbed (`:8000`), protected by `INTERNAL_API_SECRET` |
| `worker` | Render / Fly.io / Railway (cron/worker) | `python -m app.worker` (daily 02:00 UTC crawl) |
| Postgres 16 + pgvector | Neon / Supabase | Run `alembic upgrade head` on deploy |
| MongoDB 7 | MongoDB Atlas | Auth, user profiles, resumes, job tracker |
| Redis 7 | Upstash / Managed Redis | Rate limiting |

---

## 2. Environment Variables

| Variable | Service | Required | Description |
| :--- | :--- | :--- | :--- |
| `INTERNAL_API_SECRET` | `backend`, `ai-service`, `worker` | Yes | ≥32-char shared Bearer secret (`openssl rand -hex 32`) |
| `DATABASE_URL` | `ai-service`, `worker` | Yes | `postgresql+asyncpg://user:pass@host:5432/db?ssl=require` |
| `MONGO_URI` | `backend` | Yes | MongoDB connection string |
| `JWT_ACCESS_SECRET` | `backend` | Yes | ≥32-char JWT signing secret |
| `JWT_REFRESH_SECRET` | `backend` | Yes | ≥32-char refresh token secret |
| `AI_SERVICE_URL` | `backend` | Yes | Private URL to `ai-service` |
| `ALLOWED_ORIGINS` | `ai-service` | Yes | JSON list containing gateway origin(s) |
| `CLIENT_URL` | `backend` | Yes | Frontend URL for CORS |
| `NEXT_PUBLIC_API_URL` | `frontend` | Yes | Public URL of `backend` `/api/v1` |
| `LLM_PROVIDER` | `ai-service` | No | `auto` (default), `openai`, `anthropic`, or `gemini` |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | `ai-service` | For LLM | At least one key for Agent + LLM RAG |

---

## 3. One-Command Local Boot

```bash
export INTERNAL_API_SECRET=$(openssl rand -hex 32)
docker compose up --build -d
docker compose exec ai-service python scripts/seed_and_migrate.py
```

---

## 4. Backup & Restore Procedures

### PostgreSQL + pgvector
```bash
# Backup (custom compressed archive)
pg_dump "$DATABASE_URL" --format=custom --file="pg_backup_$(date +%F).dump"

# Restore
pg_restore --dbname="$DATABASE_URL" --clean --if-exists pg_backup_YYYY-MM-DD.dump
```

### MongoDB
```bash
# Backup
mongodump --uri="$MONGO_URI" --archive="mongo_backup_$(date +%F).gz" --gzip

# Restore
mongorestore --uri="$MONGO_URI" --archive=mongo_backup_YYYY-MM-DD.gz --gzip --drop
```

---

## 5. Staging & Production Rollout + Rollback

1. Deploy `staging` branch: run `alembic upgrade head`, verify `/health` and `/ready` on `ai-service` and `backend`, run Playwright E2E against staging URL.
2. Promote to `main` (production): Vercel auto-deploys frontend; backend/ai-service build from pinned Dockerfiles.
3. **Rollback**:
   - Application rollback: re-deploy previous image tag / Vercel deployment.
   - Schema rollback: `alembic downgrade -1` (only if migration is backwards-incompatible).
