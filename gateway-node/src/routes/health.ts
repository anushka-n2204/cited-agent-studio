import type { FastifyInstance } from "fastify";
import type { Redis } from "ioredis";
import type { GatewayConfig } from "../config.js";

async function probeService(url: string): Promise<{ healthy: boolean; detail: string }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    return response.ok
      ? { healthy: true, detail: "ok" }
      : { healthy: false, detail: `HTTP ${response.status}` };
  } catch (err) {
    return {
      healthy: false,
      detail: err instanceof Error ? err.message : "unreachable",
    };
  }
}

export function registerHealthRoutes(
  app: FastifyInstance,
  config: GatewayConfig,
  redis: Redis | null,
) {
  app.get("/health/live", async () => ({
    status: "alive",
    service: "cited-gateway-node",
    auth_mode: config.authMode,
    timestamp: new Date().toISOString(),
  }));

  app.get("/health/ready", async (_request, reply) => {
    let redisStatus: { healthy: boolean; detail: string };
    if (!redis) {
      redisStatus = { healthy: false, detail: "redis disabled" };
    } else {
      try {
        const pong = await redis.ping();
        redisStatus = pong === "PONG" ? { healthy: true, detail: "ok" } : { healthy: false, detail: pong };
      } catch (err) {
        redisStatus = {
          healthy: false,
          detail: err instanceof Error ? err.message : "redis error",
        };
      }
    }

    const [agentPython, coreJava] = await Promise.all([
      probeService(`${config.agentPythonUrl}/health/live`),
      probeService(`${config.coreJavaUrl}/health/live`),
    ]);

    const ready = redisStatus.healthy && agentPython.healthy && coreJava.healthy;
    return reply.status(ready ? 200 : 503).send({
      status: ready ? "ready" : "degraded",
      service: "cited-gateway-node",
      dependencies: {
        redis: redisStatus,
        agent_python: agentPython,
        core_java: coreJava,
      },
      timestamp: new Date().toISOString(),
    });
  });
}
