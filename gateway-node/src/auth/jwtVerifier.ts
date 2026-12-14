import type { FastifyReply, FastifyRequest } from "fastify";
import { SignJWT, createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { GatewayConfig } from "../config.js";

export interface AuthenticatedActor {
  sub: string;
  role: string;
  rawToken: string;
  claims: JWTPayload;
}

declare module "fastify" {
  interface FastifyRequest {
    actor?: AuthenticatedActor;
  }
}

function extractRole(claims: JWTPayload): string {
  if (typeof claims.role === "string" && claims.role.trim()) {
    return claims.role.trim();
  }
  // Support Keycloak realm_access.roles claim shape
  const realmAccess = claims.realm_access as { roles?: unknown } | undefined;
  if (realmAccess && Array.isArray(realmAccess.roles)) {
    const preferred = realmAccess.roles.find(
      (r): r is string =>
        typeof r === "string" && ["dev_admin", "ops_supervisor", "admin"].includes(r),
    );
    if (preferred) return preferred;
    const first = realmAccess.roles.find((r): r is string => typeof r === "string");
    if (first) return first;
  }
  return "viewer";
}

export class JwtAuthService {
  private readonly config: GatewayConfig;
  private readonly devSecretBytes: Uint8Array;
  private readonly remoteJwks: ReturnType<typeof createRemoteJWKSet> | null;

  constructor(config: GatewayConfig) {
    this.config = config;
    this.devSecretBytes = new TextEncoder().encode(config.jwtDevSecret);
    this.remoteJwks =
      config.authMode === "oidc_jwks" && config.oidcJwksUri
        ? createRemoteJWKSet(new URL(config.oidcJwksUri))
        : null;
  }

  async issueDevToken(sub = "dev_admin", role = "dev_admin"): Promise<string> {
    if (this.config.authMode !== "dev_jwt") {
      throw new Error("Dev token issuance is disabled when AUTH_MODE=oidc_jwks");
    }
    return new SignJWT({ role, scope: "agent:stream workflow:approve" })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject(sub)
      .setIssuer("cited-agent-studio-dev")
      .setAudience("cited-agent-studio")
      .setIssuedAt()
      .setExpirationTime("2h")
      .sign(this.devSecretBytes);
  }

  async verifyBearerToken(token: string): Promise<AuthenticatedActor> {
    let payload: JWTPayload;

    if (this.config.authMode === "oidc_jwks") {
      if (!this.remoteJwks) {
        throw new Error("OIDC_JWKS_URI is not configured");
      }
      const verified = await jwtVerify(token, this.remoteJwks, {
        issuer: this.config.oidcIssuer || undefined,
        audience: this.config.oidcAudience || undefined,
      });
      payload = verified.payload;
    } else {
      const verified = await jwtVerify(token, this.devSecretBytes, {
        algorithms: ["HS256"],
      });
      payload = verified.payload;
    }

    const sub = typeof payload.sub === "string" && payload.sub.trim() ? payload.sub : "unknown";
    const role = extractRole(payload);

    return {
      sub,
      role,
      rawToken: token,
      claims: payload,
    };
  }

  createPreHandler() {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return reply.status(401).send({
          error: "Unauthorized",
          message: "Missing or invalid Authorization Bearer token",
          status: 401,
        });
      }

      const token = authHeader.slice("Bearer ".length).trim();
      if (!token) {
        return reply.status(401).send({
          error: "Unauthorized",
          message: "Empty Bearer token",
          status: 401,
        });
      }

      try {
        request.actor = await this.verifyBearerToken(token);
      } catch {
        return reply.status(401).send({
          error: "Unauthorized",
          message: "Invalid or expired JWT token",
          status: 401,
        });
      }
    };
  }
}
