import { useCallback, useEffect, useMemo, useState } from "react";
import { InspectorDrawer } from "./components/layout/InspectorDrawer";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { AgentStudioWorkspace } from "./components/workspace/AgentStudioWorkspace";
import { SectionPlaceholder } from "./components/workspace/SectionPlaceholder";
import { useAgentStream } from "./hooks/useAgentStream";
import type { CitationAddedData } from "./types/stream";
import type { NavSectionId, SessionSummary } from "./types/workspace";

const SECTION_META: Record<
  NavSectionId,
  { label: string; description: string; milestoneHint: string }
> = {
  "agent-studio": {
    label: "Agent Studio",
    description: "Real-time cited agent execution workspace.",
    milestoneHint: "Active workspace.",
  },
  workflows: {
    label: "Workflows",
    description: "Multi-step LangGraph orchestrations with Human-in-the-Loop gates.",
    milestoneHint: "Connects to LangGraph workflows in Step 4 and HITL gates in Step 6.",
  },
  "api-connections": {
    label: "API Connections",
    description: "Authenticated enterprise domain endpoints and idempotency contracts.",
    milestoneHint: "Connects to the Java Spring Boot core microservice in Step 5.",
  },
  "knowledge-bases": {
    label: "Knowledge Bases",
    description: "Enterprise policy document chunks and pgvector embeddings.",
    milestoneHint: "Connects to the pgvector ingestion pipeline in Step 4.1.",
  },
  "audit-logs": {
    label: "Audit Logs",
    description: "Immutable trace ledger of prompts, citations, and HITL decisions.",
    milestoneHint: "Backed by PostgreSQL audit.audit_logs and OpenTelemetry in Step 7.1.",
  },
  "security-rbac": {
    label: "Security & RBAC",
    description: "OAuth 2.0 / OIDC On-Behalf-Of identity propagation and write-action policies.",
    milestoneHint: "Connects to the Node.js API Gateway & JWT forwarding in Step 6.2.",
  },
  settings: {
    label: "Settings",
    description: "LLM provider endpoints, model selection, and environment preferences.",
    milestoneHint: "Supports cloud and on-premises OpenAI-compatible endpoints.",
  },
};

const INITIAL_SESSIONS: SessionSummary[] = [
  {
    id: "sess-refund",
    title: "Policy Query — Refund & Escalation",
    statusLabel: "Live SSE Active",
    statusTone: "emerald",
  },
  {
    id: "sess-ord-8821",
    title: "Incident #ORD-8821 — Replacement",
    statusLabel: "HITL Preview (Step 6)",
    statusTone: "amber",
  },
];

export function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>("agent-studio");
  const [activeSessionId, setActiveSessionId] = useState<string>(INITIAL_SESSIONS[0].id);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isInspectorOpen, setIsInspectorOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [activeCitationId, setActiveCitationId] = useState<string | null>(null);

  const handleCitationReceived = useCallback((citation: CitationAddedData) => {
    setActiveCitationId((prev) => prev ?? citation.id);
  }, []);

  const { turns, isStreaming, sendMessage, submitDecision, stopStream, resetTurns } =
    useAgentStream(handleCitationReceived);

  // Gather unique citations across the current session turns (preserving latest metadata)
  const allCitations = useMemo(() => {
    const map = new Map<string, CitationAddedData>();
    for (const turn of turns) {
      for (const citation of turn.citations) {
        map.set(citation.id, citation);
      }
    }
    return Array.from(map.values());
  }, [turns]);

  const handleSelectCitation = useCallback((citationId: string) => {
    setActiveCitationId(citationId);
    setIsInspectorOpen(true);
  }, []);

  const handleReset = useCallback(() => {
    resetTurns();
    setActiveCitationId(null);
  }, [resetTurns]);

  // Close mobile overlays on Escape key
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setIsMobileNavOpen(false);
      if (window.innerWidth < 1024) {
        setIsInspectorOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const activeSession =
    INITIAL_SESSIONS.find((s) => s.id === activeSessionId) ?? INITIAL_SESSIONS[0];
  const sectionInfo = SECTION_META[activeSection];

  return (
    <div className="min-h-dvh h-dvh flex flex-col bg-deep-slate text-light-on-surface overflow-hidden">
      <TopBar
        activeSectionLabel={sectionInfo.label}
        citationCount={allCitations.length}
        isStreaming={isStreaming}
        isMobileNavOpen={isMobileNavOpen}
        isInspectorOpen={isInspectorOpen}
        onToggleMobileNav={() => setIsMobileNavOpen((prev) => !prev)}
        onToggleInspector={() => setIsInspectorOpen((prev) => !prev)}
      />

      <div className="flex-1 flex min-h-0 relative">
        <Sidebar
          activeSection={activeSection}
          activeSessionId={activeSessionId}
          sessions={INITIAL_SESSIONS}
          isDesktopCollapsed={isDesktopSidebarCollapsed}
          isMobileOpen={isMobileNavOpen}
          onSelectSection={setActiveSection}
          onSelectSession={setActiveSessionId}
          onToggleDesktopCollapse={() => setIsDesktopSidebarCollapsed((prev) => !prev)}
          onCloseMobile={() => setIsMobileNavOpen(false)}
        />

        <main className="flex-1 min-w-0 flex flex-col min-h-0">
          {activeSection === "agent-studio" ? (
            <AgentStudioWorkspace
              sessionId={activeSession.id}
              sessionTitle={activeSession.title}
              turns={turns}
              isStreaming={isStreaming}
              activeCitationId={activeCitationId}
              onSendMessage={(query) => void sendMessage(query, activeSession.id)}
              onSubmitDecision={(turnId, workflowId, approved, modifiedPayload) =>
                void submitDecision(turnId, workflowId, approved, modifiedPayload)
              }
              onStopStream={stopStream}
              onResetTurns={handleReset}
              onSelectCitation={handleSelectCitation}
            />
          ) : (
            <SectionPlaceholder
              title={sectionInfo.label}
              description={sectionInfo.description}
              milestoneHint={sectionInfo.milestoneHint}
            />
          )}
        </main>

        <InspectorDrawer
          isOpen={isInspectorOpen}
          citations={allCitations}
          activeCitationId={activeCitationId}
          onSelectCitation={handleSelectCitation}
          onClose={() => setIsInspectorOpen(false)}
        />
      </div>
    </div>
  );
}

export default App;
