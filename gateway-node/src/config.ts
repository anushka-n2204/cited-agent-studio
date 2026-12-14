import "dotenv/config";

export type AuthMode = "dev_jwt" | "oidc_jwks";

export interface GatewayConfig {
  host: string;
  port: number;
  redisUrl: string;
  agentPythonUrl: string;
  coreJavaUrl: string;
  corsOrigins: string[];
  rateLimitMax: number;
  rateLimitWindow: string;
  authMode: AuthMode;
  jwtDevSecret: string;
  oidcJwksUri: string;
  oidcIssuer: string;
  oidcAudience: string;
  otelEnabled: boolean;
  otelTracesEndpoint: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  const authModeRaw = (env.AUTH_MODE ?? "dev_jwt").trim();
  const authMode: AuthMode = authModeRaw === "oidc_jwks" ? "oidc_jwks" : "dev_jwt";

  const corsOrigins = (env.CORS_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    host: env.HOST ?? "0.0.0.0",
    port: Number(env.PORT ?? 4000),
    redisUrl: env.REDIS_URL ?? "redis://localhost:6379",
    agentPythonUrl: (env.AGENT_PYTHON_URL ?? "http://127.0.0.1:8000").replace(/\/$/, ""),
    coreJavaUrl: (env.CORE_JAVA_URL ?? "http://127.0.0.1:8081").replace(/\/$/, ""),
    corsOrigins,
    rateLimitMax: Number(env.RATE_LIMIT_MAX ?? 60),
    rateLimitWindow: env.RATE_LIMIT_WINDOW ?? "1 minute",
    authMode,
    jwtDevSecret: env.JWT_DEV_SECRET ?? "cited-agent-local-dev-secret-change-in-prod",
    oidcJwksUri: env.OIDC_JWKS_URI ?? "",
    oidcIssuer: env.OIDC_ISSUER ?? "",
    oidcAudience: env.OIDC_AUDIENCE ?? "",
    otelEnabled: (env.OTEL_ENABLED ?? "true").toLowerCase() !== "false",
    otelTracesEndpoint:
      env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT ?? "http://127.0.0.1:4318/v1/traces",
  };
}
