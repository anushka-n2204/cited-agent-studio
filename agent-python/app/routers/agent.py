"""Agent execution and SSE streaming API endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.config import Settings, get_settings
from app.schemas.stream import ChatStreamRequest
from app.services.streaming import stream_agent_response

router = APIRouter(prefix="/api/v1/agent", tags=["agent"])


@router.post(
    "/stream",
    summary="Stream typed agent execution steps, citations, and tokens via SSE",
)
async def stream_agent(
    payload: ChatStreamRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> StreamingResponse:
    """Stream real-time `step_update`, `citation_added`, `token`, and `done` SSE events."""
    return StreamingResponse(
        stream_agent_response(payload, settings),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
