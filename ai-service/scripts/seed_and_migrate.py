"""
Run Alembic migrations to head and seed initial jobs into PostgreSQL + pgvector.

Usage:
    python scripts/seed_and_migrate.py
"""
import asyncio
import logging
import subprocess
import sys
from pathlib import Path

# Ensure ai-service root is on sys.path
ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from app.services.job_ingestion import job_ingestion_service  # noqa: E402
from app.services.vector_store import vector_store  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("seed_and_migrate")


def run_alembic_upgrade() -> None:
    logger.info("Running Alembic migrations (upgrade head)...")
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=str(ROOT_DIR),
        check=True,
    )
    logger.info("Alembic migrations applied.")


async def seed_jobs() -> None:
    await job_ingestion_service.seed_initial_jobs()
    count = await vector_store.count_jobs()
    logger.info("Active jobs in PostgreSQL pgvector index: %d", count)


def main() -> None:
    run_alembic_upgrade()
    asyncio.run(seed_jobs())


if __name__ == "__main__":
    main()
