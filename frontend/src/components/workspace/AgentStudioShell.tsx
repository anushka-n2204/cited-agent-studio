import { type FormEvent, useState } from "react";
import { HelpCircle, Paperclip, Send, Sparkles } from "lucide-react";

interface AgentStudioShellProps {
  sessionTitle: string;
}

export function AgentStudioShell({ sessionTitle }: AgentStudioShellProps) {
  const [draftQuery, setDraftQuery] = useState("");
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = draftQuery.trim();
    if (!trimmed) return;
    setSubmittedNotice(trimmed);
    setDraftQuery("");
  }

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-deep-slate">
      {/* Workspace Sub-Header */}
      <div className="border-b border-slate-border bg-slate-panel/60 px-4 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="px-2 py-0.5 rounded-sm bg-slate-elevated border border-slate-border font-mono text-mono-xs text-light-on-surface-variant shrink-0">
            WORKSPACE
          </span>
          <h1 className="font-title text-title-sm text-light-on-surface truncate">
            {sessionTitle}
          </h1>
        </div>
        <span className="font-mono text-mono-xs text-light-on-surface-variant">
          UI Shell Ready • Streaming in Step 3.2
        </span>
      </div>

      {/* Scrollable Workspace Content */}
      <div className="flex-1 overflow-y-auto px-4 lg:px-8 py-6">
        <div className="max-w-3xl mx-auto flex flex-col gap-5">
          <section className="rounded-md border border-slate-border bg-slate-panel p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-sm bg-light-primary-container border border-indigo-glow/40 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-light-primary" aria-hidden="true" />
              </div>
              <h2 className="font-title text-title-md text-light-on-surface">
                Cited Agent Studio Shell
              </h2>
            </div>

            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              This responsive React + TypeScript + Tailwind CSS workspace connects to{" "}
              <code className="font-mono text-mono-xs px-1.5 py-0.5 rounded-sm bg-slate-elevated border border-slate-border text-light-primary">
                POST /api/v1/agent/stream
              </code>{" "}
              in Step 3.2 to render live execution steps, streaming markdown answers, clickable{" "}
              <code className="font-mono text-mono-xs px-1.5 py-0.5 rounded-sm bg-light-primary-container text-light-primary">
                [1]
              </code>{" "}
              citation pills, and the Citation Inspector Drawer.
            </p>

            {submittedNotice && (
              <div className="rounded-DEFAULT border border-indigo-glow/30 bg-light-primary-container/40 px-3.5 py-2.5 flex flex-col gap-1">
                <span className="font-mono text-mono-xs text-light-primary">
                  Draft captured (SSE client hook will execute this in Step 3.2):
                </span>
                <span className="font-body text-body-sm text-light-on-surface">
                  {submittedNotice}
                </span>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Bottom Input Bar */}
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

          <button
            type="submit"
            aria-label="Send message"
            className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT bg-indigo-solid text-light-on-primary hover:opacity-90 transition-opacity duration-state-change shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
