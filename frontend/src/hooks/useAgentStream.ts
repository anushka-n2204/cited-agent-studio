import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ChatTurn,
  CitationAddedData,
  SseEvent,
  StepUpdateData,
} from "../types/stream";
import { parseSseBuffer } from "../utils/sseParser";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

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

      // Cancel any previous active stream before starting a new turn
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const turnId = crypto.randomUUID();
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
        },
      ]);
      setIsStreaming(true);

      try {
        const response = await fetch(`${API_BASE_URL}/api/v1/agent/stream`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify({
            query: trimmed,
            session_id: sessionId,
          }),
          signal: controller.signal,
        });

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

        // Flush any final complete frame left at stream EOF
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

  return {
    turns,
    isStreaming,
    sendMessage,
    stopStream,
    resetTurns,
  };
}
