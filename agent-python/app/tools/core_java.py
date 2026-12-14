"""HTTP client tools connecting agent-python to the core-java domain microservice."""

import json
from typing import Any

import httpx
import psycopg

from app.config import Settings


class CoreToolError(RuntimeError):
    """Raised when a downstream core-java API call fails."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(f"core-java returned HTTP {status_code}: {detail}")
        self.status_code = status_code
        self.detail = detail


async def fetch_order(order_number: str, settings: Settings) -> dict[str, Any] | None:
    """READ tool: look up a customer order from core-java (`GET /api/v1/orders/{orderNumber}`)."""
    url = f"{settings.core_java_base_url.rstrip('/')}/api/v1/orders/{order_number}"
    async with httpx.AsyncClient(timeout=5.0) as client:
        response = await client.get(url)
        if response.status_code == 404:
            return None
        if not response.is_success:
            raise CoreToolError(response.status_code, response.text)
        return dict(response.json())


async def fetch_inventory(sku: str, settings: Settings) -> list[dict[str, Any]]:
    """READ tool: query regional warehouse inventory for a SKU (`GET /api/v1/inventory`)."""
    url = f"{settings.core_java_base_url.rstrip('/')}/api/v1/inventory"
    async with httpx.AsyncClient(timeout=5.0) as client:
        response = await client.get(url, params={"sku": sku})
        if not response.is_success:
            raise CoreToolError(response.status_code, response.text)
        data = response.json()
        return [dict(item) for item in data]


async def dispatch_shipment(
    payload: dict[str, Any],
    idempotency_key: str,
    actor_sub: str,
    actor_role: str,
    settings: Settings,
) -> dict[str, Any]:
    """WRITE tool: dispatch replacement shipment via core-java with X-Idempotency-Key."""
    url = f"{settings.core_java_base_url.rstrip('/')}/api/v2/warehouse/shipments"
    headers = {
        "Content-Type": "application/json",
        "X-Idempotency-Key": idempotency_key,
        "X-Actor-Sub": actor_sub,
        "X-Actor-Role": actor_role,
    }
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.post(url, headers=headers, json=payload)
        if not response.is_success:
            raise CoreToolError(response.status_code, response.text)
        return dict(response.json())


async def record_audit_event(
    settings: Settings,
    *,
    trace_id: str,
    workflow_id: str,
    actor_sub: str,
    event_type: str,
    tool_name: str,
    approval_status: str,
    payload: dict[str, Any],
) -> None:
    """Append an immutable HITL audit event to `audit.audit_logs`."""
    sql = """
    INSERT INTO audit.audit_logs (
        trace_id,
        workflow_id,
        actor_sub,
        service_name,
        event_type,
        tool_name,
        approval_status,
        payload
    )
    VALUES (
        %(trace_id)s,
        %(workflow_id)s,
        %(actor_sub)s,
        'cited-agent-python',
        %(event_type)s,
        %(tool_name)s,
        %(approval_status)s,
        %(payload)s::jsonb
    );
    """
    async with await psycopg.AsyncConnection.connect(settings.database_url) as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                sql,
                {
                    "trace_id": trace_id,
                    "workflow_id": workflow_id,
                    "actor_sub": actor_sub,
                    "event_type": event_type,
                    "tool_name": tool_name,
                    "approval_status": approval_status,
                    "payload": json.dumps(payload),
                },
            )
        await conn.commit()
