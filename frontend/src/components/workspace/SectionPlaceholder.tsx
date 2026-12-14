interface SectionPlaceholderProps {
  title: string;
  description: string;
  milestoneHint: string;
}

export function SectionPlaceholder({
  title,
  description,
  milestoneHint,
}: SectionPlaceholderProps) {
  return (
    <div className="flex-1 min-w-0 overflow-y-auto p-4 lg:p-6 bg-deep-slate">
      <div className="max-w-4xl mx-auto flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-light-on-surface">{title}</h1>
          <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
            {description}
          </p>
        </div>

        <section className="rounded-md border border-slate-border bg-slate-panel p-5 flex flex-col gap-2">
          <span className="self-start px-2.5 py-0.5 rounded-full border border-indigo-glow/30 bg-light-primary-container/50 font-mono text-mono-xs text-light-primary">
            Planned Module
          </span>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            {milestoneHint}
          </p>
        </section>
      </div>
    </div>
  );
}
