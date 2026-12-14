"""FastAPI application entrypoint for the AI Agent Orchestration Service."""

from fastapi import FastAPI

from app.config import get_settings
from app.routers import health


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    settings = get_settings()

    application = FastAPI(
        title="Cited Agent Studio - AI Orchestration Service",
        description="Stateful AI agent orchestrator with cited SSE streaming and HITL support.",
        version=settings.app_version,
    )

    application.include_router(health.router)

    @application.get("/", tags=["meta"])
    async def root() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "environment": settings.app_env,
        }

    return application


app = create_app()
