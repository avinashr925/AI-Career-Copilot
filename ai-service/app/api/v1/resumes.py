from fastapi import APIRouter, UploadFile, File, Form, HTTPException, status
from typing import Optional
from app.models.candidate import CandidateExtractionResult, CandidateProfile
from app.services.parser import parser_service
from app.services.candidate_extractor import candidate_extractor

router = APIRouter(prefix="/resumes", tags=["Resumes"])

@router.post("/parse", response_model=CandidateExtractionResult)
async def parse_resume_file(
    file: UploadFile = File(...),
):
    """
    Parses a real resume document (PDF, DOCX, TXT).
    Extracts genuine text, detects scanned documents, and builds a validated candidate profile.
    Never fabricates fallback data.
    """
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")

    raw_text, is_scanned, ocr_required, warnings = parser_service.parse_document(
        content_bytes=contents,
        filename=file.filename or "resume.pdf",
        mime_type=file.content_type or ""
    )

    if ocr_required:
        # Document is an image or scan without text layer
        result = candidate_extractor.extract_candidate_profile(
            text="",
            is_scanned=True,
            ocr_required=True,
            warnings=warnings
        )
        return result

    if not raw_text.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Could not extract readable text from document: {'; '.join(warnings) if warnings else 'No text streams found.'}"
        )

    result = candidate_extractor.extract_candidate_profile(
        text=raw_text,
        is_scanned=is_scanned,
        ocr_required=ocr_required,
        warnings=warnings
    )
    return result

@router.post("/extract-text", response_model=CandidateExtractionResult)
async def extract_from_text(payload: dict):
    raw_text = payload.get("text", "")
    if not raw_text.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Text field cannot be empty.")

    result = candidate_extractor.extract_candidate_profile(text=raw_text)
    return result


@router.delete("/candidate/{candidate_id}")
async def delete_candidate_data(candidate_id: str):
    """Permanently delete a candidate's resume chunks, embeddings, memories, and feedback."""
    from sqlalchemy import delete
    from app.db.models import Candidate
    from app.db.session import AsyncSessionLocal

    async with AsyncSessionLocal() as db:
        res = await db.execute(delete(Candidate).where(Candidate.user_ref == candidate_id))
        await db.commit()
    return {"status": "deleted", "candidate_id": candidate_id, "records_removed": res.rowcount or 0}
