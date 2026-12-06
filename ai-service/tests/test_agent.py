import pytest

from app.models.agent import AgentChatRequest
from app.services.agent import agent_orchestrator
from app.services.agent_sessions import agent_session_service
from app.services.agent_tools import TOOL_SCHEMAS, ValidatedToolExecutor
from app.services.job_ingestion import job_ingestion_service
from app.services.llm_client import LLMProviderError, LLMResponse, LLMStreamEvent, LLMToolCall, llm_client


def test_agent_has_all_12_phase3_tools():
    expected = {
        "search_jobs",
        "get_job",
        "rank_jobs_for_candidate",
        "explain_match",
        "skill_gap",
        "compare_jobs",
        "query_resume",
        "save_job",
        "update_application_status",
        "draft_cover_note",
        "set_preference",
        "recall_memory",
    }
    assert set(TOOL_SCHEMAS.keys()) == expected


@pytest.mark.asyncio
async def test_agent_reports_unconfigured_when_no_api_key(monkeypatch):
    monkeypatch.setattr(llm_client, "is_configured", lambda: False)
    req = AgentChatRequest(message="Find Python backend jobs")
    resp = await agent_orchestrator.run_agent_turn(req)
    assert resp.tokens_used == 0
    assert resp.iteration_count == 0
    assert "API key" in resp.response


@pytest.mark.asyncio
async def test_agent_multi_step_tool_loop_and_cycle_detection(monkeypatch):
    await job_ingestion_service.seed_initial_jobs()
    monkeypatch.setattr(llm_client, "is_configured", lambda: True)

    turn = 0

    async def fake_complete(messages, **kwargs):
        nonlocal turn
        turn += 1
        if turn == 1:
            return LLMResponse(
                content="",
                tool_calls=[LLMToolCall(id="c1", name="search_jobs", arguments={"query": "Python backend", "limit": 2})],
                token_in=100,
                token_out=30,
            )
        if turn == 2:
            # Duplicate identical call should be blocked by cycle detector
            return LLMResponse(
                content="",
                tool_calls=[LLMToolCall(id="c2", name="search_jobs", arguments={"query": "Python backend", "limit": 2})],
                token_in=120,
                token_out=30,
            )
        return LLMResponse(
            content="Here are the matching Python backend roles retrieved from the index.",
            tool_calls=[],
            token_in=150,
            token_out=40,
        )

    monkeypatch.setattr(llm_client, "complete", fake_complete)
    req = AgentChatRequest(message="Find Python backend jobs", candidate_id="cand_test_1")
    resp = await agent_orchestrator.run_agent_turn(req)

    # Second identical call was blocked, so only 1 tool execution occurred
    assert len(resp.tools_executed) == 1
    assert resp.tools_executed[0].tool_name == "search_jobs"
    assert resp.tokens_used == 470
    assert len(resp.references) >= 1


@pytest.mark.asyncio
async def test_mutating_tool_requires_confirmation_and_delimiters():
    await job_ingestion_service.seed_initial_jobs()
    executor = ValidatedToolExecutor(candidate_id="cand_1")
    search_res = await executor.execute("search_jobs", {"query": "Stripe", "limit": 1})
    job_id = search_res["jobs"][0]["job_id"]

    # Untrusted delimiter check on get_job
    job_res = await executor.execute("get_job", {"job_id": job_id})
    assert "<untrusted_job_data>" in job_res["description"]

    # Mutating tool without confirmed=true returns confirm_required
    save_res = await executor.execute("save_job", {"job_id": job_id})
    assert save_res["confirm_required"] is True


@pytest.mark.asyncio
async def test_agent_sse_stream_emits_events(monkeypatch):
    await job_ingestion_service.seed_initial_jobs()
    monkeypatch.setattr(llm_client, "is_configured", lambda: True)

    async def fake_stream(messages, **kwargs):
        yield LLMStreamEvent(kind="text_delta", text="Found ")
        yield LLMStreamEvent(kind="text_delta", text="jobs.")
        yield LLMStreamEvent(kind="done", token_in=50, token_out=10)

    monkeypatch.setattr(llm_client, "stream", fake_stream)
    events = []
    async for chunk in agent_orchestrator.run_agent_stream(AgentChatRequest(message="Hi")):
        events.append(chunk)

    joined = "".join(events)
    assert "event: token" in joined
    assert "event: done" in joined


@pytest.mark.asyncio
async def test_agent_persists_session_turn_and_handles_provider_error(monkeypatch):
    monkeypatch.setattr(llm_client, "is_configured", lambda: True)

    saved_turns = []

    async def fake_append(**kwargs):
        saved_turns.append(kwargs)
        return "sess-12345"

    async def fake_complete(messages, **kwargs):
        return LLMResponse(content="Here is a structured technical answer.", tool_calls=[], token_in=25, token_out=15)

    monkeypatch.setattr(agent_session_service, "ensure_and_append_turn", fake_append)
    monkeypatch.setattr(llm_client, "complete", fake_complete)

    resp = await agent_orchestrator.run_agent_turn(
        AgentChatRequest(message="Explain consistent hashing", candidate_id="cand_sess_1")
    )
    assert resp.session_id == "sess-12345"
    assert len(saved_turns) == 1
    assert saved_turns[0]["assistant_message"] == "Here is a structured technical answer."

    async def failing_stream(messages, **kwargs):
        raise LLMProviderError("Provider returned HTTP 503")
        yield  # pragma: no cover

    monkeypatch.setattr(llm_client, "stream", failing_stream)
    events = [chunk async for chunk in agent_orchestrator.run_agent_stream(AgentChatRequest(message="Hi"))]
    joined = "".join(events)
    assert "LLM_PROVIDER_ERROR" in joined

