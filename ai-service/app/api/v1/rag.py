from fastapi import APIRouter, HTTPException, status
from app.models.rag import RagQueryRequest, RagQueryResponse
from app.services.rag import rag_service

router = APIRouter(prefix="/rag", tags=["RAG"])

@router.post("/index")
async def index_document_for_rag(payload: dict):
    candidate_id = payload.get("candidate_id")
    document_id = payload.get("document_id") or "doc_primary"
    text = payload.get("text", "")
    source_name = payload.get("source_name", "Resume Document")

    if not candidate_id or not text.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="candidate_id and non-empty text are required."
        )

    chunk_count = await rag_service.index_candidate_document(
        candidate_id=candidate_id,
        document_id=document_id,
        text=text,
        source_name=source_name
    )

    return {
        "status": "indexed",
        "candidate_id": candidate_id,
        "document_id": document_id,
        "chunks_indexed": chunk_count
    }

@router.post("/query", response_model=RagQueryResponse)
async def query_rag_engine(request: RagQueryRequest):
    if not request.question.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Question cannot be empty.")

    return await rag_service.query_rag(request)


@router.post("/tailor")
async def tailor_resume(payload: dict):
    candidate_id = payload.get("candidate_id")
    job_id = payload.get("job_id")
    if not candidate_id or not job_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="candidate_id and job_id are required.")
    return await rag_service.tailor_resume_for_job(candidate_id, job_id)


@router.post("/cover-note")
async def draft_cover_note(payload: dict):
    candidate_id = payload.get("candidate_id")
    job_id = payload.get("job_id")
    tone = payload.get("tone", "concise")
    if not candidate_id or not job_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="candidate_id and job_id are required.")
    return await rag_service.draft_cover_note(candidate_id, job_id, tone=tone)
