import { useState } from "react";
import {
  Braces,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  ShieldAlert,
  SlidersHorizontal,
  X,
  XCircle,
} from "lucide-react";
import type { ActionResultData, ApprovalRequiredData } from "../../types/stream";

interface HitlApprovalCardProps {
  request: ApprovalRequiredData;
  result: ActionResultData | null;
  isDeciding: boolean;
  onDecision: (
    approved: boolean,
    modifiedPayload?: { qty?: number; warehouse?: string },
  ) => void;
}

export function HitlApprovalCard({
  request,
  result,
  isDeciding,
  onDecision,
}: HitlApprovalCardProps) {
  const [isPayloadOpen, setIsPayloadOpen] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [qty, setQty] = useState<number>(request.payload.qty ?? 1);
  const [warehouse, setWarehouse] = useState<string>(
    request.payload.warehouse ?? "WH-EAST",
  );

  const effectivePayload = {
    ...request.payload,
    qty,
    warehouse,
  };

  const isApproved = result?.status === "approved_executed";
  const isRejected = result?.status === "rejected";

  const borderClass = isApproved
    ? "border-emerald-bright/50"
    : isRejected
      ? "border-danger-bright/50"
      : "border-amber-bright/50";

  const titleText = isApproved
    ? "APPROVED & EXECUTED — Warehouse API Dispatched"
    : isRejected
      ? "ACTION REJECTED — Warehouse API Cancelled"
      : `PENDING APPROVAL — ${request.title}`;

  return (
    <article
      className={`rounded-md border ${borderClass} bg-slate-panel p-5 flex flex-col gap-4 transition-colors duration-state-change`}
      aria-label="Human-in-the-Loop Approval Gate"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-DEFAULT border flex items-center justify-center shrink-0 ${
              isApproved
                ? "bg-light-secondary-container/60 border-emerald-bright/40"
                : isRejected
                  ? "bg-light-error-container/60 border-danger-bright/40"
                  : "bg-light-tertiary-container/60 border-amber-bright/40"
            }`}
          >
            {isApproved ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-bright" aria-hidden="true" />
            ) : isRejected ? (
              <XCircle className="w-4 h-4 text-danger-bright" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-bright" aria-hidden="true" />
            )}
          </div>

          <div className="flex flex-col">
            <h2 className="font-title text-title-sm text-light-on-surface">{titleText}</h2>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {result ? result.message : request.description}
            </span>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-slate-border-strong bg-deep-slate font-mono text-mono-xs text-light-primary">
          <span className="px-1 py-0.5 rounded-sm bg-light-primary-container text-light-on-primary-container">
            {request.method}
          </span>
          <span>{request.endpoint}</span>
        </span>
      </header>

      {/* Collapsible JSON Payload Viewer */}
      <div className="rounded-DEFAULT border border-slate-border bg-deep-slate overflow-hidden">
        <button
          type="button"
          onClick={() => setIsPayloadOpen((prev) => !prev)}
          aria-expanded={isPayloadOpen}
          className="w-full px-3.5 py-2 flex items-center justify-between gap-2 border-b border-slate-border bg-slate-elevated/40 hover:bg-slate-elevated/70 transition-colors duration-state-change"
        >
          <div className="flex items-center gap-2">
            <Braces className="w-3.5 h-3.5 text-light-on-surface-variant" aria-hidden="true" />
            <span className="font-mono text-mono-xs text-light-on-surface-variant">
              Request Payload (X-Idempotency-Key: {request.idempotency_key.slice(0, 18)}...)
            </span>
          </div>
          {isPayloadOpen ? (
            <ChevronDown
              className="w-3.5 h-3.5 text-light-on-surface-variant"
              aria-hidden="true"
            />
          ) : (
            <ChevronUp
              className="w-3.5 h-3.5 text-light-on-surface-variant"
              aria-hidden="true"
            />
          )}
        </button>

        {isPayloadOpen && (
          <div className="p-3.5 overflow-x-auto flex flex-col gap-3">
            <pre className="font-mono text-mono-sm text-light-on-surface leading-relaxed">
              <code>{JSON.stringify(effectivePayload, null, 2)}</code>
            </pre>

            {isEditing && !result && (
              <div className="pt-2 border-t border-slate-border grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-mono-xs text-light-on-surface-variant">
                    qty
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                    className="rounded-sm border border-slate-border-strong bg-slate-panel px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-indigo-glow focus:ring-0"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-mono-xs text-light-on-surface-variant">
                    warehouse
                  </span>
                  <select
                    value={warehouse}
                    onChange={(e) => setWarehouse(e.target.value)}
                    className="rounded-sm border border-slate-border-strong bg-slate-panel px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface focus:border-indigo-glow focus:ring-0"
                  >
                    <option value="WH-EAST">WH-EAST (4 in stock)</option>
                    <option value="WH-CENTRAL">WH-CENTRAL (2 in stock)</option>
                  </select>
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action Buttons or Outcome Banner */}
      {!result ? (
        <footer className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => onDecision(true, { qty, warehouse })}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-DEFAULT bg-emerald-bright text-light-on-secondary font-body text-label-md font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity duration-state-change"
            >
              {isDeciding ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isDeciding ? "Executing API..." : "Approve & Ship"}</span>
            </button>

            <button
              type="button"
              disabled={isDeciding}
              onClick={() => onDecision(false)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-DEFAULT border border-danger-bright text-danger-bright bg-transparent font-body text-label-md hover:bg-light-error-container/30 disabled:opacity-60 transition-colors duration-state-change"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Reject Action</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isDeciding}
            onClick={() => setIsEditing((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-DEFAULT text-light-on-surface-variant hover:text-light-on-surface font-body text-label-md transition-colors duration-state-change"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isEditing ? "Hide parameters" : "Modify parameters"}</span>
          </button>
        </footer>
      ) : (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-DEFAULT px-3.5 py-2.5 border ${
            isApproved
              ? "border-emerald-bright/40 bg-light-secondary-container/40 text-light-secondary"
              : "border-danger-bright/40 bg-light-error-container/40 text-danger-bright"
          }`}
        >
          <div className="flex items-center gap-2">
            {isApproved ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="font-body text-label-md">{result.message}</span>
          </div>
          {result.shipment && (
            <span className="font-mono text-mono-xs">
              key: {String(result.shipment.idempotencyKey ?? "")}
            </span>
          )}
        </div>
      )}
    </article>
  );
}
