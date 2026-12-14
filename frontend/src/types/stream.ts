export type StepStatus = "running" | "completed" | "failed";

export interface StepUpdateData {
  step_id: string;
  label: string;
  status: StepStatus;
  detail?: string | null;
}

export interface CitationAddedData {
  id: string;
  title: string;
  source_type: "policy_doc" | "api_record" | "database_view";
  snippet: string;
  url: string;
  confidence: number;
  document_timestamp: string;
}

export interface TokenData {
  content: string;
}

export interface DoneData {
  workflow_id: string;
  session_id: string;
  total_citations: number;
  finished_at: string;
}

export type SseEvent =
  | { event: "step_update"; data: StepUpdateData }
  | { event: "citation_added"; data: CitationAddedData }
  | { event: "token"; data: TokenData }
  | { event: "done"; data: DoneData };

export interface ChatTurn {
  id: string;
  query: string;
  createdAt: string;
  steps: StepUpdateData[];
  citations: CitationAddedData[];
  answer: string;
  isStreaming: boolean;
  error: string | null;
  workflowId: string | null;
}
