import pytest
import app.services.vector_store as vs_module
from app.models.rag import RagQueryRequest
from app.services.llm_client import LLMResponse, llm_client
from app.services.rag import rag_service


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
    Built high-throughput pipelines.
    """

    candidate_id = "test_cand_rag_1"
    chunks = rag_service.chunk_document(
        text=resume_text,
        document_id="doc_1",
        source_name="Avinash_Resume.pdf",
        candidate_id=candidate_id,
    )
    assert len(chunks) >= 3
    # Ensure short bullet ("Built high-throughput pipelines.") stays in Work Experience, not misclassified as header
    sections = [c.metadata.section_title for c in chunks]
    assert "Technical Skills" in sections
    assert "Work Experience" in sections
    assert all(c.metadata.candidate_id == candidate_id for c in chunks)
    assert all(c.metadata.document_id == "doc_1" for c in chunks)
    assert all(c.metadata.end_char > c.metadata.start_char for c in chunks)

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
    assert res.index_status == "not_indexed"


@pytest.mark.asyncio
async def test_rag_citation_validation_excludes_uncited_and_out_of_range(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "LLM_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test_key")

    await rag_service.index_candidate_document(
        candidate_id="cand_cite_check",
        document_id="doc_cite",
        text=(
            "Technical Skills\nPython, Rust, Kafka, PostgreSQL\n\n"
            "Education\nB.Tech Computer Science at NIT Warangal (2020)"
        ),
        source_name="CiteCheck.pdf",
    )

    async def fake_complete(messages, system_prompt=None, **kwargs):
        if kwargs.get("response_schema"):
            from app.services.rag import ClaimCheckItem, ClaimVerificationResult

            return ClaimVerificationResult(
                claims=[ClaimCheckItem(claim="Uses Rust and Kafka", supported=True, citation_index=1)]
            )
        # Cite [1] and invalid [99], leaving chunk [2] uncited
        return LLMResponse(content="The candidate uses Rust and Kafka [1]. Also noted [99].", model="fake", provider="fake")

    monkeypatch.setattr(llm_client, "complete", fake_complete)

    res = await rag_service.query_rag(
        RagQueryRequest(question="What skills does the candidate use?", candidate_id="cand_cite_check", top_k=2)
    )
    assert len(res.retrieved_evidence) >= 1
    # Validated citations contain only cited index 1 (never uncited chunks or invalid [99])
    assert len(res.citations) == 1
    assert res.citations[0].chunk_id == res.retrieved_evidence[0].chunk_id


@pytest.mark.asyncio
async def test_rag_abstains_on_unanswerable_question(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "LLM_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test_key")
    await rag_service.index_candidate_document(
        candidate_id="cand_abstain",
        document_id="doc_abstain",
        text="Technical Skills\nPython, Django, SQL",
        source_name="Abstain.pdf",
    )

    async def fake_abstain(messages, system_prompt=None, **kwargs):
        return LLMResponse(
            content="Not found in your resume. Your resume does not mention a driver's license number.",
            model="fake",
            provider="fake",
        )

    monkeypatch.setattr(llm_client, "complete", fake_abstain)
    res = await rag_service.query_rag(
        RagQueryRequest(question="What is my driver's license number?", candidate_id="cand_abstain", top_k=2)
    )
    assert res.answer.lower().startswith("not found")
    assert res.citations == []
    assert res.groundedness_score == 1.0


@pytest.mark.asyncio
async def test_rag_user_and_document_version_isolation_and_deletion(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", None)
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", None)

    await rag_service.index_candidate_document(
        candidate_id="user_alpha",
        document_id="alpha_v1",
        text="Projects\nBuilt QuantumCompiler in C++ and LLVM.",
        source_name="Alpha_v1.pdf",
    )
    await rag_service.index_candidate_document(
        candidate_id="user_alpha",
        document_id="alpha_v2",
        text="Projects\nBuilt NebulaDB distributed storage engine in Rust.",
        source_name="Alpha_v2.pdf",
    )
    await rag_service.index_candidate_document(
        candidate_id="user_beta",
        document_id="beta_v1",
        text="Projects\nBuilt SecretBetaPlatform in Elixir.",
        source_name="Beta_v1.pdf",
    )

    # Querying user_alpha for document alpha_v2 only must NOT leak alpha_v1 or user_beta
    res_v2 = await rag_service.query_rag(
        RagQueryRequest(question="What project did I build?", candidate_id="user_alpha", document_id="alpha_v2", top_k=3)
    )
    assert all(c.source_name == "Alpha_v2.pdf" for c in res_v2.citations)
    assert "SecretBetaPlatform" not in res_v2.answer
    assert "QuantumCompiler" not in res_v2.answer

    # Cross-user isolation check
    res_beta = await rag_service.query_rag(
        RagQueryRequest(question="SecretBetaPlatform Elixir", candidate_id="user_alpha", top_k=3)
    )
    assert "SecretBetaPlatform" not in res_beta.answer

    # Delete alpha_v1 only, verify alpha_v2 stays intact
    deleted = await vs_module.vector_store.delete_document_chunks("user_alpha", "alpha_v1")
    assert deleted > 0
    assert await vs_module.vector_store.count_chunks_for_candidate("user_alpha", document_id="alpha_v1") == 0
    assert await vs_module.vector_store.count_chunks_for_candidate("user_alpha", document_id="alpha_v2") > 0


@pytest.mark.asyncio
async def test_rag_eval_metrics_computed(monkeypatch):
    from app.config import settings
    from evals.rag_eval import run_rag_eval

    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", None)
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", None)

    report = await run_rag_eval(max_cases=10)
    assert report["num_cases"] == 10
    assert "recall_at_k" in report
    assert "mrr" in report
    assert "ndcg" in report
    assert report["recall_at_k"] >= 0.7

