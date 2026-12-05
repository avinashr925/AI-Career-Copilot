"""
Bounded LLM Agent Orchestrator with:
- Versioned system prompt loaded from prompts/copilot_agent_v1.md
- Native LLM tool calling via provider-agnostic LLMClient
- Max iterations (6), max tool calls (12), wall-clock timeout (45s), cycle detection
- Job-ID grounding enforcement (only retrieved job IDs may be cited)
- Prompt-injection delimiters & per-user token budget
- SSE streaming (token, tool_start, tool_end, citation, confirm_required, error, done)
"""
import asyncio
import hashlib
import json
import logging
import time
import uuid
from pathlib import Path
from typing import Any, AsyncIterator, Dict, List, Optional

from app.config import settings
from app.db.models import AgentToolCall
from app.db.session import AsyncSessionLocal
from app.models.agent import AgentChatRequest, AgentChatResponse, ToolResult
from app.services.agent_tools import (
    TOOL_SCHEMAS,
    ValidatedToolExecutor,
    delimit_untrusted,
    get_llm_tool_definitions,
)
from app.services.llm_client import LLMNotConfiguredError, llm_client, redact_pii
from app.services.memory import memory_service

logger = logging.getLogger(__name__)

PROMPT_VERSION = "copilot_agent_v1"
PROMPT_PATH = settings.BASE_DIR / "prompts" / f"{PROMPT_VERSION}.md"

MAX_ITERATIONS = 6
MAX_TOOL_CALLS = 12
WALL_CLOCK_TIMEOUT_SEC = 45.0
MAX_SESSION_TOKENS = 50_000


def load_system_prompt() -> str:
    if PROMPT_PATH.exists():
        return PROMPT_PATH.read_text(encoding="utf-8").strip()
    return "You are AI Career Copilot. Ground all answers in tool outputs and never invent job IDs."


def _sse(event: str, data: Dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


def _call_signature(name: str, args: Dict[str, Any]) -> str:
    canonical = json.dumps({"name": name, "args": args}, sort_keys=True)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class LLMAgentOrchestrator:
    def __init__(self) -> None:
        self.tool_schemas = TOOL_SCHEMAS

    async def _log_tool_call(
        self,
        *,
        session_id: Optional[uuid.UUID],
        name: str,
        args: Dict[str, Any],
        result: Dict[str, Any],
        latency_ms: int,
        error: Optional[str] = None,
    ) -> None:
        if session_id is None:
            return
        try:
            async with AsyncSessionLocal() as db:
                db.add(
                    AgentToolCall(
                        id=uuid.uuid4(),
                        session_id=session_id,
                        name=name,
                        args=args,
                        result=result,
                        latency_ms=latency_ms,
                        error=error,
                    )
                )
                await db.commit()
        except Exception as exc:
            logger.debug("Skipping agent_tool_calls DB log: %s", exc)

    def _build_initial_messages(
        self, request: AgentChatRequest, recalled_memories: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        msgs: List[Dict[str, Any]] = []
        for m in request.conversation_history:
            if m.role in ("user", "assistant"):
                msgs.append({"role": m.role, "content": m.content})
        msgs = memory_service.compact_history(msgs, max_turns=12)

        context_parts: List[str] = []
        if recalled_memories:
            mem_lines = "\n".join(f"- [{m['kind']}] {m['content']}" for m in recalled_memories)
            context_parts.append(
                "Relevant remembered preferences:\n"
                + delimit_untrusted("untrusted_memory_data", mem_lines)
            )
        if request.candidate_profile:
            profile_summary = json.dumps(
                {
                    "skills": [s.get("canonical_name") for s in request.candidate_profile.get("skills", [])[:20]],
                    "preferred_roles": request.candidate_profile.get("preferred_roles", []),
                    "experience_level": request.candidate_profile.get("experience_level"),
                    "years_of_experience": request.candidate_profile.get("years_of_experience"),
                }
            )
            context_parts.append(delimit_untrusted("untrusted_resume_data", profile_summary))

        user_content = request.message
        if context_parts:
            user_content = "\n\n".join(context_parts) + f"\n\nUser request: {request.message}"
        msgs.append({"role": "user", "content": user_content})
        return msgs

    async def run_agent_stream(self, request: AgentChatRequest) -> AsyncIterator[str]:
        """Run bounded LLM tool-calling loop and yield SSE-formatted events."""
        if not llm_client.is_configured():
            msg = (
                "No LLM provider API key is configured. Set OPENAI_API_KEY, "
                "ANTHROPIC_API_KEY, or GEMINI_API_KEY to enable the Copilot agent."
            )
            yield _sse("error", {"message": msg, "code": "LLM_NOT_CONFIGURED"})
            yield _sse("done", {"tokens_used": 0, "iteration_count": 0})
            return

        candidate_id = (request.candidate_id or "").strip() or f"ephemeral_{uuid.uuid4().hex}"
        executor = ValidatedToolExecutor(
            candidate_id=candidate_id,
            candidate_profile=request.candidate_profile,
        )
        system_prompt = load_system_prompt()
        tool_defs = get_llm_tool_definitions()

        try:
            recalled = await memory_service.recall_memories(candidate_id, request.message, top_k=4)
        except Exception:
            recalled = []

        messages = self._build_initial_messages(request, recalled)
        seen_signatures: set[str] = set()
        total_tokens = 0
        tool_call_count = 0
        iterations = 0
        start_time = time.monotonic()

        try:
            for iteration in range(1, MAX_ITERATIONS + 1):
                if time.monotonic() - start_time > WALL_CLOCK_TIMEOUT_SEC:
                    yield _sse("token", {"text": "\n\nI could not complete this within the time limit."})
                    break
                if total_tokens >= MAX_SESSION_TOKENS:
                    yield _sse("token", {"text": "\n\nSession token budget reached."})
                    break

                iterations = iteration
                text_buffer: List[str] = []
                pending_calls = []

                async for ev in llm_client.stream(
                    messages,
                    system_prompt=system_prompt,
                    tools=tool_defs,
                    prompt_version=PROMPT_VERSION,
                ):
                    if ev.kind == "text_delta" and ev.text:
                        text_buffer.append(ev.text)
                        yield _sse("token", {"text": ev.text})
                    elif ev.kind == "tool_call" and ev.tool_call is not None:
                        pending_calls.append(ev.tool_call)
                    elif ev.kind == "done":
                        total_tokens += ev.token_in + ev.token_out

                if not pending_calls:
                    # Emit any collected citations before done
                    for cit in executor.citations:
                        yield _sse("citation", cit)
                    break

                messages.append({"role": "assistant", "content": "".join(text_buffer) or "Calling tools..."})

                for tc in pending_calls:
                    if tool_call_count >= MAX_TOOL_CALLS:
                        yield _sse("token", {"text": "\n\nTool call budget reached; summarizing findings."})
                        break

                    sig = _call_signature(tc.name, tc.arguments)
                    if sig in seen_signatures:
                        logger.info("Cycle detected for tool %s; breaking loop.", tc.name)
                        messages.append({
                            "role": "user",
                            "content": f"Duplicate tool call '{tc.name}' blocked by cycle detector. Synthesize your final answer now.",
                        })
                        continue
                    seen_signatures.add(sig)
                    tool_call_count += 1

                    yield _sse("tool_start", {"name": tc.name, "args": tc.arguments})
                    t0 = time.monotonic()
                    result = await executor.execute(tc.name, tc.arguments)
                    latency_ms = int((time.monotonic() - t0) * 1000)

                    preview = json.dumps(result)[:240]
                    yield _sse("tool_end", {"name": tc.name, "args": tc.arguments, "preview": preview, "latency_ms": latency_ms})

                    if result.get("confirm_required"):
                        yield _sse("confirm_required", result)
                        confirm_msg = result.get("message") or "Please confirm this action before I proceed."
                        yield _sse("token", {"text": f"\n\n{confirm_msg}"})
                        for cit in executor.citations:
                            yield _sse("citation", cit)
                        yield _sse("done", {
                            "tokens_used": total_tokens,
                            "iteration_count": iterations,
                            "prompt_version": PROMPT_VERSION,
                            "retrieved_job_ids": sorted(executor.retrieved_job_ids),
                            "awaiting_confirmation": True,
                        })
                        return

                    messages.append({
                        "role": "user",
                        "content": f"Tool '{tc.name}' result:\n{json.dumps(result)}",
                    })

            else:
                yield _sse("token", {"text": "\n\nI could not complete this within the maximum iteration budget."})

        except LLMNotConfiguredError as exc:
            yield _sse("error", {"message": str(exc), "code": "LLM_NOT_CONFIGURED"})
        except Exception as exc:
            logger.error("Agent stream error: %s", redact_pii(str(exc)), exc_info=True)
            yield _sse("error", {"message": "Agent encountered an error while processing your request.", "code": "AGENT_ERROR"})

        yield _sse("done", {
            "tokens_used": total_tokens,
            "iteration_count": iterations,
            "prompt_version": PROMPT_VERSION,
            "retrieved_job_ids": sorted(executor.retrieved_job_ids),
        })

    async def run_agent_turn(self, request: AgentChatRequest) -> AgentChatResponse:
        """Non-streaming execution returning AgentChatResponse."""
        if not llm_client.is_configured():
            return AgentChatResponse(
                response=(
                    "No LLM provider API key is configured. Set OPENAI_API_KEY, "
                    "ANTHROPIC_API_KEY, or GEMINI_API_KEY to enable the Copilot agent."
                ),
                tools_executed=[],
                suggested_actions=[],
                references=[],
                iteration_count=0,
                tokens_used=0,
            )

        candidate_id = (request.candidate_id or "").strip() or f"ephemeral_{uuid.uuid4().hex}"
        executor = ValidatedToolExecutor(
            candidate_id=candidate_id,
            candidate_profile=request.candidate_profile,
        )
        system_prompt = load_system_prompt()
        tool_defs = get_llm_tool_definitions()

        try:
            recalled = await memory_service.recall_memories(candidate_id, request.message, top_k=4)
        except Exception:
            recalled = []

        messages = self._build_initial_messages(request, recalled)
        seen_signatures: set[str] = set()
        tools_executed: List[ToolResult] = []
        pending_confirmations: List[Dict[str, Any]] = []
        total_tokens = 0
        iterations = 0
        final_text = ""
        start_time = time.monotonic()

        for iteration in range(1, MAX_ITERATIONS + 1):
            remaining = WALL_CLOCK_TIMEOUT_SEC - (time.monotonic() - start_time)
            if remaining <= 0 or total_tokens >= MAX_SESSION_TOKENS:
                final_text = final_text or "I could not complete this within the execution budget."
                break

            iterations = iteration
            try:
                resp = await asyncio.wait_for(
                    llm_client.complete(
                        messages,
                        system_prompt=system_prompt,
                        tools=tool_defs,
                        prompt_version=PROMPT_VERSION,
                    ),
                    timeout=remaining,
                )
            except asyncio.TimeoutError:
                final_text = final_text or "I could not complete this within the execution time limit."
                break
            total_tokens += resp.token_in + resp.token_out

            if not resp.tool_calls:
                final_text = resp.content
                break

            messages.append({"role": "assistant", "content": resp.content or "Calling tools..."})
            halted_for_confirm = False
            for tc in resp.tool_calls:
                if len(tools_executed) >= MAX_TOOL_CALLS:
                    break
                sig = _call_signature(tc.name, tc.arguments)
                if sig in seen_signatures:
                    messages.append({
                        "role": "user",
                        "content": f"Duplicate tool call '{tc.name}' blocked. Synthesize your final answer now.",
                    })
                    continue
                seen_signatures.add(sig)

                result = await executor.execute(tc.name, tc.arguments)
                tools_executed.append(
                    ToolResult(
                        tool_name=tc.name,
                        call_id=tc.id,
                        success=("error" not in result),
                        output=result,
                        error=result.get("error"),
                    )
                )
                if result.get("confirm_required"):
                    pending_confirmations.append(result)
                    final_text = result.get("message") or "Confirmation required before performing this action."
                    halted_for_confirm = True
                    break
                messages.append({"role": "user", "content": f"Tool '{tc.name}' result:\n{json.dumps(result)}"})
            if halted_for_confirm:
                break
        else:
            if not final_text:
                final_text = "I could not complete this within the maximum iteration budget."

        references = [{"job_id": jid} for jid in sorted(executor.retrieved_job_ids)]
        return AgentChatResponse(
            response=final_text,
            tools_executed=tools_executed,
            suggested_actions=[],
            references=references,
            pending_confirmations=pending_confirmations,
            iteration_count=iterations,
            tokens_used=total_tokens,
        )


agent_orchestrator = LLMAgentOrchestrator()
