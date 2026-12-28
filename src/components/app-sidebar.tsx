import { ChevronDown, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { resolveDokumenSectionFromPathname } from '../features/documents/document-group-routing';
import {
  APP_NAME,
  COMPANY_NAME,
  MAIN_NAV_ITEMS,
  resolveKaryawanSectionFromPathname,
  resolveRegulasiSectionFromPathname,
  type NavGroupKey,
} from './navigation-items';
import { PwaInstallButton } from './pwa-install-button';

export function AppSidebar() {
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
    <aside
      aria-label="Navigasi utama desktop"
      className="app-sidebar screen-only hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:w-[var(--sidebar-width)] bg-surface border-r border-border-base z-30"
    >
      <div className="h-[var(--header-height)] flex items-center px-5 border-b border-border-base shrink-0">
        <Link
          to="/"
          aria-label="HRGA PT. PMP Indonesia"
          data-testid="sidebar-brand-title"
          className="inline-flex items-center gap-2.5 whitespace-nowrap hover:opacity-90 transition-opacity duration-150"
        >
          <img
            src="/gambar/logo-1x1.webp"
            alt="Logo PT PMPI"
            width={32}
            height={32}
            className="w-8 h-8 object-contain shrink-0"
          />
          <span className="flex flex-col leading-none">
            <span
              data-testid="brand-hrga"
              className="text-base font-bold tracking-tight text-brand leading-tight"
            >
              HRGA
            </span>
            <span
              data-testid="brand-company"
              className="text-[11px] font-light text-ink-muted leading-tight mt-0.5"
            >
              PT. PMP Indonesia
            </span>
          </span>
        </Link>
      </div>

      <nav
        aria-label="Menu utama"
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
                    aria-controls={`sidebar-${groupKey}-submenu`}
                    data-testid={`sidebar-${groupKey}-toggle`}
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
                        data-testid={`sidebar-${groupKey}-guide-line`}
                        className="pointer-events-none absolute left-[21px] -translate-x-1/2 top-2 bottom-2 w-px bg-border-strong z-10"
                      />
                      <ul
                        id={`sidebar-${groupKey}-submenu`}
                        data-testid={`sidebar-${groupKey}-submenu`}
                        className="space-y-0.5"
                      >
                        {item.children.map((child) => {
                          const isChildActive = activeSection === child.section;
                          return (
                            <li key={child.to}>
                              <Link
                                to={child.to}
                                aria-current={isChildActive ? 'page' : undefined}
                                data-testid={`sidebar-${groupKey}-item-${child.section}`}
                                className={`group relative flex items-center pl-[42px] pr-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ${
                                  isChildActive
                                    ? 'bg-brand-soft text-brand font-semibold'
                                    : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  data-testid={`sidebar-${groupKey}-bullet-${child.section}`}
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
              data-testid="sidebar-settings-link"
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
        data-testid="sidebar-footer"
        className="sticky bottom-0 mt-auto min-h-[var(--sidebar-footer-height)] px-3 py-2 border-t border-border-base shrink-0 bg-surface flex items-center"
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
    </aside>
  );
}
