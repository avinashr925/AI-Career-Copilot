import hashlib
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import delete, func, select, or_
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Candidate, Company, Job, JobChunk, JobSkill, MatchFeedback, ResumeChunk, Skill
from app.db.session import AsyncSessionLocal
from app.models.job import JobModel, SalaryInfo
from app.models.rag import ChunkMetadata, DocumentChunk

logger = logging.getLogger(__name__)


def _job_orm_to_model(job: Job, company_name: Optional[str] = None, skills: Optional[List[Tuple[str, bool]]] = None) -> JobModel:
    """Convert a SQLAlchemy Job row into the API JobModel."""
    meta = job.raw_metadata or {}
    req_skills = [name for name, req in (skills or []) if req] or meta.get("required_skills", [])
    pref_skills = [name for name, req in (skills or []) if not req] or meta.get("preferred_skills", [])

    salary_obj = None
    if job.salary_min is not None or job.salary_max is not None:
        salary_obj = SalaryInfo(
            min_amount=float(job.salary_min) if job.salary_min is not None else None,
            max_amount=float(job.salary_max) if job.salary_max is not None else None,
            currency=job.salary_currency or "USD",
            period=meta.get("salary_period", "yearly"),
        )

    return JobModel(
        job_id=job.external_id,
        source=job.source,
        company=company_name or meta.get("company", "Unknown"),
        title=job.title,
        location=job.location,
        workplace_type=job.workplace_type,  # type: ignore[arg-type]
        experience_level=job.seniority,  # type: ignore[arg-type]
        employment_type=job.employment_type,  # type: ignore[arg-type]
        is_internship=(job.employment_type == "internship" or job.seniority == "internship"),
        description=job.description_text,
        required_skills=req_skills,
        preferred_skills=pref_skills,
        responsibilities=meta.get("responsibilities", []),
        qualifications=meta.get("qualifications", []),
        salary=salary_obj,
        application_url=job.apply_url or "",
        posted_date=job.posted_at.strftime("%Y-%m-%d") if job.posted_at else None,
        status=job.status or "active",
        first_seen_at=job.first_seen_at,
        last_seen_at=job.last_seen_at,
        last_verified_at=job.last_seen_at,
        content_hash=job.content_hash,
        last_updated=job.last_seen_at or job.first_seen_at or datetime.now(timezone.utc),
        source_metadata=meta,
    )


class PgVectorStoreService:
    """Async PostgreSQL 16 + pgvector repository for jobs, chunks, and resume RAG."""

    async def _ensure_company(self, session: AsyncSession, name: str, ats_type: str = "curated") -> uuid.UUID:
        token = name.lower().replace(" ", "-")[:200]
        stmt = select(Company).where(Company.ats_type == ats_type, Company.board_token == token)
        existing = (await session.execute(stmt)).scalar_one_or_none()
        if existing:
            return existing.id

        company = Company(id=uuid.uuid4(), name=name, ats_type=ats_type, board_token=token)
        session.add(company)
        await session.flush()
        return company.id

    async def _ensure_candidate(self, session: AsyncSession, user_ref: str) -> uuid.UUID:
        stmt = select(Candidate).where(Candidate.user_ref == user_ref)
        existing = (await session.execute(stmt)).scalar_one_or_none()
        if existing:
            return existing.id

        cand = Candidate(id=uuid.uuid4(), user_ref=user_ref, parsed_profile={})
        session.add(cand)
        await session.flush()
        return cand.id

    async def upsert_job(
        self, job: JobModel, embedding: List[float], session: Optional[AsyncSession] = None
    ) -> None:
        await self.upsert_jobs_batch([(job, embedding)], session=session)

    async def upsert_jobs_batch(
        self,
        jobs_with_embeddings: List[Tuple[JobModel, List[float]]],
        session: Optional[AsyncSession] = None,
    ) -> None:
        if not jobs_with_embeddings:
            return

        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()

        try:
            assert session is not None
            for job, emb in jobs_with_embeddings:
                company_id = await self._ensure_company(session, job.company, ats_type=job.source)
                content_hash = hashlib.sha256(
                    f"{job.title}|{job.company}|{job.description}".encode("utf-8")
                ).hexdigest()

                raw_meta = {
                    **(job.source_metadata or {}),
                    "company": job.company,
                    "required_skills": job.required_skills,
                    "preferred_skills": job.preferred_skills,
                    "responsibilities": job.responsibilities,
                    "qualifications": job.qualifications,
                    "salary_period": job.salary.period if job.salary else "yearly",
                }

                job_stmt = (
                    pg_insert(Job)
                    .values(
                        id=uuid.uuid4(),
                        company_id=company_id,
                        source=job.source,
                        external_id=job.job_id,
                        title=job.title,
                        location=job.location,
                        workplace_type=job.workplace_type,
                        employment_type="internship" if job.is_internship else job.employment_type,
                        seniority=job.experience_level,
                        salary_min=int(job.salary.min_amount) if job.salary and job.salary.min_amount is not None else None,
                        salary_max=int(job.salary.max_amount) if job.salary and job.salary.max_amount is not None else None,
                        salary_currency=job.salary.currency if job.salary else None,
                        description_text=job.description,
                        apply_url=job.application_url,
                        last_seen_at=datetime.now(timezone.utc),
                        status="active",
                        content_hash=content_hash,
                        extraction_method="regex",
                        raw_metadata=raw_meta,
                    )
                    .on_conflict_do_update(
                        constraint="uq_jobs_source_external_id",
                        set_={
                            "title": job.title,
                            "location": job.location,
                            "workplace_type": job.workplace_type,
                            "employment_type": "internship" if job.is_internship else job.employment_type,
                            "seniority": job.experience_level,
                            "salary_min": int(job.salary.min_amount) if job.salary and job.salary.min_amount is not None else None,
                            "salary_max": int(job.salary.max_amount) if job.salary and job.salary.max_amount is not None else None,
                            "salary_currency": job.salary.currency if job.salary else None,
                            "apply_url": job.application_url,
                            "description_text": job.description,
                            "last_seen_at": datetime.now(timezone.utc),
                            "status": "active",
                            "content_hash": content_hash,
                            "raw_metadata": raw_meta,
                        },
                    )
                    .returning(Job.id)
                )
                job_uuid = (await session.execute(job_stmt)).scalar_one()

                chunk_stmt = (
                    pg_insert(JobChunk)
                    .values(
                        id=uuid.uuid4(),
                        job_id=job_uuid,
                        chunk_index=0,
                        text=job.description,
                        embedding=emb,
                    )
                    .on_conflict_do_update(
                        constraint="uq_job_chunks_job_idx",
                        set_={"text": job.description, "embedding": emb},
                    )
                )
                await session.execute(chunk_stmt)

            if owns_session:
                await session.commit()
        except Exception:
            if owns_session:
                await session.rollback()
            raise
        finally:
            if owns_session:
                await session.close()

    async def search_jobs(
        self,
        query_vector: List[float],
        top_k: int = 20,
        filters: Optional[Dict[str, Any]] = None,
        session: Optional[AsyncSession] = None,
    ) -> List[Tuple[JobModel, float]]:
        filters = filters or {}
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()

        try:
            assert session is not None
            distance_expr = JobChunk.embedding.cosine_distance(query_vector)
            stmt = (
                select(Job, Company.name, (1.0 - distance_expr).label("similarity"))
                .join(JobChunk, JobChunk.job_id == Job.id)
                .outerjoin(Company, Company.id == Job.company_id)
                .where(Job.status == "active")
            )

            if filters.get("is_internship") is True:
                stmt = stmt.where(Job.employment_type == "internship")
            elif filters.get("is_internship") is False:
                stmt = stmt.where(Job.employment_type != "internship")

            if filters.get("workplace_type"):
                stmt = stmt.where(Job.workplace_type == filters["workplace_type"].lower())

            if filters.get("experience_level"):
                stmt = stmt.where(Job.seniority == filters["experience_level"].lower())

            if filters.get("location"):
                stmt = stmt.where(Job.location.ilike(f"%{filters['location']}%"))

            if filters.get("salary_min") is not None:
                stmt = stmt.where((Job.salary_max >= filters["salary_min"]) | (Job.salary_max.is_(None)))

            # Fetch 3x chunk rows and deduplicate by job_id keeping highest similarity chunk
            stmt = stmt.order_by(distance_expr.asc()).limit(top_k * 3)
            rows = (await session.execute(stmt)).all()
            seen: Dict[str, Tuple[JobModel, float]] = {}
            for job, company_name, similarity in rows:
                jm = _job_orm_to_model(job, company_name=company_name)
                sim_val = float(similarity)
                if jm.job_id not in seen or sim_val > seen[jm.job_id][1]:
                    seen[jm.job_id] = (jm, sim_val)
            deduped = sorted(seen.values(), key=lambda x: x[1], reverse=True)
            return deduped[:top_k]
        finally:
            if owns_session:
                await session.close()

    async def hybrid_search_jobs(
        self,
        query_text: str,
        query_vector: List[float],
        top_k: int = 100,
        filters: Optional[Dict[str, Any]] = None,
        rrf_k: int = 60,
        session: Optional[AsyncSession] = None,
    ) -> List[Tuple[JobModel, float, float]]:
        """
        Stage 2 Hybrid Retrieval: pgvector HNSW dense + Postgres full-text ts_rank_cd,
        fused with Reciprocal Rank Fusion (RRF).
        Returns list of (JobModel, rrf_score, dense_similarity).
        """
        filters = filters or {}
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()

        try:
            assert session is not None
            # 1. Dense HNSW branch
            dense_dist = JobChunk.embedding.cosine_distance(query_vector)
            dense_stmt = (
                select(Job, Company.name, (1.0 - dense_dist).label("similarity"))
                .join(JobChunk, JobChunk.job_id == Job.id)
                .outerjoin(Company, Company.id == Job.company_id)
                .where(Job.status == "active")
            )
            if filters.get("is_internship") is True:
                dense_stmt = dense_stmt.where(Job.employment_type == "internship")
            elif filters.get("is_internship") is False:
                dense_stmt = dense_stmt.where(Job.employment_type != "internship")
            if filters.get("workplace_type"):
                dense_stmt = dense_stmt.where(Job.workplace_type == filters["workplace_type"].lower())
            if filters.get("experience_level"):
                dense_stmt = dense_stmt.where(Job.seniority == filters["experience_level"].lower())
            if filters.get("salary_min") is not None:
                dense_stmt = dense_stmt.where((Job.salary_max >= filters["salary_min"]) | (Job.salary_max.is_(None)))
            if filters.get("location"):
                dense_stmt = dense_stmt.where(Job.location.ilike(f"%{filters['location']}%"))
            dense_stmt = dense_stmt.order_by(dense_dist.asc()).limit(top_k * 3)
            dense_rows = (await session.execute(dense_stmt)).all()

            # 2. Full-text ts_rank_cd branch (with matching metadata filters)
            ts_q = func.plainto_tsquery("english", query_text or "")
            ts_rank = func.ts_rank_cd(JobChunk.tsv, ts_q)
            lex_stmt = (
                select(Job, Company.name, ts_rank.label("lex_rank"))
                .join(JobChunk, JobChunk.job_id == Job.id)
                .outerjoin(Company, Company.id == Job.company_id)
                .where(Job.status == "active", JobChunk.tsv.op("@@")(ts_q))
            )
            if filters.get("is_internship") is True:
                lex_stmt = lex_stmt.where(Job.employment_type == "internship")
            elif filters.get("is_internship") is False:
                lex_stmt = lex_stmt.where(Job.employment_type != "internship")
            if filters.get("workplace_type"):
                lex_stmt = lex_stmt.where(Job.workplace_type == filters["workplace_type"].lower())
            if filters.get("experience_level"):
                lex_stmt = lex_stmt.where(Job.seniority == filters["experience_level"].lower())
            if filters.get("salary_min") is not None:
                lex_stmt = lex_stmt.where((Job.salary_max >= filters["salary_min"]) | (Job.salary_max.is_(None)))
            if filters.get("location"):
                lex_stmt = lex_stmt.where(Job.location.ilike(f"%{filters['location']}%"))
            lex_stmt = lex_stmt.order_by(ts_rank.desc()).limit(top_k * 3)
            lex_rows = (await session.execute(lex_stmt)).all()

            # 3. Reciprocal Rank Fusion (deduplicated per job_id keeping best chunk rank per branch)
            by_id: Dict[str, Tuple[JobModel, float, float]] = {}
            dense_rank = 0
            seen_dense: set[str] = set()
            for job, comp_name, sim in dense_rows:
                jm = _job_orm_to_model(job, company_name=comp_name)
                if jm.job_id in seen_dense:
                    continue
                seen_dense.add(jm.job_id)
                dense_rank += 1
                by_id[jm.job_id] = (jm, 1.0 / (rrf_k + dense_rank), float(sim))

            lex_rank_idx = 0
            seen_lex: set[str] = set()
            for job, comp_name, _ in lex_rows:
                jm = _job_orm_to_model(job, company_name=comp_name)
                if jm.job_id in seen_lex:
                    continue
                seen_lex.add(jm.job_id)
                lex_rank_idx += 1
                rrf_add = 1.0 / (rrf_k + lex_rank_idx)
                if jm.job_id in by_id:
                    existing_jm, existing_rrf, existing_sim = by_id[jm.job_id]
                    by_id[jm.job_id] = (existing_jm, existing_rrf + rrf_add, existing_sim)
                else:
                    by_id[jm.job_id] = (jm, rrf_add, 0.5)

            fused = list(by_id.values())
            fused.sort(key=lambda x: x[1], reverse=True)
            return fused[:top_k]
        finally:
            if owns_session:
                await session.close()

    async def record_match_feedback(
        self, user_ref: str, external_job_id: str, signal: str, session: Optional[AsyncSession] = None
    ) -> bool:
        if signal not in ("save", "dismiss", "apply", "thumbs_up", "thumbs_down"):
            return False
        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            cand_id = await self._ensure_candidate(session, user_ref)
            job_row = (await session.execute(select(Job.id).where(Job.external_id == external_job_id))).first()
            if not job_row:
                return False
            session.add(
                MatchFeedback(
                    id=uuid.uuid4(),
                    candidate_id=cand_id,
                    job_id=job_row[0],
                    signal=signal,
                )
            )
            if owns:
                await session.commit()
            return True
        except Exception:
            if owns:
                await session.rollback()
            raise
        finally:
            if owns:
                await session.close()

    async def get_candidate_feedback_signals(
        self, user_ref: str, session: Optional[AsyncSession] = None
    ) -> Dict[str, Any]:
        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            stmt = (
                select(Job.external_id, Company.name, MatchFeedback.signal)
                .join(Candidate, Candidate.id == MatchFeedback.candidate_id)
                .join(Job, Job.id == MatchFeedback.job_id)
                .outerjoin(Company, Company.id == Job.company_id)
                .where(Candidate.user_ref == user_ref)
                .order_by(MatchFeedback.created_at.desc())
                .limit(200)
            )
            rows = (await session.execute(stmt)).all()
            dismissed_jobs: set[str] = set()
            liked_companies: set[str] = set()
            saved_jobs: set[str] = set()
            for ext_id, comp_name, sig in rows:
                if sig in ("dismiss", "thumbs_down"):
                    dismissed_jobs.add(ext_id)
                elif sig in ("save", "apply", "thumbs_up"):
                    saved_jobs.add(ext_id)
                    if comp_name:
                        liked_companies.add(comp_name.lower())
            return {
                "dismissed_jobs": dismissed_jobs,
                "saved_jobs": saved_jobs,
                "liked_companies": liked_companies,
            }
        finally:
            if owns:
                await session.close()

    async def get_job_by_id(
        self, job_id: str, session: Optional[AsyncSession] = None
    ) -> Optional[JobModel]:
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            conds = [Job.external_id == job_id]
            try:
                parsed_uuid = uuid.UUID(job_id)
                conds.append(Job.id == parsed_uuid)
            except (ValueError, AttributeError):
                pass

            stmt = (
                select(Job, Company.name)
                .outerjoin(Company, Company.id == Job.company_id)
                .where(or_(*conds))
            )
            row = (await session.execute(stmt)).first()
            if not row:
                return None
            job, company_name = row
            return _job_orm_to_model(job, company_name=company_name)
        finally:
            if owns_session:
                await session.close()

    async def list_all_jobs(
        self, limit: int = 100, offset: int = 0, session: Optional[AsyncSession] = None
    ) -> List[JobModel]:
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            stmt = (
                select(Job, Company.name)
                .outerjoin(Company, Company.id == Job.company_id)
                .where(Job.status == "active")
                .order_by(Job.first_seen_at.desc())
                .limit(limit)
                .offset(offset)
            )
            rows = (await session.execute(stmt)).all()
            return [_job_orm_to_model(job, company_name=company_name) for job, company_name in rows]
        finally:
            if owns_session:
                await session.close()

    async def count_jobs(self, session: Optional[AsyncSession] = None) -> int:
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            stmt = select(func.count(Job.id)).where(Job.status == "active")
            return int((await session.execute(stmt)).scalar_one() or 0)
        finally:
            if owns_session:
                await session.close()

    async def upsert_document_chunks(
        self,
        chunks_with_embeddings: List[Tuple[DocumentChunk, List[float]]],
        session: Optional[AsyncSession] = None,
    ) -> None:
        if not chunks_with_embeddings:
            return
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()

        try:
            assert session is not None
            first_meta = chunks_with_embeddings[0][0].metadata
            user_ref = (first_meta.candidate_id or first_meta.user_id or "").strip()
            if not user_ref or user_ref.lower() == "anonymous":
                raise ValueError("Valid candidate_id is required to index resume chunks.")
            cand_uuid = await self._ensure_candidate(session, user_ref)

            await session.execute(
                delete(ResumeChunk).where(
                    ResumeChunk.candidate_id == cand_uuid,
                    ResumeChunk.document_id == first_meta.document_id,
                )
            )

            for chunk, emb in chunks_with_embeddings:
                session.add(
                    ResumeChunk(
                        id=uuid.uuid4(),
                        candidate_id=cand_uuid,
                        document_id=chunk.metadata.document_id,
                        source_name=chunk.metadata.source_name,
                        section=chunk.metadata.section_title or "General",
                        chunk_index=chunk.metadata.chunk_index,
                        text=chunk.text,
                        embedding=emb,
                    )
                )

            # Update candidate's aggregate profile embedding for job vector search
            if chunks_with_embeddings:
                import numpy as np
                from sqlalchemy import update as sa_update

                mat = np.array([emb for _, emb in chunks_with_embeddings], dtype=np.float32)
                mean_vec = mat.mean(axis=0)
                norm = float(np.linalg.norm(mean_vec))
                if norm > 0:
                    mean_vec = mean_vec / norm
                await session.execute(
                    sa_update(Candidate)
                    .where(Candidate.id == cand_uuid)
                    .values(profile_embedding=mean_vec.tolist())
                )

            if owns_session:
                await session.commit()
        except Exception:
            if owns_session:
                await session.rollback()
            raise
        finally:
            if owns_session:
                await session.close()

    async def upsert_candidate_profile(
        self,
        candidate_id: str,
        parsed_profile: Optional[Dict[str, Any]] = None,
        profile_embedding: Optional[List[float]] = None,
        session: Optional[AsyncSession] = None,
    ) -> None:
        if not candidate_id or not candidate_id.strip():
            return
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            cand_uuid = await self._ensure_candidate(session, candidate_id.strip())
            from sqlalchemy import update as sa_update

            values: Dict[str, Any] = {}
            if parsed_profile is not None:
                values["parsed_profile"] = parsed_profile
            if profile_embedding is not None:
                values["profile_embedding"] = profile_embedding
            if values:
                await session.execute(sa_update(Candidate).where(Candidate.id == cand_uuid).values(**values))
            if owns_session:
                await session.commit()
        except Exception:
            if owns_session:
                await session.rollback()
            raise
        finally:
            if owns_session:
                await session.close()

    async def search_document_chunks(
        self,
        candidate_id: str,
        query_vector: List[float],
        top_k: int = 4,
        document_id: Optional[str] = None,
        filter_section: Optional[str] = None,
        session: Optional[AsyncSession] = None,
    ) -> List[Tuple[DocumentChunk, float]]:
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()

        try:
            assert session is not None
            distance_expr = ResumeChunk.embedding.cosine_distance(query_vector)
            stmt = (
                select(ResumeChunk, (1.0 - distance_expr).label("similarity"))
                .join(Candidate, Candidate.id == ResumeChunk.candidate_id)
                .where(Candidate.user_ref == candidate_id)
            )
            if document_id:
                stmt = stmt.where(ResumeChunk.document_id == document_id)
            if filter_section:
                stmt = stmt.where(ResumeChunk.section.ilike(f"%{filter_section.strip()}%"))

            stmt = stmt.order_by(distance_expr.asc()).limit(top_k)
            rows = (await session.execute(stmt)).all()
            results: List[Tuple[DocumentChunk, float]] = []
            for row, sim in rows:
                meta = ChunkMetadata(
                    document_id=row.document_id,
                    user_id=candidate_id,
                    candidate_id=candidate_id,
                    resume_id=row.document_id,
                    source_name=row.source_name,
                    section_title=row.section,
                    chunk_index=row.chunk_index,
                    char_count=len(row.text),
                    start_char=0,
                    end_char=len(row.text),
                )
                results.append(
                    (DocumentChunk(chunk_id=str(row.id), text=row.text, metadata=meta), float(sim))
                )
            return results
        finally:
            if owns_session:
                await session.close()

    async def hybrid_search_document_chunks(
        self,
        candidate_id: str,
        query_text: str,
        query_vector: List[float],
        top_k: int = 4,
        document_id: Optional[str] = None,
        filter_section: Optional[str] = None,
        rrf_k: int = 60,
        session: Optional[AsyncSession] = None,
    ) -> List[Tuple[DocumentChunk, float, float, bool]]:
        """
        Hybrid Dense + PostgreSQL Full-Text Retrieval over ResumeChunk fused via RRF.
        Returns list of (DocumentChunk, rrf_score, dense_similarity, lex_matched).
        """
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()

        try:
            assert session is not None
            fetch_k = max(top_k * 3, 12)
            dense_dist = ResumeChunk.embedding.cosine_distance(query_vector)
            dense_stmt = (
                select(ResumeChunk, (1.0 - dense_dist).label("similarity"))
                .join(Candidate, Candidate.id == ResumeChunk.candidate_id)
                .where(Candidate.user_ref == candidate_id)
            )
            if document_id:
                dense_stmt = dense_stmt.where(ResumeChunk.document_id == document_id)
            if filter_section:
                dense_stmt = dense_stmt.where(ResumeChunk.section.ilike(f"%{filter_section.strip()}%"))
            dense_stmt = dense_stmt.order_by(dense_dist.asc()).limit(fetch_k)
            dense_rows = (await session.execute(dense_stmt)).all()

            ts_q = func.plainto_tsquery("english", query_text or "")
            ts_rank = func.ts_rank_cd(ResumeChunk.tsv, ts_q)
            lex_stmt = (
                select(ResumeChunk, ts_rank.label("lex_rank"))
                .join(Candidate, Candidate.id == ResumeChunk.candidate_id)
                .where(Candidate.user_ref == candidate_id, ResumeChunk.tsv.op("@@")(ts_q))
            )
            if document_id:
                lex_stmt = lex_stmt.where(ResumeChunk.document_id == document_id)
            if filter_section:
                lex_stmt = lex_stmt.where(ResumeChunk.section.ilike(f"%{filter_section.strip()}%"))
            lex_stmt = lex_stmt.order_by(ts_rank.desc()).limit(fetch_k)
            lex_rows = (await session.execute(lex_stmt)).all()

            def to_doc_chunk(row: ResumeChunk) -> DocumentChunk:
                meta = ChunkMetadata(
                    document_id=row.document_id,
                    user_id=candidate_id,
                    candidate_id=candidate_id,
                    resume_id=row.document_id,
                    source_name=row.source_name,
                    section_title=row.section,
                    chunk_index=row.chunk_index,
                    char_count=len(row.text),
                    start_char=0,
                    end_char=len(row.text),
                )
                return DocumentChunk(chunk_id=str(row.id), text=row.text, metadata=meta)

            by_id: Dict[str, Tuple[DocumentChunk, float, float, bool]] = {}
            for rank, (row, sim) in enumerate(dense_rows, start=1):
                cid = str(row.id)
                by_id[cid] = (to_doc_chunk(row), 1.0 / (rrf_k + rank), float(sim), False)

            for rank, (row, _lrank) in enumerate(lex_rows, start=1):
                cid = str(row.id)
                add_rrf = 1.0 / (rrf_k + rank)
                if cid in by_id:
                    dc, cur_rrf, cur_sim, _ = by_id[cid]
                    by_id[cid] = (dc, cur_rrf + add_rrf, cur_sim, True)
                else:
                    by_id[cid] = (to_doc_chunk(row), add_rrf, 0.25, True)

            fused = list(by_id.values())
            fused.sort(key=lambda x: x[1], reverse=True)
            return fused[:top_k]
        finally:
            if owns_session:
                await session.close()

    async def delete_candidate_chunks(
        self, candidate_id: str, session: Optional[AsyncSession] = None
    ) -> None:
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            cand_id_subq = select(Candidate.id).where(Candidate.user_ref == candidate_id)
            await session.execute(
                delete(ResumeChunk).where(ResumeChunk.candidate_id.in_(cand_id_subq))
            )
            if owns_session:
                await session.commit()
        except Exception:
            if owns_session:
                await session.rollback()
            raise
        finally:
            if owns_session:
                await session.close()

    async def delete_candidate_account(
        self, candidate_id: str, session: Optional[AsyncSession] = None
    ) -> int:
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            res = await session.execute(delete(Candidate).where(Candidate.user_ref == candidate_id))
            if owns_session:
                await session.commit()
            return res.rowcount or 0
        except Exception:
            if owns_session:
                await session.rollback()
            raise
        finally:
            if owns_session:
                await session.close()

    async def count_chunks_for_candidate(
        self,
        candidate_id: str,
        document_id: Optional[str] = None,
        session: Optional[AsyncSession] = None,
    ) -> int:
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            stmt = (
                select(func.count(ResumeChunk.id))
                .join(Candidate, Candidate.id == ResumeChunk.candidate_id)
                .where(Candidate.user_ref == candidate_id)
            )
            if document_id:
                stmt = stmt.where(ResumeChunk.document_id == document_id)
            return int((await session.execute(stmt)).scalar_one() or 0)
        finally:
            if owns_session:
                await session.close()

    async def delete_document_chunks(
        self, candidate_id: str, document_id: str, session: Optional[AsyncSession] = None
    ) -> int:
        owns_session = session is None
        if owns_session:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            cand_id_subq = select(Candidate.id).where(Candidate.user_ref == candidate_id)
            res = await session.execute(
                delete(ResumeChunk).where(
                    ResumeChunk.candidate_id.in_(cand_id_subq),
                    ResumeChunk.document_id == document_id,
                )
            )
            if owns_session:
                await session.commit()
            return int(res.rowcount or 0)
        except Exception:
            if owns_session:
                await session.rollback()
            raise
        finally:
            if owns_session:
                await session.close()


vector_store = PgVectorStoreService()
