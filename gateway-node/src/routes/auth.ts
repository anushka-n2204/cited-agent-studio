import type { FastifyInstance } from "fastify";
import type { JwtAuthService } from "../auth/jwtVerifier.js";
import type { GatewayConfig } from "../config.js";

interface DevTokenBody {
  sub?: string;
  role?: string;
}

export function registerAuthRoutes(
  app: FastifyInstance,
  config: GatewayConfig,
  authService: JwtAuthService,
) {
  app.post<{ Body: DevTokenBody }>("/api/v1/auth/dev-token", async (request, reply) => {
    if (config.authMode !== "dev_jwt") {
      return reply.status(403).send({
        error: "Forbidden",
        message: "Dev token endpoint is disabled when AUTH_MODE=oidc_jwks",
        status: 403,
      });
    }

    const sub = request.body?.sub?.trim() || "dev_admin";
    const role = request.body?.role?.trim() || "dev_admin";
    const token = await authService.issueDevToken(sub, role);

    return reply.send({
      access_token: token,
      token_type: "Bearer",
      sub,
      role,
      auth_mode: config.authMode,
    });
  });
}
