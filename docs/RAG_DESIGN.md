# RAG Architecture & Design (`ai-service`)

## 1. Ingestion & Indexing Lifecycle
1. **Upload & Text Extraction**: `backend/src/modules/resume/resume.service.ts` validates file signatures and sends the document to `ai-service` (`POST /api/v1/resumes/parse`).
2. **Synchronous Vector Indexing**: `backend/src/modules/resume/services/resumeQueue.service.ts` awaits `aiClientService.indexResumeForRag(...)` during upload, primary-resume switching, and section editing, writing `indexingStatus` (`"indexed"` or `"failed"`), `indexedChunksCount`, `indexingError`, and `lastIndexedAt` onto the MongoDB `Resume` document. A document is never marked `indexed` if chunking or vector storage fails.
3. **Resilience & Multi-Version Isolation**:
   - Every `ResumeChunk` in PostgreSQL stores `candidate_id` (`candidates.id` FK), `document_id` (MongoDB `Resume._id`), `source_name`, `section`, `chunk_index`, and `text`.
   - `PgVectorStoreService.upsert_document_chunks()` in `ai-service/app/services/vector_store.py` validates non-empty/non-anonymous `candidate_id`, deletes prior chunks for `(candidate_id, document_id)` before inserting new chunks (idempotent re-indexing), and updates `candidates.profile_embedding` using the L2-normalized mean of the candidate's resume chunk embeddings.
   - Deleting a resume via `DELETE /api/v1/resumes/:id` triggers `DELETE /api/v1/resumes/candidate/{candidate_id}/document/{document_id}` so obsolete chunks and vectors are removed without disturbing other resume versions.

## 2. Section-Aware Chunking
Implemented in `RAGPipelineService.chunk_document()` (`ai-service/app/services/rag.py`):
- Uses strict section heading matching (`_match_section_header` in `candidate_extractor.py`) on line boundaries rather than matching arbitrary short lines or bullets as headings.
- Recognizes: `Contact Information`, `Professional Summary`, `Education`, `Technical Skills`, `Work Experience`, `Internships`, `Projects`, `Certifications`, `Achievements`, `Competitions`, `Publications`.
- Preserves section context inside chunks (`chunk_size = 650`, `chunk_overlap = 100`) and populates `ChunkMetadata` (`document_id`, `user_id`, `candidate_id`, `resume_id`, `source_name`, `section_title`, `chunk_index`, `char_count`, `start_char`, `end_char`, `created_at`, `embedding_model`, `embedding_version`).

## 3. Hybrid Dense + Full-Text Retrieval (RRF)
Implemented in `PgVectorStoreService.hybrid_search_document_chunks()` (`ai-service/app/services/vector_store.py`):
- **Embeddings**: `BAAI/bge-small-en-v1.5` (384-dim) via `FastEmbed`, using `"Represent this sentence for searching relevant passages: "` prefix for queries (`embed_query`) vs unprefixed passage text (`embed_text`/`embed_batch`). Runs off the async event loop via `asyncio.to_thread`.
- **Dense Search**: Cosine distance (`<=>` with HNSW index `idx_resume_chunks_embedding_hnsw`) filtered strictly by `Candidate.user_ref == candidate_id` and optional `document_id` / `filter_section`.
- **Lexical Search**: PostgreSQL `TSVECTOR` generated column (`idx_resume_chunks_tsv_gin`) queried with `plainto_tsquery('english', ...)` and ranked by `ts_rank_cd`.
- **Fusion & Filtering**: Combined with Reciprocal Rank Fusion (`1 / (60 + rank)`), deduplicated by normalized whitespace, and gated by normalized similarity `>= 0.60` or exact FTS lexical hit.

## 4. Grounded Generation & Citation Validation
- Prompt instructions in `rag.py` delimit untrusted resume excerpts with `<untrusted_resume_data>` tags and require inline `[1]`, `[2]` citations or explicit abstention starting with `"Not found in your resume."`.
- **Validated Citations**: Only chunks actually referenced via valid `[n]` indices in the answer are returned in `citations` (`retrieved_evidence` keeps all retrieved candidates separately for inspection/evals).
- **Groundedness Scoring**: `verify_claims_groundedness()` invokes an LLM-judge check via `complete_structured()`; if LLM keys are unconfigured or the provider fails at runtime, `query_rag` returns retrieved excerpts directly with `groundedness_score = 0.0` rather than fabricating a score or failing with HTTP 500.
