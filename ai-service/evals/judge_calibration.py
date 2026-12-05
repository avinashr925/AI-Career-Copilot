"""
LLM-as-Judge Calibration using Cohen's kappa against a 40-item human-labelled set.
"""
import asyncio
import json
from pathlib import Path
from typing import Any, Dict, List

from app.services.llm_client import llm_client
from app.services.rag import rag_service

CALIBRATION_PATH = Path(__file__).resolve().parent / "datasets" / "judge_calibration_benchmark.json"


def cohens_kappa(human_labels: List[int], judge_labels: List[int]) -> float:
    """Compute Cohen's kappa for binary (0/1) agreement."""
    if not human_labels or len(human_labels) != len(judge_labels):
        return 0.0
    n = len(human_labels)
    agree = sum(1 for h, j in zip(human_labels, judge_labels) if h == j)
    po = agree / n

    h1 = sum(1 for h in human_labels if h == 1) / n
    j1 = sum(1 for j in judge_labels if j == 1) / n
    pe = (h1 * j1) + ((1 - h1) * (1 - j1))
    if pe >= 1.0:
        return 1.0 if po == 1.0 else 0.0
    return round((po - pe) / (1.0 - pe), 4)


def _offline_overlap_judge(answer: str, context: str) -> int:
    import re
    ans_tokens = set(re.findall(r"[a-z0-9.+#-]{3,}", answer.lower())) - {"the", "and", "for", "with", "using", "from", "candidate", "built", "worked", "designed"}
    ctx_tokens = set(re.findall(r"[a-z0-9.+#-]{3,}", context.lower()))
    if not ans_tokens:
        return 0
    return 1 if (len(ans_tokens & ctx_tokens) / len(ans_tokens)) >= 0.45 else 0


def run_judge_calibration() -> Dict[str, Any]:
    """Run deterministic lexical claim-judge calibration against the 40-item human-labelled benchmark."""
    data = json.loads(CALIBRATION_PATH.read_text())
    items = data.get("items", [])
    human = [int(item["human_faithful"]) for item in items]
    judge = [_offline_overlap_judge(item["answer"], item["context"]) for item in items]
    kappa = cohens_kappa(human, judge)
    raw_agreement = sum(1 for h, j in zip(human, judge) if h == j) / max(1, len(human))
    return {
        "prompt_version": "judge_v1_offline",
        "sample_size": len(human),
        "raw_agreement": round(raw_agreement, 4),
        "cohens_kappa": kappa,
        "live_llm": False,
    }


async def run_live_judge_calibration(max_items: int | None = None) -> Dict[str, Any]:
    """Run the real LLM claim-level judge on the 40-item calibration dataset."""
    if not llm_client.is_configured():
        return run_judge_calibration()

    data = json.loads(CALIBRATION_PATH.read_text())
    items = data["items"][:max_items] if max_items else data["items"]
    human_labels: List[int] = []
    judge_labels: List[int] = []

    for item in items:
        human_labels.append(int(item["human_faithful"]))
        score = await rag_service.verify_claims_groundedness(item["answer"], [item["context"]])
        judge_labels.append(1 if score >= 0.5 else 0)
        await asyncio.sleep(0.15)

    kappa = cohens_kappa(human_labels, judge_labels)
    raw_agreement = sum(1 for h, j in zip(human_labels, judge_labels) if h == j) / max(1, len(human_labels))
    return {
        "prompt_version": "judge_v1",
        "sample_size": len(human_labels),
        "raw_agreement": round(raw_agreement, 4),
        "cohens_kappa": kappa,
        "live_llm": True,
    }
