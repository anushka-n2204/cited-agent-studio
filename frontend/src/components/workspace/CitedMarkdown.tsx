import { Fragment, type ReactNode } from "react";
import type { CitationAddedData } from "../../types/stream";

interface CitedMarkdownProps {
  content: string;
  citations: CitationAddedData[];
  activeCitationId: string | null;
  onSelectCitation: (citationId: string) => void;
}

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[\d+\])/g;

function renderInlineTokens(
  text: string,
  citationsById: Map<string, CitationAddedData>,
  activeCitationId: string | null,
  onSelectCitation: (citationId: string) => void,
): ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-light-on-surface">
          {renderInlineTokens(
            part.slice(2, -2),
            citationsById,
            activeCitationId,
            onSelectCitation,
          )}
        </strong>
      );
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-sm bg-slate-elevated border border-slate-border font-mono text-mono-xs text-light-primary"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    const citeMatch = /^\[(\d+)\]$/.exec(part);
    if (citeMatch) {
      const citationId = citeMatch[1];
      const citation = citationsById.get(citationId);
      const isActive = activeCitationId === citationId;

      if (citation) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectCitation(citationId)}
            title={`${citation.title} (${Math.round(citation.confidence * 100)}% confidence)`}
            aria-label={`Inspect citation ${citationId}: ${citation.title}`}
            className={`inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-sm border font-mono text-mono-xs transition-colors duration-state-change cursor-pointer align-baseline ${
              isActive
                ? "border-indigo-glow bg-indigo-solid text-light-on-primary"
                : "border-indigo-glow/40 bg-light-primary-container/60 text-light-primary hover:border-indigo-glow"
            }`}
          >
            [{citationId}]
          </button>
        );
      }
    }

    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export function CitedMarkdown({
  content,
  citations,
  activeCitationId,
  onSelectCitation,
}: CitedMarkdownProps) {
  const citationsById = new Map(citations.map((c) => [c.id, c]));
  const blocks = content.split(/\n{2,}/);

  return (
    <div className="flex flex-col gap-3 font-body text-body-md text-light-on-surface leading-relaxed text-pretty">
      {blocks.map((block, blockIdx) => {
        const lines = block
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);

        if (lines.length === 0) return null;

        const isOrderedList = lines.every((line) => /^\d+\.\s+/.test(line));
        if (isOrderedList) {
          return (
            <ol key={blockIdx} className="list-decimal pl-5 flex flex-col gap-1.5">
              {lines.map((line, lineIdx) => (
                <li key={lineIdx}>
                  {renderInlineTokens(
                    line.replace(/^\d+\.\s+/, ""),
                    citationsById,
                    activeCitationId,
                    onSelectCitation,
                  )}
                </li>
              ))}
            </ol>
          );
        }

        const isBulletList = lines.every((line) => /^[-*]\s+/.test(line));
        if (isBulletList) {
          return (
            <ul key={blockIdx} className="list-disc pl-5 flex flex-col gap-1.5">
              {lines.map((line, lineIdx) => (
                <li key={lineIdx}>
                  {renderInlineTokens(
                    line.replace(/^[-*]\s+/, ""),
                    citationsById,
                    activeCitationId,
                    onSelectCitation,
                  )}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={blockIdx}>
            {lines.map((line, lineIdx) => (
              <Fragment key={lineIdx}>
                {lineIdx > 0 && <br />}
                {renderInlineTokens(line, citationsById, activeCitationId, onSelectCitation)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
