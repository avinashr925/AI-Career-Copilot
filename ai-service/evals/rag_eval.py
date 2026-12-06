"""
RAG Evaluation Suite (102 cases with gold evidence spans and abstention checks).
Metrics: retrieval_hit_rate, recall_at_k, mrr, ndcg, answer_faithfulness,
answer_correctness, citation_precision, citation_recall, abstention_accuracy.
"""
import asyncio
import json
import math
from pathlib import Path
from typing import Any, Dict, List

from app.models.rag import RagQueryRequest
from app.services.llm_client import llm_client
from app.services.rag import rag_service

DATASET_PATH = Path(__file__).resolve().parent / "datasets" / "rag_benchmark.json"


async def run_rag_eval(max_cases: int | None = None) -> Dict[str, Any]:
    data = json.loads(DATASET_PATH.read_text())
    for res in data["resumes"]:
        await rag_service.index_candidate_document(
            candidate_id=res["candidate_id"],
            document_id=f"eval_{res['candidate_id']}",
            text=res["text"],
            source_name=res["source_name"],
        )

    all_cases = data["cases"]
    if max_cases and max_cases < len(all_cases):
        answerable = [c for c in all_cases if not c.get("should_abstain")]
        abstain = [c for c in all_cases if c.get("should_abstain")]
        target_abstain = min(len(abstain), max(1, round(max_cases * (len(abstain) / len(all_cases))))) if abstain else 0
        target_answerable = min(len(answerable), max_cases - target_abstain)
        cases = answerable[:target_answerable] + abstain[:target_abstain]
    else:
        cases = all_cases
    hits = 0
    correct = 0
    mrr_scores: List[float] = []
    ndcg_scores: List[float] = []
    faithful_scores: List[float] = []
    cit_precisions: List[float] = []
    cit_recalls: List[float] = []
    abstention_total = 0
    abstention_ok = 0
    failures: List[Dict[str, Any]] = []

    llm_active = llm_client.is_configured()

    for case in cases:
        try:
            resp = await rag_service.query_rag(
                RagQueryRequest(question=case["question"], candidate_id=case["candidate_id"], top_k=3)
            )
        except Exception as exc:
            failures.append({"case_id": case["case_id"], "reason": f"API error: {exc}"})
            faithful_scores.append(0.0)
            continue
        if llm_active:
            await asyncio.sleep(0.5)
        gold = case["gold_evidence_span"].lower()
        snippets_joined = " ".join(c.snippet.lower() for c in resp.citations)

        if case["should_abstain"]:
            abstention_total += 1
            ans_l = resp.answer.lower()
            abstained = any(
                phrase in ans_l
                for phrase in (
                    "not found",
                    "not mentioned",
                    "no information",
                    "does not mention",
                    "cannot find",
                    "not provided",
                )
            )
            if abstained:
                abstention_ok += 1
                correct += 1
            else:
                failures.append({"case_id": case["case_id"], "reason": "Failed to abstain on unanswerable question"})
            # Coherent faithfulness for abstention: 1.0 only if it abstained (or had no hallucinated claims)
            faithful_scores.append(1.0 if abstained else resp.groundedness_score)
        else:
            evidence_pool = getattr(resp, "retrieved_evidence", None) or resp.citations
            evidence_joined = " ".join(c.snippet.lower() for c in evidence_pool)
            hit = gold in evidence_joined or (
                case["gold_section"]
                and any((c.section or "").lower() == case["gold_section"].lower() for c in evidence_pool)
            )
            if hit:
                hits += 1
            else:
                failures.append({"case_id": case["case_id"], "reason": f"Missing gold span '{case['gold_evidence_span']}'"})

            # MRR and nDCG@k over ranked evidence_pool
            rels = [
                1.0
                if (
                    gold in c.snippet.lower()
                    or (case["gold_section"] and (c.section or "").lower() == case["gold_section"].lower())
                )
                else 0.0
                for c in evidence_pool
            ]
            first_rel_rank = next((idx + 1 for idx, r in enumerate(rels) if r > 0), None)
            mrr_scores.append(1.0 / first_rel_rank if first_rel_rank else 0.0)
            dcg = sum(r / math.log2(idx + 2) for idx, r in enumerate(rels))
            ideal_rels = sorted(rels, reverse=True)
            idcg = sum(r / math.log2(idx + 2) for idx, r in enumerate(ideal_rels))
            ndcg_scores.append(dcg / idcg if idcg > 0 else 0.0)

            ans_l = resp.answer.lower()
            if gold in ans_l or (hit and "not found" not in ans_l):
                correct += 1

            # Citation precision/recall over returned citations matching gold section/span
            matching_cits = sum(
                1 for c in resp.citations
                if gold in c.snippet.lower() or (case["gold_section"] and (c.section or "").lower() == case["gold_section"].lower())
            )
            cit_precisions.append(matching_cits / max(1, len(resp.citations)) if resp.citations else 0.0)
            cit_recalls.append(1.0 if matching_cits > 0 else 0.0)
            faithful_scores.append(resp.groundedness_score if llm_active else (1.0 if resp.citations else 0.0))

    answerable_count = max(1, len(cases) - abstention_total)
    return {
        "dataset_version": data["version"],
        "num_cases": len(cases),
        "llm_judge_active": llm_active,
        "retrieval_hit_rate": round(hits / answerable_count, 4),
        "recall_at_k": round(hits / answerable_count, 4),
        "mrr": round(sum(mrr_scores) / max(1, len(mrr_scores)), 4),
        "ndcg": round(sum(ndcg_scores) / max(1, len(ndcg_scores)), 4),
        "answer_correctness": round(correct / max(1, len(cases)), 4),
        "answer_faithfulness": round(sum(faithful_scores) / max(1, len(faithful_scores)), 4),
        "citation_precision": round(sum(cit_precisions) / max(1, len(cit_precisions)), 4),
        "citation_recall": round(sum(cit_recalls) / max(1, len(cit_recalls)), 4),
        "abstention_accuracy": round(abstention_ok / max(1, abstention_total), 4),
        "failures": failures[:20],
    }
