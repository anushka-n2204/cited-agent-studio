export type StepStatus = "running" | "completed" | "failed" | "awaiting_approval";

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

export interface ShipmentPayload {
  orderNumber: string;
  recipientName: string;
  sku: string;
  qty: number;
  warehouse: string;
  [key: string]: unknown;
}

export interface ApprovalRequiredData {
  workflow_id: string;
  action_id: string;
  title: string;
  description: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  endpoint: string;
  payload: ShipmentPayload;
  idempotency_key: string;
  required_role: string;
}

export interface ActionResultData {
  workflow_id: string;
  status: "approved_executed" | "rejected";
  message: string;
  shipment: Record<string, unknown> | null;
  actor_sub: string;
  decided_at: string;
}

export interface DoneData {
  workflow_id: string;
  session_id: string;
  total_citations: number;
  awaiting_approval?: boolean;
  finished_at: string;
}

export type SseEvent =
  | { event: "step_update"; data: StepUpdateData }
  | { event: "citation_added"; data: CitationAddedData }
  | { event: "token"; data: TokenData }
  | { event: "approval_required"; data: ApprovalRequiredData }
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
  traceId: string | null;
  approvalRequest: ApprovalRequiredData | null;
  approvalResult: ActionResultData | null;
  isDeciding: boolean;
}
