import { useState } from 'react';
import {
  resolveBrandLoaderMetrics,
  type BrandLoaderVariant,
} from './brand-loader-utils';

export interface BrandLoaderProps {
  label?: string;
  sublabel?: string;
  variant?: BrandLoaderVariant;
  className?: string;
  testId?: string;
}

export function BrandLoader({
  label = 'Memuat...',
  sublabel: _sublabel,
  variant = 'page',
  className = '',
  testId = 'brand-loader',
}: BrandLoaderProps) {
  const [logoError, setLogoError] = useState(false);
  const metrics = resolveBrandLoaderMetrics(variant);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
      data-testid={testId}
      data-loader-variant={variant}
      className={`screen-only flex items-center justify-center select-none ${metrics.minHeightClass} ${
        variant === 'fullscreen' ? 'bg-page px-6' : 'bg-transparent px-4 py-6'
      } ${className}`.trim()}
    >
      <div
        className="relative inline-flex items-center justify-center shrink-0 bg-transparent"
        style={{ width: metrics.stagePx, height: metrics.stagePx }}
      >
        <svg
          width={metrics.stagePx}
          height={metrics.stagePx}
          viewBox={`0 0 ${metrics.viewBoxSize} ${metrics.viewBoxSize}`}
          fill="none"
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
        >
          {/* Secondary crimson red orbiting loading arc */}
          <circle
            cx={metrics.center}
            cy={metrics.center}
            r={metrics.radius}
            stroke="#dc2626"
            strokeOpacity={0.92}
            strokeWidth={metrics.strokeWidth}
            strokeLinecap="round"
            strokeDasharray={metrics.secondaryDashArray}
            className="pmpi-orbit-ccw origin-center"
          />

          {/* Primary portal blue orbiting loading arc */}
          <circle
            cx={metrics.center}
            cy={metrics.center}
            r={metrics.radius}
            stroke="#2563eb"
            strokeWidth={metrics.strokeWidth}
            strokeLinecap="round"
            strokeDasharray={metrics.primaryDashArray}
            className="pmpi-orbit-cw origin-center"
          />
        </svg>

        <div
          className="relative rounded-full bg-transparent flex items-center justify-center overflow-hidden"
          style={{
            width: metrics.stagePx - metrics.strokeWidth * 4,
            height: metrics.stagePx - metrics.strokeWidth * 4,
          }}
        >
          {!logoError ? (
            <img
              src="/gambar/logo-1x1.webp"
              alt="Logo PT PMPI"
              width={metrics.logoPx}
              height={metrics.logoPx}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              style={{ width: metrics.logoPx, height: metrics.logoPx }}
              className="object-contain pointer-events-none"
            />
          ) : (
            <span className="text-xs font-bold tracking-tight text-brand">
              PMPI
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
