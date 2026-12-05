"""
Scheduled multi-source job crawler with:
- content_hash change detection (unchanged jobs are never re-embedded)
- batch chunking & BGE passage embedding
- last_seen_at bookkeeping and automatic stale/closed transitions
- CrawlRun health telemetry
"""
import asyncio
import logging
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import httpx
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Company, CrawlRun, EvalRun, Job, JobChunk, JobSkill, Skill
from app.db.session import AsyncSessionLocal
from app.ingestion.adapters.arbeitnow import ArbeitnowAdapter
from app.ingestion.adapters.ashby import AshbyAdapter
from app.ingestion.adapters.base import JobSourceAdapter, RawJobPosting
from app.ingestion.adapters.greenhouse import GreenhouseAdapter
from app.ingestion.adapters.lever import LeverAdapter
from app.ingestion.adapters.remotive import RemotiveAdapter
from app.ingestion.companies_seed import COMPANIES_SEED
from app.ingestion.normaliser import (
    chunk_job_description,
    compute_content_hash,
    extract_metadata_regex,
    html_to_clean_text,
)
from app.services.embeddings import embedding_service

logger = logging.getLogger(__name__)

STALE_AFTER_HOURS = 24
CLOSED_AFTER_HOURS = 72


class JobCrawlerService:
    def __init__(self) -> None:
        self.ats_adapters: Dict[str, JobSourceAdapter] = {
            "greenhouse": GreenhouseAdapter(),
            "lever": LeverAdapter(),
            "ashby": AshbyAdapter(),
        }
        self.feed_adapters: Dict[str, JobSourceAdapter] = {
            "remotive": RemotiveAdapter(),
            "arbeitnow": ArbeitnowAdapter(),
        }

    async def seed_companies(self, session: Optional[AsyncSession] = None) -> int:
        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            for comp in COMPANIES_SEED:
                stmt = (
                    pg_insert(Company)
                    .values(
                        id=uuid.uuid4(),
                        name=comp["name"],
                        ats_type=comp["ats_type"],
                        board_token=comp["board_token"],
                        careers_url=comp["careers_url"],
                    )
                    .on_conflict_do_nothing(constraint="uq_companies_ats_token")
                )
                await session.execute(stmt)
            if owns:
                await session.commit()
            return len(COMPANIES_SEED)
        except Exception:
            if owns:
                await session.rollback()
            raise
        finally:
            if owns:
                await session.close()

    async def _upsert_skills_for_job(
        self,
        session: AsyncSession,
        job_id: uuid.UUID,
        req_skills: List[str],
        pref_skills: List[str],
        skill_cache: Optional[Dict[str, uuid.UUID]] = None,
    ) -> None:
        await session.execute(delete(JobSkill).where(JobSkill.job_id == job_id))
        seen: set[str] = set()
        to_link: List[JobSkill] = []
        for skill_name, is_req in [(s, True) for s in req_skills] + [(s, False) for s in pref_skills]:
            key = skill_name.lower()
            if key in seen:
                continue
            seen.add(key)

            skill_id = skill_cache.get(skill_name) if skill_cache is not None else None
            if not skill_id:
                existing = (
                    await session.execute(select(Skill).where(Skill.canonical_name == skill_name))
                ).scalar_one_or_none()
                if not existing:
                    skill_id = uuid.uuid4()
                    session.add(Skill(id=skill_id, canonical_name=skill_name, aliases=[]))
                    await session.flush()
                else:
                    skill_id = existing.id
                if skill_cache is not None:
                    skill_cache[skill_name] = skill_id

            to_link.append(JobSkill(job_id=job_id, skill_id=skill_id, required=is_req))
        if to_link:
            session.add_all(to_link)

    async def process_postings(
        self,
        session: AsyncSession,
        postings: List[RawJobPosting],
        company_id: Optional[uuid.UUID] = None,
    ) -> Dict[str, Any]:
        """Upsert postings with content_hash change detection and batch embedding."""
        added = 0
        updated = 0
        unchanged = 0
        embed_time_sec = 0.0
        now = datetime.now(timezone.utc)

        if not postings:
            return {"added": 0, "updated": 0, "unchanged": 0, "embed_time_sec": 0.0}

        # Pre-fetch existing (source, external_id) rows in one query
        ext_ids = list({p.external_id for p in postings})
        sources = list({p.source for p in postings})
        existing_rows = (
            await session.execute(
                select(Job.id, Job.source, Job.external_id, Job.content_hash).where(
                    Job.source.in_(sources), Job.external_id.in_(ext_ids)
                )
            )
        ).all()
        existing_map = {(r.source, r.external_id): (r.id, r.content_hash) for r in existing_rows}

        # Pre-load skills cache once for this batch
        skill_rows = (await session.execute(select(Skill.canonical_name, Skill.id))).all()
        skill_cache: Dict[str, uuid.UUID] = {r[0]: r[1] for r in skill_rows}

        unchanged_ids: List[uuid.UUID] = []
        to_embed: List[tuple[uuid.UUID, List[str]]] = []
        seen_in_batch: set[tuple[str, str]] = set()

        for raw in postings:
            batch_key = (raw.source, raw.external_id)
            if batch_key in seen_in_batch:
                continue
            seen_in_batch.add(batch_key)

            clean_desc = html_to_clean_text(raw.description_html)
            if not clean_desc:
                clean_desc = raw.title
            c_hash = compute_content_hash(raw.title, raw.company_name, raw.location, clean_desc)

            existing = existing_map.get(batch_key)
            if existing and existing[1] == c_hash:
                unchanged_ids.append(existing[0])
                unchanged += 1
                continue

            meta = extract_metadata_regex(
                title=raw.title,
                location=raw.location,
                description_text=clean_desc,
                raw_workplace=raw.raw_workplace,
                raw_employment=raw.raw_employment,
            )

            raw_meta = {
                **raw.raw_metadata,
                "company": raw.company_name,
                "required_skills": meta.required_skills,
                "preferred_skills": meta.preferred_skills,
            }

            if existing:
                job_id = existing[0]
                await session.execute(
                    update(Job)
                    .where(Job.id == job_id)
                    .values(
                        title=raw.title[:512],
                        location=raw.location[:255],
                        country=meta.country,
                        workplace_type=meta.workplace_type,
                        employment_type=meta.employment_type,
                        seniority=meta.seniority,
                        salary_min=meta.salary_min,
                        salary_max=meta.salary_max,
                        salary_currency=meta.salary_currency,
                        description_text=clean_desc,
                        apply_url=raw.apply_url,
                        posted_at=raw.posted_at,
                        last_seen_at=now,
                        status="active",
                        content_hash=c_hash,
                        extraction_method=meta.extraction_method,
                        raw_metadata=raw_meta,
                    )
                )
                updated += 1
            else:
                job_id = uuid.uuid4()
                session.add(
                    Job(
                        id=job_id,
                        company_id=company_id,
                        source=raw.source,
                        external_id=raw.external_id,
                        title=raw.title[:512],
                        location=raw.location[:255],
                        country=meta.country,
                        workplace_type=meta.workplace_type,
                        employment_type=meta.employment_type,
                        seniority=meta.seniority,
                        salary_min=meta.salary_min,
                        salary_max=meta.salary_max,
                        salary_currency=meta.salary_currency,
                        description_text=clean_desc,
                        apply_url=raw.apply_url,
                        posted_at=raw.posted_at,
                        first_seen_at=now,
                        last_seen_at=now,
                        status="active",
                        content_hash=c_hash,
                        extraction_method=meta.extraction_method,
                        raw_metadata=raw_meta,
                    )
                )
                await session.flush()
                added += 1

            await self._upsert_skills_for_job(
                session, job_id, meta.required_skills, meta.preferred_skills, skill_cache=skill_cache
            )
            chunks = chunk_job_description(f"{raw.title} at {raw.company_name}. {clean_desc}")
            to_embed.append((job_id, chunks))

        if unchanged_ids:
            await session.execute(
                update(Job)
                .where(Job.id.in_(unchanged_ids))
                .values(last_seen_at=now, status="active")
            )

        # Batch embed all new/updated job chunks in one pass
        if to_embed:
            flat_texts = [text for _, chunks in to_embed for text in chunks]
            t_emb = time.perf_counter()
            flat_embs = embedding_service.embed_batch(flat_texts)
            embed_time_sec = round(time.perf_counter() - t_emb, 3)

            changed_job_ids = [jid for jid, _ in to_embed]
            await session.execute(delete(JobChunk).where(JobChunk.job_id.in_(changed_job_ids)))

            new_chunks: List[JobChunk] = []
            idx = 0
            for job_id, chunks in to_embed:
                for c_idx, chunk_text in enumerate(chunks):
                    new_chunks.append(
                        JobChunk(
                            id=uuid.uuid4(),
                            job_id=job_id,
                            chunk_index=c_idx,
                            text=chunk_text,
                            embedding=flat_embs[idx],
                        )
                    )
                    idx += 1
            session.add_all(new_chunks)

        return {
            "added": added,
            "updated": updated,
            "unchanged": unchanged,
            "embed_time_sec": embed_time_sec,
        }

    async def mark_stale_and_closed(self, session: AsyncSession, source: str) -> int:
        """Transition unseen jobs to stale (>24h) or closed (>72h)."""
        now = datetime.now(timezone.utc)
        stale_cutoff = now - timedelta(hours=STALE_AFTER_HOURS)
        closed_cutoff = now - timedelta(hours=CLOSED_AFTER_HOURS)

        await session.execute(
            update(Job)
            .where(Job.source == source, Job.status == "active", Job.last_seen_at < stale_cutoff)
            .values(status="stale")
        )
        closed_res = await session.execute(
            update(Job)
            .where(Job.source == source, Job.status.in_(["active", "stale"]), Job.last_seen_at < closed_cutoff)
            .values(status="closed")
            .returning(Job.id)
        )
        return len(closed_res.all())

    async def run_source_crawl(self, source: str, max_companies: int = 200) -> Dict[str, Any]:
        """Execute a full crawl pass for one source and record CrawlRun telemetry."""
        async with AsyncSessionLocal() as session:
            run = CrawlRun(id=uuid.uuid4(), source=source, status="running")
            session.add(run)
            await session.commit()
            run_id = run.id

        totals: Dict[str, Any] = {"added": 0, "updated": 0, "unchanged": 0, "closed": 0, "errors": 0, "embed_time_sec": 0.0}
        error_msgs: List[str] = []

        try:
            async with httpx.AsyncClient(
                headers={"User-Agent": "AICareerCopilot-Crawler/2.0"},
                follow_redirects=True,
            ) as client:
                async with AsyncSessionLocal() as session:
                    if source in self.ats_adapters:
                        await self.seed_companies(session)
                        companies = (
                            await session.execute(
                                select(Company)
                                .where(Company.ats_type == source)
                                .order_by(Company.last_crawled_at.asc().nullsfirst())
                                .limit(max_companies)
                            )
                        ).scalars().all()

                        adapter = self.ats_adapters[source]
                        for comp in companies:
                            try:
                                postings = await adapter.fetch_jobs(
                                    client, board_token=comp.board_token, company_name=comp.name
                                )
                                stats = await self.process_postings(session, postings, company_id=comp.id)
                                totals["added"] += stats["added"]
                                totals["updated"] += stats["updated"]
                                totals["unchanged"] += stats["unchanged"]
                                totals["embed_time_sec"] = round(totals["embed_time_sec"] + stats.get("embed_time_sec", 0.0), 3)
                                comp.last_crawled_at = datetime.now(timezone.utc)
                                await session.commit()
                            except Exception as exc:
                                await session.rollback()
                                totals["errors"] += 1
                                error_msgs.append(f"{comp.name}: {exc}")
                                logger.warning("Crawl failed for %s (%s): %s", comp.name, source, exc)
                    elif source in self.feed_adapters:
                        adapter = self.feed_adapters[source]
                        postings = await adapter.fetch_jobs(client)
                        stats = await self.process_postings(session, postings)
                        totals["added"] += stats["added"]
                        totals["updated"] += stats["updated"]
                        totals["unchanged"] += stats["unchanged"]
                        totals["embed_time_sec"] = round(totals["embed_time_sec"] + stats.get("embed_time_sec", 0.0), 3)
                        await session.commit()

                    if totals["errors"] == 0:
                        totals["closed"] = await self.mark_stale_and_closed(session, source)
                        await session.commit()

            async with AsyncSessionLocal() as session:
                await session.execute(
                    update(CrawlRun)
                    .where(CrawlRun.id == run_id)
                    .values(
                        finished_at=datetime.now(timezone.utc),
                        status="completed",
                        jobs_added=totals["added"],
                        jobs_updated=totals["updated"],
                        jobs_unchanged=totals["unchanged"],
                        jobs_closed=totals["closed"],
                        error_count=totals["errors"],
                        error_summary="\n".join(error_msgs[:10]) if error_msgs else None,
                    )
                )
                await session.commit()
        except Exception as exc:
            logger.error("Fatal crawl failure for %s: %s", source, exc, exc_info=True)
            async with AsyncSessionLocal() as session:
                await session.execute(
                    update(CrawlRun)
                    .where(CrawlRun.id == run_id)
                    .values(
                        finished_at=datetime.now(timezone.utc),
                        status="failed",
                        error_count=totals["errors"] + 1,
                        error_summary=str(exc),
                    )
                )
                await session.commit()

        return {"source": source, **totals}

    async def run_all_sources(self) -> List[Dict[str, Any]]:
        results = []
        for source in ["greenhouse", "lever", "ashby", "arbeitnow", "remotive"]:
            results.append(await self.run_source_crawl(source))
        return results

    async def get_crawl_health(self, session: Optional[AsyncSession] = None) -> Dict[str, Any]:
        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            active_count = int(
                (await session.execute(select(func.count(Job.id)).where(Job.status == "active"))).scalar_one() or 0
            )
            stale_count = int(
                (await session.execute(select(func.count(Job.id)).where(Job.status == "stale"))).scalar_one() or 0
            )
            closed_count = int(
                (await session.execute(select(func.count(Job.id)).where(Job.status == "closed"))).scalar_one() or 0
            )
            company_count = int(
                (await session.execute(select(func.count(Company.id)))).scalar_one() or 0
            )
            src_rows = (
                await session.execute(
                    select(Job.source, func.count(Job.id))
                    .where(Job.status == "active")
                    .group_by(Job.source)
                    .order_by(func.count(Job.id).desc())
                )
            ).all()
            jobs_by_source = {row[0]: int(row[1]) for row in src_rows}

            latest_eval = (
                await session.execute(select(EvalRun).order_by(EvalRun.created_at.desc()).limit(1))
            ).scalar_one_or_none()

            runs = (
                await session.execute(select(CrawlRun).order_by(CrawlRun.started_at.desc()).limit(20))
            ).scalars().all()

            return {
                "active_jobs": active_count,
                "stale_jobs": stale_count,
                "closed_jobs": closed_count,
                "tracked_companies": company_count,
                "jobs_by_source": jobs_by_source,
                "latest_eval_run": (
                    {
                        "id": str(latest_eval.id),
                        "metrics": latest_eval.summary_metrics,
                        "created_at": latest_eval.created_at.isoformat() if latest_eval.created_at else None,
                    }
                    if latest_eval
                    else None
                ),
                "recent_runs": [
                    {
                        "id": str(r.id),
                        "source": r.source,
                        "status": r.status,
                        "started_at": r.started_at.isoformat() if r.started_at else None,
                        "finished_at": r.finished_at.isoformat() if r.finished_at else None,
                        "jobs_added": r.jobs_added,
                        "jobs_updated": r.jobs_updated,
                        "jobs_unchanged": r.jobs_unchanged,
                        "jobs_closed": r.jobs_closed,
                        "error_count": r.error_count,
                        "error_summary": r.error_summary,
                    }
                    for r in runs
                ],
            }
        finally:
            if owns:
                await session.close()


crawler_service = JobCrawlerService()
