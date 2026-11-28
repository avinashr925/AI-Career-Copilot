from fastapi import APIRouter, HTTPException, Query, status
from typing import List, Optional, Dict, Any
from app.models.job import JobModel, JobSearchQuery, JobMatchResult
from app.models.candidate import CandidateProfile
from app.services.vector_store import vector_store
from app.services.embeddings import embedding_service
from app.services.ranker import ranker_service
from app.services.job_ingestion import job_ingestion_service

router = APIRouter(prefix="/jobs", tags=["Jobs"])

@router.post("/search")
async def search_jobs(payload: JobSearchQuery):
    """
    Genuine Semantic Search over dynamically indexed jobs.
    Embeds query, performs vector similarity search, and filters by metadata.
    """
    filters = {}
    if payload.is_internship is not None:
        filters["is_internship"] = payload.is_internship
    if payload.workplace_type:
        filters["workplace_type"] = payload.workplace_type
    if payload.experience_level:
        filters["experience_level"] = payload.experience_level

    if payload.query and payload.query.strip():
        q_vec = embedding_service.embed_query(payload.query)
        scored = await vector_store.search_jobs(
            query_vector=q_vec,
            top_k=payload.limit,
            filters=filters
        )
        return {
            "query": payload.query,
            "total_matches": len(scored),
            "jobs": [
                {
                    "job": j.model_dump(),
                    "semantic_similarity": round(score, 4)
                }
                for j, score in scored
            ]
        }
    else:
        all_jobs = await vector_store.list_all_jobs(limit=payload.limit, offset=payload.offset)
        return {
            "total_matches": len(all_jobs),
            "jobs": [{"job": j.model_dump(), "semantic_similarity": 1.0} for j in all_jobs]
        }

@router.post("/recommend", response_model=List[JobMatchResult])
async def recommend_jobs_for_candidate(
    candidate_profile: Dict[str, Any],
    limit: int = Query(10, ge=1, le=50)
):
    """
    Ranks jobs against a CandidateProfile using explainable multi-signal hybrid scoring.
    """
    profile = CandidateProfile.model_validate(candidate_profile)
    all_jobs = await vector_store.list_all_jobs(limit=100)
    if not all_jobs:
        await job_ingestion_service.seed_initial_jobs()
        all_jobs = await vector_store.list_all_jobs(limit=100)

    ranked_results = ranker_service.rank_jobs_for_candidate(
        candidate=profile,
        jobs=all_jobs,
        limit=limit
    )
    return ranked_results

@router.get("/list", response_model=List[JobModel])
async def list_jobs(limit: int = 50, offset: int = 0):
    return await vector_store.list_all_jobs(limit=limit, offset=offset)

@router.get("/{job_id}", response_model=JobModel)
async def get_job(job_id: str):
    job = await vector_store.get_job_by_id(job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Job {job_id} not found")
    return job

@router.post("/ingest")
async def trigger_job_ingestion(source: str = "curated"):
    """
    Ingests fresh job listings into the dynamic persistent index.
    """
    if source == "arbeitnow":
        count = await job_ingestion_service.ingest_from_arbeitnow_feed()
    else:
        await job_ingestion_service.seed_initial_jobs(force=True)
        count = await vector_store.count_jobs()

    return {
        "status": "success",
        "source": source,
        "total_jobs_in_index": await vector_store.count_jobs(),
        "ingested_count": count
    }


@router.post("/feedback")
async def record_feedback(payload: dict):
    """Record match feedback (save|dismiss|apply|thumbs_up|thumbs_down) for personalisation."""
    candidate_id = payload.get("candidate_id")
    job_id = payload.get("job_id")
    signal = payload.get("signal")
    if not candidate_id or not job_id or not signal:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="candidate_id, job_id, and signal are required.")
    ok = await vector_store.record_match_feedback(candidate_id, job_id, signal)
    return {"status": "recorded" if ok else "ignored", "job_id": job_id, "signal": signal}


@router.get("/crawl/health")
async def get_crawl_health():
    """Returns live job index counts and recent per-source crawl telemetry."""
    from app.ingestion.crawler import crawler_service
    return await crawler_service.get_crawl_health()


@router.post("/crawl/trigger")
async def trigger_full_crawl(source: Optional[str] = None):
    """Triggers a crawl for a specific source or all configured sources."""
    from app.ingestion.crawler import crawler_service
    if source:
        result = await crawler_service.run_source_crawl(source)
        return {"status": "completed", "results": [result]}
    results = await crawler_service.run_all_sources()
    return {"status": "completed", "results": results}
