"""Tests for LangGraph HITL interrupt, checkpointing, and core-java write execution."""

import json
from contextlib import asynccontextmanager

from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import MemorySaver

from app.agent.graph import build_agent_graph
from app.config import Settings, get_settings
from app.main import app
from app.rag.retriever import RetrievedSource
from app.routers import agent as agent_router
from app.schemas.stream import WorkflowDecisionRequest
from app.services.streaming import stream_agent_response, submit_workflow_decision


def _fast_offline_settings() -> Settings:
    return Settings(llm_api_key="", stream_token_delay_seconds=0.0)


async def _fake_retriever(_query: str, _settings: Settings, top_k: int = 2) -> list[RetrievedSource]:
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
            confidence=0.96,
        )
    ][:top_k]


async def _fake_order(order_number: str, _settings: Settings):
    if order_number != "ORD-8821":
        return None
    return {
        "orderNumber": "ORD-8821",
        "customerName": "Jane Doe",
        "sku": "ITEM-402",
        "quantity": 1,
        "totalAmount": 649.00,
        "status": "DELIVERED",
        "deliveredAt": "2026-12-02T07:42:18Z",
        "within30DayWindow": True,
        "requiresHighValueApproval": True,
    }


async def _fake_inventory(sku: str, _settings: Settings):
    return [
        {
            "warehouseCode": "WH-EAST",
            "sku": sku,
            "availableQty": 4,
            "reservedQty": 0,
            "slaCutoff": "16:00 EST",
        }
    ]


def _parse_sse_frames(raw_body: str) -> list[tuple[str, dict]]:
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


def test_hitl_workflow_pauses_before_write_and_resumes_on_approval(monkeypatch) -> None:
    memory_saver = MemorySaver()
    dispatched_calls: list[dict] = []

    @asynccontextmanager
    async def fake_checkpointer(_settings):
        yield memory_saver

    async def fake_dispatch(payload, idempotency_key, actor_sub, actor_role, settings):
        dispatched_calls.append(
            {
                "payload": payload,
                "idempotency_key": idempotency_key,
                "actor_sub": actor_sub,
                "actor_role": actor_role,
            }
        )
        return {
            "shipmentNumber": "SHP-ORD-8821-ABC123",
            "orderNumber": payload["orderNumber"],
            "recipientName": payload["recipientName"],
            "sku": payload["sku"],
            "qty": payload["qty"],
            "warehouse": payload["warehouse"],
            "status": "DISPATCHED",
            "requestedBy": actor_sub,
            "idempotencyKey": idempotency_key,
        }

    async def fake_audit(*_args, **_kwargs):
        return None

    def test_graph_builder(settings, checkpointer=None):
        return build_agent_graph(
            settings=settings,
            retriever_fn=_fake_retriever,
            order_fetcher=_fake_order,
            inventory_fetcher=_fake_inventory,
            shipment_dispatcher=fake_dispatch,
            audit_recorder=fake_audit,
            checkpointer=checkpointer,
        )

    app.dependency_overrides[get_settings] = _fast_offline_settings
    monkeypatch.setattr(
        agent_router,
        "stream_agent_response",
        lambda payload, settings: stream_agent_response(
            payload,
            settings,
            graph_builder=test_graph_builder,
            checkpointer_cm_factory=fake_checkpointer,
        ),
    )
    monkeypatch.setattr(
        agent_router,
        "submit_workflow_decision",
        lambda workflow_id, decision, settings: submit_workflow_decision(
            workflow_id,
            decision,
            settings,
            graph_builder=test_graph_builder,
            checkpointer_cm_factory=fake_checkpointer,
        ),
    )

    client = TestClient(app)
    try:
        with client.stream(
            "POST",
            "/api/v1/agent/stream",
            json={
                "query": "Customer reported broken item on order #ORD-8821. Process replacement.",
                "workflow_id": "wf-hitl-test-1",
            },
        ) as response:
            assert response.status_code == 200
            raw_body = "".join(response.iter_text())

        frames = _parse_sse_frames(raw_body)
        event_names = [name for name, _ in frames]
        assert "approval_required" in event_names
        assert len(dispatched_calls) == 0  # MUST NOT execute write API before human approval

        approval_payload = next(data for name, data in frames if name == "approval_required")
        assert approval_payload["endpoint"] == "/api/v2/warehouse/shipments"
        assert approval_payload["payload"]["orderNumber"] == "ORD-8821"
        assert approval_payload["payload"]["warehouse"] == "WH-EAST"

        citations = [data for name, data in frames if name == "citation_added"]
        assert len(citations) == 3  # 1 policy doc + 1 CRM order + 1 warehouse inventory

        done_payload = next(data for name, data in frames if name == "done")
        assert done_payload["awaiting_approval"] is True

        # Now resume via HITL decision endpoint with modified qty=2
        decision_resp = client.post(
            "/api/v1/agent/workflows/wf-hitl-test-1/decision",
            json=WorkflowDecisionRequest(
                approved=True,
                actor_sub="dev_admin",
                actor_role="dev_admin",
                modified_payload={"qty": 2, "warehouse": "WH-EAST"},
            ).model_dump(),
        )
        assert decision_resp.status_code == 200
        decision_json = decision_resp.json()
        assert decision_json["status"] == "approved_executed"
        assert decision_json["shipment"]["shipmentNumber"] == "SHP-ORD-8821-ABC123"
        assert len(dispatched_calls) == 1
        assert dispatched_calls[0]["payload"]["qty"] == 2
        assert dispatched_calls[0]["idempotency_key"] == "wf-wf-hitl-test-1-ship"
    finally:
        app.dependency_overrides.clear()


def test_hitl_workflow_rejection_skips_write_api(monkeypatch) -> None:
    memory_saver = MemorySaver()
    dispatched_calls: list[dict] = []

    @asynccontextmanager
    async def fake_checkpointer(_settings):
        yield memory_saver

    async def fake_dispatch(**kwargs):
        dispatched_calls.append(kwargs)
        return {}

    async def fake_audit(*_args, **_kwargs):
        return None

    def test_graph_builder(settings, checkpointer=None):
        return build_agent_graph(
            settings=settings,
            retriever_fn=_fake_retriever,
            order_fetcher=_fake_order,
            inventory_fetcher=_fake_inventory,
            shipment_dispatcher=fake_dispatch,
            audit_recorder=fake_audit,
            checkpointer=checkpointer,
        )

    app.dependency_overrides[get_settings] = _fast_offline_settings
    monkeypatch.setattr(
        agent_router,
        "stream_agent_response",
        lambda payload, settings: stream_agent_response(
            payload,
            settings,
            graph_builder=test_graph_builder,
            checkpointer_cm_factory=fake_checkpointer,
        ),
    )
    monkeypatch.setattr(
        agent_router,
        "submit_workflow_decision",
        lambda workflow_id, decision, settings: submit_workflow_decision(
            workflow_id,
            decision,
            settings,
            graph_builder=test_graph_builder,
            checkpointer_cm_factory=fake_checkpointer,
        ),
    )

    client = TestClient(app)
    try:
        with client.stream(
            "POST",
            "/api/v1/agent/stream",
            json={
                "query": "Replace broken item for ORD-8821",
                "workflow_id": "wf-hitl-reject-1",
            },
        ) as response:
            assert response.status_code == 200
            _ = "".join(response.iter_text())

        reject_resp = client.post(
            "/api/v1/agent/workflows/wf-hitl-reject-1/decision",
            json={"approved": False, "actor_sub": "dev_admin", "actor_role": "dev_admin"},
        )
        assert reject_resp.status_code == 200
        assert reject_resp.json()["status"] == "rejected"
        assert len(dispatched_calls) == 0
    finally:
        app.dependency_overrides.clear()
