"""Typed LangGraph state shared across planner, retriever, and synthesizer nodes."""

from typing import TypedDict

from app.rag.retriever import RetrievedSource
from app.schemas.stream import CitationAddedData


class AgentState(TypedDict, total=False):
    """State passed between LangGraph nodes during a single workflow turn."""

    query: str
    session_id: str
    workflow_id: str
    search_query: str
    sources: list[RetrievedSource]
    citations: list[CitationAddedData]
    answer: str
