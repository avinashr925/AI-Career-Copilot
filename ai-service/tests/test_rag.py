import pytest
from app.services.rag import rag_service
from app.models.rag import RagQueryRequest


@pytest.mark.asyncio
async def test_rag_chunking_and_retrieval(monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", None)
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", None)
    resume_text = """
    Avinash - Senior AI & Systems Engineer

    Professional Summary
    Experienced engineer building large language model pipelines, vector retrieval engines, and distributed microservices with FastAPI and Go.

    Technical Skills
    Python, FastAPI, PyTorch, LangChain, PostgreSQL, Docker, Kubernetes.

    Work Experience
    Lead AI Engineer at Tech Labs (2022 - Present)
    Architected an enterprise RAG copilot processing 5M queries daily with sub-50ms latency.
    """

    candidate_id = "test_cand_rag_1"
    chunks_count = await rag_service.index_candidate_document(
        candidate_id=candidate_id,
        document_id="doc_1",
        text=resume_text,
        source_name="Avinash_Resume.pdf",
    )
    assert chunks_count > 0

    req = RagQueryRequest(
        question="What are my core technical skills?",
        candidate_id=candidate_id,
        top_k=2,
    )
    res = await rag_service.query_rag(req)
    assert len(res.citations) > 0
    assert res.citations[0].source_name == "Avinash_Resume.pdf"
    assert res.retrieval_confidence > 0.5
    assert res.groundedness_score == 0.0
    assert "FastAPI" in res.answer or "Python" in res.answer


@pytest.mark.asyncio
async def test_rag_no_evidence_returns_zero_groundedness():
    req = RagQueryRequest(
        question="What is my favorite color?",
        candidate_id="nonexistent_candidate_xyz",
        top_k=2,
    )
    res = await rag_service.query_rag(req)
    assert res.citations == []
    assert res.groundedness_score == 0.0
    assert res.retrieval_confidence == 0.0
