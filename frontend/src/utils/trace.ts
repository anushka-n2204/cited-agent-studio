export interface TraceContext {
  traceId: string;
  spanId: string;
  traceparent: string;
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Generate a W3C Trace Context `traceparent` header originating in the browser client.
 * Format: `00-<32-hex-trace-id>-<16-hex-span-id>-01`
 */
export function createTraceContext(): TraceContext {
  const traceId = randomHex(16);
  const spanId = randomHex(8);
  return {
    traceId,
    spanId,
    traceparent: `00-${traceId}-${spanId}-01`,
  };
}
