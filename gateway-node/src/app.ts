import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import { Redis } from "ioredis";
import { JwtAuthService } from "./auth/jwtVerifier.js";
import { loadConfig, type GatewayConfig } from "./config.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerProxyRoutes } from "./routes/proxy.js";
import { registerGatewayMetrics, registerGatewayTracing } from "./telemetry.js";

export interface BuildAppOptions {
  config?: GatewayConfig;
  redis?: Redis | null;
  logger?: boolean;
}

export async function buildGatewayApp(options: BuildAppOptions = {}): Promise<{
  app: FastifyInstance;
  redis: Redis | null;
  config: GatewayConfig;
}> {
  const config = options.config ?? loadConfig();
  const redis =
    options.redis !== undefined
      ? options.redis
      : new Redis(config.redisUrl, {
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          lazyConnect: true,
        });

  if (redis && options.redis === undefined) {
    try {
      await redis.connect();
    } catch {
      // Allow gateway boot even if Redis is starting up; readiness probe reports status
    }
  }

  const app = Fastify({
    logger: options.logger ?? true,
  });

  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Idempotency-Key"],
  });

  await app.register(rateLimit, {
    max: config.rateLimitMax,
    timeWindow: config.rateLimitWindow,
    ...(redis && redis.status === "ready" ? { redis } : {}),
    keyGenerator: (request) => request.actor?.sub ?? request.ip,
    allowList: (request) => request.url.startsWith("/health/"),
  });

  const authService = new JwtAuthService(config);

  registerGatewayTracing(app);
  registerGatewayMetrics(app);
  registerHealthRoutes(app, config, redis);
  registerAuthRoutes(app, config, authService);
  registerProxyRoutes(app, config, authService);

  app.addHook("onClose", async () => {
    if (redis && options.redis === undefined) {
      await redis.quit().catch(() => undefined);
    }
  });

  return { app, redis, config };
}
