"""Tests for the typed SSE streaming endpoint."""

import json

from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app


def _fast_settings() -> Settings:
    return Settings(stream_token_delay_seconds=0.0)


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


def test_stream_endpoint_emits_typed_sse_events() -> None:
    app.dependency_overrides[get_settings] = _fast_settings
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
    assert any(step["step_id"] == "planner" and step["status"] == "running" for step in steps)
    assert any(
        step["step_id"] == "synthesizer" and step["status"] == "completed" for step in steps
    )

    citations = [data for name, data in frames if name == "citation_added"]
    assert [c["id"] for c in citations] == ["1", "2"]
    assert all(0.0 <= c["confidence"] <= 1.0 for c in citations)

    full_text = "".join(data["content"] for name, data in frames if name == "token")
    assert "What is the refund approval policy?" in full_text
    assert "[1]" in full_text
    assert "[2]" in full_text


def test_stream_endpoint_rejects_empty_query() -> None:
    client = TestClient(app)
    response = client.post("/api/v1/agent/stream", json={"query": ""})
    assert response.status_code == 422
