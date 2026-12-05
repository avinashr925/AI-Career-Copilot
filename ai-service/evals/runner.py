"""
Unified Eval Runner & CI Regression Gate.

Usage:
    python -m evals.runner            # Run full suite and save report
    python -m evals.runner --gate     # Fail (exit 1) if headline metrics regress > 0.03
    python -m evals.runner --fast     # Fast subset for PR CI
"""
import argparse
import asyncio
import json
import subprocess
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from sqlalchemy import select
from app.config import settings
from app.db.models import EvalDataset, EvalRun
from app.db.session import AsyncSessionLocal
from app.models.job import JobModel
from app.services.job_ingestion import job_ingestion_service
from app.services.llm_client import llm_client
from app.services.vector_store import vector_store
from evals.agent_eval import run_agent_eval
from evals.judge_calibration import run_judge_calibration, run_live_judge_calibration
from evals.rag_eval import run_rag_eval
from evals.retrieval_eval import run_retrieval_eval

SUITE_REPORT_PATH = settings.BENCHMARKS_DIR / "latest_eval_suite.json"
PREV_REPORT_PATH = settings.BENCHMARKS_DIR / "prev_eval_suite.json"
CORPUS_IDS_PATH = Path(__file__).resolve().parent / "datasets" / "retrieval_corpus_ids.json"

REGRESSION_THRESHOLD = 0.03


async def _load_eval_jobs() -> List[JobModel]:
    if CORPUS_IDS_PATH.exists():
        try:
            ids = json.loads(CORPUS_IDS_PATH.read_text())
            jobs: List[JobModel] = []
            # Fetch in batches or via vector_store
            for jid in ids:
                j = await vector_store.get_job_by_id(jid)
                if j:
                    jobs.append(j)
            if len(jobs) >= 50:
                return jobs
        except Exception:
            pass
    await job_ingestion_service.seed_initial_jobs()
    return await vector_store.list_all_jobs(limit=500)


async def _persist_eval_run(report: Dict[str, Any]) -> None:
    try:
        git_sha = subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], text=True).strip()
    except Exception:
        git_sha = None
    try:
        async with AsyncSessionLocal() as session:
            ds = (
                await session.execute(select(EvalDataset).where(EvalDataset.name == "full_eval_suite"))
            ).scalar_one_or_none()
            if not ds:
                ds = EvalDataset(
                    id=uuid.uuid4(),
                    name="full_eval_suite",
                    kind="retrieval",
                    description="Unified retrieval, RAG, agent, and judge calibration eval suite",
                )
                session.add(ds)
                await session.flush()

            session.add(
                EvalRun(
                    id=uuid.uuid4(),
                    dataset_id=ds.id,
                    git_sha=git_sha,
                    config_json={"mode": report.get("mode"), "live_llm": llm_client.is_configured()},
                    summary_metrics=report,
                )
            )
            await session.commit()
    except Exception as exc:
        # In unit tests using InMemoryAsyncVectorStore without Postgres, skip DB persistence gracefully
        print(f"Note: skipped Postgres eval_runs persistence: {exc}", file=sys.stderr)


async def run_full_eval_suite(fast: bool = False, write_report: bool = True) -> Dict[str, Any]:
    jobs = await _load_eval_jobs()

    retrieval = await run_retrieval_eval(jobs, max_queries=30 if fast else None)
    rag = await run_rag_eval(max_cases=20 if fast else None)
    agent = await run_agent_eval(max_tasks=16 if fast else None)
    if llm_client.is_configured():
        calibration = await run_live_judge_calibration(max_items=20 if fast else None)
    else:
        calibration = run_judge_calibration()

    report: Dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "mode": "fast" if fast else "full",
        "retrieval": retrieval,
        "rag": rag,
        "agent": agent,
        "judge_calibration": calibration,
    }

    if write_report:
        if SUITE_REPORT_PATH.exists():
            PREV_REPORT_PATH.write_text(SUITE_REPORT_PATH.read_text())
        SUITE_REPORT_PATH.write_text(json.dumps(report, indent=2))
        await _persist_eval_run(report)
    return report


def check_regression(current: Dict[str, Any], baseline: Dict[str, Any]) -> list[str]:
    regressions: list[str] = []
    cur_ndcg = current["retrieval"]["models"]["hybrid_rerank_personalisation"]["ndcg_at_10"]
    base_ndcg = baseline["retrieval"]["models"]["hybrid_rerank_personalisation"]["ndcg_at_10"]
    if cur_ndcg < base_ndcg - REGRESSION_THRESHOLD:
        regressions.append(f"Retrieval nDCG@10 regressed: {cur_ndcg} < {base_ndcg} - {REGRESSION_THRESHOLD}")

    cur_ag = current["agent"]["task_success_rate"]
    base_ag = baseline["agent"]["task_success_rate"]
    if cur_ag < base_ag - REGRESSION_THRESHOLD:
        regressions.append(f"Agent task_success_rate regressed: {cur_ag} < {base_ag} - {REGRESSION_THRESHOLD}")

    return regressions


def main() -> None:
    parser = argparse.ArgumentParser(description="Run AI Career Copilot Eval Suite")
    parser.add_argument("--fast", action="store_true", help="Run fast PR subset")
    parser.add_argument("--gate", action="store_true", help="Fail if metrics regress vs previous report")
    args = parser.parse_args()

    prev = json.loads(SUITE_REPORT_PATH.read_text()) if SUITE_REPORT_PATH.exists() else None
    report = asyncio.run(run_full_eval_suite(fast=args.fast))
    print(json.dumps({
        "retrieval_models": report["retrieval"]["models"],
        "rag": {k: v for k, v in report["rag"].items() if k != "failures"},
        "agent": {k: v for k, v in report["agent"].items() if k != "failures"},
        "judge_calibration": report["judge_calibration"],
    }, indent=2))

    if args.gate and prev:
        regs = check_regression(report, prev)
        if regs:
            print("EVAL REGRESSION GATE FAILED:", regs, file=sys.stderr)
            sys.exit(1)
        print("EVAL REGRESSION GATE PASSED.")


if __name__ == "__main__":
    main()
