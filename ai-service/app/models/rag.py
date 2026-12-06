from datetime import datetime, timezone
from typing import List, Optional
from pydantic import BaseModel, Field


class ChunkMetadata(BaseModel):
    document_id: str
    user_id: Optional[str] = None
    candidate_id: Optional[str] = None
    resume_id: Optional[str] = None
    source_name: str
    section_title: Optional[str] = None
    chunk_index: int
    char_count: int
    start_char: int
    end_char: int
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    embedding_version: str = "1.5"


class DocumentChunk(BaseModel):
    chunk_id: str
    text: str
    metadata: ChunkMetadata
    embedding: Optional[List[float]] = None


class Citation(BaseModel):
    chunk_id: Optional[str] = None
    source_name: str
    section: Optional[str] = None
    chunk_index: int
    snippet: str
    similarity_score: float


class RagQueryRequest(BaseModel):
    question: str
    candidate_id: str
    document_id: Optional[str] = None
    top_k: int = Field(4, ge=1, le=10)
    filter_section: Optional[str] = None


class RagQueryResponse(BaseModel):
    question: str
    answer: str
    citations: List[Citation]
    retrieved_evidence: List[Citation] = Field(default_factory=list)
    groundedness_score: float = Field(..., ge=0.0, le=1.0, description="Estimated hallucination-free groundedness score")
    retrieval_confidence: float = Field(..., ge=0.0, le=1.0)
    indexed_chunk_count: int
    index_status: str = Field("indexed", description="indexed | empty | not_indexed")
