"""Infrastructure connectivity checks for PostgreSQL (+ pgvector) and Redis."""

import asyncio
from dataclasses import dataclass

import psycopg
import redis.asyncio as aioredis

from app.config import Settings


@dataclass(frozen=True)
class DependencyStatus:
    """Result of probing a single backing dependency."""

    healthy: bool
    detail: str


async def check_postgres(settings: Settings) -> DependencyStatus:
    """Verify PostgreSQL connectivity and that the pgvector extension is installed."""
    try:
        conn = await asyncio.wait_for(
            psycopg.AsyncConnection.connect(
                settings.database_url,
                connect_timeout=max(1, int(settings.health_check_timeout_seconds)),
            ),
            timeout=settings.health_check_timeout_seconds,
        )
        async with conn, conn.cursor() as cur:
            await cur.execute(
                "SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector');"
            )
            row = await cur.fetchone()
            has_vector = bool(row and row[0])
            if not has_vector:
                return DependencyStatus(
                    healthy=False,
                    detail="connected, but pgvector extension is missing",
                )
            return DependencyStatus(healthy=True, detail="ok (pgvector enabled)")
    except (psycopg.Error, OSError, TimeoutError) as exc:
        return DependencyStatus(healthy=False, detail=str(exc))


async def check_redis(settings: Settings) -> DependencyStatus:
    """Verify Redis connectivity via PING."""
    client = aioredis.from_url(
        settings.redis_url,
        socket_connect_timeout=settings.health_check_timeout_seconds,
        socket_timeout=settings.health_check_timeout_seconds,
    )
    try:
        pong = await asyncio.wait_for(
            client.ping(),
            timeout=settings.health_check_timeout_seconds,
        )
        if pong:
            return DependencyStatus(healthy=True, detail="ok")
        return DependencyStatus(healthy=False, detail="unexpected ping response")
    except (aioredis.RedisError, OSError, TimeoutError) as exc:
        return DependencyStatus(healthy=False, detail=str(exc))
    finally:
        await client.aclose()
