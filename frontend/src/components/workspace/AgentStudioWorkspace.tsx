import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  HelpCircle,
  Loader2,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  Square,
} from "lucide-react";
import type { ChatTurn } from "../../types/stream";
import { CitedMarkdown } from "./CitedMarkdown";
import { ExecutionTimeline } from "./ExecutionTimeline";
import { HitlApprovalCard } from "./HitlApprovalCard";

interface AgentStudioWorkspaceProps {
  sessionId: string;
  sessionTitle: string;
  turns: ChatTurn[];
  isStreaming: boolean;
  activeCitationId: string | null;
  onSendMessage: (query: string) => void;
  onSubmitDecision: (
    turnId: string,
    workflowId: string,
    approved: boolean,
    modifiedPayload?: { qty?: number; warehouse?: string },
  ) => void;
  onStopStream: () => void;
  onResetTurns: () => void;
  onSelectCitation: (citationId: string) => void;
}

const SUGGESTED_PROMPTS = [
  "Customer reported broken item on order #ORD-8821. Check policy, verify inventory, and process replacement.",
  "What is the refund approval policy?",
  "Explain zero-trust API execution and idempotency rules",
];

export function AgentStudioWorkspace({
  sessionId,
  sessionTitle,
  turns,
  isStreaming,
  activeCitationId,
  onSendMessage,
  onSubmitDecision,
  onStopStream,
  onResetTurns,
  onSelectCitation,
}: AgentStudioWorkspaceProps) {
  const [draftQuery, setDraftQuery] = useState("");
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = draftQuery.trim();
    if (!trimmed || isStreaming) return;
    setDraftQuery("");
    onSendMessage(trimmed);
  }

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-deep-slate min-h-0">
      {/* Workspace Sub-Header */}
      <div className="border-b border-slate-border bg-slate-panel/60 px-4 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="px-2 py-0.5 rounded-sm bg-slate-elevated border border-slate-border font-mono text-mono-xs text-light-on-surface-variant shrink-0">
            {sessionId.toUpperCase()}
          </span>
          <h1 className="font-title text-title-sm text-light-on-surface truncate">
            {sessionTitle}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {turns.length > 0 && (
            <button
              type="button"
              onClick={onResetTurns}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-DEFAULT border border-slate-border bg-slate-panel text-light-on-surface-variant hover:text-light-on-surface font-mono text-mono-xs transition-colors duration-state-change"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Conversation & Timeline Feed */}
      <div className="flex-1 overflow-y-auto px-4 lg:px-8 py-6">
        <div className="max-w-3xl mx-auto flex flex-col gap-5">
          {turns.length === 0 ? (
            <section className="rounded-md border border-slate-border bg-slate-panel p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-sm bg-light-primary-container border border-indigo-glow/40 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-light-primary" aria-hidden="true" />
                </div>
                <h2 className="font-title text-title-md text-light-on-surface">
                  Start a Cited Agent Session
                </h2>
              </div>

              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Ask a policy or workflow question below. The frontend consumes{" "}
                <code className="font-mono text-mono-xs px-1.5 py-0.5 rounded-sm bg-slate-elevated border border-slate-border text-light-primary">
                  POST /api/v1/agent/stream
                </code>{" "}
                over <code className="font-mono text-mono-xs">fetch</code> +{" "}
                <code className="font-mono text-mono-xs">ReadableStream</code> to render live steps
                and clickable inline citations.
              </p>

              <div className="flex flex-wrap gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendMessage(prompt)}
                    className="text-left px-3 py-2 rounded-DEFAULT border border-slate-border bg-deep-slate hover:border-indigo-glow/50 hover:bg-light-primary-container/30 font-body text-body-sm text-light-on-surface transition-colors duration-state-change"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            turns.map((turn) => (
              <div key={turn.id} className="flex flex-col gap-4">
                {/* User Message */}
                <div className="flex justify-end">
                  <div className="max-w-2xl rounded-md rounded-tr-sm border border-indigo-glow/30 bg-light-primary-container/50 px-4 py-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-mono text-mono-xs text-light-primary">dev_admin</span>
                      <span className="font-mono text-mono-xs text-light-on-surface-variant tabular-nums">
                        {turn.createdAt}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface text-pretty">
                      {turn.query}
                    </p>
                  </div>
                </div>

                {/* Live Execution Steps Timeline */}
                <ExecutionTimeline steps={turn.steps} isStreaming={turn.isStreaming} />

                {/* Streaming Assistant Answer */}
                <article className="rounded-md border border-slate-border bg-slate-panel p-5 flex flex-col gap-3">
                  <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-sm bg-light-primary-container border border-indigo-glow/40 flex items-center justify-center">
                        <Sparkles className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
                      </div>
                      <span className="font-title text-title-sm text-light-on-surface">
                        Cited Agent
                      </span>
                      {turn.citations.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-sm bg-light-secondary-container/40 border border-emerald-bright/30 font-mono text-mono-xs text-light-secondary">
                          Grounded • {turn.citations.length} Citation
                          {turn.citations.length === 1 ? "" : "s"}
                        </span>
                      )}
                      {turn.isStreaming && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-light-primary-container/60 font-mono text-mono-xs text-light-primary">
                          <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                          <span>Streaming</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 font-mono text-mono-xs text-light-on-surface-variant tabular-nums">
                      {turn.traceId && (
                        <span title={`OpenTelemetry Trace ID: ${turn.traceId}`}>
                          trace:{turn.traceId.slice(0, 8)}
                        </span>
                      )}
                      {turn.workflowId && <span>wf:{turn.workflowId.slice(0, 8)}</span>}
                    </div>
                  </header>

                  {turn.error ? (
                    <div className="rounded-DEFAULT border border-danger-bright/40 bg-light-error-container/40 px-3.5 py-2.5 flex items-center gap-2 text-danger-bright font-body text-body-sm">
                      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{turn.error}</span>
                    </div>
                  ) : turn.answer ? (
                    <CitedMarkdown
                      content={turn.answer}
                      citations={turn.citations}
                      activeCitationId={activeCitationId}
                      onSelectCitation={onSelectCitation}
                    />
                  ) : (
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Executing agent steps...
                    </p>
                  )}
                </article>

                {turn.approvalRequest && (
                  <HitlApprovalCard
                    request={turn.approvalRequest}
                    result={turn.approvalResult}
                    isDeciding={turn.isDeciding}
                    onDecision={(approved, modifiedPayload) =>
                      onSubmitDecision(
                        turn.id,
                        turn.approvalRequest!.workflow_id,
                        approved,
                        modifiedPayload,
                      )
                    }
                  />
                )}
              </div>
            ))
          )}
          <div ref={bottomAnchorRef} />
        </div>
      </div>

      {/* Bottom Input Composer */}
      <div className="border-t border-slate-border bg-deep-slate px-4 lg:px-8 py-3.5">
        <form
          onSubmit={handleSubmit}
          className="max-w-3xl mx-auto flex items-center gap-2 rounded-md border border-slate-border-strong bg-slate-panel px-3 py-2 focus-within:border-indigo-glow transition-colors duration-state-change"
        >
          <button
            type="button"
            aria-label="Attach file"
            className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT text-light-on-surface-variant hover:text-light-on-surface hover:bg-slate-elevated transition-colors duration-state-change shrink-0"
          >
            <Paperclip className="w-4 h-4" aria-hidden="true" />
          </button>

          <input
            type="text"
            value={draftQuery}
            onChange={(event) => setDraftQuery(event.target.value)}
            placeholder="Ask Cited Agent Studio anything..."
            aria-label="Ask Cited Agent Studio"
            className="flex-1 min-w-0 bg-transparent border-none p-1 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0"
          />

          <button
            type="button"
            aria-label="Help and shortcuts"
            className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT text-light-on-surface-variant hover:text-light-on-surface hover:bg-slate-elevated transition-colors duration-state-change shrink-0"
          >
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
          </button>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStopStream}
              aria-label="Stop streaming"
              className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT bg-danger-bright text-light-on-error hover:opacity-90 transition-opacity duration-state-change shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!draftQuery.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT bg-indigo-solid text-light-on-primary hover:opacity-90 disabled:opacity-50 transition-opacity duration-state-change shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
