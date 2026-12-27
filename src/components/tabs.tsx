import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { PAGE_LAYOUT_CONTAINER_CLASS, PageContainer } from './page-container';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  badge?: ReactNode;
  content: ReactNode;
}

export interface TabsProps<T extends string = string> {
  ariaLabel: string;
  items: readonly TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
  panelClassName?: string;
  sticky?: boolean;
}

export function getNextTabIndex(
  currentIndex: number,
  total: number,
  key: string,
): number | null {
  if (total <= 0) return null;
  if (key === 'ArrowRight') {
    return (currentIndex + 1) % total;
  }
  if (key === 'ArrowLeft') {
    return (currentIndex - 1 + total) % total;
  }
  if (key === 'Home') {
    return 0;
  }
  if (key === 'End') {
    return total - 1;
  }
  return null;
}

export function Tabs<T extends string = string>({
  ariaLabel,
  items,
  activeId,
  onChange,
  className = '',
  panelClassName,
  sticky = false,
}: TabsProps<T>) {
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeItem = items.find((item) => item.id === activeId) ?? items[0];

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const nextIndex = getNextTabIndex(index, items.length, event.key);
    if (nextIndex === null) return;

    event.preventDefault();
    const nextItem = items[nextIndex];
    if (!nextItem) return;
    onChange(nextItem.id);
    tabRefs.current[nextIndex]?.focus();
  }

  const tabButtons = items.map((item, index) => {
    const isSelected = activeItem?.id === item.id;
    const tabId = `${baseId}-tab-${item.id}`;
    const panelId = `${baseId}-panel-${item.id}`;

    return (
      <button
        key={item.id}
        ref={(el) => {
          tabRefs.current[index] = el;
        }}
        id={tabId}
        type="button"
        role="tab"
        aria-selected={isSelected}
        aria-controls={panelId}
        tabIndex={isSelected ? 0 : -1}
        onClick={() => onChange(item.id)}
        onKeyDown={(event) => handleKeyDown(event, index)}
        className={[
          'relative flex-1 min-w-max shrink-0 inline-flex items-center justify-center gap-2 min-h-[44px] py-2.5 px-3 sm:px-4 text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-inset',
          isSelected
            ? 'text-brand font-semibold after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand'
            : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle/60 font-medium',
        ].join(' ')}
      >
        <span>{item.label}</span>
        {item.badge}
      </button>
    );
  });

  if (sticky) {
    const resolvedPanelClass = panelClassName ?? 'print:mt-0';

    return (
      <div className={className}>
        <div className="screen-only sticky top-0 z-10 bg-surface border-b border-border-base">
          <div className={PAGE_LAYOUT_CONTAINER_CLASS}>
            <div
              role="tablist"
              aria-label={ariaLabel}
              className="flex items-stretch w-full overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {tabButtons}
            </div>
          </div>
        </div>

        {activeItem ? (
          <PageContainer>
            <div
              id={`${baseId}-panel-${activeItem.id}`}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-${activeItem.id}`}
              className={resolvedPanelClass}
            >
              {activeItem.content}
            </div>
          </PageContainer>
        ) : null}
      </div>
    );
  }

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="screen-only flex items-stretch w-full border-b border-border-base overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabButtons}
      </div>

      {activeItem ? (
        <div
          id={`${baseId}-panel-${activeItem.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          className={panelClassName ?? 'mt-6'}
        >
          {activeItem.content}
        </div>
      ) : null}
    </div>
  );
}
