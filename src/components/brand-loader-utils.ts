export type BrandLoaderVariant = 'fullscreen' | 'page' | 'document' | 'compact';

export interface BrandLoaderMetrics {
  stagePx: number;
  logoPx: number;
  strokeWidth: number;
  viewBoxSize: number;
  center: number;
  radius: number;
  circumference: number;
  primaryDashArray: string;
  secondaryDashArray: string;
  minHeightClass: string;
}

export const DEFAULT_PRINT_PREP_MIN_MS = 180;

export function resolveBrandLoaderMetrics(variant: BrandLoaderVariant): BrandLoaderMetrics {
  const stagePx =
    variant === 'fullscreen'
      ? 84
      : variant === 'document'
        ? 76
        : variant === 'compact'
          ? 56
          : 72;

  const logoPx =
    variant === 'fullscreen'
      ? 46
      : variant === 'document'
        ? 42
        : variant === 'compact'
          ? 30
          : 40;

  const strokeWidth = variant === 'compact' ? 3 : 3.5;
  const viewBoxSize = stagePx;
  const center = viewBoxSize / 2;
  const radius = center - strokeWidth;
  const circumference = Number((2 * Math.PI * radius).toFixed(2));
  const primaryArc = Number((circumference * 0.42).toFixed(2));
  const primaryGap = Number((circumference - primaryArc).toFixed(2));
  const secondaryArc = Number((circumference * 0.24).toFixed(2));
  const secondaryGap = Number((circumference - secondaryArc).toFixed(2));

  const minHeightClass =
    variant === 'fullscreen'
      ? 'min-h-dvh'
      : variant === 'document'
        ? 'min-h-[340px]'
        : variant === 'compact'
          ? 'min-h-[140px]'
          : 'min-h-[260px]';

  return {
    stagePx,
    logoPx,
    strokeWidth,
    viewBoxSize,
    center,
    radius,
    circumference,
    primaryDashArray: `${primaryArc} ${primaryGap}`,
    secondaryDashArray: `${secondaryArc} ${secondaryGap}`,
    minHeightClass,
  };
}

export function shouldRenderInlineLoader(options: {
  printOverlayActive: boolean;
}): boolean {
  return !options.printOverlayActive;
}
