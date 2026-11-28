from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any

class ChunkMetadata(BaseModel):
    document_id: str
    candidate_id: Optional[str] = None
    source_name: str
    section_title: Optional[str] = None
    chunk_index: int
    char_count: int
    start_char: int
    end_char: int

class DocumentChunk(BaseModel):
    chunk_id: str
    text: str
    metadata: ChunkMetadata
    embedding: Optional[List[float]] = None

class Citation(BaseModel):
    source_name: str
    section: Optional[str] = None
    chunk_index: int
    snippet: str
    similarity_score: float

class RagQueryRequest(BaseModel):
    question: str
    candidate_id: str
    top_k: int = Field(4, ge=1, le=10)
    filter_section: Optional[str] = None

class RagQueryResponse(BaseModel):
    question: str
    answer: str
    citations: List[Citation]
    groundedness_score: float = Field(..., ge=0.0, le=1.0, description="Estimated hallucination-free groundedness score")
    retrieval_confidence: float = Field(..., ge=0.0, le=1.0)
    indexed_chunk_count: int
