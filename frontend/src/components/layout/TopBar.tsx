import { Bell, BookOpenCheck, ChevronRight, PanelLeft, Search } from "lucide-react";

interface TopBarProps {
  activeSectionLabel: string;
  citationCount: number;
  isStreaming: boolean;
  isMobileNavOpen: boolean;
  isInspectorOpen: boolean;
  onToggleMobileNav: () => void;
  onToggleInspector: () => void;
}

export function TopBar({
  activeSectionLabel,
  citationCount,
  isStreaming,
  isMobileNavOpen,
  isInspectorOpen,
  onToggleMobileNav,
  onToggleInspector,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-border bg-slate-panel px-3 lg:px-5 py-2.5 flex items-center justify-between gap-3">
      {/* Left: Mobile Nav Trigger + Brand + Status Badge */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileNav}
          aria-label="Toggle navigation sidebar"
          aria-expanded={isMobileNavOpen}
          aria-controls="workspace-sidebar"
          className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT border border-slate-border bg-slate-elevated text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
        >
          <PanelLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-DEFAULT bg-light-primary-container border border-indigo-glow/40 flex items-center justify-center shrink-0">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-light-primary"
              aria-hidden="true"
            >
              <circle cx="12" cy="5" r="2.5" />
              <circle cx="5" cy="18" r="2.5" />
              <circle cx="19" cy="18" r="2.5" />
              <path d="M10.8 7.2 6.2 15.8" />
              <path d="M13.2 7.2 17.8 15.8" />
              <path d="M7.5 18h9" />
            </svg>
          </div>
          <span className="font-title text-title-sm text-light-on-surface tracking-tight whitespace-nowrap">
            Cited Agent Studio
          </span>
        </div>

        <span
          role="status"
          className={`hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded-full border font-body text-label-sm shrink-0 ${
            isStreaming
              ? "border-indigo-glow/40 bg-light-primary-container/60 text-light-primary"
              : "border-emerald-bright/30 bg-light-secondary-container/40 text-light-secondary"
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full animate-pulse-dot ${
              isStreaming ? "bg-indigo-solid" : "bg-emerald-bright"
            }`}
          />
          <span className="whitespace-nowrap">
            {isStreaming ? "Agent: Streaming SSE..." : "Agent: Ready • Local Stack"}
          </span>
        </span>
      </div>

      {/* Center: Breadcrumb + Environment Pill */}
      <div className="hidden xl:flex flex-1 min-w-0 items-center justify-center gap-2 px-2">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 font-body text-body-sm text-light-on-surface-variant min-w-0"
        >
          <span className="shrink-0">Workspace</span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="text-light-on-surface font-medium truncate">{activeSectionLabel}</span>
        </nav>
        <span
          role="status"
          className="inline-flex items-center px-2.5 py-1 rounded-sm border border-slate-border-strong bg-slate-elevated text-indigo-glow font-mono text-mono-xs shrink-0"
        >
          [LOCAL • dev_admin]
        </span>
      </div>

      {/* Right: Token Meter, Search, Notifications, Inspector Toggle, Avatar */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-DEFAULT border border-slate-border bg-deep-slate">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-mono-xs text-light-on-surface-variant tabular-nums whitespace-nowrap">
              Context Ready
            </span>
            <div className="w-24 h-1.5 rounded-full bg-slate-border overflow-hidden">
              <div className="h-full w-1/4 rounded-full bg-indigo-glow" />
            </div>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-DEFAULT border border-slate-border bg-deep-slate text-light-on-surface-variant focus-within:border-indigo-glow/60 transition-colors duration-state-change">
          <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search sessions and logs"
            placeholder="Search..."
            className="w-20 2xl:w-28 bg-transparent border-none p-0 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0"
          />
          <kbd className="hidden 2xl:inline-block px-1 py-0.5 rounded-sm bg-slate-elevated border border-slate-border font-mono text-mono-xs text-light-on-surface-variant">
            ⌘K
          </kbd>
        </div>

        <button
          type="button"
          aria-label="Notifications"
          className="relative inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT border border-slate-border bg-deep-slate text-light-on-surface-variant hover:text-light-on-surface hover:border-slate-border-strong transition-colors duration-state-change"
        >
          <Bell className="w-4 h-4" aria-hidden="true" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-bright" />
        </button>

        <button
          type="button"
          onClick={onToggleInspector}
          aria-label={isInspectorOpen ? "Close Citation Inspector" : "Open Citation Inspector"}
          aria-expanded={isInspectorOpen}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-DEFAULT border border-slate-border bg-slate-elevated text-light-on-surface font-body text-label-sm hover:border-indigo-glow/50 transition-colors duration-state-change"
        >
          <BookOpenCheck className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
          <span className="hidden sm:inline">Citations ({citationCount})</span>
        </button>

        <button
          type="button"
          aria-label="User profile dev_admin"
          className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-indigo-solid text-light-on-primary font-mono text-mono-xs font-semibold border border-indigo-glow/50"
        >
          DA
        </button>
      </div>
    </header>
  );
}
