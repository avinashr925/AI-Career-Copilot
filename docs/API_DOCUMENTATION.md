# API Documentation

## Base URL
`/api/v1`

## Endpoints Overview

| Module | Method | Endpoint | Description | Auth Required |
|---|---|---|---|---|
| Health | GET | `/health` | Liveness health check | No |
| Health | GET | `/readiness` | DB readiness status | No |
| Auth | POST | `/api/v1/auth/register` | Register new user | No |
| Auth | POST | `/api/v1/auth/login` | User authentication | No |
| Auth | GET | `/api/v1/auth/me` | Fetch active user session | Yes |
| Auth | POST | `/api/v1/auth/refresh` | Refresh access token | No |
| Resumes | POST | `/api/v1/resumes/upload` | Upload & parse resume | Yes |
| Resumes | GET | `/api/v1/resumes` | List user resumes | Yes |
| Analysis | POST | `/api/v1/analysis/run/:resumeId` | Execute ATS analysis | Yes |
| RAG Copilot | POST | `/api/v1/rag/query` | Submit contextual query | Yes |
| RAG Copilot | GET | `/api/v1/rag/history` | Get chat history | Yes |
| Career | GET | `/api/v1/career/score` | Compute overall career score | Yes |
| Career | GET | `/api/v1/career/skill-gap` | Target company skill gap matrix | Yes |
| Career | GET | `/api/v1/career/roadmap` | Personalized career roadmap | Yes |
| GitHub | GET | `/api/v1/github/analysis` | Analyze GitHub profile | Yes |
| Interview | POST | `/api/v1/interview/start` | Start interactive mock interview | Yes |
| Interview | POST | `/api/v1/interview/sessions/:id/evaluate` | Evaluate candidate response | Yes |
| Admin | GET | `/api/v1/admin/users` | List platform users | Admin Only |
| Admin | GET | `/api/v1/admin/metrics` | System telemetry & audit logs | Admin Only |
