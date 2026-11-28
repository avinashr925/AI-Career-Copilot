import json
import math
import numpy as np
from typing import List, Dict, Any, Tuple
from pathlib import Path
from app.config import settings
from app.models.job import JobModel
from app.services.vector_store import vector_store
from app.services.embeddings import embedding_service
from app.services.taxonomy import taxonomy_service

# Realistic query-job benchmark relevance pairs
BENCHMARK_DATASET = [
    {
        "query_id": "q1",
        "query": "Backend engineering distributed systems with Go, Redis, PostgreSQL",
        "relevant_job_ids": ["Stripe", "Datadog", "Razorpay"],
        "target_skills": ["Go", "PostgreSQL", "Redis", "Distributed Systems"]
    },
    {
        "query_id": "q2",
        "query": "AI ML engineer LLMs, RAG, PyTorch and vector search pipelines",
        "relevant_job_ids": ["OpenAI"],
        "target_skills": ["Python", "PyTorch", "LLMs", "RAG", "Vector Search"]
    },
    {
        "query_id": "q3",
        "query": "Software engineering internship Summer 2026 Python, C++ or Go",
        "relevant_job_ids": ["Google", "Datadog", "Razorpay"],
        "target_skills": ["Python", "C++", "Java"]
    },
    {
        "query_id": "q4",
        "query": "Full stack TypeScript React Next.js and cloud developer tools",
        "relevant_job_ids": ["Microsoft"],
        "target_skills": ["TypeScript", "React", "Next.js", "Node.js"]
    },
    {
        "query_id": "q5",
        "query": "Systems programming Rust Go Linux edge networking",
        "relevant_job_ids": ["Cloudflare"],
        "target_skills": ["Rust", "Go", "Linux", "Distributed Systems"]
    }
]

class ScientificEvaluatorService:
    @staticmethod
    def calculate_precision_at_k(retrieved_ids: List[str], ground_truth_ids: List[str], k: int) -> float:
        top_k = retrieved_ids[:k]
        if not top_k:
            return 0.0
        gt_set = set(ground_truth_ids)
        hits = sum(1 for jid in top_k if jid in gt_set)
        return hits / k

    @staticmethod
    def calculate_recall_at_k(retrieved_ids: List[str], ground_truth_ids: List[str], k: int) -> float:
        if not ground_truth_ids:
            return 1.0
        top_k = retrieved_ids[:k]
        gt_set = set(ground_truth_ids)
        hits = sum(1 for jid in top_k if jid in gt_set)
        return hits / len(gt_set)

    @staticmethod
    def calculate_mrr(retrieved_ids: List[str], ground_truth_ids: List[str]) -> float:
        gt_set = set(ground_truth_ids)
        for idx, jid in enumerate(retrieved_ids):
            if jid in gt_set:
                return 1.0 / (idx + 1)
        return 0.0

    @staticmethod
    def calculate_ndcg_at_k(retrieved_ids: List[str], ground_truth_ids: List[str], k: int) -> float:
        top_k = retrieved_ids[:k]
        gt_set = set(ground_truth_ids)
        dcg = 0.0
        for idx, jid in enumerate(top_k):
            rel = 1.0 if jid in gt_set else 0.0
            dcg += (2.0 ** rel - 1.0) / math.log2(idx + 2)

        ideal_rels = sorted([1.0] * min(k, len(gt_set)) + [0.0] * max(0, k - len(gt_set)), reverse=True)
        idcg = sum((2.0 ** rel - 1.0) / math.log2(i + 2) for i, rel in enumerate(ideal_rels))

        return (dcg / idcg) if idcg > 0 else 0.0

    @staticmethod
    def _resolve_ground_truth_ids(companies: List[str], all_jobs: List[JobModel]) -> List[str]:
        """Resolve benchmark company labels to exact job_ids in the current index."""
        company_set = {c.lower() for c in companies}
        return [j.job_id for j in all_jobs if j.company.lower() in company_set]

    async def run_benchmark_experiment(self, k: int = 3) -> Dict[str, Any]:
        """
        Runs a reproducible multi-baseline evaluation across:
        1. Keyword Lexical Baseline
        2. Dense Embedding Semantic Retrieval (BGE-Small)
        3. Hybrid Retrieval (Dense Semantic + Skill Taxonomy Overlap)
        """
        all_jobs = await vector_store.list_all_jobs(limit=100)
        if not all_jobs:
            return {"error": "Vector store is empty. Ingest jobs first."}

        results = {
            "dataset_info": {
                "num_benchmark_queries": len(BENCHMARK_DATASET),
                "total_indexed_jobs": len(all_jobs),
                "k": k,
                "embedding_model": settings.EMBEDDING_MODEL_NAME
            },
            "models_comparison": {}
        }

        # Resolve exact ground-truth job_ids once
        gt_by_query = {
            item["query_id"]: self._resolve_ground_truth_ids(item["relevant_job_ids"], all_jobs)
            for item in BENCHMARK_DATASET
        }

        # Model 1: Lexical Keyword Matching
        kw_precisions, kw_recalls, kw_mrrs, kw_ndcgs = [], [], [], []
        for item in BENCHMARK_DATASET:
            gt_ids = gt_by_query[item["query_id"]]
            q_terms = set(item["query"].lower().split())
            scored_jobs = []
            for j in all_jobs:
                j_text = f"{j.title} {j.company} {j.description} {' '.join(j.required_skills)}".lower()
                score = sum(1 for t in q_terms if t in j_text)
                scored_jobs.append((j.job_id, score))
            scored_jobs.sort(key=lambda x: x[1], reverse=True)
            retrieved = [x[0] for x in scored_jobs]

            kw_precisions.append(self.calculate_precision_at_k(retrieved, gt_ids, k))
            kw_recalls.append(self.calculate_recall_at_k(retrieved, gt_ids, k))
            kw_mrrs.append(self.calculate_mrr(retrieved, gt_ids))
            kw_ndcgs.append(self.calculate_ndcg_at_k(retrieved, gt_ids, k))

        results["models_comparison"]["keyword_lexical_baseline"] = {
            f"precision_at_{k}": round(float(np.mean(kw_precisions)), 4),
            f"recall_at_{k}": round(float(np.mean(kw_recalls)), 4),
            "mrr": round(float(np.mean(kw_mrrs)), 4),
            f"ndcg_at_{k}": round(float(np.mean(kw_ndcgs)), 4)
        }

        # Model 2: Dense Semantic Embedding Retrieval
        dense_precisions, dense_recalls, dense_mrrs, dense_ndcgs = [], [], [], []
        for item in BENCHMARK_DATASET:
            gt_ids = gt_by_query[item["query_id"]]
            q_vec = embedding_service.embed_query(item["query"])
            scored = await vector_store.search_jobs(q_vec, top_k=10)
            retrieved = [j.job_id for j, _ in scored]

            dense_precisions.append(self.calculate_precision_at_k(retrieved, gt_ids, k))
            dense_recalls.append(self.calculate_recall_at_k(retrieved, gt_ids, k))
            dense_mrrs.append(self.calculate_mrr(retrieved, gt_ids))
            dense_ndcgs.append(self.calculate_ndcg_at_k(retrieved, gt_ids, k))

        results["models_comparison"]["dense_semantic_embedding"] = {
            f"precision_at_{k}": round(float(np.mean(dense_precisions)), 4),
            f"recall_at_{k}": round(float(np.mean(dense_recalls)), 4),
            "mrr": round(float(np.mean(dense_mrrs)), 4),
            f"ndcg_at_{k}": round(float(np.mean(dense_ndcgs)), 4)
        }

        # Model 3: Hybrid Retrieval (Dense + Taxonomy Skill Boosting)
        hybrid_precisions, hybrid_recalls, hybrid_mrrs, hybrid_ndcgs = [], [], [], []
        for item in BENCHMARK_DATASET:
            gt_ids = gt_by_query[item["query_id"]]
            q_vec = embedding_service.embed_query(item["query"])
            scored = await vector_store.search_jobs(q_vec, top_k=20)
            target_skills = [s.lower() for s in item["target_skills"]]

            hybrid_scored = []
            for j, dense_sim in scored:
                j_skills = [s.lower() for s in j.required_skills + j.preferred_skills]
                overlap = sum(1 for ts in target_skills if ts in j_skills)
                skill_factor = overlap / max(1, len(target_skills))
                combined_score = 0.65 * dense_sim + 0.35 * skill_factor
                hybrid_scored.append((j.job_id, combined_score))

            hybrid_scored.sort(key=lambda x: x[1], reverse=True)
            retrieved = [x[0] for x in hybrid_scored]

            hybrid_precisions.append(self.calculate_precision_at_k(retrieved, gt_ids, k))
            hybrid_recalls.append(self.calculate_recall_at_k(retrieved, gt_ids, k))
            hybrid_mrrs.append(self.calculate_mrr(retrieved, gt_ids))
            hybrid_ndcgs.append(self.calculate_ndcg_at_k(retrieved, gt_ids, k))

        results["models_comparison"]["hybrid_retrieval_production"] = {
            f"precision_at_{k}": round(float(np.mean(hybrid_precisions)), 4),
            f"recall_at_{k}": round(float(np.mean(hybrid_recalls)), 4),
            "mrr": round(float(np.mean(hybrid_mrrs)), 4),
            f"ndcg_at_{k}": round(float(np.mean(hybrid_ndcgs)), 4)
        }

        # Save results to disk for persistent reproducible audit
        output_file = settings.BENCHMARKS_DIR / "latest_evaluation_report.json"
        with open(output_file, "w") as f:
            json.dump(results, f, indent=2)

        return results

evaluator_service = ScientificEvaluatorService()
