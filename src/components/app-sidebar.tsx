import { ChevronDown, Settings, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { resolveDokumenSectionFromPathname } from '../features/documents/document-group-routing';
import {
  COMPANY_NAME,
  MAIN_NAV_ITEMS,
  resolveKaryawanSectionFromPathname,
  resolveRegulasiSectionFromPathname,
  type NavGroupKey,
} from './navigation-items';
import { PwaInstallButton } from './pwa-install-button';

export interface AppSidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface SidebarContentProps {
  idPrefix: string;
  isMobileDrawer: boolean;
  onNavigate?: () => void;
  onClose?: () => void;
}

function SidebarContent({
  idPrefix,
  isMobileDrawer,
  onNavigate,
  onClose,
}: SidebarContentProps) {
  const { pathname } = useLocation();
  const isDokumenRoute =
    pathname === '/dokumen' || pathname.startsWith('/dokumen/');
  const activeDokumenSection = resolveDokumenSectionFromPathname(pathname);
  const activeKaryawanSection = resolveKaryawanSectionFromPathname(pathname);
  const isKaryawanRoute = activeKaryawanSection !== null;
  const activeRegulasiSection = resolveRegulasiSectionFromPathname(pathname);
  const isRegulasiRoute = activeRegulasiSection !== null;

  const [openGroups, setOpenGroups] = useState<Record<NavGroupKey, boolean>>({
    dokumen: isDokumenRoute,
    karyawan: isKaryawanRoute,
    regulasi: isRegulasiRoute,
  });

  useEffect(() => {
    setOpenGroups((prev) => {
      let changed = false;
      const next = { ...prev };
      if (isDokumenRoute && !prev.dokumen) {
        next.dokumen = true;
        changed = true;
      }
      if (isKaryawanRoute && !prev.karyawan) {
        next.karyawan = true;
        changed = true;
      }
      if (isRegulasiRoute && !prev.regulasi) {
        next.regulasi = true;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [isDokumenRoute, isKaryawanRoute, isRegulasiRoute]);

  function toggleGroup(groupKey: NavGroupKey) {
    setOpenGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  }

  return (
    <>
      <div className="h-[var(--header-height)] flex items-center justify-between gap-2 px-5 border-b border-border-base shrink-0">
        <Link
          to="/"
          aria-label="HRGA PT. PMP Indonesia"
          data-testid={isMobileDrawer ? 'mobile-sidebar-brand-title' : 'sidebar-brand-title'}
          onClick={onNavigate}
          className="inline-flex items-center gap-2.5 whitespace-nowrap hover:opacity-90 transition-opacity duration-150 min-w-0"
        >
          <img
            src="/gambar/logo-1x1.webp"
            alt="Logo PT PMPI"
            width={32}
            height={32}
            className="w-8 h-8 object-contain shrink-0"
          />
          <span className="flex flex-col leading-none min-w-0">
            <span
              data-testid={isMobileDrawer ? 'mobile-brand-hrga' : 'brand-hrga'}
              className="text-base font-bold tracking-tight text-brand leading-tight"
            >
              HRGA
            </span>
            <span
              data-testid={isMobileDrawer ? 'mobile-brand-company' : 'brand-company'}
              className="text-[11px] font-light text-ink-muted leading-tight mt-0.5 truncate"
            >
              PT. PMP Indonesia
            </span>
          </span>
        </Link>

        {isMobileDrawer && onClose ? (
          <button
            type="button"
            data-testid="mobile-sidebar-close"
            aria-label="Tutup menu navigasi"
            onClick={onClose}
            className="w-9 h-9 -mr-1.5 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer shrink-0"
          >
            <X className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav
        aria-label={isMobileDrawer ? 'Menu navigasi mobile' : 'Menu utama'}
        className="flex-1 overflow-y-auto custom-scrollbar px-3 py-5"
      >
        <ul className="space-y-1">
          {MAIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            if (item.children && item.children.length > 0 && item.groupKey) {
              const groupKey = item.groupKey;
              const isGroupOpen = openGroups[groupKey];
              const isGroupRoute =
                groupKey === 'dokumen'
                  ? isDokumenRoute
                  : groupKey === 'karyawan'
                    ? isKaryawanRoute
                    : isRegulasiRoute;
              const activeSection =
                groupKey === 'dokumen'
                  ? activeDokumenSection
                  : groupKey === 'karyawan'
                    ? activeKaryawanSection
                    : activeRegulasiSection;

              return (
                <li key={item.to}>
                  <button
                    type="button"
                    aria-expanded={isGroupOpen}
                    aria-controls={`${idPrefix}-${groupKey}-submenu`}
                    data-testid={`${idPrefix}-${groupKey}-toggle`}
                    onClick={() => toggleGroup(groupKey)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                      isGroupRoute
                        ? isGroupOpen
                          ? 'text-brand hover:bg-surface-subtle'
                          : 'bg-brand-soft text-brand'
                        : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className="w-[18px] h-[18px] shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                        isGroupOpen ? 'rotate-180' : ''
                      }`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>

                  {isGroupOpen ? (
                    <div className="relative mt-1">
                      <span
                        aria-hidden="true"
                        data-testid={`${idPrefix}-${groupKey}-guide-line`}
                        className="pointer-events-none absolute left-[21px] -translate-x-1/2 top-2 bottom-2 w-px bg-border-strong z-10"
                      />
                      <ul
                        id={`${idPrefix}-${groupKey}-submenu`}
                        data-testid={`${idPrefix}-${groupKey}-submenu`}
                        className="space-y-0.5"
                      >
                        {item.children.map((child) => {
                          const isChildActive = activeSection === child.section;
                          return (
                            <li key={child.to}>
                              <Link
                                to={child.to}
                                aria-current={isChildActive ? 'page' : undefined}
                                data-testid={`${idPrefix}-${groupKey}-item-${child.section}`}
                                onClick={onNavigate}
                                className={`group relative flex items-center pl-[42px] pr-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ${
                                  isChildActive
                                    ? 'bg-brand-soft text-brand font-semibold'
                                    : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  data-testid={`${idPrefix}-${groupKey}-bullet-${child.section}`}
                                  className={`pointer-events-none absolute left-[21px] top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[7px] h-[7px] rounded-full transition-colors duration-150 ${
                                    isChildActive
                                      ? 'bg-brand'
                                      : 'bg-ink-muted/60 group-hover:bg-ink-secondary'
                                  }`}
                                />
                                <span className="truncate">{child.label}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : null}
                </li>
              );
            }

            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                      isActive
                        ? 'bg-brand-soft text-brand'
                        : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                    }`
                  }
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              </li>
            );
          })}
          <li>
            <NavLink
              to="/pengaturan"
              data-testid={isMobileDrawer ? 'mobile-sidebar-settings-link' : 'sidebar-settings-link'}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                }`
              }
            >
              <Settings className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Pengaturan</span>
            </NavLink>
          </li>
        </ul>
      </nav>

      <footer
        aria-label="Footer sidebar"
        data-testid={isMobileDrawer ? 'mobile-sidebar-footer' : 'sidebar-footer'}
        className="sticky bottom-0 mt-auto min-h-[var(--sidebar-footer-height)] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t border-border-base shrink-0 bg-surface flex items-center"
      >
        <div className="w-full">
          <PwaInstallButton
            variant="sidebar"
            fallback={
              <p className="px-2 text-xs text-ink-muted leading-snug">{COMPANY_NAME}</p>
            }
          />
        </div>
      </footer>
    </>
  );
}

export function AppSidebar({ mobileOpen = false, onCloseMobile }: AppSidebarProps = {}) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!mobileOpen || !onCloseMobile) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseMobile?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      <aside
        aria-label="Navigasi utama desktop"
        className="app-sidebar screen-only hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:w-[var(--sidebar-width)] bg-surface border-r border-border-base z-30"
      >
        <SidebarContent idPrefix="sidebar" isMobileDrawer={false} />
      </aside>

      <AnimatePresence>
        {mobileOpen ? (
          <div className="screen-only fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              aria-hidden="true"
              data-testid="mobile-sidebar-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-neutral-950/40"
            />
            <motion.aside
              id="mobile-sidebar-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Menu navigasi"
              data-testid="mobile-sidebar-drawer"
              initial={prefersReducedMotion ? { x: 0 } : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? { x: 0 } : { x: '-100%' }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
              }
              className="relative z-10 w-[min(var(--sidebar-width),84vw)] max-w-[300px] h-full bg-surface border-r border-border-base shadow-xl flex flex-col"
            >
              <SidebarContent
                idPrefix="mobile-sidebar"
                isMobileDrawer
                onNavigate={onCloseMobile}
                onClose={onCloseMobile}
              />
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
