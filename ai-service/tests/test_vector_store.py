import uuid
import pytest
from unittest.mock import AsyncMock, MagicMock

from app.db.models import Base
from app.models.job import JobModel
from app.services.embeddings import embedding_service
from app.services.vector_store import PgVectorStoreService


def test_pgvector_schema_tables_and_indexes():
    """Verify all Phase 1 tables, constraints, HNSW, and GIN indexes are defined."""
    tables = Base.metadata.tables
    expected_tables = {
        "companies",
        "jobs",
        "job_chunks",
        "skills",
        "job_skills",
        "candidates",
        "resume_chunks",
        "agent_sessions",
        "agent_messages",
        "agent_tool_calls",
        "agent_memory",
        "match_feedback",
        "eval_datasets",
        "eval_cases",
        "eval_runs",
        "eval_results",
    }
    assert expected_tables.issubset(set(tables.keys()))

    job_chunk_indexes = {idx.name: idx for idx in tables["job_chunks"].indexes}
    assert "idx_job_chunks_embedding_hnsw" in job_chunk_indexes
    assert "idx_job_chunks_tsv_gin" in job_chunk_indexes

    resume_chunk_indexes = {idx.name: idx for idx in tables["resume_chunks"].indexes}
    assert "idx_resume_chunks_embedding_hnsw" in resume_chunk_indexes
    assert "idx_resume_chunks_tsv_gin" in resume_chunk_indexes

    jobs_constraints = {c.name for c in tables["jobs"].constraints}
    assert "uq_jobs_source_external_id" in jobs_constraints
    assert "ck_jobs_status" in jobs_constraints


@pytest.mark.asyncio
async def test_pgvector_store_upsert_and_count_with_mock_session():
    store = PgVectorStoreService()
    session = AsyncMock()

    company_result = MagicMock()
    company_result.scalar_one_or_none.return_value = MagicMock(id=uuid.uuid4())

    job_insert_result = MagicMock()
    job_insert_result.scalar_one.return_value = uuid.uuid4()

    chunk_insert_result = MagicMock()
    count_result = MagicMock()
    count_result.scalar_one.return_value = 1

    session.execute.side_effect = [
        company_result,
        job_insert_result,
        chunk_insert_result,
        count_result,
    ]

    job = JobModel(
        job_id="test_job_1",
        source="test",
        company="Acme Corp",
        title="Backend Engineer",
        description="High throughput FastAPI and Redis systems.",
        required_skills=["Python", "FastAPI"],
        preferred_skills=["Redis"],
        location="Remote",
        workplace_type="remote",
        is_internship=False,
        experience_level="mid",
    )
    vec = embedding_service.embed_text("Backend Engineer Python FastAPI Redis")
    await store.upsert_job(job, vec, session=session)
    count = await store.count_jobs(session=session)
    assert count == 1
