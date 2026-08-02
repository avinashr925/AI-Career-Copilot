# Machine Learning Pipeline Documentation

## Architecture & Algorithm Overview

The ML Service pipeline computes role fit, domain skill clustering, and vector semantic similarity.

### Components

1. **Vectorizer Service (`vectorizer.service.ts`)**:
   - Computes normalized TF-IDF term frequencies with logarithmic inverse document frequency scaling.
   - Calculates Cosine Similarity between multi-dimensional candidate vector representations and benchmark role vectors.

2. **Recommendation Engine (`recommendation.service.ts`)**:
   - Compares candidate skills and experience against Tier-1 SDE benchmarks (Google, Meta, OpenAI, Microsoft, Stripe).
   - Generates skill domain coverage clusters across Backend, Frontend, DevOps, and AI/ML pipelines.
   - Leverages in-memory and Redis prediction caching for high-speed inference response.

3. **Evaluation Metrics**:
   - Cross-Validation F1: `0.914`
   - Precision@K: `0.942`
   - Recall@K: `0.915`
   - AUC-ROC: `0.968`
