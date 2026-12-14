"""LangGraph-powered SSE streaming service emitting typed agent events."""

import asyncio
import uuid
from collections.abc import AsyncGenerator
from datetime import UTC, datetime

from app.agent.graph import build_agent_graph
from app.config import Settings
from app.schemas.stream import (
    ChatStreamRequest,
    CitationAddedData,
    DoneData,
    StepUpdateData,
    TokenData,
    format_sse_event,
)

_STEP_LABELS: dict[str, tuple[str, str]] = {
    "planner": (
        "Analyzing intent & planning retrieval",
        "Prepared hybrid search query",
    ),
    "retrieve": (
        "Querying pgvector enterprise knowledge base",
        "Retrieved policy excerpts",
    ),
    "synthesize": (
        "Synthesizing citation-grounded answer",
        "Completed grounded synthesis",
    ),
}


async def stream_agent_response(
    request: ChatStreamRequest,
    settings: Settings,
    graph_builder=build_agent_graph,
) -> AsyncGenerator[str, None]:
    """Execute the compiled LangGraph workflow and stream typed SSE events."""
    session_id = request.session_id or str(uuid.uuid4())
    workflow_id = request.workflow_id or str(uuid.uuid4())
    delay = max(0.0, settings.stream_token_delay_seconds)

    compiled_graph = graph_builder(settings)
    initial_state = {
        "query": request.query,
        "session_id": session_id,
        "workflow_id": workflow_id,
    }

    total_citations = 0
    streamed_tokens = False
    fallback_answer = ""

    async for event in compiled_graph.astream_events(initial_state, version="v2"):
        kind = event["event"]
        name = event.get("name", "")

        if kind == "on_chain_start" and name in _STEP_LABELS:
            label, _ = _STEP_LABELS[name]
            detail = (
                f"Workflow {workflow_id[:8]} initialized"
                if name == "planner"
                else None
            )
            yield format_sse_event(
                "step_update",
                StepUpdateData(
                    step_id=name,
                    label=label,
                    status="running",
                    detail=detail,
                ),
            )

        elif kind == "on_chain_end" and name in _STEP_LABELS:
            label, default_detail = _STEP_LABELS[name]
            output = event.get("data", {}).get("output") or {}
            detail = default_detail

            if name == "retrieve" and isinstance(output, dict):
                citations: list[CitationAddedData] = output.get("citations", [])
                for citation in citations:
                    yield format_sse_event("citation_added", citation)
                    total_citations += 1
                detail = f"Grounded with {len(citations)} pgvector source(s)"

            if name == "synthesize" and isinstance(output, dict):
                fallback_answer = str(output.get("answer", ""))

            yield format_sse_event(
                "step_update",
                StepUpdateData(
                    step_id=name,
                    label=label,
                    status="completed",
                    detail=detail,
                ),
            )

        elif kind == "on_chat_model_stream":
            chunk = event.get("data", {}).get("chunk")
            content = getattr(chunk, "content", "") if chunk is not None else ""
            if isinstance(content, str) and content:
                streamed_tokens = True
                yield format_sse_event("token", TokenData(content=content))

    # Offline fallback (no LLM_API_KEY): stream words smoothly from synthesize output
    if not streamed_tokens and fallback_answer:
        words = fallback_answer.split(" ")
        for idx, word in enumerate(words):
            chunk_text = word if idx == len(words) - 1 else f"{word} "
            yield format_sse_event("token", TokenData(content=chunk_text))
            if delay > 0:
                await asyncio.sleep(delay)

    yield format_sse_event(
        "done",
        DoneData(
            workflow_id=workflow_id,
            session_id=session_id,
            total_citations=total_citations,
            finished_at=datetime.now(UTC),
        ),
    )
