#!/usr/bin/env python3
"""Phase B verification: index stats, idempotency, stale/closed transitions, and EXPLAIN ANALYZE."""
from __future__ import annotations

import asyncio
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "ai-service"))
os.chdir(str(ROOT / "ai-service"))

from sqlalchemy import delete, select, text, update
from app.db.models import Job
from app.db.session import AsyncSessionLocal
from app.ingestion.adapters.base import RawJobPosting
from app.ingestion.crawler import crawler_service


async def verify_idempotency() -> None:
    print("\n=== 1. IDEMPOTENCY & CONTENT_HASH RE-EMBED PROOF ===")
    ext_id = f"idem_test_{uuid.uuid4().hex[:8]}"
    p1 = RawJobPosting(
        source="fixture_test",
        external_id=ext_id,
        company_name="Acme Systems",
        title="Senior Backend Engineer",
        location="Remote",
        description_html="<p>Build distributed systems in Python and PostgreSQL.</p>",
        apply_url="https://example.com/jobs/1",
    )
    async with AsyncSessionLocal() as s:
        r1 = await crawler_service.process_postings(s, [p1])
        await s.commit()
    print(f"Run 1 (new): {r1}")
    assert r1["added"] == 1 and r1["unchanged"] == 0 and r1["embed_time_sec"] > 0

    async with AsyncSessionLocal() as s:
        r2 = await crawler_service.process_postings(s, [p1])
        await s.commit()
    print(f"Run 2 (identical): {r2}")
    assert r2["added"] == 0 and r2["updated"] == 0 and r2["unchanged"] == 1 and r2["embed_time_sec"] == 0.0

    p1_changed = RawJobPosting(
        source="fixture_test",
        external_id=ext_id,
        company_name="Acme Systems",
        title="Senior Backend Engineer",
        location="Remote",
        description_html="<p>Build distributed systems in Python, Go, and PostgreSQL with Kafka.</p>",
        apply_url="https://example.com/jobs/1",
    )
    async with AsyncSessionLocal() as s:
        r3 = await crawler_service.process_postings(s, [p1_changed])
        await s.commit()
    print(f"Run 3 (changed content_hash): {r3}")
    assert r3["updated"] == 1 and r3["added"] == 0 and r3["embed_time_sec"] > 0

    # Cleanup
    async with AsyncSessionLocal() as s:
        await s.execute(delete(Job).where(Job.source == "fixture_test", Job.external_id == ext_id))
        await s.commit()


async def verify_stale_and_closed() -> None:
    print("\n=== 2. STALE & CLOSED LIFECYCLE TRANSITION PROOF ===")
    ext_id = f"lifecycle_test_{uuid.uuid4().hex[:8]}"
    p = RawJobPosting(
        source="fixture_lifecycle",
        external_id=ext_id,
        company_name="Lifecycle Corp",
        title="Platform Engineer",
        location="Remote",
        description_html="<p>Kubernetes and Terraform infrastructure.</p>",
        apply_url="https://example.com/jobs/2",
    )
    async with AsyncSessionLocal() as s:
        await crawler_service.process_postings(s, [p])
        await s.commit()

    # Simulate job not seen for 30h -> should become 'stale'
    t_30h = datetime.now(timezone.utc) - timedelta(hours=30)
    async with AsyncSessionLocal() as s:
        await s.execute(
            update(Job).where(Job.source == "fixture_lifecycle", Job.external_id == ext_id).values(last_seen_at=t_30h)
        )
        await crawler_service.mark_stale_and_closed(s, "fixture_lifecycle")
        await s.commit()
        status_1 = await s.scalar(select(Job.status).where(Job.source == "fixture_lifecycle", Job.external_id == ext_id))
    print(f"After 30h unseen -> status={status_1}")
    assert status_1 == "stale"

    # Simulate job not seen for 80h -> should become 'closed'
    t_80h = datetime.now(timezone.utc) - timedelta(hours=80)
    async with AsyncSessionLocal() as s:
        await s.execute(
            update(Job).where(Job.source == "fixture_lifecycle", Job.external_id == ext_id).values(last_seen_at=t_80h)
        )
        closed_cnt = await crawler_service.mark_stale_and_closed(s, "fixture_lifecycle")
        await s.commit()
        status_2 = await s.scalar(select(Job.status).where(Job.source == "fixture_lifecycle", Job.external_id == ext_id))
    print(f"After 80h unseen -> status={status_2}, closed_count={closed_cnt}")
    assert status_2 == "closed" and closed_cnt >= 1

    # Cleanup
    async with AsyncSessionLocal() as s:
        await s.execute(delete(Job).where(Job.source == "fixture_lifecycle", Job.external_id == ext_id))
        await s.commit()


async def run_explain_queries() -> None:
    print("\n=== 3. EXPLAIN ANALYZE FOR 5 HOTTEST QUERIES ===")
    vec_literal = "[" + ",".join(["0.01"] * 384) + "]"
    queries = [
        (
            "1. Dense HNSW job search with active status & workplace pre-filter",
            f"""
            EXPLAIN (ANALYZE, BUFFERS)
            SELECT j.id, j.title, (1 - (jc.embedding <=> '{vec_literal}'::vector)) AS sim
            FROM job_chunks jc
            JOIN jobs j ON j.id = jc.job_id
            WHERE j.status = 'active' AND j.workplace_type = 'remote'
            ORDER BY jc.embedding <=> '{vec_literal}'::vector
            LIMIT 20
            """,
        ),
        (
            "2. Full-text GIN lexical search over job chunks",
            """
            EXPLAIN (ANALYZE, BUFFERS)
            SELECT j.id, j.title, ts_rank_cd(jc.tsv, plainto_tsquery('english', 'python distributed systems')) AS rank
            FROM job_chunks jc
            JOIN jobs j ON j.id = jc.job_id
            WHERE j.status = 'active' AND jc.tsv @@ plainto_tsquery('english', 'python distributed systems')
            ORDER BY rank DESC
            LIMIT 50
            """,
        ),
        (
            "3. Per-candidate Resume RAG chunk retrieval",
            f"""
            EXPLAIN (ANALYZE, BUFFERS)
            SELECT rc.id, rc.section, rc.text, (1 - (rc.embedding <=> '{vec_literal}'::vector)) AS sim
            FROM resume_chunks rc
            JOIN candidates c ON c.id = rc.candidate_id
            WHERE c.user_ref = 'user_123'
            ORDER BY rc.embedding <=> '{vec_literal}'::vector
            LIMIT 4
            """,
        ),
        (
            "4. Stale job detection sweep after crawl",
            """
            EXPLAIN (ANALYZE, BUFFERS)
            SELECT id, external_id
            FROM jobs
            WHERE source = 'greenhouse' AND status = 'active' AND last_seen_at < NOW() - INTERVAL '24 hours'
            """,
        ),
        (
            "5. Candidate match feedback history for personalisation",
            """
            EXPLAIN (ANALYZE, BUFFERS)
            SELECT job_id, signal, created_at
            FROM match_feedback
            WHERE candidate_id = '00000000-0000-0000-0000-000000000001'
            ORDER BY created_at DESC
            LIMIT 100
            """,
        ),
    ]

    async with AsyncSessionLocal() as s:
        for title, sql in queries:
            print(f"\n--- {title} ---")
            rows = (await s.execute(text(sql))).all()
            for r in rows:
                print(r[0])


async def main() -> None:
    await verify_idempotency()
    await verify_stale_and_closed()
    await run_explain_queries()


if __name__ == "__main__":
    asyncio.run(main())
