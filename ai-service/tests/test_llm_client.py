import httpx
import pytest
from pydantic import BaseModel

from app.services.llm_client import (
    LLMClient,
    LLMNotConfiguredError,
    LLMProviderError,
    LLMResponse,
    estimate_cost_usd,
    redact_pii,
)


class SampleOutput(BaseModel):
    seniority: str
    skills: list[str]


def test_redact_pii_strips_email_phone_and_api_key():
    raw = "Contact john.doe@example.com or +1 (555) 123-4567 for details. URL: https://api.example.com?key=AIzaSySecretKeyValue"
    clean = redact_pii(raw)
    assert "john.doe@example.com" not in clean
    assert "123-4567" not in clean
    assert "AIzaSySecretKeyValue" not in clean
    assert "[REDACTED_EMAIL]" in clean
    assert "[REDACTED_PHONE]" in clean
    assert "[REDACTED_KEY]" in clean


def test_estimate_cost_usd():
    cost = estimate_cost_usd("gpt-4o-mini", 1_000_000, 1_000_000)
    assert cost == pytest.approx(0.75, rel=1e-4)
    gemini_cost = estimate_cost_usd("gemini-3.5-flash-lite", 1_000_000, 1_000_000)
    assert gemini_cost == pytest.approx(2.80, rel=1e-4)


def test_resolve_provider_raises_when_unconfigured(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "LLM_PROVIDER", "auto")
    monkeypatch.setattr(settings, "OPENAI_API_KEY", None)
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", None)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    client = LLMClient()
    with pytest.raises(LLMNotConfiguredError):
        client.resolve_provider()
    assert client.get_status()["operating_mode"] == "deterministic_fallback"


def test_resolve_provider_never_silently_switches_explicit_provider(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "LLM_PROVIDER", "openai")
    monkeypatch.setattr(settings, "OPENAI_API_KEY", None)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "AIzaFakeKey123456")
    client = LLMClient()
    with pytest.raises(LLMNotConfiguredError, match="openai"):
        client.resolve_provider()


def test_resolve_provider_uses_verified_stable_models(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "LLM_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "AIzaFakeKey")
    monkeypatch.setattr(settings, "LLM_MODEL", None)
    client = LLMClient()
    provider, _key, model = client.resolve_provider()
    assert provider == "gemini"
    assert model == "gemini-3.5-flash-lite"
    status = client.get_status()
    assert status["operating_mode"] == "full_ai"
    assert status["model"] == "gemini-3.5-flash-lite"


@pytest.mark.asyncio
async def test_circuit_breaker_opens_after_repeated_failures(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "LLM_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "AIzaSecret123456")
    client = LLMClient()

    async def fail_gemini(*args, **kwargs):
        raise LLMProviderError("HTTP 503 upstream failure https://generativelanguage.googleapis.com?key=AIzaSecret123456")

    monkeypatch.setattr(client, "_gemini_complete", fail_gemini)
    for _ in range(3):
        with pytest.raises(LLMProviderError):
            await client.complete([{"role": "user", "content": "Hi"}])

    status = client.get_status()
    assert status["circuit_open"] is True
    assert status["operating_mode"] == "partial"
    assert "AIzaSecret123456" not in (status["last_error"] or "")
    # Subsequent call fails fast with circuit breaker open error
    with pytest.raises(LLMProviderError, match="Circuit breaker open"):
        await client.complete([{"role": "user", "content": "Hi again"}])


@pytest.mark.asyncio
async def test_post_with_retry_does_not_retry_404():
    calls = 0

    class MockResp:
        status_code = 404
        headers = {}
        text = '{"error":{"message":"Model not found"}}'

        def json(self):
            return {"error": {"message": "Model not found"}}

    class MockHTTPClient:
        async def post(self, *args, **kwargs):
            nonlocal calls
            calls += 1
            return MockResp()

    client = LLMClient()
    with pytest.raises(LLMProviderError, match="HTTP 404"):
        await client._post_with_retry(MockHTTPClient(), "https://api.example.com?key=secret123", {}, {})
    assert calls == 1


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
