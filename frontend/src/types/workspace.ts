export type NavSectionId =
  | "agent-studio"
  | "workflows"
  | "api-connections"
  | "knowledge-bases"
  | "audit-logs"
  | "security-rbac"
  | "settings";

export interface NavItem {
  id: NavSectionId;
  label: string;
}

export interface SessionSummary {
  id: string;
  title: string;
  statusLabel: string;
  statusTone: "amber" | "emerald" | "neutral";
}
