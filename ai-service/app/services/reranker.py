"""
Stage 3 & 4: Cross-Encoder Reranker + MMR Diversification + Personalisation.
"""
import logging
import math
from typing import Any, Dict, List, Optional, Sequence, Tuple
import numpy as np

logger = logging.getLogger(__name__)

RERANKER_MODEL_NAME = "Xenova/ms-marco-MiniLM-L-6-v2"


class CrossEncoderReranker:
    def __init__(self, model_name: str = RERANKER_MODEL_NAME) -> None:
        self.model_name = model_name
        self._model: Any = None
        self._load_failed = False

    def _get_model(self) -> Any:
        if self._model is not None:
            return self._model
        if self._load_failed:
            return None
        try:
            from fastembed.rerank.cross_encoder import TextCrossEncoder
            self._model = TextCrossEncoder(model_name=self.model_name)
            return self._model
        except Exception as exc:
            logger.warning("CrossEncoder unavailable (%s); falling back to RRF scores.", exc)
            self._load_failed = True
            return None

    def score_documents(self, query: str, documents: List[str]) -> Optional[List[float]]:
        if not documents:
            return []
        model = self._get_model()
        if model is None:
            return None
        try:
            scores = list(model.rerank(query, documents, batch_size=32))
            # Sigmoid normalize logits to (0, 1) with overflow clamping
            return [1.0 / (1.0 + math.exp(-max(-50.0, min(50.0, float(s))))) for s in scores]
        except Exception as exc:
            logger.warning("CrossEncoder rerank failed (%s); falling back.", exc)
            return None


def _extract_company(obj: Any) -> str:
    """Safely extract company name from a JobModel, JobMatchResult, dict, or pipeline tuple."""
    if isinstance(obj, (tuple, list)) and obj:
        return _extract_company(obj[0])
    if isinstance(obj, dict):
        if obj.get("company"):
            return str(obj["company"])
        nested = obj.get("job")
        if isinstance(nested, dict) and nested.get("company"):
            return str(nested["company"])
    comp = getattr(obj, "company", None) or getattr(getattr(obj, "job", None), "company", "")
    return str(comp or "")


def mmr_diversify(
    items: List[Tuple[Any, float, List[float]]],
    *,
    lambda_param: float = 0.75,
    max_per_company: int = 2,
    limit: int = 20,
) -> List[Tuple[Any, float]]:
    """
    Maximal Marginal Relevance (MMR) with a per-company cap so one company
    cannot flood the ranked feed.
    `items`: list of (job_or_result, relevance_score, embedding_vector)
    """
    if not items:
        return []

    selected: List[Tuple[Any, float, np.ndarray]] = []
    company_counts: Dict[str, int] = {}
    remaining = [
        (obj, float(score), np.array(vec, dtype=np.float32))
        for obj, score, vec in items
    ]

    while remaining and len(selected) < limit:
        best_idx = -1
        best_mmr = float("-inf")

        for idx, (obj, rel_score, vec) in enumerate(remaining):
            comp_key = _extract_company(obj).strip().lower()
            if max_per_company > 0 and comp_key and company_counts.get(comp_key, 0) >= max_per_company:
                continue

            if not selected:
                mmr_val = rel_score
            else:
                v_norm = np.linalg.norm(vec)
                max_sim = 0.0
                if v_norm > 0:
                    for _, _, sel_vec in selected:
                        s_norm = np.linalg.norm(sel_vec)
                        if s_norm > 0:
                            sim = float(np.dot(vec, sel_vec) / (v_norm * s_norm))
                            if sim > max_sim:
                                max_sim = sim
                mmr_val = lambda_param * rel_score - (1.0 - lambda_param) * max_sim

            if mmr_val > best_mmr:
                best_mmr = mmr_val
                best_idx = idx

        if best_idx == -1:
            break

        chosen_obj, chosen_score, chosen_vec = remaining.pop(best_idx)
        comp_key = _extract_company(chosen_obj).strip().lower()
        if comp_key:
            company_counts[comp_key] = company_counts.get(comp_key, 0) + 1
        selected.append((chosen_obj, chosen_score, chosen_vec))

    return [(obj, score) for obj, score, _ in selected]


def normalize_rrf_scores(rrf_scores: Sequence[float]) -> List[float]:
    """Min-max normalize RRF scores to [0.0, 1.0] across the candidate pool."""
    if not rrf_scores:
        return []
    lo = min(rrf_scores)
    hi = max(rrf_scores)
    span = hi - lo
    if span <= 0.0:
        return [1.0 for _ in rrf_scores]
    return [(s - lo) / span for s in rrf_scores]


def apply_company_personalisation(
    combined_score: float,
    query_relevance: float,
    is_liked_company: bool,
    boost: float = 0.08,
) -> float:
    """Apply a query-relevance-gated liked-company boost so off-topic jobs do not outrank query matches."""
    if not is_liked_company:
        return combined_score
    gated_rel = max(0.0, min(1.0, query_relevance))
    return min(1.0, combined_score + boost * gated_rel)


reranker_service = CrossEncoderReranker()
