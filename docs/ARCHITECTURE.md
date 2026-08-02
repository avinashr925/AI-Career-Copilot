# System Architecture & Technical Specifications

## Architecture Overview

The **AI Career Copilot Platform** is built using a clean, modular microservice-ready architecture designed for high throughput, sub-100ms vector search latency, and high scalability.

```
                    +-----------------------------+
                    |   Next.js 14 Web Frontend   |
                    | (React 18, Tailwind, Query) |
                    +--------------+--------------+
                                   |
                                   | HTTPS / REST
                                   v
                    +-----------------------------+
                    | Express.js Node/TS Backend  |
                    | (Pino, Zod, RateLimiter)    |
                    +------+---------------+------+
                           |               |
             +-------------+               +-------------+
             |                                           |
             v                                           v
+------------------------+                   +------------------------+
|   MongoDB Database     |                   |  Redis Vector/Queue    |
| (Users, Resumes, Logs) |                   | (Cache & BullMQ Jobs)  |
+------------------------+                   +------------------------+
```

## Key Architectural Principles

1. **Modular Domain Bounded Contexts**: 13 isolated modules (`auth`, `profile`, `resume`, `analysis`, `ml`, `rag`, `career`, `github`, `interview`, `analytics`, `notification`, `settings`, `admin`).
2. **Layered Separations**: Controllers, Routes, Services, Models, and Validation Schemas.
3. **Failsafe System Resilience**: Fast-fail Zod environment schema validation on boot (`env.ts`).
4. **Vector Retrieval & RAG**: Recursive chunking with section header indexing, TF-IDF + Cosine similarity vector store, inline citation attributions.
