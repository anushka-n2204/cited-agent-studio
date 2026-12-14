import {
  SpanKind,
  SpanStatusCode,
  context,
  propagation,
  trace,
  type Context,
  type Span,
} from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { Counter, Registry, collectDefaultMetrics } from "prom-client";
import type { GatewayConfig } from "./config.js";

let sdk: NodeSDK | null = null;
const TRACER_NAME = "cited-gateway-node";

declare module "fastify" {
  interface FastifyRequest {
    otelContext?: Context;
    otelSpan?: Span;
  }
}

export function startGatewayTelemetry(config: GatewayConfig): void {
  if (!config.otelEnabled || sdk) return;

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: "cited-gateway-node",
    }),
    traceExporter: new OTLPTraceExporter({
      url: config.otelTracesEndpoint,
    }),
  });
  sdk.start();
}

export async function stopGatewayTelemetry(): Promise<void> {
  if (!sdk) return;
  const activeSdk = sdk;
  sdk = null;
  await activeSdk.shutdown().catch(() => undefined);
}

/**
 * Inject active W3C traceparent/tracestate headers from the request's OTel span context.
 */
export function injectTraceHeaders(
  headers: Record<string, string>,
  request?: FastifyRequest,
): Record<string, string> {
  const ctx = request?.otelContext ?? context.active();
  propagation.inject(ctx, headers);
  return headers;
}

export function registerGatewayTracing(app: FastifyInstance): void {
  const tracer = trace.getTracer(TRACER_NAME);

  app.addHook("onRequest", async (request) => {
    if (request.url.startsWith("/health/") || request.url === "/metrics") return;

    const parentCtx = propagation.extract(context.active(), request.headers);
    const span = tracer.startSpan(
      `${request.method} ${request.routeOptions?.url ?? request.url}`,
      {
        kind: SpanKind.SERVER,
        attributes: {
          "http.method": request.method,
          "url.path": request.url,
        },
      },
      parentCtx,
    );
    request.otelSpan = span;
    request.otelContext = trace.setSpan(parentCtx, span);
  });

  app.addHook("onResponse", async (request, reply) => {
    const span = request.otelSpan;
    if (!span) return;
    span.setAttribute("http.status_code", reply.statusCode);
    if (reply.statusCode >= 500) {
      span.setStatus({ code: SpanStatusCode.ERROR });
    } else {
      span.setStatus({ code: SpanStatusCode.OK });
    }
    span.end();
  });

  app.addHook("onError", async (request, _reply, error) => {
    const span = request.otelSpan;
    if (!span) return;
    span.recordException(error);
    span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
  });
}

export function registerGatewayMetrics(app: FastifyInstance): void {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });

  const requestCounter = new Counter({
    name: "cited_gateway_http_requests_total",
    help: "Total HTTP requests handled by cited-gateway-node",
    labelNames: ["method", "route", "status_code"] as const,
    registers: [registry],
  });

  app.addHook("onResponse", async (request, reply) => {
    const route = request.routeOptions?.url ?? request.url;
    requestCounter.inc({
      method: request.method,
      route,
      status_code: String(reply.statusCode),
    });
  });

  app.get("/metrics", async (_request, reply) => {
    const body = await registry.metrics();
    return reply.header("Content-Type", registry.contentType).send(body);
  });
}
