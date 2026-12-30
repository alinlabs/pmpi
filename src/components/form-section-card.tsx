import { useId, type ReactNode } from 'react';

/**
 * Garis gradasi identitas form perusahaan (biru #0A44D1 di kiri ke merah #F40101 di kanan).
 */
export const FORM_CARD_GRADIENT_LINE_CLASS =
  'h-1 w-full bg-[linear-gradient(90deg,#0A44D1_0%,#F40101_100%)]';

export const FORM_SECTION_CARD_SHELL_CLASS =
  'relative min-w-0 w-full bg-surface border border-border-base rounded-lg overflow-hidden';

export const FORM_CARD_TITLE_CLASS =
  'text-[15px] sm:text-base font-bold uppercase tracking-wide text-ink';

export interface FormSectionCardProps {
  title?: string;
  mobileTitle?: string;
  headerExtra?: ReactNode;
  headerOnly?: boolean;
  inlineHeader?: boolean;
  headerExtraClassName?: string;
  as?: 'section' | 'fieldset';
  ariaLabel?: string;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

export function FormSectionCard({
  title,
  mobileTitle,
  headerExtra,
  headerOnly = false,
  inlineHeader = false,
  headerExtraClassName,
  as = 'section',
  ariaLabel,
  className = '',
  bodyClassName = 'space-y-4',
  children,
}: FormSectionCardProps) {
  const headingId = useId();
  const stacksExtraOnMobile = Boolean(
    headerExtra &&
      (!inlineHeader || (headerExtraClassName ?? '').includes('w-full')),
  );
  const keepInlineOnMobile = Boolean(headerExtra && !stacksExtraOnMobile);

  const resolvedHeaderExtraClass =
    headerExtraClassName ??
    (title
      ? keepInlineOnMobile
        ? 'flex items-center justify-end gap-2 flex-wrap sm:flex-nowrap shrink-0'
        : 'flex items-center justify-center sm:justify-end gap-2 flex-wrap sm:flex-nowrap shrink-0'
      : 'w-full min-w-0');
  const headerLayoutClass = keepInlineOnMobile
    ? 'flex flex-row flex-nowrap items-center justify-between gap-2 sm:gap-3'
    : 'flex flex-col sm:flex-row sm:items-center justify-between gap-3';
  const titleWrapperClass = keepInlineOnMobile
    ? headerExtraClassName
      ? 'min-w-0 shrink text-left'
      : 'min-w-0 flex-1 text-left'
    : headerExtraClassName
      ? 'min-w-0 w-full sm:w-auto sm:shrink-0 text-center sm:text-left'
      : 'min-w-0 w-full sm:flex-1 text-center sm:text-left';
  const content = (
    <>
      <div
        aria-hidden="true"
        data-testid="form-card-gradient-line"
        className={FORM_CARD_GRADIENT_LINE_CLASS}
      />
      <div className={`p-5 sm:p-6 ${bodyClassName}`.trim()}>
        {title || headerExtra ? (
          <div
            className={`${headerOnly ? '' : 'pb-3 border-b border-border-base '}${headerLayoutClass}`.trim()}
          >
            {title ? (
              <div className={titleWrapperClass}>
                <h2 id={headingId} className={FORM_CARD_TITLE_CLASS}>
                  {mobileTitle ? (
                    <>
                      <span className="sm:hidden">{mobileTitle}</span>
                      <span className="hidden sm:inline">{title}</span>
                    </>
                  ) : (
                    title
                  )}
                </h2>
              </div>
            ) : null}
            {headerExtra ? (
              <div className={resolvedHeaderExtraClass}>{headerExtra}</div>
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
