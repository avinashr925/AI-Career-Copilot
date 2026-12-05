import json
from fastapi import APIRouter, Depends, Query
from app.config import settings
from app.middleware.auth import require_admin_role
from app.services.evaluator import evaluator_service
from app.services.job_ingestion import job_ingestion_service

router = APIRouter(prefix="/evaluation", tags=["Evaluation"])


@router.post("/run")
async def run_evaluation_benchmark(
    k: int = Query(3, ge=1, le=10),
    _admin: str = Depends(require_admin_role),
):
    await job_ingestion_service.seed_initial_jobs()
    return await evaluator_service.run_benchmark_experiment(k=k)


@router.get("/latest")
async def get_latest_evaluation_report():
    report_file = settings.BENCHMARKS_DIR / "latest_evaluation_report.json"
    if report_file.exists():
        return json.loads(report_file.read_text())
    return await run_evaluation_benchmark()


@router.get("/suite")
async def get_eval_suite_report():
    """Returns the latest eval suite runs from Postgres eval_runs (falling back to JSON)."""
    from sqlalchemy import select
    from app.db.models import EvalRun
    from app.db.session import AsyncSessionLocal

    try:
        async with AsyncSessionLocal() as session:
            rows = (
                await session.execute(select(EvalRun).order_by(EvalRun.created_at.desc()).limit(2))
            ).scalars().all()
            if rows:
                current = rows[0].summary_metrics
                previous = rows[1].summary_metrics if len(rows) > 1 else None
                return {"current": current, "previous": previous}
    except Exception:
        pass

    suite_file = settings.BENCHMARKS_DIR / "latest_eval_suite.json"
    prev_file = settings.BENCHMARKS_DIR / "prev_eval_suite.json"
    current = json.loads(suite_file.read_text()) if suite_file.exists() else None
    previous = json.loads(prev_file.read_text()) if prev_file.exists() else None
    return {"current": current, "previous": previous}


@router.post("/suite/run")
async def run_eval_suite_endpoint(
    fast: bool = Query(True),
    _admin: str = Depends(require_admin_role),
):
    from evals.runner import run_full_eval_suite
    report = await run_full_eval_suite(fast=fast)
    return report
