"""Vertical-slice SSE streaming service emitting typed agent events.

In Step 4.2, this mock execution loop will be replaced by a LangGraph state
machine backed by pgvector retrieval while preserving the exact SSE contract.
"""

import asyncio
import uuid
from collections.abc import AsyncGenerator
from datetime import UTC, datetime

from app.config import Settings
from app.schemas.stream import (
    ChatStreamRequest,
    CitationAddedData,
    DoneData,
    StepUpdateData,
    TokenData,
    format_sse_event,
)

_SAMPLE_CITATIONS: list[CitationAddedData] = [
    CitationAddedData(
        id="1",
        title="Enterprise Refund & Escalation Policy (v2.4)",
        source_type="policy_doc",
        snippet=(
            "Orders above $500 or older than 30 days require supervisor sign-off via "
            "Human-in-the-Loop approval before triggering a refund mutation."
        ),
        url="/docs/policies/refund-escalation-v2.4#section-3",
        confidence=0.96,
        document_timestamp="2026-11-15T09:00:00Z",
    ),
    CitationAddedData(
        id="2",
        title="Zero-Trust API Execution & Idempotency Standard",
        source_type="policy_doc",
        snippet=(
            "All write-capable ERP endpoints must carry a scoped OAuth2 user token and "
            "an X-Idempotency-Key header tied to the paused workflow checkpoint."
        ),
        url="/docs/security/zero-trust-api-standard#idempotency",
        confidence=0.93,
        document_timestamp="2026-10-28T14:30:00Z",
    ),
]


async def stream_agent_response(
    request: ChatStreamRequest,
    settings: Settings,
) -> AsyncGenerator[str, None]:
    """Yield typed SSE frames (`step_update`, `citation_added`, `token`, `done`)."""
    session_id = request.session_id or str(uuid.uuid4())
    workflow_id = request.workflow_id or str(uuid.uuid4())
    delay = max(0.0, settings.stream_token_delay_seconds)

    # Step 1: Planning
    yield format_sse_event(
        "step_update",
        StepUpdateData(
            step_id="planner",
            label="Analyzing intent & planning retrieval",
            status="running",
            detail=f"Workflow {workflow_id[:8]} initialized",
        ),
    )
    await asyncio.sleep(delay)
    yield format_sse_event(
        "step_update",
        StepUpdateData(
            step_id="planner",
            label="Analyzing intent & planning retrieval",
            status="completed",
            detail="Identified policy lookup & governance verification",
        ),
    )

    # Step 2: Retrieval & citation registration
    yield format_sse_event(
        "step_update",
        StepUpdateData(
            step_id="retrieval",
            label="Querying enterprise knowledge base",
            status="running",
            detail="Searching policy documents",
        ),
    )
    await asyncio.sleep(delay)

    for citation in _SAMPLE_CITATIONS:
        yield format_sse_event("citation_added", citation)
        await asyncio.sleep(delay)

    yield format_sse_event(
        "step_update",
        StepUpdateData(
            step_id="retrieval",
            label="Querying enterprise knowledge base",
            status="completed",
            detail=f"Grounded with {len(_SAMPLE_CITATIONS)} verified sources",
        ),
    )

    # Step 3: Citation-grounded response synthesis
    yield format_sse_event(
        "step_update",
        StepUpdateData(
            step_id="synthesizer",
            label="Synthesizing source-cited answer",
            status="running",
        ),
    )

    answer_text = (
        f"Based on your query (*\"{request.query}\"*), here is the verified guidance:\n\n"
        "1. **Approval Thresholds:** Any high-value or out-of-window state change "
        "(such as refunds over $500 or past 30 days) requires explicit Human-in-the-Loop "
        "approval before mutation [1].\n"
        "2. **Execution Safeguards:** Once approved, the action is dispatched using your "
        "scoped OAuth2 token and a deterministic `X-Idempotency-Key` tied to this "
        "workflow checkpoint [2].\n\n"
        "Click any citation badge (`[1]`, `[2]`) to inspect the exact policy excerpt."
    )

    # Stream word-preserving chunks so markdown and inline [1]/[2] markers assemble cleanly
    words = answer_text.split(" ")
    for idx, word in enumerate(words):
        chunk = word if idx == len(words) - 1 else f"{word} "
        yield format_sse_event("token", TokenData(content=chunk))
        await asyncio.sleep(delay)

    yield format_sse_event(
        "step_update",
        StepUpdateData(
            step_id="synthesizer",
            label="Synthesizing source-cited answer",
            status="completed",
        ),
    )

    yield format_sse_event(
        "done",
        DoneData(
            workflow_id=workflow_id,
            session_id=session_id,
            total_citations=len(_SAMPLE_CITATIONS),
            finished_at=datetime.now(UTC),
        ),
    )
