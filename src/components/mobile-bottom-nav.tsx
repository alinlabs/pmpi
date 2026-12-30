import { ChevronUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { resolveDokumenSectionFromPathname } from '../features/documents/document-group-routing';
import { FloatingPopover } from './floating-popover';
import {
  MAIN_NAV_ITEMS,
  resolveKaryawanSectionFromPathname,
  resolveRegulasiSectionFromPathname,
  type NavGroupKey,
} from './navigation-items';
import { PwaInstallButton } from './pwa-install-button';

export function MobileBottomNav() {
  const { pathname } = useLocation();
  const isDokumenRoute =
    pathname === '/dokumen' || pathname.startsWith('/dokumen/');
  const activeDokumenSection = resolveDokumenSectionFromPathname(pathname);
  const activeKaryawanSection = resolveKaryawanSectionFromPathname(pathname);
  const isKaryawanRoute = activeKaryawanSection !== null;
  const activeRegulasiSection = resolveRegulasiSectionFromPathname(pathname);
  const isRegulasiRoute = activeRegulasiSection !== null;

  const [openMenuKey, setOpenMenuKey] = useState<NavGroupKey | null>(null);
  const dokumenTriggerRef = useRef<HTMLButtonElement | null>(null);
  const karyawanTriggerRef = useRef<HTMLButtonElement | null>(null);
  const regulasiTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setOpenMenuKey(null);
  }, [pathname]);

  const activeGroupItem = openMenuKey
    ? MAIN_NAV_ITEMS.find((item) => item.groupKey === openMenuKey)
    : undefined;
  const activeGroupChildren = activeGroupItem?.children ?? [];
  const activeAnchorRef =
    openMenuKey === 'karyawan'
      ? karyawanTriggerRef
      : openMenuKey === 'regulasi'
        ? regulasiTriggerRef
        : dokumenTriggerRef;
  const activeSection =
    openMenuKey === 'karyawan'
      ? activeKaryawanSection
      : openMenuKey === 'regulasi'
        ? activeRegulasiSection
        : activeDokumenSection;

  return (
    <nav
      aria-label="Navigasi utama seluler"
      className="mobile-bottom-nav screen-only lg:hidden shrink-0 z-30 bg-surface border-t border-border-base pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="h-[var(--mobile-nav-height)] grid grid-cols-5">
        {MAIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          if (item.children && item.children.length > 0 && item.groupKey) {
            const groupKey = item.groupKey;
            const isGroupMenuOpen = openMenuKey === groupKey;
            const isGroupRoute =
              groupKey === 'dokumen'
                ? isDokumenRoute
                : groupKey === 'karyawan'
                  ? isKaryawanRoute
                  : isRegulasiRoute;

            return (
              <li key={item.to} className="h-full">
                <button
                  ref={
                    groupKey === 'karyawan'
                      ? karyawanTriggerRef
                      : groupKey === 'regulasi'
                        ? regulasiTriggerRef
                        : dokumenTriggerRef
                  }
                  type="button"
                  aria-label={item.label}
                  aria-expanded={isGroupMenuOpen}
                  aria-haspopup="menu"
                  data-testid={`mobile-${groupKey}-toggle`}
                  onClick={() =>
                    setOpenMenuKey((prev) =>
                      prev === groupKey ? null : groupKey,
                    )
                  }
                  className={`w-full h-full min-h-[44px] flex flex-col items-center justify-center gap-1 px-0.5 text-[10px] sm:text-[11px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                    isGroupRoute || isGroupMenuOpen
                      ? 'text-brand'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <span className="relative inline-flex items-center justify-center">
                    <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <ChevronUp
                      className={`w-2.5 h-2.5 ml-0.5 transition-transform duration-150 ${
                        isGroupMenuOpen ? 'rotate-180' : ''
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
        open={openMenuKey !== null}
        anchorRef={activeAnchorRef}
        onClose={() => setOpenMenuKey(null)}
        align={openMenuKey === 'dokumen' ? 'start' : 'end'}
        minWidth={224}
        maxWidth={268}
        estimatedHeight={224}
        className="p-1.5"
      >
        {openMenuKey && activeGroupItem ? (
          <div
            role="menu"
            aria-label={`Submenu ${activeGroupItem.label}`}
            data-testid={`mobile-${openMenuKey}-menu`}
            className="space-y-0.5"
          >
            {activeGroupChildren.map((child) => {
              const ChildIcon = child.icon;
              const isChildActive = activeSection === child.section;
              return (
                <Link
                  key={child.to}
                  role="menuitem"
                  to={child.to}
                  onClick={() => setOpenMenuKey(null)}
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
        ) : null}
      </FloatingPopover>

      <PwaInstallButton variant="mobile" />
    </nav>
  );
}
