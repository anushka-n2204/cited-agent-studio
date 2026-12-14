"""Typed LangGraph state shared across planner, retriever, synthesizer, and HITL nodes."""

from typing import Any, TypedDict

from app.rag.retriever import RetrievedSource
from app.schemas.stream import CitationAddedData


class AgentState(TypedDict, total=False):
    """State persisted across LangGraph nodes and PostgreSQL checkpoints."""

    query: str
    session_id: str
    workflow_id: str
    actor_sub: str
    actor_role: str
    search_query: str
    order_number: str | None
    wants_write_action: bool
    order_record: dict[str, Any] | None
    inventory_records: list[dict[str, Any]]
    sources: list[RetrievedSource]
    citations: list[CitationAddedData]
    answer: str
    proposed_action: dict[str, Any] | None
    approval_decision: dict[str, Any] | None
    execution_result: dict[str, Any] | None
