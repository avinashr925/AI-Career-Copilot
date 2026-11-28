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
