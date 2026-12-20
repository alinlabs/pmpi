import type { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <section
      className={`bg-surface border border-border-base rounded-lg px-6 py-10 text-center ${className}`.trim()}
    >
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="mt-1.5 text-sm text-ink-secondary max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </section>
  );
}
