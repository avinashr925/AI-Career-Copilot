from fastapi import APIRouter, HTTPException, status
from fastapi.responses import StreamingResponse
from app.models.agent import AgentChatRequest, AgentChatResponse
from app.services.agent import agent_orchestrator
from app.services.memory import memory_service

router = APIRouter(prefix="/agent", tags=["Agent"])


@router.post("/chat", response_model=AgentChatResponse)
async def chat_with_agent(request: AgentChatRequest):
    """Non-streaming LLM agent turn with tool calling and bounded execution."""
    if not request.message.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty.")
    return await agent_orchestrator.run_agent_turn(request)


@router.post("/chat/stream")
async def stream_chat_with_agent(request: AgentChatRequest):
    """SSE streaming LLM agent turn emitting token, tool_start, tool_end, citation, confirm_required, error, done."""
    if not request.message.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty.")
    return StreamingResponse(
        agent_orchestrator.run_agent_stream(request),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/tools")
async def list_available_tools():
    """Returns registered JSON-schema validated tool definitions."""
    tools_list = [
        {"name": name, "description": desc, "parameters": schema.model_json_schema()}
        for name, (desc, schema) in agent_orchestrator.tool_schemas.items()
    ]
    return {"count": len(tools_list), "tools": tools_list}


@router.get("/memories/{candidate_id}")
async def list_candidate_memories(candidate_id: str):
    """List saved long-term memories for a candidate."""
    memories = await memory_service.list_memories(candidate_id)
    return {"count": len(memories), "memories": memories}


@router.delete("/memories/{candidate_id}/{memory_id}")
async def delete_candidate_memory(candidate_id: str, memory_id: str):
    """Delete a specific long-term memory entry."""
    deleted = await memory_service.delete_memory(candidate_id, memory_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory not found.")
    return {"status": "deleted", "id": memory_id}


@router.get("/costs/daily")
async def get_daily_costs(limit_days: int = 30):
    """Aggregates daily LLM costs, token consumption, and call counts from llm_calls."""
    from sqlalchemy import select, func, cast, Date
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

