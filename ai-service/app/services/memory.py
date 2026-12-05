"""
Short-term conversation windowing and long-term pgvector-backed agent memory.
"""
import logging
import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import AgentMemory, Candidate
from app.db.session import AsyncSessionLocal
from app.services.embeddings import embedding_service

logger = logging.getLogger(__name__)


class AgentMemoryService:
    async def _ensure_candidate(self, session: AsyncSession, user_ref: str) -> uuid.UUID:
        existing = (
            await session.execute(select(Candidate).where(Candidate.user_ref == user_ref))
        ).scalar_one_or_none()
        if existing:
            return existing.id
        cand = Candidate(id=uuid.uuid4(), user_ref=user_ref, parsed_profile={})
        session.add(cand)
        await session.flush()
        return cand.id

    async def save_memory(
        self,
        user_ref: str,
        kind: str,
        content: str,
        source_message_id: Optional[uuid.UUID] = None,
        session: Optional[AsyncSession] = None,
    ) -> Dict[str, Any]:
        if kind not in ("preference", "fact", "decision"):
            kind = "preference"
        emb = embedding_service.embed_text(content)
        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            cand_id = await self._ensure_candidate(session, user_ref)
            mem_id = uuid.uuid4()
            session.add(
                AgentMemory(
                    id=mem_id,
                    candidate_id=cand_id,
                    kind=kind,
                    content=content,
                    embedding=emb,
                    source_message_id=source_message_id,
                )
            )
            if owns:
                await session.commit()
            return {"id": str(mem_id), "kind": kind, "content": content}
        except Exception:
            if owns:
                await session.rollback()
            raise
        finally:
            if owns:
                await session.close()

    async def recall_memories(
        self,
        user_ref: str,
        query: str,
        top_k: int = 5,
        session: Optional[AsyncSession] = None,
    ) -> List[Dict[str, Any]]:
        q_emb = embedding_service.embed_query(query)
        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            dist = AgentMemory.embedding.cosine_distance(q_emb)
            stmt = (
                select(AgentMemory, (1.0 - dist).label("similarity"))
                .join(Candidate, Candidate.id == AgentMemory.candidate_id)
                .where(Candidate.user_ref == user_ref, AgentMemory.embedding.is_not(None))
                .order_by(dist.asc())
                .limit(top_k)
            )
            rows = (await session.execute(stmt)).all()
            return [
                {
                    "id": str(m.id),
                    "kind": m.kind,
                    "content": m.content,
                    "similarity": round(float(sim), 4),
                    "created_at": m.created_at.isoformat() if m.created_at else None,
                }
                for m, sim in rows
            ]
        finally:
            if owns:
                await session.close()

    async def list_memories(
        self, user_ref: str, session: Optional[AsyncSession] = None
    ) -> List[Dict[str, Any]]:
        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            stmt = (
                select(AgentMemory)
                .join(Candidate, Candidate.id == AgentMemory.candidate_id)
                .where(Candidate.user_ref == user_ref)
                .order_by(AgentMemory.created_at.desc())
            )
            rows = (await session.execute(stmt)).scalars().all()
            return [
                {
                    "id": str(m.id),
                    "kind": m.kind,
                    "content": m.content,
                    "created_at": m.created_at.isoformat() if m.created_at else None,
                }
                for m in rows
            ]
        finally:
            if owns:
                await session.close()

    async def delete_memory(
        self, user_ref: str, memory_id: str, session: Optional[AsyncSession] = None
    ) -> bool:
        try:
            parsed_uuid = uuid.UUID(memory_id)
        except (ValueError, TypeError) as exc:
            raise ValueError(f"Invalid memory ID format: {memory_id}") from exc

        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            cand_subq = select(Candidate.id).where(Candidate.user_ref == user_ref)
            res = await session.execute(
                delete(AgentMemory).where(
                    AgentMemory.id == parsed_uuid,
                    AgentMemory.candidate_id.in_(cand_subq),
                )
            )
            if owns:
                await session.commit()
            return (res.rowcount or 0) > 0
        except Exception:
            if owns:
                await session.rollback()
            raise
        finally:
            if owns:
                await session.close()

    @staticmethod
    def compact_history(messages: List[Dict[str, Any]], max_turns: int = 12) -> List[Dict[str, Any]]:
        """Keep the most recent `max_turns` messages and condense older turns."""
        if len(messages) <= max_turns:
            return messages
        older = messages[:-max_turns]
        recent = messages[-max_turns:]
        summary_lines = [
            f"- {m.get('role', 'user')}: {str(m.get('content', ''))[:120]}"
            for m in older[-6:]
        ]
        summary_msg = {
            "role": "user",
            "content": "<earlier_conversation_summary>\n" + "\n".join(summary_lines) + "\n</earlier_conversation_summary>",
        }
        return [summary_msg] + recent


memory_service = AgentMemoryService()
