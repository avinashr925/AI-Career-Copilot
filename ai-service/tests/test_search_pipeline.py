import pytest

from app.models.job import JobModel
from app.models.rag import RagQueryRequest
from app.services.job_ingestion import job_ingestion_service
from app.services.llm_client import LLMResponse, llm_client
from app.services.query_understanding import extract_query_filters_rules
from app.services.rag import ClaimCheckItem, ClaimVerificationResult, rag_service
from app.services.reranker import (
    apply_company_personalisation,
    mmr_diversify,
    normalize_rrf_scores,
)
from app.services.search_pipeline import RANKING_VERSION, search_pipeline
import app.services.vector_store as vs_mod


def test_query_understanding_rules():
    parsed = extract_query_filters_rules("Senior remote Python FastAPI backend engineer in Bengaluru $150k")
    assert parsed.seniority == "senior"
    assert parsed.workplace_type == "remote"
    assert parsed.location == "Bengaluru"
    assert parsed.salary_min == 150000
    assert "Python" in parsed.skills
    assert parsed.method == "rules"


def test_mmr_diversify_caps_company_count():
    j1 = JobModel(job_id="1", company="Acme", title="SWE 1", description="Python", required_skills=[], preferred_skills=[])
    j2 = JobModel(job_id="2", company="Acme", title="SWE 2", description="Python", required_skills=[], preferred_skills=[])
    j3 = JobModel(job_id="3", company="Acme", title="SWE 3", description="Python", required_skills=[], preferred_skills=[])
    j4 = JobModel(job_id="4", company="Beta", title="SWE 4", description="Python", required_skills=[], preferred_skills=[])

    items = [
        (j1, 0.95, [1.0, 0.0]),
        (j2, 0.94, [0.99, 0.01]),
        (j3, 0.93, [0.98, 0.02]),
        (j4, 0.85, [0.0, 1.0]),
    ]
    res = mmr_diversify(items, max_per_company=2, limit=4)
    companies = [j.company for j, _ in res]
    assert companies.count("Acme") <= 2
    assert "Beta" in companies


def test_mmr_diversify_handles_pipeline_tuples_across_multiple_companies():
    jobs = [
        JobModel(job_id=f"id_{i}", company=comp, title=f"Role {i}", description="Python", required_skills=[], preferred_skills=[])
        for i, comp in enumerate(["Stripe", "Stripe", "Stripe", "OpenAI", "Datadog", "Google"])
    ]
    tuple_items = [
        ((j, None, 0.9 - i * 0.05, 0.8, 0.0), 0.9 - i * 0.05, [float(i == k) for k in range(6)])
        for i, j in enumerate(jobs)
    ]
    res = mmr_diversify(tuple_items, max_per_company=2, limit=6)
    # Must NOT get stuck at 2 jobs when obj is a tuple!
    assert len(res) == 5
    companies = [t[0].company for t, _ in res]
    assert companies.count("Stripe") == 2
    assert {"OpenAI", "Datadog", "Google"}.issubset(set(companies))


@pytest.mark.asyncio
async def test_search_pipeline_end_to_end_with_personalisation():
    await job_ingestion_service.seed_initial_jobs()
    res = await search_pipeline.search(
        "Python backend distributed systems",
        candidate_id="cand_p4",
        limit=5,
        use_reranker=False,
    )
    assert res["ranking_version"] == RANKING_VERSION
    assert res["total_matches"] >= 3
    assert len(res["jobs"]) >= 3
    first_job_id = res["jobs"][0]["job"]["job_id"]

    # Record dismiss feedback and verify job is filtered out on next search
    await vs_mod.vector_store.record_match_feedback("cand_p4", first_job_id, "dismiss")
    res2 = await search_pipeline.search(
        "Python backend distributed systems",
        candidate_id="cand_p4",
        limit=5,
        use_reranker=False,
    )
    returned_ids = {item["job"]["job_id"] for item in res2["jobs"]}
    assert first_job_id not in returned_ids


@pytest.mark.asyncio
async def test_rag_llm_generation_and_claim_judge(monkeypatch):
    await rag_service.index_candidate_document(
        candidate_id="cand_rag_p4",
        document_id="doc_p4",
        text="Technical Skills\nPython, FastAPI, PostgreSQL, Docker.\n\nExperience\nBuilt low-latency APIs at TechCorp.",
        source_name="Resume.pdf",
    )

    monkeypatch.setattr(llm_client, "is_configured", lambda: True)

    async def fake_complete(*args, **kwargs):
        return LLMResponse(content="You have experience with Python and FastAPI [1], and built APIs at TechCorp [2].")

    async def fake_structured(*args, **kwargs):
        return ClaimVerificationResult(
            claims=[
                ClaimCheckItem(claim="Experience with Python and FastAPI", supported=True, citation_index=1),
                ClaimCheckItem(claim="Built APIs at TechCorp", supported=True, citation_index=2),
            ]
        )

    monkeypatch.setattr(llm_client, "complete", fake_complete)
    monkeypatch.setattr(llm_client, "complete_structured", fake_structured)

    res = await rag_service.query_rag(RagQueryRequest(question="What is my backend experience?", candidate_id="cand_rag_p4"))
    assert "[1]" in res.answer
    assert res.groundedness_score == 1.0


@pytest.mark.asyncio
async def test_rag_filter_section_restricts_citations(monkeypatch):
    monkeypatch.setattr(llm_client, "is_configured", lambda: False)
    await rag_service.index_candidate_document(
        candidate_id="cand_sec_p4",
        document_id="doc_sec_p4",
        text=(
            "Technical Skills\nKubernetes, Terraform, Go.\n\n"
            "Work Experience\nSenior SRE at CloudScale building Kubernetes clusters."
        ),
        source_name="SecResume.pdf",
    )
    res = await rag_service.query_rag(
        RagQueryRequest(
            question="Kubernetes",
            candidate_id="cand_sec_p4",
            filter_section="experience",
        )
    )
    assert res.citations
    assert all("experience" in (c.section or "").lower() for c in res.citations)


def test_normalize_rrf_scores_preserves_spread_and_handles_edge_cases():
    assert normalize_rrf_scores([]) == []
    assert normalize_rrf_scores([0.032]) == [1.0]
    assert normalize_rrf_scores([0.03, 0.03]) == [1.0, 1.0]

    normed = normalize_rrf_scores([0.0328, 0.0310, 0.0294])
    assert normed[0] == pytest.approx(1.0)
    assert normed[-1] == pytest.approx(0.0)
    assert 0.4 < normed[1] < 0.6


def test_apply_company_personalisation_is_gated_by_query_relevance():
    # Off-topic job from a liked company receives no boost
    assert apply_company_personalisation(0.25, 0.0, True) == pytest.approx(0.25)
    # Relevant job from a liked company receives the proportional boost
    assert apply_company_personalisation(0.85, 1.0, True) == pytest.approx(0.93)
    # Non-liked company receives no boost regardless of relevance
    assert apply_company_personalisation(0.85, 1.0, False) == pytest.approx(0.85)
