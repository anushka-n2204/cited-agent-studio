import { Readable } from "node:stream";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { JwtAuthService } from "../auth/jwtVerifier.js";
import type { GatewayConfig } from "../config.js";
import { injectTraceHeaders } from "../telemetry.js";

function buildUpstreamHeaders(
  request: FastifyRequest,
  rawToken: string,
  actorSub: string,
  actorRole: string,
  extra: Record<string, string> = {},
): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${rawToken}`,
    "X-Actor-Sub": actorSub,
    "X-Actor-Role": actorRole,
    ...extra,
  };
  const incomingTraceparent = request.headers.traceparent;
  if (typeof incomingTraceparent === "string" && incomingTraceparent.trim()) {
    headers.traceparent = incomingTraceparent.trim();
  }
  return injectTraceHeaders(headers, request);
}

export function registerProxyRoutes(
  app: FastifyInstance,
  config: GatewayConfig,
  authService: JwtAuthService,
) {
  const requireAuth = authService.createPreHandler();

  // 1. SSE Streaming Proxy -> agent-python
  app.post(
    "/api/v1/agent/stream",
    { preHandler: requireAuth },
    async (request, reply) => {
      const actor = request.actor!;
      const controller = new AbortController();
      request.raw.on("close", () => controller.abort());

      const bodyObj =
        request.body && typeof request.body === "object"
          ? (request.body as Record<string, unknown>)
          : {};

      const upstream = await fetch(`${config.agentPythonUrl}/api/v1/agent/stream`, {
        method: "POST",
        headers: buildUpstreamHeaders(
          request,
          actor.rawToken,
          actor.sub,
          actor.role,
          {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
        ),
        body: JSON.stringify({
          ...bodyObj,
          actor_sub: actor.sub,
          actor_role: actor.role,
        }),
        signal: controller.signal,
      });

      if (!upstream.ok || !upstream.body) {
        const errText = await upstream.text();
        return reply.status(upstream.status).send({
          error: "Upstream Error",
          detail: errText,
        });
      }

      reply.hijack();
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
        "X-Forwarded-Actor": actor.sub,
      });

      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as import("node:stream/web").ReadableStream,
      );
      nodeStream.on("error", () => {
        if (!reply.raw.writableEnded) reply.raw.end();
      });
      nodeStream.pipe(reply.raw);
    },
  );

  // 2. HITL Decision Proxy -> agent-python
  app.post<{ Params: { workflowId: string } }>(
    "/api/v1/agent/workflows/:workflowId/decision",
    { preHandler: requireAuth },
    async (request, reply) => {
      const actor = request.actor!;
      const bodyObj =
        request.body && typeof request.body === "object"
          ? (request.body as Record<string, unknown>)
          : {};

      const upstream = await fetch(
        `${config.agentPythonUrl}/api/v1/agent/workflows/${encodeURIComponent(request.params.workflowId)}/decision`,
        {
          method: "POST",
          headers: buildUpstreamHeaders(
            request,
            actor.rawToken,
            actor.sub,
            actor.role,
            { "Content-Type": "application/json" },
          ),
          body: JSON.stringify({
            ...bodyObj,
            actor_sub: actor.sub,
            actor_role: actor.role,
          }),
        },
      );

      const text = await upstream.text();
      return reply
        .status(upstream.status)
        .header("Content-Type", upstream.headers.get("content-type") ?? "application/json")
        .send(text);
    },
  );

  // 3. Enterprise Core Read Proxy -> core-java (Orders & Inventory)
  app.get<{ Params: { orderNumber: string } }>(
    "/api/v1/orders/:orderNumber",
    { preHandler: requireAuth },
    async (request, reply) => {
      const actor = request.actor!;
      const upstream = await fetch(
        `${config.coreJavaUrl}/api/v1/orders/${encodeURIComponent(request.params.orderNumber)}`,
        {
          headers: buildUpstreamHeaders(
            request,
            actor.rawToken,
            actor.sub,
            actor.role,
          ),
        },
      );
      const text = await upstream.text();
      return reply
        .status(upstream.status)
        .header("Content-Type", upstream.headers.get("content-type") ?? "application/json")
        .send(text);
    },
  );

  app.get(
    "/api/v1/inventory",
    { preHandler: requireAuth },
    async (request, reply) => {
      const actor = request.actor!;
      const queryObj = request.query as Record<string, string | undefined>;
      const qs = queryObj.sku ? `?sku=${encodeURIComponent(queryObj.sku)}` : "";
      const upstream = await fetch(`${config.coreJavaUrl}/api/v1/inventory${qs}`, {
        headers: buildUpstreamHeaders(
          request,
          actor.rawToken,
          actor.sub,
          actor.role,
        ),
      });
      const text = await upstream.text();
      return reply
        .status(upstream.status)
        .header("Content-Type", upstream.headers.get("content-type") ?? "application/json")
        .send(text);
    },
  );
}
