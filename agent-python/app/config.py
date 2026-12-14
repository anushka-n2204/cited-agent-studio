"""Application configuration loaded via environment variables."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed runtime settings for the FastAPI orchestration service."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "cited-agent-python"
    app_env: str = "local"
    app_version: str = "0.1.0"
    app_port: int = 8000

    # Local defaults align with deploy/docker-compose.yml
    database_url: str = (
        "postgresql://cited_agent:cited_agent_dev_pass@localhost:5433/cited_agent_studio"
    )
    redis_url: str = "redis://localhost:6379/0"
    health_check_timeout_seconds: float = 2.0
    stream_token_delay_seconds: float = 0.02
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
