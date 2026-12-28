import { BrandLoader } from './brand-loader';
import {
  shouldRenderInlineLoader,
  type BrandLoaderVariant,
} from './brand-loader-utils';
import { useIsPrintLoadingActive } from '../pdf-generator/print-loading-context';

export interface LoadingStateProps {
  label?: string;
  sublabel?: string;
  rows?: number;
  variant?: BrandLoaderVariant;
  className?: string;
}

export function LoadingState({
  label = 'Memuat data...',
  sublabel,
  rows = 3,
  variant,
  className = '',
}: LoadingStateProps) {
  const printOverlayActive = useIsPrintLoadingActive();
  if (!shouldRenderInlineLoader({ printOverlayActive })) {
    return null;
  }

  const resolvedVariant: BrandLoaderVariant =
    variant ?? (rows <= 3 ? 'compact' : 'page');

  return (
    <div className={`bg-transparent ${className}`.trim()}>
      <BrandLoader
        variant={resolvedVariant}
        label={label}
        sublabel={sublabel}
        testId="loading-state-brand"
      />
    </div>
  );
}
