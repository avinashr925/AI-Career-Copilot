from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from contextlib import asynccontextmanager
import json
import logging
import time
import uuid

from app.config import settings
from app.middleware.auth import InternalAuthMiddleware
from app.services.job_ingestion import job_ingestion_service
from app.api.v1.resumes import router as resumes_router
from app.api.v1.jobs import router as jobs_router
from app.api.v1.agent import router as agent_router
from app.api.v1.rag import router as rag_router
from app.api.v1.interview import router as interview_router
from app.api.v1.evaluation import router as eval_router

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("ai_service")

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing AI Microservice & PostgreSQL pgvector Index...")
    from sqlalchemy import text
    from app.db.session import AsyncSessionLocal

    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
            has_alembic = await session.scalar(text("SELECT to_regclass('public.alembic_version')"))
            has_jobs = await session.scalar(text("SELECT to_regclass('public.jobs')"))
    except Exception as exc:
        logger.critical(
            "FATAL: Cannot connect to PostgreSQL at startup (%s). "
            "Check DATABASE_URL and ensure Postgres is running.",
            exc,
        )
        raise RuntimeError(f"PostgreSQL unreachable on startup: {exc}") from exc

    if not has_alembic or not has_jobs:
        msg = (
            "FATAL: PostgreSQL schema/migrations are missing (alembic_version or jobs table not found). "
            "Run 'alembic upgrade head' in ai-service/ before starting."
        )
        logger.critical(msg)
        raise RuntimeError(msg)

    try:
        await job_ingestion_service.seed_initial_jobs()
    except Exception as e:
        logger.error("Error seeding initial jobs: %s", e, exc_info=True)
    yield
    logger.info("Shutting down AI Microservice.")

app = FastAPI(
    title="AI Career Copilot - Intelligence Microservice",
    description="AI backend for resume parsing, embeddings, semantic job search, hybrid ranking, LLM agent, and RAG.",
    version="2.0.0",
    lifespan=lifespan
)

# Service-to-service auth: every route except /health, /ready requires a Bearer token
app.add_middleware(InternalAuthMiddleware)

# CORS: added last so it executes FIRST (Starlette LIFO) and handles preflight OPTIONS before auth
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-User-Id", "X-User-Role", "X-Request-Id"],
)

_METRICS = {"requests_total": 0, "errors_total": 0, "duration_ms_sum": 0.0}


@app.middleware("http")
async def add_request_context(request: Request, call_next):
    """Attach a request ID, emit structured JSON log, and record Prometheus counters."""
    request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
    start_time = time.time()
    response = await call_next(request)
    duration_ms = round((time.time() - start_time) * 1000, 2)
    _METRICS["requests_total"] += 1
    _METRICS["duration_ms_sum"] += duration_ms
    if response.status_code >= 500:
        _METRICS["errors_total"] += 1
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Process-Time"] = f"{duration_ms}ms"
    logger.info(json.dumps({
        "request_id": request_id,
        "method": request.method,
        "path": request.url.path,
        "status": response.status_code,
        "duration_ms": duration_ms,
    }))
    return response


@app.get("/metrics", tags=["System"], response_class=PlainTextResponse)
async def prometheus_metrics():
    return (
        f"# TYPE ai_service_requests_total counter\n"
        f"ai_service_requests_total {_METRICS['requests_total']}\n"
        f"# TYPE ai_service_errors_total counter\n"
        f"ai_service_errors_total {_METRICS['errors_total']}\n"
        f"# TYPE ai_service_duration_ms_sum counter\n"
        f"ai_service_duration_ms_sum {round(_METRICS['duration_ms_sum'], 2)}\n"
    )

@app.get("/health", tags=["System"])
async def health_check():
    return {
        "status": "healthy",
        "service": "ai-copilot-service",
        "environment": settings.ENVIRONMENT,
        "embedding_model": settings.EMBEDDING_MODEL_NAME
    }

@app.get("/ready", tags=["System"])
async def readiness_check():
    from app.services.vector_store import vector_store
    try:
        count = await vector_store.count_jobs()
        return {
            "status": "ready",
            "indexed_jobs_count": count,
            "database": "postgres_pgvector_connected"
        }
    except Exception as exc:
        logger.warning("Readiness check failed: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "not_ready", "database": "unavailable"},
        )

# Register API routers
app.include_router(resumes_router, prefix=settings.API_V1_STR)
app.include_router(jobs_router, prefix=settings.API_V1_STR)
app.include_router(agent_router, prefix=settings.API_V1_STR)
app.include_router(rag_router, prefix=settings.API_V1_STR)
app.include_router(interview_router, prefix=settings.API_V1_STR)
app.include_router(eval_router, prefix=settings.API_V1_STR)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=True)
