import type { ReactNode } from 'react';

export interface ErrorStateProps {
  title?: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function ErrorState({
  title = 'Terjadi kendala saat memuat halaman',
  description,
  action,
  className = '',
}: ErrorStateProps) {
  return (
    <section
      role="alert"
      className={`bg-surface border border-border-base rounded-lg px-6 py-8 ${className}`.trim()}
    >
      <h2 className="text-base font-semibold text-danger">{title}</h2>
      <p className="mt-1.5 text-sm text-ink-secondary max-w-xl leading-relaxed">
        {description}
      </p>
      {action ? <div className="mt-5 flex items-center gap-3 flex-wrap">{action}</div> : null}
    </section>
  );
}
