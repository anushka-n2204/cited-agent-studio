import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ActionResultData,
  ChatTurn,
  CitationAddedData,
  SseEvent,
  StepUpdateData,
} from "../types/stream";
import { parseSseBuffer } from "../utils/sseParser";
import { createTraceContext } from "../utils/trace";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
let cachedBearerToken: string | null = import.meta.env.VITE_AUTH_TOKEN ?? null;

async function getBearerToken(): Promise<string> {
  if (cachedBearerToken) return cachedBearerToken;

  const response = await fetch(`${API_BASE_URL}/api/v1/auth/dev-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sub: "dev_admin", role: "dev_admin" }),
  });
  if (!response.ok) {
    throw new Error(`Failed to obtain gateway session token (${response.status})`);
  }
  const data = (await response.json()) as { access_token: string };
  cachedBearerToken = data.access_token;
  return cachedBearerToken;
}

function upsertStep(steps: StepUpdateData[], incoming: StepUpdateData): StepUpdateData[] {
  const existingIndex = steps.findIndex((s) => s.step_id === incoming.step_id);
  if (existingIndex === -1) {
    return [...steps, incoming];
  }
  const updated = [...steps];
  updated[existingIndex] = incoming;
  return updated;
}

function upsertCitation(
  citations: CitationAddedData[],
  incoming: CitationAddedData,
): CitationAddedData[] {
  if (citations.some((c) => c.id === incoming.id)) {
    return citations.map((c) => (c.id === incoming.id ? incoming : c));
  }
  return [...citations, incoming];
}

export interface UseAgentStreamResult {
  turns: ChatTurn[];
  isStreaming: boolean;
  sendMessage: (query: string, sessionId?: string) => Promise<void>;
  submitDecision: (
    turnId: string,
    workflowId: string,
    approved: boolean,
    modifiedPayload?: { qty?: number; warehouse?: string },
  ) => Promise<void>;
  stopStream: () => void;
  resetTurns: () => void;
}

export function useAgentStream(
  onCitationReceived?: (citation: CitationAddedData) => void,
): UseAgentStreamResult {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const stopStream = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setTurns((prev) =>
      prev.map((turn) => (turn.isStreaming ? { ...turn, isStreaming: false } : turn)),
    );
  }, []);

  const resetTurns = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setTurns([]);
  }, []);

  const applyEventToTurn = useCallback(
    (turnId: string, sseEvent: SseEvent) => {
      if (sseEvent.event === "citation_added") {
        onCitationReceived?.(sseEvent.data);
      }

      setTurns((prev) =>
        prev.map((turn) => {
          if (turn.id !== turnId) return turn;

          switch (sseEvent.event) {
            case "step_update":
              return { ...turn, steps: upsertStep(turn.steps, sseEvent.data) };
            case "citation_added":
              return { ...turn, citations: upsertCitation(turn.citations, sseEvent.data) };
            case "token":
              return { ...turn, answer: turn.answer + sseEvent.data.content };
            case "approval_required":
              return {
                ...turn,
                approvalRequest: sseEvent.data,
                workflowId: sseEvent.data.workflow_id,
              };
            case "done":
              return {
                ...turn,
                isStreaming: false,
                workflowId: sseEvent.data.workflow_id,
              };
            default:
              return turn;
          }
        }),
      );
    },
    [onCitationReceived],
  );

  const sendMessage = useCallback(
    async (query: string, sessionId?: string) => {
      const trimmed = query.trim();
      if (!trimmed) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const turnId = crypto.randomUUID();
      const traceCtx = createTraceContext();
      const createdAt = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      setTurns((prev) => [
        ...prev,
        {
          id: turnId,
          query: trimmed,
          createdAt,
          steps: [],
          citations: [],
          answer: "",
          isStreaming: true,
          error: null,
          workflowId: null,
          traceId: traceCtx.traceId,
          approvalRequest: null,
          approvalResult: null,
          isDeciding: false,
        },
      ]);
      setIsStreaming(true);

      try {
        const token = await getBearerToken();
        const response = await fetch(`${API_BASE_URL}/api/v1/agent/stream`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
            Authorization: `Bearer ${token}`,
            traceparent: traceCtx.traceparent,
          },
          body: JSON.stringify({
            query: trimmed,
            session_id: sessionId,
          }),
          signal: controller.signal,
        });

        if (response.status === 401) {
          cachedBearerToken = null;
        }
        if (!response.ok) {
          throw new Error(`Stream request failed (${response.status} ${response.statusText})`);
        }
        if (!response.body) {
          throw new Error("Response body stream is unavailable in this browser.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const { events, remainder } = parseSseBuffer(buffer);
          buffer = remainder;

          for (const sseEvent of events) {
            applyEventToTurn(turnId, sseEvent);
          }
        }

        buffer += decoder.decode();
        if (buffer.trim()) {
          const { events } = parseSseBuffer(`${buffer}\n\n`);
          for (const sseEvent of events) {
            applyEventToTurn(turnId, sseEvent);
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message = err instanceof Error ? err.message : "Failed to stream agent response.";
        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === turnId ? { ...turn, isStreaming: false, error: message } : turn,
          ),
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setIsStreaming(false);
          setTurns((prev) =>
            prev.map((turn) => (turn.id === turnId ? { ...turn, isStreaming: false } : turn)),
          );
        }
      }
    },
    [applyEventToTurn],
  );

  const submitDecision = useCallback(
    async (
      turnId: string,
      workflowId: string,
      approved: boolean,
      modifiedPayload?: { qty?: number; warehouse?: string },
    ) => {
      setTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, isDeciding: true, error: null } : t)),
      );

      try {
        const token = await getBearerToken();
        const traceCtx = createTraceContext();
        const response = await fetch(
          `${API_BASE_URL}/api/v1/agent/workflows/${encodeURIComponent(workflowId)}/decision`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
              traceparent: traceCtx.traceparent,
            },
            body: JSON.stringify({
              approved,
              actor_sub: "dev_admin",
              actor_role: "dev_admin",
              modified_payload: modifiedPayload ?? null,
            }),
          },
        );

        if (response.status === 401) {
          cachedBearerToken = null;
        }
        if (!response.ok) {
          const detailText = await response.text();
          throw new Error(`Decision request failed (${response.status}): ${detailText}`);
        }

        const result = (await response.json()) as ActionResultData;

        setTurns((prev) =>
          prev.map((turn) => {
            if (turn.id !== turnId) return turn;
            const nextSteps = upsertStep(turn.steps, {
              step_id: "human_approval",
              label: "Dispatch Shipment API (HITL Gate)",
              status: result.status === "approved_executed" ? "completed" : "failed",
              detail:
                result.status === "approved_executed"
                  ? `Approved by ${result.actor_sub}`
                  : `Rejected by ${result.actor_sub}`,
            });
            return {
              ...turn,
              isDeciding: false,
              approvalResult: result,
              steps: nextSteps,
            };
          }),
        );
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to submit HITL decision.";
        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === turnId ? { ...turn, isDeciding: false, error: message } : turn,
          ),
        );
      }
    },
    [],
  );

  return {
    turns,
    isStreaming,
    sendMessage,
    submitDecision,
    stopStream,
    resetTurns,
  };
}
