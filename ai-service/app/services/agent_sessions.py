"""
PostgreSQL persistence for Copilot Agent sessions, messages, and tool calls.
"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import delete, desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import AgentMessage, AgentSession, AgentToolCall, Candidate
from app.db.session import AsyncSessionLocal
from app.services.llm_client import redact_pii

logger = logging.getLogger(__name__)


class AgentSessionService:
    async def _ensure_candidate(self, db: AsyncSession, user_ref: str) -> uuid.UUID:
        existing = (
            await db.execute(select(Candidate).where(Candidate.user_ref == user_ref))
        ).scalar_one_or_none()
        if existing:
            return existing.id
        cand = Candidate(id=uuid.uuid4(), user_ref=user_ref, parsed_profile={})
        db.add(cand)
        await db.flush()
        return cand.id

    async def create_session(
        self,
        user_ref: str,
        title: Optional[str] = None,
        prompt_version: str = "copilot_agent_v1",
        session: Optional[AsyncSession] = None,
    ) -> Dict[str, Any]:
        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            cand_id = await self._ensure_candidate(session, user_ref)
            sid = uuid.uuid4()
            clean_title = (title or "New Conversation").strip()[:255] or "New Conversation"
            row = AgentSession(
                id=sid,
                candidate_id=cand_id,
                title=clean_title,
                prompt_version=prompt_version,
            )
            session.add(row)
            if owns:
                await session.commit()
                await session.refresh(row)
            return {
                "session_id": str(sid),
                "title": row.title,
                "prompt_version": row.prompt_version,
                "created_at": (row.created_at or datetime.now(timezone.utc)).isoformat(),
                "updated_at": (row.updated_at or datetime.now(timezone.utc)).isoformat(),
            }
        except Exception:
            if owns:
                await session.rollback()
            raise
        finally:
            if owns:
                await session.close()

    async def list_sessions(
        self,
        user_ref: str,
        limit: int = 30,
        session: Optional[AsyncSession] = None,
    ) -> List[Dict[str, Any]]:
        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            stmt = (
                select(AgentSession)
                .join(Candidate, Candidate.id == AgentSession.candidate_id)
                .where(Candidate.user_ref == user_ref)
                .order_by(desc(AgentSession.updated_at))
                .limit(limit)
            )
            rows = (await session.execute(stmt)).scalars().all()
            return [
                {
                    "session_id": str(r.id),
                    "title": r.title or "Conversation",
                    "prompt_version": r.prompt_version,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                    "updated_at": r.updated_at.isoformat() if r.updated_at else None,
                }
                for r in rows
            ]
        finally:
            if owns:
                await session.close()

    async def get_session_messages(
        self,
        user_ref: str,
        session_id: str,
        limit: int = 50,
        session: Optional[AsyncSession] = None,
    ) -> Optional[Dict[str, Any]]:
        try:
            sid = uuid.UUID(session_id)
        except ValueError as exc:
            raise ValueError("Invalid session ID") from exc

        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            sess_row = (
                await session.execute(
                    select(AgentSession)
                    .join(Candidate, Candidate.id == AgentSession.candidate_id)
                    .where(AgentSession.id == sid, Candidate.user_ref == user_ref)
                )
            ).scalar_one_or_none()
            if not sess_row:
                return None

            msgs = (
                await session.execute(
                    select(AgentMessage)
                    .where(AgentMessage.session_id == sid)
                    .order_by(AgentMessage.created_at.asc())
                    .limit(limit)
                )
            ).scalars().all()

            return {
                "session_id": str(sess_row.id),
                "title": sess_row.title or "Conversation",
                "prompt_version": sess_row.prompt_version,
                "created_at": sess_row.created_at.isoformat() if sess_row.created_at else None,
                "updated_at": sess_row.updated_at.isoformat() if sess_row.updated_at else None,
                "messages": [
                    {
                        "id": str(m.id),
                        "role": m.role,
                        "content": m.content,
                        "citations": m.citations or [],
                        "created_at": m.created_at.isoformat() if m.created_at else None,
                    }
                    for m in msgs
                ],
            }
        finally:
            if owns:
                await session.close()

    async def delete_session(
        self,
        user_ref: str,
        session_id: str,
        session: Optional[AsyncSession] = None,
    ) -> bool:
        try:
            sid = uuid.UUID(session_id)
        except ValueError as exc:
            raise ValueError("Invalid session ID") from exc

        owns = session is None
        if owns:
            session = AsyncSessionLocal()
        try:
            assert session is not None
            cand_id = (
                await session.execute(select(Candidate.id).where(Candidate.user_ref == user_ref))
            ).scalar_one_or_none()
            if not cand_id:
                return False
            res = await session.execute(
                delete(AgentSession).where(AgentSession.id == sid, AgentSession.candidate_id == cand_id)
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

    async def ensure_and_append_turn(
        self,
        *,
        user_ref: str,
        session_id: Optional[str],
        user_message: str,
        assistant_message: str,
        citations: Optional[List[Dict[str, Any]]] = None,
        tool_calls: Optional[List[Dict[str, Any]]] = None,
        prompt_version: str = "copilot_agent_v1",
    ) -> Optional[str]:
        """
        Ensures an AgentSession owned by user_ref exists, appends the user + assistant
        messages and any executed tool calls, and returns the session_id string.
        """
        async with AsyncSessionLocal() as db:
            cand_id = await self._ensure_candidate(db, user_ref)
            sid: Optional[uuid.UUID] = None
            if session_id:
                try:
                    candidate_sid = uuid.UUID(session_id)
                    existing_sess = (
                        await db.execute(
                            select(AgentSession).where(
                                AgentSession.id == candidate_sid,
                                AgentSession.candidate_id == cand_id,
                            )
                        )
                    ).scalar_one_or_none()
                    if existing_sess:
                        sid = existing_sess.id
                        existing_sess.updated_at = datetime.now(timezone.utc)
                        if not existing_sess.title or existing_sess.title == "New Conversation":
                            existing_sess.title = redact_pii(user_message).strip()[:80] or "Conversation"
                except ValueError:
                    sid = None

            if sid is None:
                sid = uuid.uuid4()
                db.add(
                    AgentSession(
                        id=sid,
                        candidate_id=cand_id,
                        title=redact_pii(user_message).strip()[:80] or "Conversation",
                        prompt_version=prompt_version,
                    )
                )
                await db.flush()

            user_msg_id = uuid.uuid4()
            asst_msg_id = uuid.uuid4()
            db.add(AgentMessage(id=user_msg_id, session_id=sid, role="user", content=user_message))
            db.add(
                AgentMessage(
                    id=asst_msg_id,
                    session_id=sid,
                    role="assistant",
                    content=assistant_message,
                    citations=citations or None,
                )
            )
            await db.flush()

            for tc in tool_calls or []:
                db.add(
                    AgentToolCall(
                        id=uuid.uuid4(),
                        session_id=sid,
                        message_id=asst_msg_id,
                        name=str(tc.get("name", "unknown")),
                        args=tc.get("args") or {},
                        result=tc.get("result") or None,
                        latency_ms=int(tc.get("latency_ms", 0)),
                        error=tc.get("error"),
                    )
                )

            await db.commit()
            return str(sid)


agent_session_service = AgentSessionService()
