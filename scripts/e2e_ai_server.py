import os
import sys
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

REPO_ROOT = Path(__file__).resolve().parent.parent
AI_ROOT = REPO_ROOT / "ai-service"
sys.path.insert(0, str(AI_ROOT))
os.chdir(AI_ROOT)

os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@127.0.0.1:5432/e2e_unused")
os.environ.setdefault("ENVIRONMENT", "test")
os.environ["LLM_PROVIDER"] = "gemini"
os.environ.setdefault("GEMINI_API_KEY", "test-e2e-placeholder")

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
import uvicorn  # noqa: E402

from tests.conftest import apply_in_memory_stores  # noqa: E402
import app.services.agent_sessions as sess_mod  # noqa: E402
import app.services.agent as agent_mod  # noqa: E402
import app.api.v1.agent as agent_api_mod  # noqa: E402
from app.services.llm_client import LLMResponse, LLMStreamEvent, llm_client  # noqa: E402

fake_store, _fake_memory = apply_in_memory_stores()


class InMemorySessionService:
    def __init__(self) -> None:
        self.sessions: Dict[str, Dict[str, Any]] = {}

    async def create_session(self, user_ref: str, title: Optional[str] = None, prompt_version: str = "copilot_agent_v1"):
        sid = str(uuid.uuid4())
        s = {"session_id": sid, "user_ref": user_ref, "title": title or "New Conversation", "messages": []}
        self.sessions[sid] = s
        return s

    async def list_sessions(self, user_ref: str, limit: int = 30):
        return [
            {k: v for k, v in s.items() if k != "messages"}
            for s in self.sessions.values()
            if s["user_ref"] == user_ref
        ][:limit]

    async def get_session_messages(self, user_ref: str, session_id: str, limit: int = 50):
        s = self.sessions.get(session_id)
        if not s or s["user_ref"] != user_ref:
            return None
        return s

    async def delete_session(self, user_ref: str, session_id: str) -> bool:
        s = self.sessions.get(session_id)
        if not s or s["user_ref"] != user_ref:
            return False
        del self.sessions[session_id]
        return True

    async def ensure_and_append_turn(
        self,
        *,
        user_ref: str,
        session_id: Optional[str],
        user_message: str,
        assistant_message: str,
        **kwargs,
    ):
        sid = session_id if session_id and session_id in self.sessions else str(uuid.uuid4())
        if sid not in self.sessions:
            self.sessions[sid] = {"session_id": sid, "user_ref": user_ref, "title": user_message[:60], "messages": []}
        self.sessions[sid]["messages"].append({"id": str(uuid.uuid4()), "role": "user", "content": user_message})
        self.sessions[sid]["messages"].append(
            {
                "id": str(uuid.uuid4()),
                "role": "assistant",
                "content": assistant_message,
                "citations": kwargs.get("citations") or [],
            }
        )
        return sid


in_mem_sess = InMemorySessionService()
sess_mod.agent_session_service = in_mem_sess
agent_mod.agent_session_service = in_mem_sess
agent_api_mod.agent_session_service = in_mem_sess


async def e2e_stream(messages, **kwargs):
    md = (
        "### Career Summary\n\n"
        "- **Core Strengths**: Python, TypeScript, and PostgreSQL\n"
        "- **Recommendation**: Focus on distributed backend engineering roles.\n\n"
        "| Track | Readiness |\n|---|---|\n| Backend | Strong |\n\n"
        "```python\nprint('ready')\n```\n"
    )
    yield LLMStreamEvent(kind="text_delta", text=md)
    yield LLMStreamEvent(kind="done", token_in=40, token_out=35)


async def e2e_complete(messages, **kwargs):
    text = str(messages[-1].get("content", ""))
    if "driver's license" in text.lower():
        return LLMResponse(
            content="Not found in your resume. Your resume does not mention a driver's license number.",
            provider="gemini",
            model="gemini-3.5-flash-lite",
            token_in=20,
            token_out=15,
        )
    return LLMResponse(
        content="The candidate lists **Python**, **TypeScript**, and **PostgreSQL** in their resume [1].",
        provider="gemini",
        model="gemini-3.5-flash-lite",
        token_in=25,
        token_out=18,
    )


async def e2e_structured(messages, response_model, **kwargs):
    if "claims" in getattr(response_model, "model_fields", {}):
        return response_model(claims=[])
    raise RuntimeError("Deterministic resume parser used in E2E harness")


llm_client.is_configured = lambda: True
llm_client.stream = e2e_stream
llm_client.complete = e2e_complete
llm_client.complete_structured = e2e_structured

from app.config import settings  # noqa: E402
from app.middleware.auth import InternalAuthMiddleware  # noqa: E402
from app.api.v1.resumes import router as resumes_router  # noqa: E402
from app.api.v1.jobs import router as jobs_router  # noqa: E402
from app.api.v1.agent import router as agent_router  # noqa: E402
from app.api.v1.rag import router as rag_router  # noqa: E402
from app.api.v1.interview import router as interview_router  # noqa: E402
from app.api.v1.evaluation import router as eval_router  # noqa: E402

app = FastAPI(title="AI Service E2E Harness")
app.add_middleware(InternalAuthMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "ai-copilot-service", "llm": llm_client.get_status()}


@app.get("/ready")
async def ready():
    return {"status": "ready", "indexed_jobs_count": await fake_store.count_jobs()}


@app.get("/api/v1/jobs/crawl/health")
async def e2e_crawl_health():
    return {
        "active_jobs": await fake_store.count_jobs(),
        "stale_jobs": 0,
        "closed_jobs": 0,
        "tracked_companies": 0,
        "jobs_by_source": {},
        "recent_runs": [],
    }


app.include_router(resumes_router, prefix=settings.API_V1_STR)
app.include_router(jobs_router, prefix=settings.API_V1_STR)
app.include_router(agent_router, prefix=settings.API_V1_STR)
app.include_router(rag_router, prefix=settings.API_V1_STR)
app.include_router(interview_router, prefix=settings.API_V1_STR)
app.include_router(eval_router, prefix=settings.API_V1_STR)

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="warning")
