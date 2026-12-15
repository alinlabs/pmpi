import { useId, type ReactNode } from 'react';

/**
 * Garis gradasi identitas form perusahaan (biru #0A44D1 di kiri ke merah #F40101 di kanan).
 */
export const FORM_CARD_GRADIENT_LINE_CLASS =
  'h-1 w-full bg-[linear-gradient(90deg,#0A44D1_0%,#F40101_100%)]';

export const FORM_SECTION_CARD_SHELL_CLASS =
  'relative min-w-0 w-full bg-surface border border-border-base rounded-lg overflow-hidden';

export const FORM_CARD_TITLE_CLASS =
  'text-base font-bold uppercase tracking-wide text-ink';

export interface FormSectionCardProps {
  title?: string;
  description?: string;
  headerExtra?: ReactNode;
  as?: 'section' | 'fieldset';
  ariaLabel?: string;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

export function FormSectionCard({
  title,
  description,
  headerExtra,
  as = 'section',
  ariaLabel,
  className = '',
  bodyClassName = 'space-y-4',
  children,
}: FormSectionCardProps) {
  const headingId = useId();
  const content = (
    <>
      <div
        aria-hidden="true"
        data-testid="form-card-gradient-line"
        className={FORM_CARD_GRADIENT_LINE_CLASS}
      />
      <div className={`p-5 sm:p-6 ${bodyClassName}`.trim()}>
        {title || description || headerExtra ? (
          <div className="pb-3 border-b border-border-base flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              {title ? (
                <h2 id={headingId} className={FORM_CARD_TITLE_CLASS}>
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p className="text-xs text-ink-secondary leading-relaxed">{description}</p>
              ) : null}
            </div>
            {headerExtra ? (
              <div className="flex items-center justify-between sm:justify-end gap-3 flex-wrap shrink-0">
                {headerExtra}
              </div>
            ) : null}
          </div>
        ) : null}
        {children}
      </div>
    </>
  );

  const wrapperClass = `${FORM_SECTION_CARD_SHELL_CLASS} ${className}`.trim();

  if (as === 'fieldset') {
    return (
      <fieldset
        aria-label={ariaLabel}
        aria-labelledby={!ariaLabel && title ? headingId : undefined}
        className={wrapperClass}
      >
        {content}
      </fieldset>
    );
  }

  return (
    <section
      aria-label={ariaLabel}
      aria-labelledby={!ariaLabel && title ? headingId : undefined}
      className={wrapperClass}
    >
      {content}
    </section>
  );
}
