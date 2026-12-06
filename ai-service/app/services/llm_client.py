"""
Provider-agnostic async LLMClient supporting OpenAI, Anthropic, and Gemini
behind one unified interface:
- Native tool calling
- Streaming (SSE)
- Pydantic structured outputs with automatic repair-retry (max 2)
- Timeouts, retries with exponential backoff
- Per-call token / cost / latency logging into `llm_calls`
"""
import asyncio
import json
import logging
import random
import re
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, AsyncIterator, Dict, List, Optional, Type, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.config import settings
from app.db.models import LLMCall
from app.db.session import AsyncSessionLocal

logger = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)

# Verified per-1M token pricing (USD) for telemetry
PRICING_PER_1M: Dict[str, tuple[float, float]] = {
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4o": (2.50, 10.00),
    "gpt-4.1-mini": (0.40, 1.60),
    "claude-3-5-sonnet-20241022": (3.00, 15.00),
    "claude-3-5-haiku-20241022": (0.80, 4.00),
    "gemini-3.5-flash-lite": (0.30, 2.50),
    "gemini-2.5-flash": (0.30, 2.50),
    "gemini-2.0-flash": (0.10, 0.40),
    "gemini-1.5-flash": (0.075, 0.30),
}


def redact_pii(text: str) -> str:
    """Redact emails, phone numbers, and URL query keys before logging."""
    text = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", "[REDACTED_EMAIL]", text)
    text = re.sub(r"\+?\d[\d\s\-().]{7,}\d", "[REDACTED_PHONE]", text)
    text = re.sub(r"([?&]key=)[^&\s\"']+", r"\1[REDACTED_KEY]", text)
    return text


def estimate_cost_usd(model: str, token_in: int, token_out: int) -> float:
    in_price, out_price = PRICING_PER_1M.get(model, (1.0, 3.0))
    return round((token_in * in_price + token_out * out_price) / 1_000_000.0, 6)


@dataclass
class LLMToolCall:
    id: str
    name: str
    arguments: Dict[str, Any]


@dataclass
class LLMResponse:
    content: str
    tool_calls: List[LLMToolCall] = field(default_factory=list)
    provider: str = ""
    model: str = ""
    token_in: int = 0
    token_out: int = 0
    cost_usd: float = 0.0
    latency_ms: int = 0


@dataclass
class LLMStreamEvent:
    kind: str  # "text_delta" | "tool_call" | "done"
    text: str = ""
    tool_call: Optional[LLMToolCall] = None
    token_in: int = 0
    token_out: int = 0


class LLMNotConfiguredError(RuntimeError):
    """Raised when no valid LLM provider API key is configured for the selected mode."""


class LLMProviderError(RuntimeError):
    """Raised when the configured LLM provider fails or is circuit-broken."""


class LLMClient:
    CIRCUIT_FAILURE_THRESHOLD = 3
    CIRCUIT_COOLDOWN_SEC = 30.0

    def __init__(self, timeout_sec: float = 25.0) -> None:
        self.timeout_sec = timeout_sec
        self._client: Optional[httpx.AsyncClient] = None
        self._cb_state: Dict[str, Dict[str, Any]] = {}

    def _default_model_for(self, provider: str) -> str:
        override = (getattr(settings, "LLM_MODEL", None) or "").strip()
        if override:
            return override
        if provider == "openai":
            return getattr(settings, "OPENAI_MODEL", "gpt-4o-mini") or "gpt-4o-mini"
        if provider == "anthropic":
            return getattr(settings, "ANTHROPIC_MODEL", "claude-3-5-haiku-20241022") or "claude-3-5-haiku-20241022"
        return getattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite") or "gemini-3.5-flash-lite"

    def _is_circuit_open(self, provider: str) -> bool:
        st = self._cb_state.get(provider)
        if not st:
            return False
        opened_until = st.get("opened_until", 0.0)
        if opened_until and time.monotonic() < opened_until:
            return True
        if opened_until and time.monotonic() >= opened_until:
            # Cooldown expired: allow half-open trial
            st["opened_until"] = 0.0
            st["failures"] = max(0, self.CIRCUIT_FAILURE_THRESHOLD - 1)
        return False

    def _record_success(self, provider: str) -> None:
        self._cb_state[provider] = {"failures": 0, "opened_until": 0.0, "last_error": None}

    def _record_failure(self, provider: str, error: str) -> None:
        st = self._cb_state.setdefault(provider, {"failures": 0, "opened_until": 0.0, "last_error": None})
        st["failures"] = int(st.get("failures", 0)) + 1
        st["last_error"] = redact_pii(error)[:240]
        if st["failures"] >= self.CIRCUIT_FAILURE_THRESHOLD:
            st["opened_until"] = time.monotonic() + self.CIRCUIT_COOLDOWN_SEC
            logger.warning(
                json.dumps({
                    "event": "llm_circuit_opened",
                    "provider": provider,
                    "failures": st["failures"],
                    "cooldown_sec": self.CIRCUIT_COOLDOWN_SEC,
                })
            )

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                timeout=self.timeout_sec,
                limits=httpx.Limits(max_connections=50, max_keepalive_connections=20),
            )
        return self._client

    async def close(self) -> None:
        if self._client is not None and not self._client.is_closed:
            await self._client.aclose()
            self._client = None

    def resolve_provider(self) -> tuple[str, str, str]:
        """
        Return (provider, api_key, default_model) from settings.
        If an explicit LLM_PROVIDER is set (not 'auto'), never silently switch to another provider.
        """
        pref = (settings.LLM_PROVIDER or "auto").strip().lower()
        explicit_keys = {
            "openai": (settings.OPENAI_API_KEY or "").strip(),
            "anthropic": (settings.ANTHROPIC_API_KEY or "").strip(),
            "gemini": (settings.GEMINI_API_KEY or "").strip(),
        }

        if pref in explicit_keys:
            key = explicit_keys[pref]
            if not key:
                raise LLMNotConfiguredError(
                    f"LLM_PROVIDER is set to '{pref}', but its API key is not configured."
                )
            return pref, key, self._default_model_for(pref)

        if pref not in ("auto", ""):
            raise LLMNotConfiguredError(
                f"Unsupported LLM_PROVIDER '{pref}'. Expected one of: auto, openai, anthropic, gemini."
            )

        for cand in ("gemini", "openai", "anthropic"):
            if explicit_keys[cand]:
                return cand, explicit_keys[cand], self._default_model_for(cand)

        raise LLMNotConfiguredError(
            "No LLM API key configured. Set OPENAI_API_KEY, ANTHROPIC_API_KEY, or GEMINI_API_KEY."
        )

    def is_configured(self) -> bool:
        try:
            self.resolve_provider()
            return True
        except LLMNotConfiguredError:
            return False

    def get_status(self) -> Dict[str, Any]:
        """Return non-secret LLM provider & circuit-breaker diagnostics and operating mode."""
        try:
            provider, _key, model = self.resolve_provider()
            st = self._cb_state.get(provider, {})
            circuit_open = self._is_circuit_open(provider)
            return {
                "configured": True,
                "operating_mode": "partial" if circuit_open else "full_ai",
                "provider": provider,
                "model": model,
                "circuit_open": circuit_open,
                "consecutive_failures": int(st.get("failures", 0)),
                "last_error": st.get("last_error"),
                "error": "Circuit breaker open due to recent provider errors." if circuit_open else None,
            }
        except LLMNotConfiguredError as exc:
            return {
                "configured": False,
                "operating_mode": "deterministic_fallback",
                "provider": None,
                "model": None,
                "circuit_open": False,
                "consecutive_failures": 0,
                "last_error": None,
                "error": str(exc),
            }

    async def _log_llm_call(
        self,
        *,
        provider: str,
        model: str,
        prompt_version: Optional[str],
        token_in: int,
        token_out: int,
        latency_ms: int,
        session_id: Optional[uuid.UUID] = None,
        error: Optional[str] = None,
    ) -> None:
        cost = estimate_cost_usd(model, token_in, token_out)
        try:
            async with AsyncSessionLocal() as db:
                db.add(
                    LLMCall(
                        id=uuid.uuid4(),
                        session_id=session_id,
                        provider=provider,
                        model=model,
                        prompt_version=prompt_version,
                        token_in=token_in,
                        token_out=token_out,
                        cost_usd=cost,
                        latency_ms=latency_ms,
                        error=redact_pii(error) if error else None,
                    )
                )
                await db.commit()
        except Exception as exc:
            logger.debug("Skipping llm_calls DB log (DB may be offline in unit tests): %s", exc)

    async def _post_with_retry(
        self, client: httpx.AsyncClient, url: str, headers: Dict[str, str], payload: Dict[str, Any], max_retries: int = 2
    ) -> Dict[str, Any]:
        last_exc: Optional[Exception] = None
        for attempt in range(max_retries + 1):
            try:
                resp = await client.post(url, headers=headers, json=payload, timeout=self.timeout_sec)
                if resp.status_code in (400, 401, 403, 404):
                    detail = ""
                    try:
                        body = resp.json()
                        detail = str((body.get("error") or {}).get("message") or body)[:200]
                    except Exception:
                        detail = resp.text[:200]
                    raise LLMProviderError(f"LLM API returned HTTP {resp.status_code}: {redact_pii(detail)}")
                if resp.status_code in (429, 500, 502, 503, 504) and attempt < max_retries:
                    if resp.status_code == 429:
                        ra = resp.headers.get("Retry-After")
                        delay = min(5.0, float(ra)) if ra and ra.isdigit() else min(4.0, (1.5 * (attempt + 1)) + random.uniform(0.1, 0.5))
                    else:
                        delay = min(4.0, (1.0 * (attempt + 1)) + random.uniform(0.1, 0.4))
                    await asyncio.sleep(delay)
                    continue
                resp.raise_for_status()
                return resp.json()
            except LLMProviderError:
                raise
            except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError) as exc:
                last_exc = LLMProviderError(redact_pii(str(exc)))
                if isinstance(exc, httpx.HTTPStatusError) and exc.response is not None and exc.response.status_code not in (429, 500, 502, 503, 504):
                    raise last_exc from exc
                if attempt < max_retries:
                    await asyncio.sleep(min(3.0, (1.0 * (attempt + 1)) + random.uniform(0.1, 0.3)))
                    continue
                raise last_exc from exc
        assert last_exc is not None
        raise last_exc

    async def complete(
        self,
        messages: List[Dict[str, Any]],
        *,
        system_prompt: str = "",
        tools: Optional[List[Dict[str, Any]]] = None,
        temperature: float = 0.2,
        max_tokens: int = 1200,
        prompt_version: Optional[str] = None,
        session_id: Optional[uuid.UUID] = None,
    ) -> LLMResponse:
        provider, api_key, model = self.resolve_provider()
        if self._is_circuit_open(provider):
            raise LLMProviderError(f"Circuit breaker open for provider '{provider}'. Please retry shortly.")
        t0 = time.monotonic()
        try:
            client = self._get_client()
            if provider == "openai":
                res = await self._openai_complete(client, api_key, model, system_prompt, messages, tools, temperature, max_tokens)
            elif provider == "anthropic":
                res = await self._anthropic_complete(client, api_key, model, system_prompt, messages, tools, temperature, max_tokens)
            else:
                res = await self._gemini_complete(client, api_key, model, system_prompt, messages, tools, temperature, max_tokens)
            self._record_success(provider)
        except Exception as exc:
            latency_ms = int((time.monotonic() - t0) * 1000)
            sanitized_err = redact_pii(str(exc))
            self._record_failure(provider, sanitized_err)
            logger.warning(
                json.dumps({
                    "event": "llm_call_failed",
                    "provider": provider,
                    "model": model,
                    "prompt_version": prompt_version,
                    "latency_ms": latency_ms,
                    "error": sanitized_err[:200],
                })
            )
            await self._log_llm_call(
                provider=provider, model=model, prompt_version=prompt_version,
                token_in=0, token_out=0, latency_ms=latency_ms, session_id=session_id, error=sanitized_err,
            )
            raise

        res.latency_ms = int((time.monotonic() - t0) * 1000)
        res.cost_usd = estimate_cost_usd(model, res.token_in, res.token_out)
        logger.info(
            json.dumps({
                "event": "llm_call_ok",
                "provider": provider,
                "model": model,
                "prompt_version": prompt_version,
                "token_in": res.token_in,
                "token_out": res.token_out,
                "latency_ms": res.latency_ms,
            })
        )
        await self._log_llm_call(
            provider=provider, model=model, prompt_version=prompt_version,
            token_in=res.token_in, token_out=res.token_out, latency_ms=res.latency_ms, session_id=session_id,
        )
        return res

    async def complete_structured(
        self,
        messages: List[Dict[str, Any]],
        response_model: Type[T],
        *,
        system_prompt: str = "",
        prompt_version: Optional[str] = None,
        max_repairs: int = 2,
    ) -> T:
        """
        Invoke LLM for JSON output and validate against a Pydantic model.
        Automatically repairs invalid JSON/schema up to `max_repairs` (2) times.
        """
        schema_json = json.dumps(response_model.model_json_schema(), indent=2)
        augmented_sys = (
            f"{system_prompt}\n\nRespond ONLY with valid JSON matching this schema:\n{schema_json}"
        ).strip()
        conv = list(messages)

        for attempt in range(max_repairs + 1):
            resp = await self.complete(conv, system_prompt=augmented_sys, temperature=0.0, prompt_version=prompt_version)
            raw = resp.content.strip()
            # Strip markdown code fences if present
            if raw.startswith("```"):
                raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.DOTALL).strip()
            try:
                return response_model.model_validate_json(raw)
            except (ValidationError, ValueError) as exc:
                if attempt >= max_repairs:
                    raise
                conv.append({"role": "assistant", "content": resp.content})
                conv.append({
                    "role": "user",
                    "content": f"Your JSON failed validation with error: {exc}. Return ONLY corrected valid JSON.",
                })
        raise RuntimeError("Unreachable")

    async def stream(
        self,
        messages: List[Dict[str, Any]],
        *,
        system_prompt: str = "",
        tools: Optional[List[Dict[str, Any]]] = None,
        temperature: float = 0.2,
        max_tokens: int = 1200,
        prompt_version: Optional[str] = None,
        session_id: Optional[uuid.UUID] = None,
    ) -> AsyncIterator[LLMStreamEvent]:
        """Stream text deltas and tool calls from the configured provider."""
        provider, api_key, model = self.resolve_provider()
        if self._is_circuit_open(provider):
            raise LLMProviderError(f"Circuit breaker open for provider '{provider}'. Please retry shortly.")
        t0 = time.monotonic()
        token_in = 0
        token_out = 0

        try:
            if provider == "openai":
                async for ev in self._openai_stream(api_key, model, system_prompt, messages, tools, temperature, max_tokens):
                    if ev.kind == "done":
                        token_in, token_out = ev.token_in, ev.token_out
                    yield ev
            elif provider == "anthropic":
                async for ev in self._anthropic_stream(api_key, model, system_prompt, messages, tools, temperature, max_tokens):
                    if ev.kind == "done":
                        token_in, token_out = ev.token_in, ev.token_out
                    yield ev
            else:
                # Gemini unary call wrapped as incremental stream events for reliable tool calls
                resp = await self.complete(
                    messages, system_prompt=system_prompt, tools=tools,
                    temperature=temperature, max_tokens=max_tokens, prompt_version=prompt_version, session_id=session_id,
                )
                if resp.content:
                    yield LLMStreamEvent(kind="text_delta", text=resp.content)
                for tc in resp.tool_calls:
                    yield LLMStreamEvent(kind="tool_call", tool_call=tc)
                yield LLMStreamEvent(kind="done", token_in=resp.token_in, token_out=resp.token_out)
                return
            self._record_success(provider)
        except Exception as exc:
            sanitized_err = redact_pii(str(exc))
            self._record_failure(provider, sanitized_err)
            raise LLMProviderError(sanitized_err) from exc

        latency_ms = int((time.monotonic() - t0) * 1000)
        await self._log_llm_call(
            provider=provider, model=model, prompt_version=prompt_version,
            token_in=token_in, token_out=token_out, latency_ms=latency_ms, session_id=session_id,
        )

    # ---- OpenAI Adapter ----
    async def _openai_complete(
        self, client: httpx.AsyncClient, api_key: str, model: str,
        system_prompt: str, messages: List[Dict[str, Any]], tools: Optional[List[Dict[str, Any]]],
        temperature: float, max_tokens: int,
    ) -> LLMResponse:
        oai_msgs = []
        if system_prompt:
            oai_msgs.append({"role": "system", "content": system_prompt})
        oai_msgs.extend(messages)

        payload: Dict[str, Any] = {
            "model": model,
            "messages": oai_msgs,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if tools:
            payload["tools"] = [
                {"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": t["parameters"]}}
                for t in tools
            ]

        data = await self._post_with_retry(
            client,
            "https://api.openai.com/v1/chat/completions",
            {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            payload,
        )
        choice = data["choices"][0]["message"]
        tcs: List[LLMToolCall] = []
        for tc in choice.get("tool_calls") or []:
            args = json.loads(tc["function"]["arguments"] or "{}")
            tcs.append(LLMToolCall(id=tc["id"], name=tc["function"]["name"], arguments=args))
        usage = data.get("usage") or {}
        return LLMResponse(
            content=choice.get("content") or "",
            tool_calls=tcs,
            provider="openai",
            model=model,
            token_in=usage.get("prompt_tokens", 0),
            token_out=usage.get("completion_tokens", 0),
        )

    async def _openai_stream(
        self, api_key: str, model: str, system_prompt: str,
        messages: List[Dict[str, Any]], tools: Optional[List[Dict[str, Any]]],
        temperature: float, max_tokens: int,
    ) -> AsyncIterator[LLMStreamEvent]:
        oai_msgs = ([{"role": "system", "content": system_prompt}] if system_prompt else []) + messages
        payload: Dict[str, Any] = {
            "model": model, "messages": oai_msgs, "temperature": temperature,
            "max_tokens": max_tokens, "stream": True, "stream_options": {"include_usage": True},
        }
        if tools:
            payload["tools"] = [
                {"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": t["parameters"]}}
                for t in tools
            ]

        acc: Dict[int, Dict[str, str]] = {}
        token_in = 0
        token_out = 0
        client = self._get_client()
        async with client.stream(
            "POST", "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=payload,
        ) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line.startswith("data: "):
                    continue
                raw = line[6:].strip()
                if raw == "[DONE]":
                    break
                chunk = json.loads(raw)
                if chunk.get("usage"):
                    token_in = chunk["usage"].get("prompt_tokens", 0)
                    token_out = chunk["usage"].get("completion_tokens", 0)
                choices = chunk.get("choices") or []
                if not choices:
                    continue
                delta = choices[0].get("delta") or {}
                if delta.get("content"):
                    yield LLMStreamEvent(kind="text_delta", text=delta["content"])
                for tc_delta in delta.get("tool_calls") or []:
                    idx = tc_delta["index"]
                    slot = acc.setdefault(idx, {"id": "", "name": "", "arguments": ""})
                    if tc_delta.get("id"):
                        slot["id"] = tc_delta["id"]
                    fn = tc_delta.get("function") or {}
                    if fn.get("name"):
                        slot["name"] = fn["name"]
                    if fn.get("arguments"):
                        slot["arguments"] += fn["arguments"]

        for idx in sorted(acc.keys()):
            slot = acc[idx]
            args = json.loads(slot["arguments"] or "{}")
            yield LLMStreamEvent(kind="tool_call", tool_call=LLMToolCall(id=slot["id"], name=slot["name"], arguments=args))
        yield LLMStreamEvent(kind="done", token_in=token_in, token_out=token_out)

    # ---- Anthropic Adapter ----
    async def _anthropic_complete(
        self, client: httpx.AsyncClient, api_key: str, model: str,
        system_prompt: str, messages: List[Dict[str, Any]], tools: Optional[List[Dict[str, Any]]],
        temperature: float, max_tokens: int,
    ) -> LLMResponse:
        payload: Dict[str, Any] = {
            "model": model,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "messages": [m for m in messages if m.get("role") != "system"],
        }
        if system_prompt:
            payload["system"] = system_prompt
        if tools:
            payload["tools"] = [
                {"name": t["name"], "description": t["description"], "input_schema": t["parameters"]}
                for t in tools
            ]

        data = await self._post_with_retry(
            client,
            "https://api.anthropic.com/v1/messages",
            {"x-api-key": api_key, "anthropic-version": "2023-06-01", "Content-Type": "application/json"},
            payload,
        )
        text_parts: List[str] = []
        tcs: List[LLMToolCall] = []
        for blk in data.get("content") or []:
            if blk.get("type") == "text":
                text_parts.append(blk.get("text", ""))
            elif blk.get("type") == "tool_use":
                tcs.append(LLMToolCall(id=blk["id"], name=blk["name"], arguments=blk.get("input") or {}))
        usage = data.get("usage") or {}
        return LLMResponse(
            content="".join(text_parts),
            tool_calls=tcs,
            provider="anthropic",
            model=model,
            token_in=usage.get("input_tokens", 0),
            token_out=usage.get("output_tokens", 0),
        )

    async def _anthropic_stream(
        self, api_key: str, model: str, system_prompt: str,
        messages: List[Dict[str, Any]], tools: Optional[List[Dict[str, Any]]],
        temperature: float, max_tokens: int,
    ) -> AsyncIterator[LLMStreamEvent]:
        payload: Dict[str, Any] = {
            "model": model, "max_tokens": max_tokens, "temperature": temperature,
            "messages": [m for m in messages if m.get("role") != "system"], "stream": True,
        }
        if system_prompt:
            payload["system"] = system_prompt
        if tools:
            payload["tools"] = [
                {"name": t["name"], "description": t["description"], "input_schema": t["parameters"]}
                for t in tools
            ]

        tool_blocks: Dict[int, Dict[str, str]] = {}
        token_in = 0
        token_out = 0
        client = self._get_client()
        async with client.stream(
            "POST", "https://api.anthropic.com/v1/messages",
            headers={"x-api-key": api_key, "anthropic-version": "2023-06-01", "Content-Type": "application/json"},
            json=payload,
        ) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line.startswith("data: "):
                    continue
                ev = json.loads(line[6:].strip())
                etype = ev.get("type")
                if etype == "message_start":
                    token_in = (ev.get("message") or {}).get("usage", {}).get("input_tokens", 0)
                elif etype == "message_delta":
                    token_out = (ev.get("usage") or {}).get("output_tokens", 0)
                elif etype == "content_block_start":
                    cb = ev.get("content_block") or {}
                    if cb.get("type") == "tool_use":
                        tool_blocks[ev["index"]] = {"id": cb["id"], "name": cb["name"], "partial": ""}
                elif etype == "content_block_delta":
                    delta = ev.get("delta") or {}
                    if delta.get("type") == "text_delta":
                        yield LLMStreamEvent(kind="text_delta", text=delta.get("text", ""))
                    elif delta.get("type") == "input_json_delta" and ev["index"] in tool_blocks:
                        tool_blocks[ev["index"]]["partial"] += delta.get("partial_json", "")
                elif etype == "content_block_stop" and ev["index"] in tool_blocks:
                    blk = tool_blocks.pop(ev["index"])
                    args = json.loads(blk["partial"] or "{}")
                    yield LLMStreamEvent(kind="tool_call", tool_call=LLMToolCall(id=blk["id"], name=blk["name"], arguments=args))
        yield LLMStreamEvent(kind="done", token_in=token_in, token_out=token_out)

    # ---- Gemini Adapter ----
    async def _gemini_complete(
        self, client: httpx.AsyncClient, api_key: str, model: str,
        system_prompt: str, messages: List[Dict[str, Any]], tools: Optional[List[Dict[str, Any]]],
        temperature: float, max_tokens: int,
    ) -> LLMResponse:
        contents = []
        for m in messages:
            role = "model" if m.get("role") == "assistant" else "user"
            contents.append({"role": role, "parts": [{"text": str(m.get("content", ""))}]})

        payload: Dict[str, Any] = {
            "contents": contents,
            "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens},
        }
        if system_prompt:
            payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}
        if tools:
            payload["tools"] = [{"functionDeclarations": [
                {"name": t["name"], "description": t["description"], "parameters": t["parameters"]}
                for t in tools
            ]}]

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        data = await self._post_with_retry(client, url, {"Content-Type": "application/json"}, payload)

        text_parts: List[str] = []
        tcs: List[LLMToolCall] = []
        cand = (data.get("candidates") or [{}])[0]
        for part in (cand.get("content") or {}).get("parts") or []:
            if "text" in part:
                text_parts.append(part["text"])
            elif "functionCall" in part:
                fc = part["functionCall"]
                tcs.append(LLMToolCall(id=str(uuid.uuid4()), name=fc["name"], arguments=fc.get("args") or {}))
        usage = data.get("usageMetadata") or {}
        return LLMResponse(
            content="".join(text_parts),
            tool_calls=tcs,
            provider="gemini",
            model=model,
            token_in=usage.get("promptTokenCount", 0),
            token_out=usage.get("candidatesTokenCount", 0),
        )


llm_client = LLMClient()
