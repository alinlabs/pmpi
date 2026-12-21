import { ChevronUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { resolveDokumenSectionFromPathname } from '../features/documents/document-group-routing';
import { FloatingPopover } from './floating-popover';
import { MAIN_NAV_ITEMS } from './navigation-items';
import { PwaInstallButton } from './pwa-install-button';

export function MobileBottomNav() {
  const { pathname } = useLocation();
  const isDokumenRoute =
    pathname === '/dokumen' || pathname.startsWith('/dokumen/');
  const activeDokumenSection = resolveDokumenSectionFromPathname(pathname);
  const [dokumenMenuOpen, setDokumenMenuOpen] = useState(false);
  const dokumenTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setDokumenMenuOpen(false);
  }, [pathname]);

  const dokumenNavItem = MAIN_NAV_ITEMS.find((item) => item.to === '/dokumen');
  const dokumenChildren = dokumenNavItem?.children ?? [];

  return (
    <nav
      aria-label="Navigasi utama seluler"
      className="mobile-bottom-nav screen-only lg:hidden shrink-0 z-30 bg-surface border-t border-border-base pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="h-[var(--mobile-nav-height)] grid grid-cols-6">
        {MAIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          if (item.children && item.children.length > 0) {
            return (
              <li key={item.to} className="h-full">
                <button
                  ref={dokumenTriggerRef}
                  type="button"
                  aria-label={item.label}
                  aria-expanded={dokumenMenuOpen}
                  aria-haspopup="menu"
                  data-testid="mobile-dokumen-toggle"
                  onClick={() => setDokumenMenuOpen((prev) => !prev)}
                  className={`w-full h-full min-h-[44px] flex flex-col items-center justify-center gap-1 px-0.5 text-[10px] sm:text-[11px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                    isDokumenRoute || dokumenMenuOpen
                      ? 'text-brand'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <span className="relative inline-flex items-center justify-center">
                    <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <ChevronUp
                      className={`w-2.5 h-2.5 ml-0.5 transition-transform duration-150 ${
                        dokumenMenuOpen ? 'rotate-180' : ''
                      }`}
                      strokeWidth={2.25}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="truncate max-w-full">{item.shortLabel}</span>
                </button>
              </li>
            );
          }

          return (
            <li key={item.to} className="h-full">
              <NavLink
                to={item.to}
                end={item.to === '/'}
                aria-label={item.label}
                className={({ isActive }) =>
                  `h-full min-h-[44px] flex flex-col items-center justify-center gap-1 px-0.5 text-[10px] sm:text-[11px] font-medium transition-colors duration-150 whitespace-nowrap ${
                    isActive ? 'text-brand' : 'text-ink-secondary hover:text-ink'
                  }`
                }
              >
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>

      <FloatingPopover
        open={dokumenMenuOpen}
        anchorRef={dokumenTriggerRef}
        onClose={() => setDokumenMenuOpen(false)}
        align="start"
        minWidth={224}
        maxWidth={268}
        estimatedHeight={176}
        className="p-1.5"
      >
        <div
          role="menu"
          aria-label="Submenu Dokumen"
          data-testid="mobile-dokumen-menu"
          className="space-y-0.5"
        >
          {dokumenChildren.map((child) => {
            const ChildIcon = child.icon;
            const isChildActive = activeDokumenSection === child.section;
            return (
              <Link
                key={child.to}
                role="menuitem"
                to={child.to}
                onClick={() => setDokumenMenuOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 ${
                  isChildActive
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                <ChildIcon
                  className="w-4 h-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{child.label}</span>
              </Link>
            );
          })}
        </div>
      </FloatingPopover>

      <PwaInstallButton variant="mobile" />
    </nav>
  );
}
