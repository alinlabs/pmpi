import type { ReactNode } from 'react';

/**
 * Shared horizontal container class used by AppHeader, PageContainer, Tabs, and
 * BottomAction so left and right page edges fill the layout area with equal
 * horizontal padding across all viewports.
 */
export const PAGE_LAYOUT_CONTAINER_CLASS = 'w-full px-4 sm:px-6 lg:px-8';

export interface PageContainerProps {
  children: ReactNode;
  className?: string;
}

export function PageContainer({
  children,
  className = '',
}: PageContainerProps) {
  return (
    <div
      className={`print-container ${PAGE_LAYOUT_CONTAINER_CLASS} py-6 sm:py-8 ${className}`.trim()}
    >
      {children}
    </div>
  );
}
