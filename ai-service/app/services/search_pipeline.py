"""
End-to-end 5-stage Search, Reranking & Personalisation Pipeline:
1. Query understanding (LLM structured filters + rule fallback)
2. Hybrid retrieval (pgvector HNSW + Postgres ts_rank_cd via RRF, top-100)
3. Cross-encoder rerank (top-50) + explainable feature ranker
4. Personalisation (match_feedback + agent_memory) & MMR diversity
5. Explanation & versioned metadata
"""
import asyncio
import logging
from typing import Any, Dict, List, Optional

from app.models.candidate import CandidateProfile
from app.services.embeddings import embedding_service
from app.services.query_understanding import ParsedQueryFilters, parse_query
from app.services.ranker import ranker_service
from app.services.reranker import (
    apply_company_personalisation,
    mmr_diversify,
    normalize_rrf_scores,
    reranker_service,
)
from app.services.vector_store import vector_store

logger = logging.getLogger(__name__)

RANKING_VERSION = "ranker_v2.1"


class SearchPipelineService:
    async def search(
        self,
        query: str,
        *,
        candidate_id: Optional[str] = None,
        candidate_profile: Optional[CandidateProfile] = None,
        explicit_filters: Optional[Dict[str, Any]] = None,
        limit: int = 20,
        offset: int = 0,
        use_reranker: bool = True,
        use_personalisation: bool = True,
    ) -> Dict[str, Any]:
        # Stage 1: Query understanding
        parsed: ParsedQueryFilters = await parse_query(query)
        filters: Dict[str, Any] = {}
        if parsed.workplace_type:
            filters["workplace_type"] = parsed.workplace_type
        if parsed.seniority:
            filters["experience_level"] = parsed.seniority
        if parsed.is_internship is not None:
            filters["is_internship"] = parsed.is_internship
        if parsed.salary_min is not None:
            filters["salary_min"] = parsed.salary_min
        if parsed.location:
            filters["location"] = parsed.location
        if explicit_filters:
            filters.update({k: v for k, v in explicit_filters.items() if v is not None})

        # Stage 2: Hybrid retrieval (offloading fastembed CPU embedding off event loop)
        q_text = parsed.semantic_query or query
        q_vec = await asyncio.to_thread(embedding_service.embed_query, q_text)
        hybrid_hits = await vector_store.hybrid_search_jobs(
            query_text=q_text,
            query_vector=q_vec,
            top_k=100,
            filters=filters,
        )
        if not hybrid_hits:
            return {
                "query": query,
                "parsed_filters": parsed.model_dump(),
                "ranking_version": RANKING_VERSION,
                "weights": ranker_service.WEIGHTS,
                "total_matches": 0,
                "jobs": [],
            }

        # Stage 3: Cross-encoder rerank on top-50 (offloaded off event loop)
        top_50 = hybrid_hits[:50]
        ce_scores: Optional[List[float]] = None
        if use_reranker:
            docs = [
                f"{j.title} at {j.company}. {', '.join(j.required_skills)}. {j.description[:500]}"
                for j, _, _ in top_50
            ]
            ce_scores = await asyncio.to_thread(reranker_service.score_documents, q_text, docs)

        # Stage 4: Personalisation signals (cold-start safe)
        feedback_signals = {"dismissed_jobs": set(), "saved_jobs": set(), "liked_companies": set()}
        if use_personalisation and candidate_id:
            try:
                feedback_signals = await vector_store.get_candidate_feedback_signals(candidate_id)
            except Exception as exc:
                logger.debug("Feedback lookup skipped (cold start or DB offline): %s", exc)

        job_texts = [f"{j.title} at {j.company}. {j.description[:300]}" for j, _, _ in top_50]
        job_vecs = await asyncio.to_thread(embedding_service.embed_batch, job_texts)

        # Compute candidate embedding once instead of repeating 50 times
        cand_vec: Optional[List[float]] = None
        if candidate_profile is not None:
            cand_text = (
                f"{candidate_profile.summary} "
                f"{' '.join([s.canonical_name for s in candidate_profile.skills])} "
                f"{' '.join(candidate_profile.preferred_roles)}"
            )
            cand_vec = await asyncio.to_thread(embedding_service.embed_text, cand_text)

        norm_rrf_scores = normalize_rrf_scores([rrf_s for _, rrf_s, _ in top_50])
        scored_items = []
        for idx, (job, rrf_score, dense_sim) in enumerate(top_50):
            if job.job_id in feedback_signals["dismissed_jobs"]:
                continue

            base_rel = (
                ce_scores[idx]
                if (ce_scores is not None and idx < len(ce_scores))
                else norm_rrf_scores[idx]
            )
            match_result = None
            if candidate_profile is not None:
                match_result = ranker_service.compute_ranking(
                    candidate_profile, job, candidate_vector=cand_vec, job_vector=job_vecs[idx]
                )
                combined_rel = 0.55 * (match_result.match_score / 100.0) + 0.45 * base_rel
            else:
                combined_rel = base_rel

            if use_personalisation:
                combined_rel = apply_company_personalisation(
                    combined_rel,
                    base_rel,
                    job.company.lower() in feedback_signals["liked_companies"],
                )

            scored_items.append(
                (
                    (job, match_result, rrf_score, dense_sim, ce_scores[idx] if ce_scores else None),
                    combined_rel,
                    job_vecs[idx],
                )
            )

        # MMR Diversification across offset + limit window
        diversified = mmr_diversify(
            scored_items, lambda_param=0.75, max_per_company=2, limit=offset + limit
        )
        windowed = diversified[offset : offset + limit]

        results_out = []
        for payload, final_rel in windowed:
            job, match_result, rrf_score, dense_sim, ce_score = payload
            results_out.append({
                "job": job.model_dump(),
                "score": round(final_rel * 100, 1),
                "semantic_similarity": round(dense_sim, 4),
                "rrf_score": round(rrf_score, 5),
                "dense_similarity": round(dense_sim, 4),
                "cross_encoder_score": round(ce_score, 4) if ce_score is not None else None,
                "explanation": match_result.model_dump() if match_result else None,
            })

        return {
            "query": query,
            "parsed_filters": parsed.model_dump(),
            "ranking_version": RANKING_VERSION,
            "weights": ranker_service.WEIGHTS,
            "total_matches": len(diversified),
            "jobs": results_out,
        }


search_pipeline = SearchPipelineService()
