import assert from "node:assert/strict";
import test from "node:test";
import { createTraceContext } from "./trace.ts";

test("createTraceContext produces valid W3C traceparent headers", () => {
  const ctx = createTraceContext();
  assert.match(ctx.traceId, /^[0-9a-f]{32}$/);
  assert.match(ctx.spanId, /^[0-9a-f]{16}$/);
  assert.equal(ctx.traceparent, `00-${ctx.traceId}-${ctx.spanId}-01`);
});
