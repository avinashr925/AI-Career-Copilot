# AI Career Copilot — System Architecture & Production Design

## 1. System Overview

**AI Career Copilot** is a distributed, production-grade career discovery and candidate-matching platform. It transitions the application from a basic static resume analyzer into a dual-microservice job intelligence system driven by dense semantic vector search, explainable multi-signal ranking, rubric-based technical evaluations, and an autonomous 12-tool LLM agent.

```mermaid
flowchart TD
    subgraph ClientLayer ["Client Layer (Next.js 14 App Router)"]
        UI_Jobs["/jobs: Semantic Job Search & Kanban Tracker"]
        UI_Copilot["/copilot: Autonomous Agent & Grounded RAG"]
        UI_Interview["/interview: System Design Rubric Evaluation"]
        UI_Analysis["/analysis: Multi-signal ATS Engine"]
        UI_Dashboard["/dashboard: Candidate Readiness Telemetry"]
    end

    subgraph NodeGateway ["API Gateway & Core Backend (Node.js / Express / TypeScript)"]
        AuthMiddleware["JWT Auth Middleware & Token Rotation"]
        JobRouter["/api/v1/jobs (Discovery & Applications)"]
        AgentRouter["/api/v1/agent (Autonomous Agent Bridge)"]
        RAGRouter["/api/v1/rag (Contextual QA & Citations)"]
        ResumeRouter["/api/v1/resumes (Upload & Ingestion)"]
        EvalRouter["/api/v1/evaluation (Benchmark Metrics)"]
        InterviewRouter["/api/v1/interview (Rubric Assessments)"]
        AIClient["AIClientService (HTTP Client / Error Handling)"]
    end

    subgraph PythonAIService ["AI Microservice (FastAPI / Python 3.11+)"]
        FastAPI_App["FastAPI REST App (Port 8000)"]
        Parser["Parser Service (pypdf, python-docx, OCR detection)"]
        Taxonomy["Skill Taxonomy (1,000+ Canonical Skills)"]
        Embedder["Embedding Engine (BAAI/bge-small-en-v1.5, 384-dim)"]
        VectorDB["Persistent SQLite Vector Store (Cosine Distance)"]
        Ranker["Hybrid Multi-Signal Ranker (Explainable Scoring)"]
        Agent["Autonomous Agent Engine (12 Specialized Tools)"]
        RAGEngine["RAG Service (Dense Chunks & Groundedness)"]
        RubricEval["Interview Rubric Engine (HLD / DSA / Concurrency)"]
        Evaluator["Evaluation Benchmark (Precision@K, nDCG@K, MRR)"]
    end

    subgraph DataStorage ["Persistent Data Layer"]
        MongoDB[("MongoDB 7 (Users, Resumes, Applications)")]
        RedisCache[("Redis 7 (Rate Limiting & Session Store)")]
        SQLiteVectors[("SQLite vector_store.db (Dense Embeddings & Metadata)")]
    end

    ClientLayer -->|REST / JSON| NodeGateway
    NodeGateway -->|Mongoose ODM| MongoDB
    NodeGateway -->|ioredis| RedisCache
    NodeGateway -->|HTTP REST Client| FastAPI_App
    FastAPI_App --> Parser
    FastAPI_App --> Taxonomy
    FastAPI_App --> Embedder
    FastAPI_App --> VectorDB
    FastAPI_App --> Ranker
    FastAPI_App --> Agent
    FastAPI_App --> RAGEngine
    FastAPI_App --> RubricEval
    FastAPI_App --> Evaluator
    VectorDB --> SQLiteVectors
```

---

## 2. Microservice Topology

The platform separates user lifecycle, business persistence, and authentication from computational AI pipelines:

| Service | Technology | Port | Primary Responsibilities |
| :--- | :--- | :--- | :--- |
| **Frontend** | Next.js 14 (React, Tailwind CSS, TanStack Query) | 3000 | Responsive UX, interactive Kanban tracker, tool-calling visualizations, radar competency charts, and real-time rubric breakdowns. |
| **API Gateway** | Node.js 20, Express, TypeScript | 4000 | Authentication (JWT access/refresh token rotation), input validation, rate limiting, MongoDB persistence, and reverse proxying to the AI microservice. |
| **AI Microservice** | Python 3.11+, FastAPI, Pydantic v2 | 8000 | PDF/DOCX document parsing, skill taxonomy canonicalization, dense vector embeddings (`bge-small-en-v1.5`), hybrid ranking, 12-tool LLM agent orchestration, and IR evaluation. |
| **Vector & Metadata Store** | SQLite 3 (`vector_store.db`) | N/A | Persistent vector indexing for job embeddings, candidate profiles, and document chunks with metadata filtering. |
| **Relational / Document DB** | MongoDB 7 | 27017 | User accounts, hashed credentials, uploaded resume entities, applications tracking state, and mock interview logs. |
| **Cache & Queue** | Redis 7 Alpine | 6379 | Token blacklisting, distributed rate limiting, and caching for frequent queries. |

---

## 3. Data Flow Pipelines

### 3.1 Resume Ingestion and Structured Extraction
1. User uploads a `.pdf`, `.docx`, or `.txt` file via `/api/v1/resumes/upload`.
2. Node.js backend validates MIME types and file size (max 5MB) and forwards the binary buffer to `POST /api/v1/resumes/parse` on the AI microservice.
3. The Python AI service checks text stream density. If a scanned document is detected (0 extracted characters with valid pages), `is_scanned: true` and `ocr_required: true` flags are raised with clear warnings—**zero hardcoded fake resumes are injected**.
4. Extracted text is parsed into a structured `CandidateProfile` Pydantic model:
   - Full text normalization.
   - Skill extraction across a 1,000+ canonical technical skill taxonomy.
   - Education, work history, leadership signals, and quantified bullet point impact calculations.
5. The resume text and structured attributes are embedded using `BAAI/bge-small-en-v1.5` (384-dimensional dense vectors) and indexed into the vector store.

### 3.2 Candidate-Job Retrieval and Hybrid Ranking Pipeline
1. Client requests ranked opportunities via `/api/v1/jobs/rank` specifying candidate ID, target roles, or natural language criteria.
2. **Dense Vector Retrieval**: Candidate embedding is compared against the job index using cosine similarity:
   $$\text{CosineSim}(\mathbf{u}, \mathbf{v}) = \frac{\mathbf{u} \cdot \mathbf{v}}{\|\mathbf{u}\|_2 \|\mathbf{v}\|_2}$$
3. **Multi-Signal Score Calculation**: Each retrieved candidate-job pair is evaluated across 5 explainable components:
   - **Semantic Similarity** ($w = 0.35$): Dense vector alignment.
   - **Required Skills Coverage** ($w = 0.30$): Exact canonical match percentage against mandatory qualifications.
   - **Preferred Skills Coverage** ($w = 0.10$): Match percentage against nice-to-have qualifications.
   - **Experience Alignment** ($w = 0.15$): Closeness of candidate years of experience to the job's minimum requirement.
   - **Role & Seniority Match** ($w = 0.10$): Title and seniority level parity.
4. An itemized breakdown (`required_skills_matched`, `missing_critical_skills`, `experience_gap_years`, `score_breakdown`) is returned to the frontend.

### 3.3 Autonomous Agent Multi-Tool Pipeline
1. User submits a goal-driven query (e.g., *"Find Staff Backend roles matching my profile and explain the highest ranked position"*).
2. The agent loop iteratively selects from 12 specialized tools:
   - `search_jobs`, `rank_jobs_for_candidate`, `get_candidate_profile`, `analyze_skill_gap`, `explain_ranking`, `evaluate_resume_ats`, `find_similar_candidates`, `recommend_career_path`, `generate_interview_questions`, `evaluate_interview_answer`, `retrieve_resume_context`, `verify_grounding`.
3. Tool execution results are fed back into the agent context until a final response is composed or the safety limit (6 iterations) is reached.
4. The client receives the final text alongside the list of tools invoked and intermediate execution status.

---

## 4. Security & Fault Tolerance

- **Zero Fake Data Guarantees**: System fallbacks return empty collections or explicit warning statuses (`"ocr_required"`, `"no_index_found"`) rather than synthetic mockups.
- **Strict Boundary Validation**: Node.js and FastAPI enforce strict Pydantic schemas. Unrecognized or malformed payloads return HTTP 422 / 400 with actionable field-level diagnostics.
- **Fail-Safe AI Service Fallback**: If the Python service is temporarily unavailable, the Node.js API Gateway returns a `503 Service Unavailable` with a structured `AI_SERVICE_UNAVAILABLE` error code, preventing client crashes or undefined state.
