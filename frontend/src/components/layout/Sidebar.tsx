import {
  Bot,
  Database,
  GitBranch,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  ScrollText,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import type { NavSectionId, SessionSummary } from "../../types/workspace";

interface SidebarProps {
  activeSection: NavSectionId;
  activeSessionId: string;
  sessions: SessionSummary[];
  isDesktopCollapsed: boolean;
  isMobileOpen: boolean;
  onSelectSection: (section: NavSectionId) => void;
  onSelectSession: (sessionId: string) => void;
  onToggleDesktopCollapse: () => void;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSectionId;
  label: string;
  Icon: typeof Bot;
}> = [
  { id: "agent-studio", label: "Agent Studio", Icon: Bot },
  { id: "workflows", label: "Workflows", Icon: GitBranch },
  { id: "api-connections", label: "API Connections", Icon: Plug },
  { id: "knowledge-bases", label: "Knowledge Bases", Icon: Database },
  { id: "audit-logs", label: "Audit Logs", Icon: ScrollText },
  { id: "security-rbac", label: "Security & RBAC", Icon: ShieldCheck },
  { id: "settings", label: "Settings", Icon: Settings },
];

export function Sidebar({
  activeSection,
  activeSessionId,
  sessions,
  isDesktopCollapsed,
  isMobileOpen,
  onSelectSection,
  onSelectSession,
  onToggleDesktopCollapse,
  onCloseMobile,
}: SidebarProps) {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-slate-panel">
      {/* Sidebar Header */}
      <div className="px-4 py-3 border-b border-slate-border flex items-center justify-between">
        <span className="font-mono text-mono-xs uppercase tracking-wider text-light-on-surface-variant">
          Workspace
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleDesktopCollapse}
            aria-label="Collapse sidebar"
            className="hidden lg:inline-flex items-center justify-center w-6 h-6 rounded-sm text-light-on-surface-variant hover:text-light-on-surface hover:bg-slate-elevated transition-colors duration-state-change"
          >
            <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation drawer"
            className="lg:hidden inline-flex items-center justify-center w-7 h-7 rounded-sm text-light-on-surface-variant hover:text-light-on-surface hover:bg-slate-elevated transition-colors duration-state-change"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Primary Nav */}
      <nav className="p-3 flex flex-col gap-1" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onSelectSection(id);
                onCloseMobile();
              }}
              aria-current={isActive ? "page" : undefined}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-DEFAULT font-body text-body-sm text-left transition-colors duration-state-change ${
                isActive
                  ? "bg-light-primary-container/60 border border-indigo-glow/30 text-light-on-surface font-medium"
                  : "border border-transparent text-light-on-surface-variant hover:text-light-on-surface hover:bg-slate-elevated"
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${isActive ? "text-light-primary" : ""}`}
                aria-hidden="true"
              />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Sessions */}
      <div className="mt-2 px-3 pt-4 border-t border-slate-border flex flex-col gap-2 overflow-y-auto">
        <div className="px-2 flex items-center justify-between">
          <span className="font-mono text-mono-xs uppercase tracking-wider text-light-on-surface-variant">
            Active Sessions
          </span>
          <span className="font-mono text-mono-xs text-light-on-surface-variant tabular-nums">
            {sessions.length}
          </span>
        </div>

        {sessions.map((session) => {
          const isSelected = session.id === activeSessionId;
          const dotColor =
            session.statusTone === "amber"
              ? "bg-amber-bright"
              : session.statusTone === "emerald"
                ? "bg-emerald-bright"
                : "bg-slate-border-strong";
          const statusColor =
            session.statusTone === "amber"
              ? "text-amber-bright"
              : session.statusTone === "emerald"
                ? "text-light-secondary"
                : "text-light-on-surface-variant";

          return (
            <button
              key={session.id}
              type="button"
              onClick={() => {
                onSelectSession(session.id);
                onSelectSection("agent-studio");
                onCloseMobile();
              }}
              className={`w-full text-left px-3 py-2.5 rounded-DEFAULT border flex flex-col gap-1 transition-colors duration-state-change ${
                isSelected
                  ? "bg-slate-elevated border-indigo-glow/40"
                  : "border-transparent hover:border-slate-border hover:bg-slate-elevated/60"
              }`}
            >
              <span className="font-body text-label-md text-light-on-surface font-medium leading-snug">
                {session.title}
              </span>
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                <span className={`font-mono text-mono-xs ${statusColor}`}>
                  {session.statusLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Model Status */}
      <div className="mt-auto p-3 border-t border-slate-border">
        <div className="rounded-DEFAULT bg-deep-slate border border-slate-border px-3 py-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-bright" />
            <span className="font-mono text-mono-xs text-light-on-surface-variant">
              Orchestrator: FastAPI
            </span>
          </div>
          <span className="font-mono text-mono-xs text-light-on-surface-variant tabular-nums">
            SSE
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      {!isDesktopCollapsed ? (
        <aside
          id="workspace-sidebar"
          aria-label="Workspace navigation"
          className="hidden lg:flex flex-col w-64 shrink-0 border-r border-slate-border bg-slate-panel transition-colors duration-drawer-slide"
        >
          {sidebarBody}
        </aside>
      ) : (
        <button
          type="button"
          onClick={onToggleDesktopCollapse}
          aria-label="Expand navigation sidebar"
          className="hidden lg:inline-flex items-center justify-center w-8 h-8 m-2 rounded-DEFAULT border border-slate-border bg-slate-panel text-light-on-surface-variant hover:text-light-on-surface shrink-0 self-start"
        >
          <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      {/* Mobile Slide-Over Drawer */}
      {isMobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-light-on-surface/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[min(18rem,82dvw)] h-full border-r border-slate-border bg-slate-panel shadow-lg">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
