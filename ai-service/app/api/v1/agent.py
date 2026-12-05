from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse

from app.middleware.auth import assert_user_owns, require_admin_role, require_user_id
from app.models.agent import (
    AgentChatRequest,
    AgentChatResponse,
    AgentConfirmRequest,
    AgentConfirmResponse,
)
from app.services.agent import agent_orchestrator
from app.services.agent_tools import execute_confirmed_action
from app.services.memory import memory_service

router = APIRouter(prefix="/agent", tags=["Agent"])


@router.post("/chat", response_model=AgentChatResponse)
async def chat_with_agent(
    request: AgentChatRequest,
    verified_user_id: str = Depends(require_user_id),
):
    """Non-streaming LLM agent turn with tool calling and bounded execution."""
    if not request.message.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty.")
    owner_id = assert_user_owns(verified_user_id, request.candidate_id)
    request.candidate_id = owner_id
    return await agent_orchestrator.run_agent_turn(request)


@router.post("/chat/stream")
async def stream_chat_with_agent(
    request: AgentChatRequest,
    verified_user_id: str = Depends(require_user_id),
):
    """SSE streaming LLM agent turn emitting token, tool_start, tool_end, citation, confirm_required, error, done."""
    if not request.message.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty.")
    owner_id = assert_user_owns(verified_user_id, request.candidate_id)
    request.candidate_id = owner_id
    return StreamingResponse(
        agent_orchestrator.run_agent_stream(request),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/confirm", response_model=AgentConfirmResponse)
async def confirm_agent_action(
    payload: AgentConfirmRequest,
    verified_user_id: str = Depends(require_user_id),
):
    """Execute or cancel a pending mutating tool action using a user-bound server confirmation token."""
    try:
        res = await execute_confirmed_action(
            candidate_id=verified_user_id,
            confirmation_token=payload.confirmation_token,
            approve=payload.approve,
        )
        return AgentConfirmResponse(**res)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/tools")
async def list_available_tools():
    """Returns registered JSON-schema validated tool definitions."""
    tools_list = [
        {"name": name, "description": desc, "parameters": schema.model_json_schema()}
        for name, (desc, schema) in agent_orchestrator.tool_schemas.items()
    ]
    return {"count": len(tools_list), "tools": tools_list}


@router.get("/memories/{candidate_id}")
async def list_candidate_memories(
    candidate_id: str,
    verified_user_id: str = Depends(require_user_id),
):
    """List saved long-term memories for the verified user."""
    owner_id = assert_user_owns(verified_user_id, candidate_id)
    memories = await memory_service.list_memories(owner_id)
    return {"count": len(memories), "memories": memories}


@router.delete("/memories/{candidate_id}/{memory_id}")
async def delete_candidate_memory(
    candidate_id: str,
    memory_id: str,
    verified_user_id: str = Depends(require_user_id),
):
    """Delete a specific long-term memory entry owned by the verified user."""
    owner_id = assert_user_owns(verified_user_id, candidate_id)
    try:
        deleted = await memory_service.delete_memory(owner_id, memory_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory not found.")
    return {"status": "deleted", "id": memory_id}


@router.get("/costs/daily")
async def get_daily_costs(
    limit_days: int = Query(30, ge=1, le=365),
    _admin: str = Depends(require_admin_role),
):
    """Aggregates daily LLM costs, token consumption, and call counts from llm_calls (admin only)."""
    from sqlalchemy import Date, cast, func, select

    from app.db.models import LLMCall
    from app.db.session import AsyncSessionLocal

    async with AsyncSessionLocal() as session:
        date_col = cast(LLMCall.created_at, Date).label("call_date")
        stmt = (
            select(
                date_col,
                LLMCall.provider,
                LLMCall.model,
                func.count(LLMCall.id).label("total_calls"),
                func.sum(LLMCall.token_in).label("total_tokens_in"),
                func.sum(LLMCall.token_out).label("total_tokens_out"),
                func.sum(LLMCall.cost_usd).label("total_cost_usd"),
                func.avg(LLMCall.latency_ms).label("avg_latency_ms"),
            )
            .group_by(date_col, LLMCall.provider, LLMCall.model)
            .order_by(date_col.desc())
            .limit(limit_days)
        )
        rows = (await session.execute(stmt)).all()

        daily_data = [
            {
                "date": str(row.call_date),
                "provider": row.provider,
                "model": row.model,
                "total_calls": int(row.total_calls or 0),
                "total_tokens_in": int(row.total_tokens_in or 0),
                "total_tokens_out": int(row.total_tokens_out or 0),
                "total_cost_usd": round(float(row.total_cost_usd or 0.0), 6),
                "avg_latency_ms": round(float(row.avg_latency_ms or 0.0), 1),
            }
            for row in rows
        ]
        total_spent = sum(d["total_cost_usd"] for d in daily_data)
        return {
            "currency": "USD",
            "total_spent_usd": round(total_spent, 6),
            "days_tracked": len(daily_data),
            "daily_breakdown": daily_data,
        }
