from typing import Any, Dict, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.middleware.auth import assert_user_owns, require_user_id
from app.models.rag import RagQueryRequest, RagQueryResponse
from app.services.rag import rag_service

router = APIRouter(prefix="/rag", tags=["RAG"])


class RagIndexRequest(BaseModel):
    candidate_id: Optional[str] = None
    document_id: str = Field(default="doc_primary", min_length=1, max_length=128)
    text: str = Field(..., min_length=1)
    source_name: str = Field(default="Resume Document", max_length=255)
    parsed_profile: Optional[Dict[str, Any]] = None


class RagTailorRequest(BaseModel):
    candidate_id: Optional[str] = None
    job_id: str = Field(..., min_length=1, max_length=128)


class RagCoverNoteRequest(BaseModel):
    candidate_id: Optional[str] = None
    job_id: str = Field(..., min_length=1, max_length=128)
    tone: Literal["concise", "technical", "enthusiastic"] = "concise"


@router.post("/index")
async def index_document_for_rag(
    payload: RagIndexRequest,
    verified_user_id: str = Depends(require_user_id),
):
    owner_id = assert_user_owns(verified_user_id, payload.candidate_id)
    if not payload.text.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Non-empty text is required.",
        )

    chunk_count = await rag_service.index_candidate_document(
        candidate_id=owner_id,
        document_id=payload.document_id,
        text=payload.text,
        source_name=payload.source_name,
        parsed_profile=payload.parsed_profile,
    )

    return {
        "status": "indexed",
        "candidate_id": owner_id,
        "document_id": payload.document_id,
        "chunks_indexed": chunk_count,
    }


@router.post("/query", response_model=RagQueryResponse)
async def query_rag_engine(
    request: RagQueryRequest,
    verified_user_id: str = Depends(require_user_id),
):
    if not request.question.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Question cannot be empty.")
    owner_id = assert_user_owns(verified_user_id, request.candidate_id)
    request.candidate_id = owner_id
    return await rag_service.query_rag(request)


@router.post("/tailor")
async def tailor_resume(
    payload: RagTailorRequest,
    verified_user_id: str = Depends(require_user_id),
):
    owner_id = assert_user_owns(verified_user_id, payload.candidate_id)
    return await rag_service.tailor_resume_for_job(owner_id, payload.job_id)


@router.post("/cover-note")
async def draft_cover_note(
    payload: RagCoverNoteRequest,
    verified_user_id: str = Depends(require_user_id),
):
    owner_id = assert_user_owns(verified_user_id, payload.candidate_id)
    return await rag_service.draft_cover_note(owner_id, payload.job_id, tone=payload.tone)
