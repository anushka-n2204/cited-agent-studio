"""Agent execution, SSE streaming, and HITL workflow resumption API endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.config import Settings, get_settings
from app.schemas.stream import (
    ActionResultData,
    ChatStreamRequest,
    WorkflowDecisionRequest,
)
from app.services.streaming import stream_agent_response, submit_workflow_decision

router = APIRouter(prefix="/api/v1/agent", tags=["agent"])


@router.post(
    "/stream",
    summary="Stream typed agent execution steps, citations, tokens, and HITL prompts via SSE",
)
async def stream_agent(
    payload: ChatStreamRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> StreamingResponse:
    """Stream real-time `step_update`, `citation_added`, `token`, `approval_required`, and `done` SSE events."""
    return StreamingResponse(
        stream_agent_response(payload, settings),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post(
    "/workflows/{workflow_id}/decision",
    response_model=ActionResultData,
    summary="Resume a paused HITL workflow with an operator Approve or Reject decision",
)
async def decide_workflow_action(
    workflow_id: str,
    decision: WorkflowDecisionRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> ActionResultData:
    """Resume the PostgreSQL-checkpointed LangGraph workflow and dispatch or cancel the WRITE tool."""
    return await submit_workflow_decision(workflow_id, decision, settings)
