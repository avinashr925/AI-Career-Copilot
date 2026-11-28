# Load Test Report

Measured against the live **FastAPI AI Service + PostgreSQL 16 (`pgvector` HNSW)** stack populated with **13,542 active jobs** (~87,800 embedded chunks) using [ai-service/loadtest/locustfile.py](../ai-service/loadtest/locustfile.py).

## Command

```bash
INTERNAL_API_SECRET=<your_secret> ./ai-service/venv/bin/locust \
  -f ai-service/loadtest/locustfile.py \
  --headless -u 30 -r 10 -t 30s --host http://localhost:8000
```

## Measured Results (30 Concurrent Users, 30s)

| Endpoint | Requests | Failures | Throughput (req/s) | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `POST /api/v1/jobs/search` | 1,372 | 0 (0.00%) | 45.96 | 19 | **17** | **34** | 71 | 122 |
| `GET /health` | 323 | 0 (0.00%) | 10.82 | 3 | **1** | **10** | 31 | 71 |
| **Aggregated** | **1,695** | **0 (0.00%)** | **56.78** | **16** | **15** | **32** | **71** | **122** |

Zero errors or connection timeouts under 30 concurrent users querying the 13,542-job HNSW index.
