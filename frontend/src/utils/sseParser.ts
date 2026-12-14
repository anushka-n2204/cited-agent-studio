import type {
  ApprovalRequiredData,
  CitationAddedData,
  DoneData,
  SseEvent,
  StepUpdateData,
  TokenData,
} from "../types/stream";

export interface SseParseResult {
  events: SseEvent[];
  remainder: string;
}

/**
 * Incrementally parse buffered SSE text into typed events, preserving any
 * incomplete trailing frame in `remainder` for the next ReadableStream chunk.
 */
export function parseSseBuffer(buffer: string): SseParseResult {
  // Normalize CRLF to LF so proxy-rewritten SSE streams parse identically
  const normalized = buffer.replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  const remainder = blocks.pop() ?? "";
  const events: SseEvent[] = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;

    let eventName = "";
    const dataLines: string[] = [];

    for (const line of trimmed.split("\n")) {
      if (line.startsWith(":")) continue; // SSE comment / keep-alive heartbeat
      if (line.startsWith("event:")) {
        eventName = line.slice("event:".length).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice("data:".length).trimStart());
      }
    }

    if (!eventName || dataLines.length === 0) continue;

    const rawJson = dataLines.join("\n");
    const parsed: unknown = JSON.parse(rawJson);

    switch (eventName) {
      case "step_update":
        events.push({ event: "step_update", data: parsed as StepUpdateData });
        break;
      case "citation_added":
        events.push({ event: "citation_added", data: parsed as CitationAddedData });
        break;
      case "token":
        events.push({ event: "token", data: parsed as TokenData });
        break;
      case "approval_required":
        events.push({ event: "approval_required", data: parsed as ApprovalRequiredData });
        break;
      case "done":
        events.push({ event: "done", data: parsed as DoneData });
        break;
      default:
        break;
    }
  }

  return { events, remainder };
}
