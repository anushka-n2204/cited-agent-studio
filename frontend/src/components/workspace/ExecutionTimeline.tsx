import { useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
} from "lucide-react";
import type { StepUpdateData } from "../../types/stream";

interface ExecutionTimelineProps {
  steps: StepUpdateData[];
  isStreaming: boolean;
}

export function ExecutionTimeline({ steps, isStreaming }: ExecutionTimelineProps) {
  const [isPipelineOpen, setIsPipelineOpen] = useState(true);
  const [expandedStepIds, setExpandedStepIds] = useState<Set<string>>(() => new Set());

  if (steps.length === 0) return null;

  const completedCount = steps.filter((s) => s.status === "completed").length;
  const hasFailed = steps.some((s) => s.status === "failed");
  const isAwaitingApproval = steps.some((s) => s.status === "awaiting_approval");

  const summaryText = hasFailed
    ? `${completedCount}/${steps.length} Done • Rejected / Failed`
    : isAwaitingApproval
      ? `${completedCount}/${steps.length} Done • Awaiting Approval`
      : isStreaming
        ? `${completedCount}/${steps.length} Done • Running`
        : `${completedCount}/${steps.length} Done • Completed`;

  const summaryBadgeClass = hasFailed
    ? "bg-light-error-container/50 border-danger-bright/40 text-danger-bright"
    : isAwaitingApproval
      ? "bg-light-tertiary-container/60 border-amber-bright/40 text-amber-bright"
      : isStreaming
        ? "bg-light-primary-container/60 border-indigo-glow/40 text-light-primary"
        : "bg-light-secondary-container/50 border-emerald-bright/40 text-light-secondary";

  function toggleStep(stepId: string) {
    setExpandedStepIds((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return next;
    });
  }

  return (
    <section
      className="rounded-md border border-slate-border bg-slate-panel overflow-hidden"
      aria-label="Live Execution Pipeline"
    >
      <button
        type="button"
        onClick={() => setIsPipelineOpen((prev) => !prev)}
        aria-expanded={isPipelineOpen}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-slate-elevated/60 hover:bg-slate-elevated transition-colors duration-state-change text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <Activity className="w-4 h-4 text-emerald-bright shrink-0" aria-hidden="true" />
          <span className="font-title text-title-sm text-light-on-surface">
            Execution Pipeline
          </span>
          <span
            className={`px-2 py-0.5 rounded-full border font-mono text-mono-xs tabular-nums ${summaryBadgeClass}`}
          >
            {summaryText}
          </span>
        </div>
        {isPipelineOpen ? (
          <ChevronDown
            className="w-4 h-4 text-light-on-surface-variant shrink-0"
            aria-hidden="true"
          />
        ) : (
          <ChevronUp
            className="w-4 h-4 text-light-on-surface-variant shrink-0"
            aria-hidden="true"
          />
        )}
      </button>

      {isPipelineOpen && (
        <div className="divide-y divide-slate-border border-t border-slate-border">
          {steps.map((step, index) => {
            const isExpanded = expandedStepIds.has(step.step_id);

            let icon = (
              <Loader2
                className="w-4 h-4 text-indigo-glow animate-spin shrink-0"
                aria-hidden="true"
              />
            );
            let metaColor = "text-light-primary";
            if (step.status === "completed") {
              icon = (
                <CheckCircle2
                  className="w-4 h-4 text-emerald-bright shrink-0"
                  aria-hidden="true"
                />
              );
              metaColor = "text-light-secondary";
            } else if (step.status === "awaiting_approval") {
              icon = (
                <AlertTriangle
                  className="w-4 h-4 text-amber-bright animate-pulse-dot shrink-0"
                  aria-hidden="true"
                />
              );
              metaColor = "text-amber-bright";
            } else if (step.status === "failed") {
              icon = (
                <AlertCircle
                  className="w-4 h-4 text-danger-bright shrink-0"
                  aria-hidden="true"
                />
              );
              metaColor = "text-danger-bright";
            }

            return (
              <div key={step.step_id} className="bg-slate-panel">
                <button
                  type="button"
                  onClick={() => toggleStep(step.step_id)}
                  aria-expanded={isExpanded}
                  className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-elevated/50 transition-colors duration-state-change text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {icon}
                    <span className="font-mono text-mono-xs text-light-on-surface-variant tabular-nums">
                      0{index + 1}
                    </span>
                    <span className="font-body text-body-sm font-medium text-light-on-surface">
                      {step.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`font-mono text-mono-xs tabular-nums ${metaColor}`}>
                      {step.detail ?? step.status}
                    </span>
                    {isExpanded ? (
                      <ChevronUp
                        className="w-3.5 h-3.5 text-light-on-surface-variant shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <ChevronDown
                        className="w-3.5 h-3.5 text-light-on-surface-variant shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-border bg-deep-slate px-4 py-2.5 font-mono text-mono-xs text-light-on-surface-variant flex flex-wrap gap-x-6 gap-y-1">
                    <span>
                      step_id: <strong className="text-light-on-surface">{step.step_id}</strong>
                    </span>
                    <span>
                      status: <strong className="text-light-on-surface">{step.status}</strong>
                    </span>
                    {step.detail && (
                      <span>
                        detail: <strong className="text-light-on-surface">{step.detail}</strong>
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
