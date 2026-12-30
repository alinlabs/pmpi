import { ArrowLeft } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { resolveEsignAppPaths } from '../../features/esign/esign-verify-helpers';
import { resolvePortalHomeHref } from '../../features/pwa/site-domain';

export interface EsignStandaloneHeaderProps {
  title: string;
  subtitle?: string;
  activePage: 'verify' | 'history';
}

/**
 * Dedicated header-only chrome for standalone e-sign pages (/sign, /verify & /history).
 * Fluid full-width with balanced horizontal padding; deliberately omits sidebar and bottom nav.
 */
export function EsignStandaloneHeader({
  title,
  subtitle,
  activePage,
}: EsignStandaloneHeaderProps) {
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : undefined;

  const { historyPath } = useMemo(
    () => resolveEsignAppPaths(undefined, currentOrigin),
    [currentOrigin],
  );

  const portalHome = useMemo(
    () => resolvePortalHomeHref(currentOrigin),
    [currentOrigin],
  );

  return (
    <header className="sticky top-0 z-30 border-b border-border-base bg-surface/95 backdrop-blur-sm">
      <div className="w-full px-5 sm:px-10 lg:px-16 xl:px-24 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {activePage === 'verify' ? (
            <div className="flex items-center gap-2.5 shrink-0">
              <img
                src="/gambar/logo-1x1.webp"
                alt="Logo PT PMPI"
                width={32}
                height={32}
                className="w-8 h-8 object-contain shrink-0"
              />
            </div>
          ) : (
            <Link
              to={historyPath}
              className="flex items-center gap-2.5 shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              aria-label="HR PMPI E-Sign"
            >
              <img
                src="/gambar/logo-1x1.webp"
                alt="Logo PT PMPI"
                width={32}
                height={32}
                className="w-8 h-8 object-contain shrink-0"
              />
            </Link>
          )}
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-semibold text-ink truncate leading-tight">
              {title}
            </h1>
            {subtitle ? (
              <p className="hidden sm:block text-xs text-ink-muted truncate leading-tight mt-0.5">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>

        {activePage !== 'verify' ? (
          <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0" aria-label="Navigasi E-Sign">
            {portalHome.external ? (
              <a
                href={portalHome.href}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-base bg-surface hover:bg-surface-subtle hover:border-border-strong px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-ink-secondary hover:text-ink transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Portal HR PMPI</span>
                <span className="sm:hidden">Portal</span>
              </a>
            ) : (
              <Link
                to={portalHome.href}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-base bg-surface hover:bg-surface-subtle hover:border-border-strong px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-ink-secondary hover:text-ink transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Portal HR PMPI</span>
                <span className="sm:hidden">Portal</span>
              </Link>
            )}
          </nav>
        ) : null}
      </div>
    </header>
  );
}
