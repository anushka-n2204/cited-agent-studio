"""LangGraph-powered SSE streaming & PostgreSQL-checkpointed HITL resumption service."""

import asyncio
import uuid
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import HTTPException
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.types import Command

from app.agent.graph import build_agent_graph
from app.config import Settings
from app.schemas.stream import (
    ActionResultData,
    ApprovalRequiredData,
    ChatStreamRequest,
    CitationAddedData,
    DoneData,
    StepUpdateData,
    TokenData,
    WorkflowDecisionRequest,
    format_sse_event,
)
from app.tools.core_java import CoreToolError

_STEP_LABELS: dict[str, tuple[str, str]] = {
    "planner": (
        "Analyzing intent & planning workflow",
        "Prepared execution plan",
    ),
    "retrieve": (
        "Querying pgvector policies & core-java APIs",
        "Retrieved policy & live domain records",
    ),
    "synthesize": (
        "Synthesizing citation-grounded answer",
        "Completed grounded synthesis",
    ),
    "policy_guard": (
        "Evaluating write-action guardrails",
        "Evaluated HITL policy",
    ),
}

_setup_done_urls: set[str] = set()


@asynccontextmanager
async def postgres_checkpointer(settings: Settings):
    """Yield an initialized AsyncPostgresSaver bound to PostgreSQL."""
    async with AsyncPostgresSaver.from_conn_string(settings.database_url) as checkpointer:
        if settings.database_url not in _setup_done_urls:
            await checkpointer.setup()
            _setup_done_urls.add(settings.database_url)
        yield checkpointer


async def stream_agent_response(
    request: ChatStreamRequest,
    settings: Settings,
    graph_builder=build_agent_graph,
    checkpointer_cm_factory=postgres_checkpointer,
) -> AsyncGenerator[str, None]:
    """Execute the compiled LangGraph workflow and stream typed SSE events."""
    session_id = request.session_id or str(uuid.uuid4())
    workflow_id = request.workflow_id or str(uuid.uuid4())
    delay = max(0.0, settings.stream_token_delay_seconds)

    async with checkpointer_cm_factory(settings) as checkpointer:
        compiled_graph = graph_builder(settings, checkpointer=checkpointer)
        run_config = {"configurable": {"thread_id": workflow_id}}
        initial_state = {
            "query": request.query,
            "session_id": session_id,
            "workflow_id": workflow_id,
            "actor_sub": request.actor_sub,
            "actor_role": request.actor_role,
        }

        total_citations = 0
        streamed_tokens = False
        fallback_answer = ""

        async for event in compiled_graph.astream_events(
            initial_state,
            config=run_config,
            version="v2",
        ):
            kind = event["event"]
            name = event.get("name", "")

            if kind == "on_chain_start" and name in _STEP_LABELS:
                label, _ = _STEP_LABELS[name]
                detail = f"Workflow {workflow_id[:8]} initialized" if name == "planner" else None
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
                    detail = f"Grounded with {len(citations)} source(s)"

                elif name == "synthesize" and isinstance(output, dict):
                    fallback_answer = str(output.get("answer", ""))

                elif name == "policy_guard" and isinstance(output, dict):
                    proposed = output.get("proposed_action")
                    detail = (
                        "WRITE action requires HITL approval"
                        if proposed
                        else "Read-only flow (no write gate needed)"
                    )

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

        # Check if LangGraph persisted a human-in-the-loop interrupt at `human_approval`
        snapshot = await compiled_graph.aget_state(run_config)
        pending_interrupts = getattr(snapshot, "interrupts", ()) or ()
        awaiting_approval = False

        if pending_interrupts:
            awaiting_approval = True
            interrupt_payload = pending_interrupts[0].value
            approval_event = ApprovalRequiredData(**interrupt_payload)

            yield format_sse_event(
                "step_update",
                StepUpdateData(
                    step_id="human_approval",
                    label="Dispatch Shipment API (HITL Gate)",
                    status="awaiting_approval",
                    detail="Awaiting Human Approval • Action Required",
                ),
            )
            yield format_sse_event("approval_required", approval_event)

        yield format_sse_event(
            "done",
            DoneData(
                workflow_id=workflow_id,
                session_id=session_id,
                total_citations=total_citations,
                awaiting_approval=awaiting_approval,
                finished_at=datetime.now(UTC),
            ),
        )


async def submit_workflow_decision(
    workflow_id: str,
    decision: WorkflowDecisionRequest,
    settings: Settings,
    graph_builder=build_agent_graph,
    checkpointer_cm_factory=postgres_checkpointer,
) -> ActionResultData:
    """Resume a paused PostgreSQL-checkpointed LangGraph workflow with human decision."""
    async with checkpointer_cm_factory(settings) as checkpointer:
        compiled_graph = graph_builder(settings, checkpointer=checkpointer)
        run_config = {"configurable": {"thread_id": workflow_id}}

        snapshot = await compiled_graph.aget_state(run_config)
        pending_interrupts = getattr(snapshot, "interrupts", ()) or ()
        if not pending_interrupts:
            raise HTTPException(
                status_code=404,
                detail=f"No paused HITL approval pending for workflow '{workflow_id}'",
            )

        try:
            final_state = await compiled_graph.ainvoke(
                Command(resume=decision.model_dump()),
                config=run_config,
            )
        except CoreToolError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

        result = final_state.get("execution_result") or {}
        return ActionResultData(
            workflow_id=workflow_id,
            status=result.get("status", "rejected"),
            message=str(result.get("message", "Decision recorded")),
            shipment=result.get("shipment"),
            actor_sub=str(result.get("actor_sub", decision.actor_sub)),
            decided_at=datetime.now(UTC),
        )
