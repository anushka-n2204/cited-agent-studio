"""Kubernetes-compatible liveness and readiness health check endpoints."""

import asyncio
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel

from app.config import Settings, get_settings
from app.dependencies import check_postgres, check_redis

router = APIRouter(prefix="/health", tags=["health"])


class LivenessResponse(BaseModel):
    status: str
    service: str
    environment: str
    version: str
    timestamp: datetime


class DependencyDetail(BaseModel):
    healthy: bool
    detail: str


class ReadinessResponse(BaseModel):
    status: str
    service: str
    dependencies: dict[str, DependencyDetail]
    timestamp: datetime


@router.get(
    "/live",
    response_model=LivenessResponse,
    summary="Liveness probe (no external I/O)",
)
async def health_live(
    settings: Annotated[Settings, Depends(get_settings)],
) -> LivenessResponse:
    """Return 200 OK while the FastAPI process is responsive."""
    return LivenessResponse(
        status="alive",
        service=settings.app_name,
        environment=settings.app_env,
        version=settings.app_version,
        timestamp=datetime.now(UTC),
    )


@router.get(
    "/ready",
    response_model=ReadinessResponse,
    summary="Readiness probe (verifies PostgreSQL + pgvector and Redis)",
)
async def health_ready(
    response: Response,
    settings: Annotated[Settings, Depends(get_settings)],
) -> ReadinessResponse:
    """Check backing infrastructure before accepting traffic."""
    pg_status, redis_status = await asyncio.gather(
        check_postgres(settings),
        check_redis(settings),
    )

    all_healthy = pg_status.healthy and redis_status.healthy
    if not all_healthy:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return ReadinessResponse(
        status="ready" if all_healthy else "degraded",
        service=settings.app_name,
        dependencies={
            "postgres": DependencyDetail(healthy=pg_status.healthy, detail=pg_status.detail),
            "redis": DependencyDetail(healthy=redis_status.healthy, detail=redis_status.detail),
        },
        timestamp=datetime.now(UTC),
    )
