import { ChevronDown, ExternalLink, FileCheck2, ShieldCheck, X } from "lucide-react";
import type { CitationAddedData } from "../../types/stream";

interface InspectorDrawerProps {
  isOpen: boolean;
  citations: CitationAddedData[];
  activeCitationId: string | null;
  onSelectCitation: (citationId: string) => void;
  onClose: () => void;
}

export function InspectorDrawer({
  isOpen,
  citations,
  activeCitationId,
  onSelectCitation,
  onClose,
}: InspectorDrawerProps) {
  if (!isOpen) return null;

  const activeCitation =
    citations.find((c) => c.id === activeCitationId) ?? citations[0] ?? null;
  const relatedCitations = activeCitation
    ? citations.filter((c) => c.id !== activeCitation.id)
    : [];

  const content = (
    <div className="flex flex-col h-full bg-slate-panel">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileCheck2 className="w-4 h-4 text-light-primary" aria-hidden="true" />
          <h2 className="font-title text-title-sm text-light-on-surface">
            Citation Inspector
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Citation Inspector"
          className="inline-flex items-center justify-center w-7 h-7 rounded-DEFAULT border border-slate-border bg-deep-slate text-light-on-surface-variant hover:text-light-on-surface hover:border-slate-border-strong transition-colors duration-state-change"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      {citations.length > 0 && (
        <div
          className="px-4 pt-2 border-b border-slate-border flex items-center gap-1.5 overflow-x-auto"
          role="tablist"
          aria-label="Citation Sources"
        >
          {citations.map((citation) => {
            const isSelected = activeCitation?.id === citation.id;
            return (
              <button
                key={citation.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectCitation(citation.id)}
                className={`px-3 py-2 border-b-2 font-mono text-mono-xs whitespace-nowrap transition-colors duration-state-change ${
                  isSelected
                    ? "border-indigo-glow text-light-on-surface"
                    : "border-transparent text-light-on-surface-variant hover:text-light-on-surface"
                }`}
              >
                Source [{citation.id}]
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        {!activeCitation ? (
          <div className="rounded-DEFAULT border border-slate-border bg-deep-slate p-4 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-bright/30 bg-light-secondary-container/40 text-light-secondary font-mono text-mono-xs">
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                <span>Inspector Ready</span>
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              Submit a query in Agent Studio to stream live{" "}
              <code className="font-mono text-mono-xs">citation_added</code> events. Clicking any
              inline <code className="font-mono text-mono-xs text-light-primary">[1]</code> badge
              displays its verified excerpt, timestamp, and confidence score here.
            </p>
          </div>
        ) : (
          <>
            {/* Source Metadata */}
            <div className="rounded-DEFAULT border border-slate-border bg-deep-slate p-3.5 flex flex-col gap-2.5">
              <span className="font-title text-title-sm text-light-on-surface leading-snug">
                {activeCitation.title}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-bright/30 bg-light-secondary-container/40 text-light-secondary font-mono text-mono-xs">
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  <span>
                    Confidence: {Math.round(activeCitation.confidence * 100)}% • Grounded
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-sm bg-slate-elevated border border-slate-border font-mono text-mono-xs text-light-on-surface-variant">
                  {activeCitation.source_type}
                </span>
              </div>
              <div className="flex flex-col gap-1 pt-1 border-t border-slate-border font-mono text-mono-xs text-light-on-surface-variant">
                <span className="inline-flex items-center gap-1 text-light-primary break-all">
                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  {activeCitation.url}
                </span>
                <span>Updated: {activeCitation.document_timestamp}</span>
              </div>
            </div>

            {/* Verified Source Excerpt */}
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-mono-xs uppercase tracking-wider text-light-on-surface-variant">
                Verified Source Excerpt
              </span>
              <blockquote className="rounded-DEFAULT border border-indigo-glow/30 bg-slate-elevated/70 p-4 font-mono text-mono-sm text-light-on-surface leading-relaxed text-pretty">
                "{activeCitation.snippet}"
              </blockquote>
            </div>

            {/* Related Citations */}
            {relatedCitations.length > 0 && (
              <div className="pt-2 border-t border-slate-border flex flex-col gap-2.5">
                <span className="font-mono text-mono-xs uppercase tracking-wider text-light-on-surface-variant">
                  Related Citations
                </span>
                <div className="flex flex-col gap-2">
                  {relatedCitations.map((rel) => (
                    <details
                      key={rel.id}
                      className="rounded-DEFAULT border border-slate-border bg-deep-slate overflow-hidden"
                    >
                      <summary className="px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer list-none hover:bg-slate-elevated/50 transition-colors duration-state-change">
                        <span className="font-body text-body-sm font-medium text-light-on-surface">
                          Source [{rel.id}]: {rel.title}
                        </span>
                        <ChevronDown
                          className="w-3.5 h-3.5 text-light-on-surface-variant shrink-0"
                          aria-hidden="true"
                        />
                      </summary>
                      <div className="border-t border-slate-border px-3 py-2.5 flex flex-col gap-2 bg-slate-panel/40">
                        <p className="font-mono text-mono-xs text-light-on-surface-variant">
                          {rel.snippet}
                        </p>
                        <button
                          type="button"
                          onClick={() => onSelectCitation(rel.id)}
                          className="self-start font-mono text-mono-xs text-light-primary hover:underline"
                        >
                          Inspect Source [{rel.id}] →
                        </button>
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Docked Right Pane */}
      <aside
        aria-label="Citation Inspector"
        className="hidden lg:flex flex-col w-96 shrink-0 border-l border-slate-border bg-slate-panel"
      >
        {content}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      <div
        className="lg:hidden fixed inset-0 z-40 flex justify-end"
        role="dialog"
        aria-modal="true"
        aria-label="Citation Inspector"
      >
        <div
          className="fixed inset-0 bg-light-on-surface/30 backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />
        <aside className="relative z-10 w-full sm:w-96 h-full border-l border-slate-border bg-slate-panel shadow-lg">
          {content}
        </aside>
      </div>
    </>
  );
}
