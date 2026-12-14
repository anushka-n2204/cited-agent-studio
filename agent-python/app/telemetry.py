"""OpenTelemetry distributed tracing & Prometheus metrics instrumentation for agent-python."""

from fastapi import FastAPI
from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from prometheus_fastapi_instrumentator import Instrumentator

from app.config import Settings

_telemetry_configured = False


def current_trace_id(fallback: str) -> str:
    """Return the active 32-char W3C trace ID, or `fallback` when tracing is inactive."""
    span = trace.get_current_span()
    ctx = span.get_span_context()
    if ctx and ctx.is_valid:
        return format(ctx.trace_id, "032x")
    return fallback


def configure_telemetry(app: FastAPI, settings: Settings) -> None:
    """Attach OpenTelemetry OTLP trace exporter, HTTPX propagation, and `/metrics` endpoint."""
    global _telemetry_configured

    # Expose Prometheus /metrics endpoint regardless of OTLP exporter state
    Instrumentator(excluded_handlers=["/metrics"]).instrument(app).expose(
        app,
        endpoint="/metrics",
        include_in_schema=False,
    )

    if not settings.otel_enabled:
        return

    if not _telemetry_configured:
        resource = Resource.create({"service.name": settings.app_name})
        provider = TracerProvider(resource=resource)
        provider.add_span_processor(
            BatchSpanProcessor(OTLPSpanExporter(endpoint=settings.otel_traces_endpoint))
        )
        trace.set_tracer_provider(provider)
        HTTPXClientInstrumentor().instrument()
        _telemetry_configured = True

    FastAPIInstrumentor.instrument_app(app, excluded_urls="/health/live,/health/ready,/metrics")
