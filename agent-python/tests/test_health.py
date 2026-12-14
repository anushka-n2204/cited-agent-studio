"""Tests for liveness and readiness health endpoints."""

from fastapi.testclient import TestClient

from app.dependencies import DependencyStatus
from app.main import app
from app.routers import health

client = TestClient(app)


def test_root_returns_service_metadata() -> None:
    response = client.get("/")
    assert response.status_code == 200
    payload = response.json()
    assert payload["service"] == "cited-agent-python"
    assert "version" in payload


def test_health_live_returns_200() -> None:
    response = client.get("/health/live")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "alive"
    assert payload["service"] == "cited-agent-python"


def test_health_ready_returns_200_when_dependencies_are_healthy(monkeypatch) -> None:
    async def fake_ok(_settings):
        return DependencyStatus(healthy=True, detail="ok")

    monkeypatch.setattr(health, "check_postgres", fake_ok)
    monkeypatch.setattr(health, "check_redis", fake_ok)

    response = client.get("/health/ready")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ready"
    assert payload["dependencies"]["postgres"]["healthy"] is True
    assert payload["dependencies"]["redis"]["healthy"] is True


def test_health_ready_returns_503_when_dependency_fails(monkeypatch) -> None:
    async def fake_ok(_settings):
        return DependencyStatus(healthy=True, detail="ok")

    async def fake_fail(_settings):
        return DependencyStatus(healthy=False, detail="connection refused")

    monkeypatch.setattr(health, "check_postgres", fake_fail)
    monkeypatch.setattr(health, "check_redis", fake_ok)

    response = client.get("/health/ready")
    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "degraded"
    assert payload["dependencies"]["postgres"]["healthy"] is False
    assert payload["dependencies"]["redis"]["healthy"] is True
