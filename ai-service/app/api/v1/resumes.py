from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import delete

from app.db.models import Candidate, ResumeChunk
from app.db.session import AsyncSessionLocal
from app.middleware.auth import assert_user_owns, require_user_id
from app.models.candidate import CandidateExtractionResult
from app.services.candidate_extractor import candidate_extractor
from app.services.parser import parser_service

router = APIRouter(prefix="/resumes", tags=["Resumes"])

MAX_RESUME_BYTES = 5 * 1024 * 1024  # 5 MB hard cap


@router.post("/parse", response_model=CandidateExtractionResult)
async def parse_resume_file(
    file: UploadFile = File(...),
):
    """
    Parses a real resume document (PDF, DOCX, TXT).
    Extracts genuine text, detects scanned documents, and builds a validated candidate profile.
    Never fabricates fallback data.
    """
    contents = await file.read(MAX_RESUME_BYTES + 1)
    if not contents:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(contents) > MAX_RESUME_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Resume file exceeds maximum size of 5 MB.",
        )

    raw_text, is_scanned, ocr_required, warnings = parser_service.parse_document(
        content_bytes=contents,
        filename=file.filename or "resume.pdf",
        mime_type=file.content_type or "",
    )

    if ocr_required:
        return candidate_extractor.extract_candidate_profile(
            text="",
            is_scanned=True,
            ocr_required=True,
            warnings=warnings,
        )

    if not raw_text.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Could not extract readable text from document: {'; '.join(warnings) if warnings else 'No text streams found.'}",
        )

    res = candidate_extractor.extract_candidate_profile(
        text=raw_text,
        is_scanned=is_scanned,
        ocr_required=ocr_required,
        warnings=warnings,
    )
    res.raw_text = raw_text
    return res


@router.post("/extract-text", response_model=CandidateExtractionResult)
async def extract_from_text(payload: dict):
    raw_text = str(payload.get("text", ""))
    if not raw_text.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Text field cannot be empty.")

    return candidate_extractor.extract_candidate_profile(text=raw_text)


@router.delete("/candidate/{candidate_id}")
async def delete_candidate_data(
    candidate_id: str,
    verified_user_id: str = Depends(require_user_id),
):
    """Permanently delete a candidate's resume chunks, embeddings, memories, and feedback."""
    owner_id = assert_user_owns(verified_user_id, candidate_id)
    async with AsyncSessionLocal() as db:
        res = await db.execute(delete(Candidate).where(Candidate.user_ref == owner_id))
        await db.commit()
    return {"status": "deleted", "candidate_id": owner_id, "records_removed": res.rowcount or 0}


@router.delete("/candidate/{candidate_id}/document/{document_id}")
async def delete_candidate_document_chunks(
    candidate_id: str,
    document_id: str,
    verified_user_id: str = Depends(require_user_id),
):
    """Delete vector/RAG chunks for a single resume document belonging to the verified user."""
    from sqlalchemy import select

    owner_id = assert_user_owns(verified_user_id, candidate_id)
    async with AsyncSessionLocal() as db:
        cand_subq = select(Candidate.id).where(Candidate.user_ref == owner_id)
        res = await db.execute(
            delete(ResumeChunk).where(
                ResumeChunk.candidate_id.in_(cand_subq),
                ResumeChunk.document_id == document_id,
            )
        )
        await db.commit()
    return {"status": "deleted", "candidate_id": owner_id, "document_id": document_id, "chunks_removed": res.rowcount or 0}
