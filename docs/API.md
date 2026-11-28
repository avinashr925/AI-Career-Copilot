# REST API Reference Manual

## 1. Overview & Authentication

AI Career Copilot exposes a RESTful API with JSON payloads. The system is accessible through the Node.js API Gateway (`http://localhost:4000/api/v1`) which handles authentication and proxies AI compute tasks to the Python AI microservice (`http://localhost:8000/api/v1`).

### Authentication Header
Protected endpoints require a Bearer JWT token in the `Authorization` header:
```http
Authorization: Bearer <jwt_access_token>
```

---

## 2. Job Discovery & Hybrid Ranking Endpoints

### 2.1 Natural Language Semantic Search
- **Method & Path**: `POST /api/v1/jobs/search`
- **Description**: Executes dense semantic vector search with optional metadata filters.
- **Request Body**:
```json
{
  "query": "Senior Distributed Systems Engineer with Go and Kubernetes",
  "limit": 10,
  "min_score": 0.5,
  "filters": {
    "work_arrangement": "Remote",
    "seniority": "Senior",
    "job_type": "full-time"
  }
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "query": "Senior Distributed Systems Engineer with Go and Kubernetes",
    "total_found": 8,
    "jobs": [
      {
        "id": "seed-001",
        "title": "Senior Backend Infrastructure Engineer",
        "company": "Stripe",
        "location": "San Francisco, CA (Remote)",
        "work_arrangement": "Remote",
        "seniority": "Senior",
        "similarity_score": 0.892,
        "required_skills": ["Go", "Kubernetes", "Redis", "PostgreSQL"],
        "preferred_skills": ["Kafka", "Docker", "gRPC"],
        "salary_range": "$185,000 - $240,000"
      }
    ]
  }
}
```

### 2.2 Candidate Profile Hybrid Ranking
- **Method & Path**: `POST /api/v1/jobs/rank`
- **Description**: Evaluates candidate profile against the job index using the 5-signal hybrid formula.
- **Request Body**:
```json
{
  "candidate_id": "cand_123",
  "limit": 5,
  "min_score": 0.6
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "total_ranked": 5,
    "ranked_jobs": [
      {
        "job_id": "seed-001",
        "title": "Senior Backend Infrastructure Engineer",
        "company": "Stripe",
        "match_score": 89.4,
        "score_breakdown": {
          "semantic_score": 0.882,
          "required_skill_coverage": 0.900,
          "preferred_skill_coverage": 0.750,
          "experience_alignment": 1.000,
          "role_match": 0.950
        },
        "matched_required_skills": ["Go", "Kubernetes", "Redis", "PostgreSQL"],
        "missing_critical_skills": ["gRPC"],
        "experience_gap_years": 0.0,
        "explanation": "High match (89.4%): Candidate matches 90.0% of required skills."
      }
    ]
  }
}
```

### 2.3 Application Tracking (Kanban)
- **Method & Path**: `GET /api/v1/jobs/applications`
- **Method & Path**: `POST /api/v1/jobs/applications` (Create)
- **Method & Path**: `PUT /api/v1/jobs/applications/:id` (Update status: `applied`, `interviewing`, `offered`, `rejected`)

---

## 3. Autonomous AI Agent Endpoints

### 3.1 Multi-Tool Agent Chat
- **Method & Path**: `POST /api/v1/agent/chat`
- **Description**: Triggers the autonomous 12-tool LLM agent loop for goal-driven career intelligence.
- **Request Body**:
```json
{
  "message": "Find backend and AI infrastructure jobs matching my profile and explain the highest ranked opportunity",
  "candidate_id": "cand_123",
  "history": []
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "response": "I analyzed your candidate profile against our active job index and identified Stripe's Senior Backend Infrastructure Engineer position as your top match (89.4%)...",
    "tool_calls": [
      {
        "name": "rank_jobs_for_candidate",
        "arguments": { "limit": 5 }
      },
      {
        "name": "explain_ranking",
        "arguments": { "job_id": "seed-001" }
      }
    ],
    "reasoning_steps": [
      "Retrieved candidate profile and extracted canonical skills.",
      "Computed hybrid match scores across 30 active engineering jobs.",
      "Synthesized breakdown and actionable recommendations."
    ]
  }
}
```

### 3.2 List Available Agent Tools
- **Method & Path**: `GET /api/v1/agent/tools`
- **Response `200 OK`**: Lists all 12 tool declarations and JSON parameter schemas.

---

## 4. Grounded RAG & Document QA Endpoints

### 4.1 Index Document Chunks
- **Method & Path**: `POST /api/v1/rag/index`
- **Description**: Chunks text (400 chars, 80 overlap) and generates dense vector embeddings stored in SQLite.

### 4.2 Query Resume Context with Citations
- **Method & Path**: `POST /api/v1/rag/query`
- **Request Body**:
```json
{
  "question": "What distributed systems and database technologies does the candidate have production experience with?",
  "top_k": 5
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "question": "What distributed systems and database technologies does the candidate have production experience with?",
    "answer": "The candidate has production experience with PostgreSQL, Redis caching, Apache Kafka event streams, and Kubernetes orchestration.",
    "citations": [
      {
        "source_id": "resume-chunk-003",
        "score": 0.891,
        "snippet": "Architected low-latency microservices with Kafka, Redis, and PostgreSQL handling 50k QPS."
      }
    ],
    "is_grounded": true,
    "grounding_score": 0.92
  }
}
```

---

## 5. Rubric-Based Mock Interview Endpoints

### 5.1 Start Mock Interview Session
- **Method & Path**: `POST /api/v1/interview/start`
- **Request Body**: `{ "category": "system_design_hld" }`
- **Response `201 Created`**: Returns session ID and tailored technical questions with evaluation rubrics.

### 5.2 Submit Answer for Rubric Evaluation
- **Method & Path**: `POST /api/v1/interview/:sessionId/answer`
- **Request Body**:
```json
{
  "questionId": "q_hld_01",
  "answerText": "To design a distributed rate limiter, I would place a Redis cluster running a sliding window counter algorithm behind an API Gateway. I would implement token bucket in Lua scripts to ensure atomicity. The trade-off between strict accuracy and latency can be tuned with local memory caching and eventual consistency."
}
```
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "overall_score": 92,
    "rubric_scores": {
      "concept_coverage": 95,
      "tradeoff_analysis": 90,
      "complexity_clarity": 88,
      "system_depth": 94
    },
    "concepts_present": ["Redis", "Sliding window", "Token bucket", "Atomicity", "Eventual consistency"],
    "concepts_missing": [],
    "trade_offs_detected": ["Latency vs consistency in Redis clustering"],
    "actionable_recommendations": ["Discuss circuit breaking behavior when Redis nodes fail."]
  }
}
```

---

## 6. Information Retrieval Benchmark Endpoints

### 6.1 Execute IR Evaluation Suite
- **Method & Path**: `GET /api/v1/evaluation/benchmark`
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "dataset_info": {
      "num_candidates": 10,
      "num_jobs": 30,
      "num_judgments": 300
    },
    "metrics": {
      "precisionAt3": 0.867,
      "precisionAt5": 0.820,
      "precisionAt10": 0.750,
      "recallAt5": 0.683,
      "recallAt10": 0.917,
      "mrr": 0.950,
      "ndcgAt5": 0.884,
      "ndcgAt10": 0.892
    }
  }
}
```
