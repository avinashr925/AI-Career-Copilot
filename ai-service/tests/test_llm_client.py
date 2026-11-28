import pytest
from pydantic import BaseModel

from app.services.llm_client import (
    LLMClient,
    LLMNotConfiguredError,
    LLMResponse,
    estimate_cost_usd,
    redact_pii,
)


class SampleOutput(BaseModel):
    seniority: str
    skills: list[str]


def test_redact_pii_strips_email_and_phone():
    raw = "Contact john.doe@example.com or +1 (555) 123-4567 for details."
    clean = redact_pii(raw)
    assert "john.doe@example.com" not in clean
    assert "123-4567" not in clean
    assert "[REDACTED_EMAIL]" in clean
    assert "[REDACTED_PHONE]" in clean


def test_estimate_cost_usd():
    cost = estimate_cost_usd("gpt-4o-mini", 1_000_000, 1_000_000)
    assert cost == pytest.approx(0.75, rel=1e-4)


def test_resolve_provider_raises_when_unconfigured(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "OPENAI_API_KEY", None)
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", None)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    client = LLMClient()
    with pytest.raises(LLMNotConfiguredError):
        client.resolve_provider()


@pytest.mark.asyncio
async def test_complete_structured_auto_repairs_invalid_json(monkeypatch):
    client = LLMClient()
    calls = 0

    async def fake_complete(*args, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 1:
            return LLMResponse(content="{not valid json", provider="openai", model="gpt-4o-mini")
        return LLMResponse(content='{"seniority": "senior", "skills": ["Python", "SQL"]}', provider="openai", model="gpt-4o-mini")

    monkeypatch.setattr(client, "complete", fake_complete)
    result = await client.complete_structured([{"role": "user", "content": "Extract"}], SampleOutput)
    assert calls == 2
    assert result.seniority == "senior"
    assert result.skills == ["Python", "SQL"]
