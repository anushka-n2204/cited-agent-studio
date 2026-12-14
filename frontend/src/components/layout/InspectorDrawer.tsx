import { FileCheck2, ShieldCheck, X } from "lucide-react";

interface InspectorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function InspectorDrawer({ isOpen, onClose }: InspectorDrawerProps) {
  if (!isOpen) return null;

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

      {/* Empty State ready for Step 3.2 */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        <div className="rounded-DEFAULT border border-slate-border bg-deep-slate p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-bright/30 bg-light-secondary-container/40 text-light-secondary font-mono text-mono-xs">
              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
              <span>Inspector Ready</span>
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
            Submit a query in Agent Studio to stream live `citation_added` events. Clicking any
            inline <code className="font-mono text-mono-xs text-light-primary">[1]</code> badge
            will inspect its source excerpt, document timestamp, and confidence score here.
          </p>
        </div>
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
