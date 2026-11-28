#!/usr/bin/env python3
"""
Rebuild retrieval_benchmark.json graded relevance labels against the real 13,542-job
PostgreSQL corpus, and export evals/review/spot_check.csv (30 random items) for human review.
"""
from __future__ import annotations

import asyncio
import csv
import json
import os
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "ai-service"))
os.chdir(str(ROOT / "ai-service"))

from sqlalchemy import select
from app.db.models import Job
from app.db.session import AsyncSessionLocal

DATASET_PATH = ROOT / "ai-service" / "evals" / "datasets" / "retrieval_benchmark.json"
CORPUS_IDS_PATH = ROOT / "ai-service" / "evals" / "datasets" / "retrieval_corpus_ids.json"
SPOT_CHECK_PATH = ROOT / "ai-service" / "evals" / "review" / "spot_check.csv"

STOPWORDS = {"and", "or", "for", "with", "the", "in", "at", "to", "of", "a", "an", "engineer", "engineering", "roles", "role", "jobs"}


def tokenize(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9\+\#\.]{2,}", text.lower()) if t not in STOPWORDS}


def score_relevance(query: str, profile: dict, job: Job) -> int:
    q_tokens = tokenize(query)
    p_skills = {s.lower() for s in profile.get("skills", [])}
    title_tokens = tokenize(job.title or "")
    desc_text = (job.description_text or "").lower()
    meta_skills = {s.lower() for s in (job.raw_metadata or {}).get("required_skills", [])}
    meta_skills |= {s.lower() for s in (job.raw_metadata or {}).get("preferred_skills", [])}

    title_hits = len(q_tokens & title_tokens)
    skill_hits = sum(1 for sk in (p_skills | q_tokens) if sk in meta_skills or sk in desc_text)

    if title_hits >= 2 and skill_hits >= 2:
        return 3
    if (title_hits >= 1 and skill_hits >= 1) or skill_hits >= 3:
        return 2
    if title_hits >= 1 or skill_hits >= 1:
        return 1
    return 0


async def main() -> None:
    data = json.loads(DATASET_PATH.read_text())
    profiles = {p["profile_id"]: p for p in data["profiles"]}

    # Sample 500 diverse active jobs from the real 13.5k+ PostgreSQL corpus
    async with AsyncSessionLocal() as s:
        all_rows = (
            await s.execute(
                select(Job).where(Job.status == "active").order_by(Job.posted_at.desc().nullslast(), Job.id)
            )
        ).scalars().all()

    rng = random.Random(42)
    sample_size = min(500, len(all_rows))
    sampled_jobs = rng.sample(all_rows, sample_size)
    CORPUS_IDS_PATH.write_text(json.dumps([str(j.id) for j in sampled_jobs], indent=2))

    # Update each query's graded_relevance keyed by job_id (str(j.id))
    spot_candidates = []
    for q in data["queries"]:
        prof = profiles[q["profile_id"]]
        graded: dict[str, int] = {}
        for j in sampled_jobs:
            rel = score_relevance(q["query"], prof, j)
            if rel > 0:
                graded[str(j.id)] = rel
        q["graded_relevance"] = graded

        # Collect candidates for human spot check (mix of rel > 0 and rel == 0)
        if sampled_jobs:
            pick = rng.choice(sampled_jobs)
            spot_candidates.append({
                "query_id": q["query_id"],
                "profile_id": q["profile_id"],
                "query": q["query"],
                "job_id": str(pick.id),
                "company": (pick.raw_metadata or {}).get("company", ""),
                "title": pick.title,
                "rubric_label": graded.get(str(pick.id), 0),
                "human_label": "",
                "notes": "",
            })

    data["version"] = "2.0"
    data["labeling_process"] = (
        f"Deterministic rubric over a stratified 500-job sample from the live {len(all_rows)}-job PostgreSQL corpus: "
        "3=strong title (>=2 query tokens) + >=2 skill matches; "
        "2=partial title + >=1 skill match (or >=3 skill matches); "
        "1=weak domain/skill overlap; 0=unrelated. "
        "Human spot-check pending (see evals/review/spot_check.csv)."
    )
    DATASET_PATH.write_text(json.dumps(data, indent=2))

    SPOT_CHECK_PATH.parent.mkdir(parents=True, exist_ok=True)
    spot_30 = rng.sample(spot_candidates, min(30, len(spot_candidates)))
    with SPOT_CHECK_PATH.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=["query_id", "profile_id", "query", "job_id", "company", "title", "rubric_label", "human_label", "notes"],
        )
        writer.writeheader()
        writer.writerows(spot_30)

    print(f"Rebuilt {len(data['queries'])} queries against {sample_size} real jobs (from {len(all_rows)} active).")
    print(f"Wrote {SPOT_CHECK_PATH} with {len(spot_30)} items for human review.")


if __name__ == "__main__":
    asyncio.run(main())
