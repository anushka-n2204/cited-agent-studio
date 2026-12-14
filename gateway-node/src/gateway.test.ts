import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { buildGatewayApp } from "./app.js";
import { loadConfig } from "./config.js";

test("gateway health live works and protected routes reject missing Bearer JWT", async () => {
  const config = loadConfig({
    ...process.env,
    AUTH_MODE: "dev_jwt",
    JWT_DEV_SECRET: "test-secret-key-minimum-32-chars-long",
  });
  const { app } = await buildGatewayApp({ config, redis: null, logger: false });

  try {
    const liveRes = await app.inject({ method: "GET", url: "/health/live" });
    assert.equal(liveRes.statusCode, 200);
    assert.equal(liveRes.json().service, "cited-gateway-node");

    const unauthRes = await app.inject({
      method: "POST",
      url: "/api/v1/agent/stream",
      payload: { query: "test" },
    });
    assert.equal(unauthRes.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("gateway issues dev JWT, enforces rate limit, and forwards OBO headers", async () => {
  const receivedHeaders: Record<string, string | string[] | undefined>[] = [];
  const mockUpstream = createServer((req, res) => {
    receivedHeaders.push(req.headers);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ orderNumber: "ORD-8821", ok: true }));
  });

  await new Promise<void>((resolve) => mockUpstream.listen(0, "127.0.0.1", resolve));
  const address = mockUpstream.address();
  const upstreamPort = typeof address === "object" && address ? address.port : 0;

  const config = loadConfig({
    ...process.env,
    AUTH_MODE: "dev_jwt",
    JWT_DEV_SECRET: "test-secret-key-minimum-32-chars-long",
    CORE_JAVA_URL: `http://127.0.0.1:${upstreamPort}`,
    RATE_LIMIT_MAX: "3",
    RATE_LIMIT_WINDOW: "1 minute",
  });

  const { app } = await buildGatewayApp({ config, redis: null, logger: false });

  try {
    const tokenRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/dev-token",
      payload: { sub: "alice", role: "ops_supervisor" },
    });
    assert.equal(tokenRes.statusCode, 200);
    const token = tokenRes.json().access_token as string;
    assert.ok(token.length > 20);

    // Requests 2 and 3 succeed and forward OBO headers; request 4 hits rate limit (max=3)
    const ok1 = await app.inject({
      method: "GET",
      url: "/api/v1/orders/ORD-8821",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(ok1.statusCode, 200);
    assert.equal(receivedHeaders[0]?.["x-actor-sub"], "alice");
    assert.equal(receivedHeaders[0]?.["x-actor-role"], "ops_supervisor");
    assert.equal(receivedHeaders[0]?.authorization, `Bearer ${token}`);

    const ok2 = await app.inject({
      method: "GET",
      url: "/api/v1/orders/ORD-8821",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(ok2.statusCode, 200);

    const limited = await app.inject({
      method: "GET",
      url: "/api/v1/orders/ORD-8821",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(limited.statusCode, 429);
  } finally {
    await app.close();
    mockUpstream.close();
  }
});
