from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any, Union, Literal
from datetime import datetime, timezone

class ToolCall(BaseModel):
    tool_name: str
    arguments: Dict[str, Any]
    call_id: Optional[str] = None

class ToolResult(BaseModel):
    tool_name: str
    call_id: Optional[str] = None
    success: bool
    output: Any
    error: Optional[str] = None

class AgentMessage(BaseModel):
    role: Literal["user", "assistant", "system", "tool"]
    content: str
    tool_calls: Optional[List[ToolCall]] = None
    tool_results: Optional[List[ToolResult]] = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class AgentChatRequest(BaseModel):
    message: str
    candidate_id: Optional[str] = None
    candidate_profile: Optional[Dict[str, Any]] = None
    conversation_history: List[AgentMessage] = Field(default_factory=list)
    user_context: Optional[Dict[str, Any]] = None
    stream: bool = False

class AgentChatResponse(BaseModel):
    response: str
    tools_executed: List[ToolResult] = Field(default_factory=list)
    suggested_actions: List[str] = Field(default_factory=list)
    references: List[Dict[str, Any]] = Field(default_factory=list)
    iteration_count: int = 1
    tokens_used: int = 0
