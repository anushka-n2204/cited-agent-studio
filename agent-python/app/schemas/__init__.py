"""Typed schemas for agent requests, HITL decisions, and Server-Sent Events (SSE) payloads."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class ChatStreamRequest(BaseModel):
    """Incoming query payload for streaming agent execution."""

    query: str = Field(..., min_length=1, max_length=4000, description="User prompt or task")
    session_id: str | None = Field(default=None, description="Optional conversation session ID")
    workflow_id: str | None = Field(default=None, description="Optional workflow tracking ID")
    actor_sub: str = Field(default="dev_admin", description="Authenticated caller subject")
    actor_role: str = Field(default="dev_admin", description="Caller RBAC role")


class StepUpdateData(BaseModel):
    """Payload for `step_update` SSE events."""

    step_id: str
    label: str
    status: Literal["running", "completed", "failed", "awaiting_approval"]
    detail: str | None = None


class CitationAddedData(BaseModel):
    """Payload for `citation_added` SSE events."""

    id: str
    title: str
    source_type: Literal["policy_doc", "api_record", "database_view"]
    snippet: str
    url: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    document_timestamp: str


class TokenData(BaseModel):
    """Payload for `token` SSE events."""

    content: str


class ApprovalRequiredData(BaseModel):
    """Payload for `approval_required` SSE events pausing before WRITE mutations."""

    workflow_id: str
    action_id: str
    title: str
    description: str
    method: Literal["POST", "PUT", "PATCH", "DELETE"]
    endpoint: str
    payload: dict[str, Any]
    idempotency_key: str
    required_role: str


class WorkflowDecisionRequest(BaseModel):
    """Human-in-the-Loop (HITL) approval or rejection payload."""

    approved: bool
    actor_sub: str = Field(default="dev_admin", min_length=1, max_length=128)
    actor_role: str = Field(default="dev_admin", min_length=1, max_length=64)
    modified_payload: dict[str, Any] | None = None
    reason: str | None = None


class ActionResultData(BaseModel):
    """Outcome returned when a paused HITL workflow is resumed."""

    workflow_id: str
    status: Literal["approved_executed", "rejected"]
    message: str
    shipment: dict[str, Any] | None = None
    actor_sub: str
    decided_at: datetime


class DoneData(BaseModel):
    """Payload for `done` SSE events signaling stream completion."""

    workflow_id: str
    session_id: str
    total_citations: int
    awaiting_approval: bool = False
    finished_at: datetime


def format_sse_event(
    event_type: Literal["step_update", "citation_added", "token", "approval_required", "done"],
    data: BaseModel,
) -> str:
    """Serialize a typed payload into a standard SSE wire frame."""
    return f"event: {event_type}\ndata: {data.model_dump_json()}\n\n"
