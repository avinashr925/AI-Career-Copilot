"""
Scheduled job-ingestion worker using APScheduler.

Runs a daily full crawl across Greenhouse, Lever, Ashby, Arbeitnow, and Remotive
(respecting Remotive's <= 4x/day guideline).

Usage:
    python -m app.worker           # Start daily scheduler daemon
    python -m app.worker --once    # Run one full crawl and exit
"""
import argparse
import asyncio
import logging
import signal

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.ingestion.crawler import crawler_service

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("ingestion_worker")


async def run_daily_crawl() -> None:
    logger.info("Starting scheduled daily job crawl across all sources...")
    results = await crawler_service.run_all_sources()
    logger.info("Daily crawl completed: %s", results)


async def main(run_once: bool = False) -> None:
    if run_once:
        await run_daily_crawl()
        return

    scheduler = AsyncIOScheduler()
    # Daily at 02:00 UTC
    scheduler.add_job(run_daily_crawl, CronTrigger(hour=2, minute=0), id="daily_job_crawl", replace_existing=True)
    scheduler.start()
    logger.info("APScheduler ingestion worker started (daily_job_crawl at 02:00 UTC).")

    stop_event = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, stop_event.set)
    await stop_event.wait()
    scheduler.shutdown(wait=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="AI Career Copilot Job Ingestion Worker")
    parser.add_argument("--once", action="store_true", help="Run one full crawl immediately and exit")
    args = parser.parse_args()
    asyncio.run(main(run_once=args.once))
