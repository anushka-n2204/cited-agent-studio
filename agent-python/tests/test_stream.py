"""Tests for the LangGraph-backed typed SSE streaming endpoint."""

import json
from contextlib import asynccontextmanager

from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import MemorySaver

from app.agent.graph import build_agent_graph
from app.config import Settings, get_settings
from app.main import app
from app.rag.retriever import RetrievedSource
from app.routers import agent as agent_router
from app.services.streaming import stream_agent_response


def _fast_offline_settings() -> Settings:
    return Settings(llm_api_key="", stream_token_delay_seconds=0.0)


async def _fake_retriever(_query: str, _settings: Settings, top_k: int = 3) -> list[RetrievedSource]:
    return [
        RetrievedSource(
            citation_id="1",
            document_id="01_return_and_replacement_policy",
            title="Enterprise Return & Damage Replacement Policy (v4.0)",
            source_type="policy_doc",
            source_url="/docs/policies/01_return_and_replacement_policy.md#section-2",
            section="Section 2: High-Value & Out-of-Window Escalation",
            content="Orders exceeding $500 require Human-in-the-Loop approval.",
            effective_date="2026-11-15T00:00:00Z",
            confidence=0.95,
        ),
        RetrievedSource(
            citation_id="2",
            document_id="02_zero_trust_api_security",
            title="Zero-Trust API Execution & Idempotency Standard",
            source_type="policy_doc",
            source_url="/docs/policies/02_zero_trust_api_security.md#section-3",
            section="Section 3: Idempotency & Prompt Injection Defense",
            content="Mutating requests require X-Idempotency-Key headers.",
            effective_date="2026-10-28T00:00:00Z",
            confidence=0.92,
        ),
    ][:top_k]


def _parse_sse_frames(raw_body: str) -> list[tuple[str, dict]]:
    """Parse SSE `event:` + `data:` blocks into `(event_name, json_dict)` pairs."""
    frames: list[tuple[str, dict]] = []
    for block in raw_body.strip().split("\n\n"):
        if not block.strip():
            continue
        event_name = ""
        data_payload = ""
        for line in block.splitlines():
            if line.startswith("event: "):
                event_name = line.removeprefix("event: ").strip()
            elif line.startswith("data: "):
                data_payload = line.removeprefix("data: ").strip()
        if event_name and data_payload:
            frames.append((event_name, json.loads(data_payload)))
    return frames


def test_stream_endpoint_emits_langgraph_sse_events(monkeypatch) -> None:
    app.dependency_overrides[get_settings] = _fast_offline_settings
    memory_saver = MemorySaver()

    @asynccontextmanager
    async def fake_checkpointer(_settings):
        yield memory_saver

    def fake_stream(payload, settings):
        return stream_agent_response(
            payload,
            settings,
            graph_builder=lambda s, checkpointer=None: build_agent_graph(
                s,
                retriever_fn=_fake_retriever,
                checkpointer=checkpointer,
            ),
            checkpointer_cm_factory=fake_checkpointer,
        )

    monkeypatch.setattr(agent_router, "stream_agent_response", fake_stream)
    client = TestClient(app)
    try:
        with client.stream(
            "POST",
            "/api/v1/agent/stream",
            json={"query": "What is the refund approval policy?"},
        ) as response:
            assert response.status_code == 200
            assert response.headers["content-type"].startswith("text/event-stream")
            assert response.headers.get("x-accel-buffering") == "no"
            raw_body = "".join(response.iter_text())
    finally:
        app.dependency_overrides.clear()

    frames = _parse_sse_frames(raw_body)
    event_types = [event_name for event_name, _ in frames]

    assert "step_update" in event_types
    assert "citation_added" in event_types
    assert "token" in event_types
    assert event_types[-1] == "done"

    steps = [data for name, data in frames if name == "step_update"]
    assert any(step["step_id"] == "planner" and step["status"] == "completed" for step in steps)
    assert any(step["step_id"] == "retrieve" and step["status"] == "completed" for step in steps)
    assert any(step["step_id"] == "synthesize" and step["status"] == "completed" for step in steps)

    citations = [data for name, data in frames if name == "citation_added"]
    assert [c["id"] for c in citations] == ["1", "2"]

    full_text = "".join(data["content"] for name, data in frames if name == "token")
    assert "[1]" in full_text
    assert "[2]" in full_text


def test_stream_endpoint_rejects_empty_query() -> None:
    client = TestClient(app)
    response = client.post("/api/v1/agent/stream", json={"query": ""})
    assert response.status_code == 422
