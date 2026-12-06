import os
import numpy as np
import pytest
from typing import Any, Dict, List, Optional, Tuple
from app.models.job import JobModel
from app.models.rag import DocumentChunk

# Set required secrets/config for test runs before importing app.config
os.environ.setdefault(
    "INTERNAL_API_SECRET",
    "test_internal_api_secret_at_least_32_characters_long",
)
os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+asyncpg://postgres:postgres@localhost:5432/career_copilot_test",
)


class InMemoryAsyncVectorStore:
    """In-memory async test double matching PgVectorStoreService for unit tests."""

    def __init__(self) -> None:
        self.jobs: Dict[str, Tuple[JobModel, List[float]]] = {}
        self.chunks: Dict[str, List[Tuple[DocumentChunk, List[float]]]] = {}
        self.feedback: Dict[str, List[Tuple[str, str]]] = {}

    async def upsert_job(self, job: JobModel, embedding: List[float], session: Any = None) -> None:
        self.jobs[job.job_id] = (job, embedding)

    async def upsert_jobs_batch(
        self, jobs_with_embeddings: List[Tuple[JobModel, List[float]]], session: Any = None
    ) -> None:
        for job, emb in jobs_with_embeddings:
            self.jobs[job.job_id] = (job, emb)

    async def search_jobs(
        self,
        query_vector: List[float],
        top_k: int = 20,
        filters: Optional[Dict[str, Any]] = None,
        session: Any = None,
    ) -> List[Tuple[JobModel, float]]:
        filters = filters or {}
        q = np.array(query_vector, dtype=np.float32)
        qn = np.linalg.norm(q)
        if qn == 0:
            return []
        scored: List[Tuple[JobModel, float]] = []
        for job, emb in self.jobs.values():
            if filters.get("is_internship") is not None and job.is_internship != filters["is_internship"]:
                continue
            if filters.get("workplace_type") and job.workplace_type != filters["workplace_type"].lower():
                continue
            if filters.get("experience_level") and job.experience_level != filters["experience_level"].lower():
                continue
            v = np.array(emb, dtype=np.float32)
            vn = np.linalg.norm(v)
            if vn == 0:
                continue
            scored.append((job, float(np.dot(q, v) / (qn * vn))))
        scored.sort(key=lambda x: x[1], reverse=True)
        return scored[:top_k]

    async def hybrid_search_jobs(
        self,
        query_text: str,
        query_vector: List[float],
        top_k: int = 100,
        filters: Optional[Dict[str, Any]] = None,
        rrf_k: int = 60,
        session: Any = None,
    ) -> List[Tuple[JobModel, float, float]]:
        dense = await self.search_jobs(query_vector, top_k=top_k, filters=filters)
        q_terms = set((query_text or "").lower().split())
        lex_scored = []
        for j, _ in dense:
            txt = f"{j.title} {j.company} {j.description} {' '.join(j.required_skills)}".lower()
            lex_scored.append((j, sum(1 for t in q_terms if t in txt)))
        lex_scored.sort(key=lambda x: x[1], reverse=True)

        by_id: Dict[str, Tuple[JobModel, float, float]] = {}
        for rank, (j, sim) in enumerate(dense, start=1):
            by_id[j.job_id] = (j, 1.0 / (rrf_k + rank), sim)
        for rank, (j, score) in enumerate(lex_scored, start=1):
            if score > 0 and j.job_id in by_id:
                jm, rrf_s, sim = by_id[j.job_id]
                by_id[j.job_id] = (jm, rrf_s + 1.0 / (rrf_k + rank), sim)
        out = list(by_id.values())
        out.sort(key=lambda x: x[1], reverse=True)
        return out[:top_k]

    async def record_match_feedback(
        self, user_ref: str, external_job_id: str, signal: str, session: Any = None
    ) -> bool:
        self.feedback.setdefault(user_ref, []).append((external_job_id, signal))
        return True

    async def get_candidate_feedback_signals(self, user_ref: str, session: Any = None) -> Dict[str, Any]:
        dismissed: set[str] = set()
        saved: set[str] = set()
        liked_companies: set[str] = set()
        for jid, sig in self.feedback.get(user_ref, []):
            if sig in ("dismiss", "thumbs_down"):
                dismissed.add(jid)
            elif sig in ("save", "apply", "thumbs_up"):
                saved.add(jid)
                pair = self.jobs.get(jid)
                if pair:
                    liked_companies.add(pair[0].company.lower())
        return {"dismissed_jobs": dismissed, "saved_jobs": saved, "liked_companies": liked_companies}

    async def get_job_by_id(self, job_id: str, session: Any = None) -> Optional[JobModel]:
        pair = self.jobs.get(job_id)
        return pair[0] if pair else None

    async def list_all_jobs(self, limit: int = 100, offset: int = 0, session: Any = None) -> List[JobModel]:
        items = [j for j, _ in self.jobs.values()]
        return items[offset : offset + limit]

    async def count_jobs(self, session: Any = None) -> int:
        return len(self.jobs)

    async def upsert_document_chunks(
        self, chunks_with_embeddings: List[Tuple[DocumentChunk, List[float]]], session: Any = None
    ) -> None:
        if not chunks_with_embeddings:
            return
        first_meta = chunks_with_embeddings[0][0].metadata
        cand_id = (first_meta.candidate_id or first_meta.user_id or "").strip()
        if not cand_id or cand_id.lower() == "anonymous":
            raise ValueError("Valid candidate_id is required to index resume chunks.")
        existing = [
            (c, e) for c, e in self.chunks.get(cand_id, [])
            if c.metadata.document_id != first_meta.document_id
        ]
        existing.extend(chunks_with_embeddings)
        self.chunks[cand_id] = existing

    async def search_document_chunks(
        self,
        candidate_id: str,
        query_vector: List[float],
        top_k: int = 4,
        document_id: Optional[str] = None,
        filter_section: Optional[str] = None,
        session: Any = None,
    ) -> List[Tuple[DocumentChunk, float]]:
        q = np.array(query_vector, dtype=np.float32)
        qn = np.linalg.norm(q)
        if qn == 0:
            return []
        scored: List[Tuple[DocumentChunk, float]] = []
        for chunk, emb in self.chunks.get(candidate_id, []):
            if document_id and chunk.metadata.document_id != document_id:
                continue
            if filter_section and filter_section.strip().lower() not in (chunk.metadata.section_title or "").lower():
                continue
            v = np.array(emb, dtype=np.float32)
            vn = np.linalg.norm(v)
            if vn == 0:
                continue
            scored.append((chunk, float(np.dot(q, v) / (qn * vn))))
        scored.sort(key=lambda x: x[1], reverse=True)
        return scored[:top_k]

    async def hybrid_search_document_chunks(
        self,
        candidate_id: str,
        query_text: str,
        query_vector: List[float],
        top_k: int = 4,
        document_id: Optional[str] = None,
        filter_section: Optional[str] = None,
        rrf_k: int = 60,
        session: Any = None,
    ) -> List[Tuple[DocumentChunk, float, float, bool]]:
        dense = await self.search_document_chunks(
            candidate_id,
            query_vector,
            top_k=max(top_k * 3, 12),
            document_id=document_id,
            filter_section=filter_section,
        )
        q_terms = {t for t in (query_text or "").lower().split() if len(t) > 1}
        lex_scored = []
        for chunk, _ in dense:
            txt_l = chunk.text.lower()
            hits = sum(1 for t in q_terms if t in txt_l)
            if hits > 0:
                lex_scored.append((chunk, hits))
        lex_scored.sort(key=lambda x: x[1], reverse=True)

        by_id: Dict[str, Tuple[DocumentChunk, float, float, bool]] = {}
        for rank, (chunk, sim) in enumerate(dense, start=1):
            by_id[chunk.chunk_id] = (chunk, 1.0 / (rrf_k + rank), sim, False)
        for rank, (chunk, _hits) in enumerate(lex_scored, start=1):
            add = 1.0 / (rrf_k + rank)
            if chunk.chunk_id in by_id:
                dc, cur_rrf, cur_sim, _ = by_id[chunk.chunk_id]
                by_id[chunk.chunk_id] = (dc, cur_rrf + add, cur_sim, True)
            else:
                by_id[chunk.chunk_id] = (chunk, add, 0.25, True)

        out = list(by_id.values())
        out.sort(key=lambda x: x[1], reverse=True)
        return out[:top_k]

    async def delete_document_chunks(self, candidate_id: str, document_id: str, session: Any = None) -> int:
        cur = self.chunks.get(candidate_id, [])
        kept = [(c, e) for c, e in cur if c.metadata.document_id != document_id]
        removed = len(cur) - len(kept)
        self.chunks[candidate_id] = kept
        return removed

    async def count_chunks_for_candidate(
        self, candidate_id: str, document_id: Optional[str] = None, session: Any = None
    ) -> int:
        items = self.chunks.get(candidate_id, [])
        if document_id:
            return sum(1 for c, _ in items if c.metadata.document_id == document_id)
        return len(items)

    async def delete_candidate_chunks(self, candidate_id: str, session: Any = None) -> None:
        self.chunks.pop(candidate_id, None)

    async def delete_candidate_account(self, candidate_id: str, session: Any = None) -> int:
        existed = 1 if candidate_id in self.chunks else 0
        self.chunks.pop(candidate_id, None)
        self.feedback.pop(candidate_id, None)
        return existed

    async def upsert_candidate_profile(
        self,
        candidate_id: str,
        parsed_profile: Optional[Dict[str, Any]] = None,
        profile_embedding: Optional[List[float]] = None,
        session: Any = None,
    ) -> None:
        return None


import uuid
from app.services.embeddings import embedding_service
from app.services.memory import AgentMemoryService


class InMemoryAgentMemoryService(AgentMemoryService):
    """In-memory test double for PostgreSQL/pgvector AgentMemoryService."""

    def __init__(self) -> None:
        self.memories: Dict[str, List[Tuple[str, str, str, List[float]]]] = {}

    async def save_memory(
        self,
        user_ref: str,
        kind: str,
        content: str,
        source_message_id: Any = None,
        session: Any = None,
    ) -> Dict[str, Any]:
        if kind not in ("preference", "fact", "decision"):
            kind = "preference"
        emb = embedding_service.embed_text(content)
        mem_id = str(uuid.uuid4())
        self.memories.setdefault(user_ref, []).append((mem_id, kind, content, emb))
        return {"id": mem_id, "kind": kind, "content": content}

    async def recall_memories(
        self,
        user_ref: str,
        query: str,
        top_k: int = 5,
        session: Any = None,
    ) -> List[Dict[str, Any]]:
        items = self.memories.get(user_ref, [])
        if not items:
            return []
        q = np.array(embedding_service.embed_query(query), dtype=np.float32)
        qn = float(np.linalg.norm(q)) or 1.0
        scored = []
        for mem_id, kind, content, emb in items:
            v = np.array(emb, dtype=np.float32)
            vn = float(np.linalg.norm(v)) or 1.0
            sim = float(np.dot(q, v) / (qn * vn))
            scored.append({"id": mem_id, "kind": kind, "content": content, "similarity": round(sim, 3)})
        scored.sort(key=lambda x: x["similarity"], reverse=True)
        return scored[:top_k]

    async def list_memories(self, user_ref: str, session: Any = None) -> List[Dict[str, Any]]:
        return [
            {"id": mid, "kind": kind, "content": content, "created_at": None}
            for mid, kind, content, _ in reversed(self.memories.get(user_ref, []))
        ]

    async def delete_memory(self, user_ref: str, memory_id: str, session: Any = None) -> bool:
        try:
            uuid.UUID(memory_id)
        except ValueError as exc:
            raise ValueError("Invalid memory ID") from exc
        items = self.memories.get(user_ref, [])
        kept = [row for row in items if row[0] != memory_id]
        if len(kept) == len(items):
            return False
        self.memories[user_ref] = kept
        return True


def apply_in_memory_stores() -> tuple[InMemoryAsyncVectorStore, InMemoryAgentMemoryService]:
    """Attach fresh in-memory vector & memory test doubles across all service modules."""
    fake_store = InMemoryAsyncVectorStore()
    fake_memory = InMemoryAgentMemoryService()

    import app.services.vector_store as vs_mod
    import app.services.job_ingestion as ji_mod
    import app.services.rag as rag_mod
    import app.services.agent_tools as agent_tools_mod
    import app.services.evaluator as eval_mod
    import app.services.search_pipeline as sp_mod
    import app.api.v1.jobs as jobs_api_mod
    import app.api.v1.resumes as resumes_api_mod
    import app.services.memory as mem_mod
    import app.services.agent as agent_mod
    import app.api.v1.agent as agent_api_mod
    import evals.runner as runner_mod

    vs_mod.vector_store = fake_store
    ji_mod.vector_store = fake_store
    ji_mod.job_ingestion_service.vector_store = fake_store
    rag_mod.vector_store = fake_store
    agent_tools_mod.vector_store = fake_store
    eval_mod.vector_store = fake_store
    sp_mod.vector_store = fake_store
    jobs_api_mod.vector_store = fake_store
    resumes_api_mod.vector_store = fake_store
    runner_mod.vector_store = fake_store

    mem_mod.memory_service = fake_memory
    agent_tools_mod.memory_service = fake_memory
    agent_mod.memory_service = fake_memory
    agent_api_mod.memory_service = fake_memory
    return fake_store, fake_memory

    async def upsert_candidate_profile(
        self,
        candidate_id: str,
        parsed_profile: Optional[Dict[str, Any]] = None,
        profile_embedding: Optional[List[float]] = None,
        session: Any = None,
    ) -> None:
        return None


@pytest.fixture(autouse=True)
def patch_vector_store_for_unit_tests(monkeypatch, request):
    """Use InMemoryAsyncVectorStore and InMemoryAgentMemoryService when no live Postgres is requested."""
    if os.environ.get("RUN_PG_INTEGRATION") == "1" or request.node.get_closest_marker("integration"):
        return
    fake_store = InMemoryAsyncVectorStore()
    fake_memory = InMemoryAgentMemoryService()
    import app.services.vector_store as vs_mod
    import app.services.job_ingestion as ji_mod
    import app.services.rag as rag_mod
    import app.services.agent_tools as agent_tools_mod
    import app.services.evaluator as eval_mod
    import app.services.search_pipeline as sp_mod
    import app.api.v1.jobs as jobs_api_mod
    import app.api.v1.resumes as resumes_api_mod
    import app.services.memory as mem_mod
    import app.services.agent as agent_mod
    import app.api.v1.agent as agent_api_mod

    monkeypatch.setattr(vs_mod, "vector_store", fake_store)
    monkeypatch.setattr(ji_mod, "vector_store", fake_store)
    monkeypatch.setattr(ji_mod.job_ingestion_service, "vector_store", fake_store)
    monkeypatch.setattr(rag_mod, "vector_store", fake_store)
    monkeypatch.setattr(agent_tools_mod, "vector_store", fake_store)
    monkeypatch.setattr(eval_mod, "vector_store", fake_store)
    monkeypatch.setattr(sp_mod, "vector_store", fake_store)
    monkeypatch.setattr(jobs_api_mod, "vector_store", fake_store)
    monkeypatch.setattr(resumes_api_mod, "vector_store", fake_store)

    monkeypatch.setattr(mem_mod, "memory_service", fake_memory)
    monkeypatch.setattr(agent_tools_mod, "memory_service", fake_memory)
    monkeypatch.setattr(agent_mod, "memory_service", fake_memory)
    monkeypatch.setattr(agent_api_mod, "memory_service", fake_memory)
