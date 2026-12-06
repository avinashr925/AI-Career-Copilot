from fastapi import APIRouter, Depends, HTTPException, Query, status
from typing import List, Optional, Dict, Any, Literal
from pydantic import BaseModel, Field
from app.middleware.auth import assert_user_owns, require_admin_role, require_user_id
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
    Executes the 5-stage Hybrid Search + Cross-Encoder Reranking + MMR Pipeline
    over dynamically indexed jobs, or lists active jobs with filters when query is blank.
    """
    from app.services.search_pipeline import search_pipeline

    filters: Dict[str, Any] = {}
    if payload.is_internship is not None:
        filters["is_internship"] = payload.is_internship
    if payload.workplace_type:
        filters["workplace_type"] = payload.workplace_type
    if payload.experience_level:
        filters["experience_level"] = payload.experience_level
    if payload.location:
        filters["location"] = payload.location
    if payload.min_salary is not None:
        filters["salary_min"] = payload.min_salary

    cand_profile: Optional[CandidateProfile] = None
    if payload.candidate_profile:
        try:
            cand_profile = CandidateProfile.model_validate(payload.candidate_profile)
        except Exception:
            cand_profile = None

    if payload.query and payload.query.strip():
        return await search_pipeline.search(
            payload.query.strip(),
            candidate_id=payload.candidate_id,
            candidate_profile=cand_profile,
            explicit_filters=filters,
            limit=payload.limit,
            offset=payload.offset,
        )

    all_jobs = await vector_store.list_all_jobs(limit=min(200, payload.limit + payload.offset + 50), offset=0)
    filtered = []
    for j in all_jobs:
        if filters.get("is_internship") is True and not j.is_internship:
            continue
        if filters.get("is_internship") is False and j.is_internship:
            continue
        if filters.get("workplace_type") and j.workplace_type.lower() != str(filters["workplace_type"]).lower():
            continue
        if filters.get("experience_level") and j.experience_level.lower() != str(filters["experience_level"]).lower():
            continue
        if filters.get("location") and str(filters["location"]).lower() not in j.location.lower():
            continue
        if payload.skills:
            req_l = {s.lower() for s in (j.required_skills + j.preferred_skills)}
            if not any(sk.lower() in req_l for sk in payload.skills):
                continue
        filtered.append(j)

    paged = filtered[payload.offset : payload.offset + payload.limit]
    return {
        "total_matches": len(filtered),
        "jobs": [{"job": j.model_dump(), "semantic_similarity": None} for j in paged],
    }

@router.post("/recommend", response_model=List[JobMatchResult])
async def recommend_jobs_for_candidate(
    candidate_profile: Dict[str, Any],
    limit: int = Query(10, ge=1, le=50)
):
    """
    Ranks live indexed jobs against a CandidateProfile using explainable multi-signal hybrid scoring.
    Never injects synthetic fallback fixtures when the live index is empty.
    """
    profile = CandidateProfile.model_validate(candidate_profile)
    all_jobs = await vector_store.list_all_jobs(limit=100)
    if not all_jobs:
        return []

    ranked_results = ranker_service.rank_jobs_for_candidate(
        candidate=profile,
        jobs=all_jobs,
        limit=limit
    )
    return ranked_results

@router.get("/list", response_model=List[JobModel])
async def list_jobs(limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0)):
    return await vector_store.list_all_jobs(limit=limit, offset=offset)


@router.get("/crawl/health")
async def get_crawl_health():
    """Returns live job index counts and recent per-source crawl telemetry."""
    from app.ingestion.crawler import crawler_service
    return await crawler_service.get_crawl_health()


@router.post("/crawl/trigger")
async def trigger_full_crawl(
    source: Optional[Literal["greenhouse", "lever", "ashby", "arbeitnow", "remotive"]] = None,
    _admin: str = Depends(require_admin_role),
):
    """Triggers a crawl for a specific source or all configured sources (admin only)."""
    from app.ingestion.crawler import crawler_service
    if source:
        result = await crawler_service.run_source_crawl(source)
        return {"status": "completed", "results": [result]}
    results = await crawler_service.run_all_sources()
    return {"status": "completed", "results": results}


@router.get("/{job_id}", response_model=JobModel)
async def get_job(job_id: str):
    job = await vector_store.get_job_by_id(job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Job {job_id} not found")
    return job


@router.post("/ingest")
async def trigger_job_ingestion(
    source: Literal["arbeitnow", "remotive", "greenhouse", "lever", "ashby"] = "arbeitnow",
    _admin: str = Depends(require_admin_role),
):
    """
    Ingests live external job listings via the configured crawler adapter (admin only).
    """
    from app.ingestion.crawler import crawler_service
    crawl_res = await crawler_service.run_source_crawl(source)
    return {
        "status": "success",
        "source": source,
        "total_jobs_in_index": await vector_store.count_jobs(),
        "ingested_count": int(crawl_res.get("added", 0)) + int(crawl_res.get("updated", 0)),
        "crawl_details": crawl_res,
    }


class JobFeedbackRequest(BaseModel):
    candidate_id: Optional[str] = None
    job_id: str = Field(..., min_length=1, max_length=128)
    signal: Literal["save", "dismiss", "apply", "thumbs_up", "thumbs_down"]


@router.post("/feedback")
async def record_feedback(
    payload: JobFeedbackRequest,
    verified_user_id: str = Depends(require_user_id),
):
    """Record match feedback (save|dismiss|apply|thumbs_up|thumbs_down) for personalisation."""
    owner_id = assert_user_owns(verified_user_id, payload.candidate_id)
    ok = await vector_store.record_match_feedback(owner_id, payload.job_id, payload.signal)
    return {"status": "recorded" if ok else "ignored", "job_id": payload.job_id, "signal": payload.signal}
