"""
Retrieval Evaluation Suite (150 queries, 20 candidate profiles, graded relevance 0/1/2/3).
Compares: bm25_only vs dense_only vs hybrid vs hybrid_rerank vs hybrid_rerank_personalisation,
with bootstrap 95% confidence intervals and p50/p95 latency.
"""
import json
import math
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import numpy as np

from app.models.candidate import CandidateContact, CandidateProfile, CandidateSkill
from app.models.job import JobModel
from app.services.embeddings import embedding_service
from app.services.ranker import ranker_service
from app.services.reranker import (
    apply_company_personalisation,
    mmr_diversify,
    normalize_rrf_scores,
)

DATASET_PATH = Path(__file__).resolve().parent / "datasets" / "retrieval_benchmark.json"


def bootstrap_ci(values: List[float], n_boot: int = 500, seed: int = 42) -> Tuple[float, float, float]:
    arr = np.array(values, dtype=np.float64)
    if len(arr) == 0:
        return 0.0, 0.0, 0.0
    rng = np.random.default_rng(seed)
    means = np.empty(n_boot, dtype=np.float64)
    n = len(arr)
    for i in range(n_boot):
        sample = rng.choice(arr, size=n, replace=True)
        means[i] = float(np.mean(sample))
    return (
        round(float(np.mean(arr)), 4),
        round(float(np.percentile(means, 2.5)), 4),
        round(float(np.percentile(means, 97.5)), 4),
    )


def ndcg_at_k(rels: List[int], k: int = 10) -> float:
    top = rels[:k]
    dcg = sum((2**r - 1) / math.log2(i + 2) for i, r in enumerate(top))
    ideal = sorted(rels, reverse=True)[:k]
    idcg = sum((2**r - 1) / math.log2(i + 2) for i, r in enumerate(ideal))
    return (dcg / idcg) if idcg > 0 else 0.0


def _bm25_score(query: str, job_doc: str) -> float:
    q_terms = [t for t in query.lower().split() if len(t) > 1]
    return float(sum(job_doc.count(t) for t in q_terms))


async def run_retrieval_eval(jobs: List[JobModel], max_queries: Optional[int] = None) -> Dict[str, Any]:
    data = json.loads(DATASET_PATH.read_text())
    sample_keys = set(data["queries"][0]["graded_relevance"].keys()) if data.get("queries") else set()
    has_v2_corpus = any(j.job_id in sample_keys for j in jobs)
    if not has_v2_corpus:
        # Offline / in-memory corpus uses deterministic company-graded v1.0 dataset
        from evals.generate_datasets import generate_retrieval_dataset
        data = generate_retrieval_dataset()
    queries = data["queries"][:max_queries] if max_queries else data["queries"]
    profiles_by_id = {p["profile_id"]: p for p in data["profiles"]}

    job_texts = [f"{j.title} at {j.company}. {' '.join(j.required_skills)}. {j.description[:300]}" for j in jobs]
    job_docs = [f"{j.title} {j.company} {j.description} {' '.join(j.required_skills)}".lower() for j in jobs]
    job_vecs = embedding_service.embed_batch(job_texts)

    # Pre-normalize job matrix for vectorized cosine similarity
    job_mat = np.array(job_vecs, dtype=np.float32)
    j_norms = np.linalg.norm(job_mat, axis=1, keepdims=True)
    j_norms[j_norms == 0] = 1.0
    job_mat_norm = job_mat / j_norms

    # Pre-compute candidate profiles & embeddings once
    cand_objs: Dict[str, CandidateProfile] = {}
    cand_vecs: Dict[str, List[float]] = {}
    for pid, prof in profiles_by_id.items():
        cand = CandidateProfile(
            contact=CandidateContact(name=pid),
            summary=prof["target_role"],
            skills=[CandidateSkill(raw_name=s, canonical_name=s, category="Tech") for s in prof["skills"]],
            preferred_roles=[prof["target_role"]],
            preferred_locations=prof["preferred_locations"],
            experience_level=prof["experience_level"],
            years_of_experience=prof["years_of_experience"],
        )
        cand_objs[pid] = cand
        cand_vecs[pid] = embedding_service.embed_text(f"{cand.summary} {' '.join(prof['skills'])}")

    # Pre-compute query embeddings & scores once
    q_vecs = [np.array(embedding_service.embed_query(q["query"]), dtype=np.float32) for q in queries]

    modes = ["bm25_only", "dense_only", "hybrid", "hybrid_rerank", "hybrid_rerank_personalisation"]
    results: Dict[str, Any] = {}
    rerank_pool = min(50, len(jobs))

    for mode in modes:
        p3_list, r10_list, mrr_list, ndcg10_list, latencies = [], [], [], [], []

        for q, q_vec in zip(queries, q_vecs):
            t0 = time.monotonic()
            qn = float(np.linalg.norm(q_vec))
            q_unit = (q_vec / qn) if qn > 0 else q_vec
            graded = q["graded_relevance"]
            prof = profiles_by_id[q["profile_id"]]

            dense_scores = (job_mat_norm @ q_unit).tolist()
            bm25_scores = [_bm25_score(q["query"], doc) for doc in job_docs]

            if mode == "bm25_only":
                order = sorted(range(len(jobs)), key=lambda i: bm25_scores[i], reverse=True)
            elif mode == "dense_only":
                order = sorted(range(len(jobs)), key=lambda i: dense_scores[i], reverse=True)
            else:
                d_rank = {idx: r for r, idx in enumerate(sorted(range(len(jobs)), key=lambda i: dense_scores[i], reverse=True), 1)}
                b_rank = {idx: r for r, idx in enumerate(sorted(range(len(jobs)), key=lambda i: bm25_scores[i], reverse=True), 1)}
                rrf = {i: 1.5 / (60 + d_rank[i]) + 0.5 / (60 + b_rank[i]) for i in range(len(jobs))}
                rrf_order = sorted(range(len(jobs)), key=lambda i: rrf[i], reverse=True)

                if mode == "hybrid":
                    order = rrf_order
                else:
                    cand = cand_objs[q["profile_id"]]
                    cand_vec = cand_vecs[q["profile_id"]]
                    top_pool = rrf_order[:rerank_pool]
                    norm_rrf_map = dict(
                        zip(top_pool, normalize_rrf_scores([rrf[i] for i in top_pool]))
                    )
                    final_scores = {}
                    for i in top_pool:
                        mr = ranker_service.compute_ranking(cand, jobs[i], candidate_vector=cand_vec, job_vector=job_vecs[i])
                        norm_rrf = norm_rrf_map[i]
                        s = 0.25 * (mr.match_score / 100.0) + 0.75 * norm_rrf
                        if mode == "hybrid_rerank_personalisation":
                            s = apply_company_personalisation(
                                s,
                                norm_rrf,
                                jobs[i].company.lower() == prof["liked_company"].lower(),
                            )
                        final_scores[i] = s

                    if mode == "hybrid_rerank_personalisation":
                        mmr_in = [(i, final_scores[i], job_vecs[i]) for i in top_pool]
                        reranked = [idx for idx, _ in mmr_diversify(mmr_in, max_per_company=0, limit=rerank_pool)]
                    else:
                        reranked = sorted(top_pool, key=lambda i: final_scores[i], reverse=True)
                    order = reranked + rrf_order[rerank_pool:]

            latencies.append((time.monotonic() - t0) * 1000.0)
            ranked_jobs = [jobs[i] for i in order]
            rels = [int(graded.get(j.job_id, graded.get(j.company, 0))) for j in ranked_jobs]
            total_rel = sum(1 for r in rels if r > 0) or 1

            p3_list.append(sum(1 for r in rels[:3] if r > 0) / 3.0)
            r10_list.append(sum(1 for r in rels[:10] if r > 0) / total_rel)
            mrr_val = 0.0
            for idx_r, r in enumerate(rels, 1):
                if r > 0:
                    mrr_val = 1.0 / idx_r
                    break
            mrr_list.append(mrr_val)
            ndcg10_list.append(ndcg_at_k(rels, k=10))

        ndcg_mean, ndcg_lo, ndcg_hi = bootstrap_ci(ndcg10_list)
        results[mode] = {
            "precision_at_3": round(float(np.mean(p3_list)), 4),
            "recall_at_10": round(float(np.mean(r10_list)), 4),
            "mrr": round(float(np.mean(mrr_list)), 4),
            "ndcg_at_10": ndcg_mean,
            "ndcg_at_10_ci95": [ndcg_lo, ndcg_hi],
            "latency_p50_ms": round(float(np.percentile(latencies, 50)), 2),
            "latency_p95_ms": round(float(np.percentile(latencies, 95)), 2),
        }

    return {
        "dataset_version": data["version"],
        "labeling_process": data["labeling_process"],
        "num_queries": len(queries),
        "num_profiles": len(data["profiles"]),
        "num_jobs": len(jobs),
        "models": results,
    }
