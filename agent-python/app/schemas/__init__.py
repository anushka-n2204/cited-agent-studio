"""Typed schemas for agent requests and Server-Sent Events (SSE) payloads."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class ChatStreamRequest(BaseModel):
    """Incoming query payload for streaming agent execution."""

    query: str = Field(..., min_length=1, max_length=4000, description="User prompt or task")
    session_id: str | None = Field(default=None, description="Optional conversation session ID")
    workflow_id: str | None = Field(default=None, description="Optional workflow tracking ID")


class StepUpdateData(BaseModel):
    """Payload for `step_update` SSE events."""

    step_id: str
    label: str
    status: Literal["running", "completed", "failed"]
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


class DoneData(BaseModel):
    """Payload for `done` SSE events signaling stream completion."""

    workflow_id: str
    session_id: str
    total_citations: int
    finished_at: datetime


def format_sse_event(
    event_type: Literal["step_update", "citation_added", "token", "done"],
    data: BaseModel,
) -> str:
    """Serialize a typed payload into a standard SSE wire frame."""
    return f"event: {event_type}\ndata: {data.model_dump_json()}\n\n"
