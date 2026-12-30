import { ChevronLeft, Menu, Search } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { resolveDokumenSectionFromPathname } from '../features/documents/document-group-routing';
import { HeaderSearchBar } from './header-search-bar';
import { APP_NAME } from './navigation-items';
import { PAGE_LAYOUT_CONTAINER_CLASS } from './page-container';
import {
  useHeaderSearchControl,
  usePageHeaderState,
  type PageHeaderConfig,
} from './page-header-context';

export function resolveFallbackHeader(pathname: string): PageHeaderConfig {
  if (pathname === '/' || pathname === '/dashboard') {
    return {
      title: 'Dashboard',
    };
  }
  if (pathname === '/dokumen' || pathname === '/dokumen/hrga') {
    return {
      title: 'Dokumen HRGA',
    };
  }
  if (
    pathname === '/dokumen/hrga/draft' ||
    pathname === '/dokumen/draft' ||
    pathname === '/dokumen/hrga/riwayat' ||
    pathname === '/dokumen/riwayat'
  ) {
    return {
      title: 'Riwayat Dokumen HRGA',
      backTo: '/dokumen/hrga',
      backLabel: 'Kembali ke Dokumen HRGA',
    };
  }
  if (pathname === '/dokumen/hrga/rekap-presensi') {
    return {
      title: 'Rekap Presensi',
      backTo: '/dokumen/hrga',
      backLabel: 'Kembali ke Dokumen HRGA',
    };
  }
  if (pathname === '/dokumen/umum') {
    return {
      title: 'Dokumen Umum',
    };
  }
  if (pathname === '/dokumen/umum/draft' || pathname === '/dokumen/umum/riwayat') {
    return {
      title: 'Riwayat Dokumen Umum',
      backTo: '/dokumen/umum',
      backLabel: 'Kembali ke Dokumen Umum',
    };
  }
  if (pathname === '/dokumen/register-nomor/pengaturan') {
    return {
      title: 'Pengaturan Format Penomoran',
      backTo: '/dokumen/register-nomor',
      backLabel: 'Kembali ke Register Nomor Surat',
    };
  }
  if (pathname === '/dokumen/register-nomor') {
    return {
      title: 'Register Nomor Surat',
    };
  }
  if (pathname === '/dokumen/template-kop') {
    return {
      title: 'Template Kop',
    };
  }
  if (pathname.startsWith('/dokumen/')) {
    const section = resolveDokumenSectionFromPathname(pathname);
    if (section === 'umum') {
      return {
        title: 'Dokumen Umum',
        backTo: '/dokumen/umum',
        backLabel: 'Kembali ke Dokumen Umum',
      };
    }
    return {
      title: 'Dokumen HRGA',
      backTo: '/dokumen/hrga',
      backLabel: 'Kembali ke Dokumen HRGA',
    };
  }
  if (pathname === '/jobdesk') {
    return {
      title: 'Job Deskripsi',
    };
  }
  if (pathname === '/organistruktur') {
    return {
      title: 'Organistruktur',
    };
  }
  if (pathname.startsWith('/jobdesk/')) {
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length === 4 && segments[3] === 'record-kpi') {
      return {
        title: 'Record KPI',
        backTo: `/jobdesk/${segments[1]}/${segments[2]}?tab=kpi`,
        backLabel: 'Kembali ke Standar KPI',
      };
    }
    return {
      title: 'Job Desk',
      backTo: segments.length > 2 ? `/jobdesk/${segments[1]}` : '/jobdesk',
      backLabel: 'Kembali ke Job Desk',
    };
  }
  if (pathname === '/karyawan') {
    return {
      title: 'Database Karyawan',
    };
  }
  if (pathname === '/karyawan/baru') {
    return {
      title: 'Tambah Data Karyawan',
      backTo: '/karyawan',
      backLabel: 'Kembali ke Database Karyawan',
    };
  }
  if (pathname.startsWith('/karyawan/')) {
    return {
      title: pathname.endsWith('/ubah') ? 'Ubah Data Karyawan' : 'Database Karyawan',
      backTo: '/karyawan',
      backLabel: 'Kembali ke Database Karyawan',
    };
  }
  if (pathname === '/aturan-umum') {
    return {
      title: 'SOP & Umum',
    };
  }
  if (pathname.startsWith('/aturan-umum/')) {
    return {
      title: 'Detail SOP & Umum',
      backTo: '/aturan-umum',
      backLabel: 'Kembali ke SOP & Umum',
    };
  }
  if (pathname === '/peraturan-perusahaan') {
    return {
      title: 'Peraturan Perusahaan',
    };
  }
  if (pathname === '/arsip') {
    return {
      title: 'Drive',
    };
  }
  if (pathname === '/pengaturan') {
    return {
      title: 'Pengaturan',
    };
  }

  return {
    title: APP_NAME,
  };
}

export const DEFAULT_MOBILE_ORG_SUBLABEL = 'HRGA PT PMP Indonesia';
export const DEFAULT_MOBILE_HOME_SUBLABEL = DEFAULT_MOBILE_ORG_SUBLABEL;

export function resolveMobileSublabel(
  _config?: Pick<PageHeaderConfig, 'title' | 'mobileDescription'>,
): string {
  return DEFAULT_MOBILE_ORG_SUBLABEL;
}

export function shouldShowMobileMenuButton(
  config: Pick<PageHeaderConfig, 'backTo'>,
): boolean {
  return !config.backTo;
}

export interface AppHeaderProps {
  onOpenMobileMenu?: () => void;
  isMobileMenuOpen?: boolean;
}

export function AppHeader({
  onOpenMobileMenu,
  isMobileMenuOpen = false,
}: AppHeaderProps = {}) {
  const { pathname } = useLocation();
  const activeConfig = usePageHeaderState();
  const resolved = activeConfig ?? resolveFallbackHeader(pathname);
  const { title, mobileDescription, backTo, backLabel, onBack, actions, search } = resolved;

  const { isSearchOpen, setIsSearchOpen } = useHeaderSearchControl();

  useEffect(() => {
    setIsSearchOpen(false);
  }, [pathname, setIsSearchOpen]);

  useEffect(() => {
    if (!search && isSearchOpen) {
      setIsSearchOpen(false);
    }
  }, [search, isSearchOpen, setIsSearchOpen]);

  const mobileSublabel = resolveMobileSublabel({ title, mobileDescription });
  const hasActiveSearchOrFilter = Boolean(
    search &&
      (search.value.trim().length > 0 ||
        (search.filterValue ?? '').length > 0 ||
        Boolean(
          search.filterGroups?.some(
            (group) => group.value !== (group.defaultValue ?? ''),
          ),
        )),
  );

  return (
    <header className="app-header screen-only shrink-0 bg-surface border-b border-border-base z-20">
      <div
        className={`${PAGE_LAYOUT_CONTAINER_CLASS} min-h-[60px] lg:min-h-[var(--header-height)] py-2.5 lg:py-3 flex items-center justify-between gap-2 sm:gap-3`}
      >
        {isSearchOpen && search ? (
          <HeaderSearchBar search={search} onClose={() => setIsSearchOpen(false)} />
        ) : (
          <>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              {backTo ? (
                <Link
                  to={backTo}
                  onClick={(event) => {
                    if (onBack) {
                      event.preventDefault();
                      onBack();
                    }
                  }}
                  aria-label={backLabel ?? 'Kembali ke halaman sebelumnya'}
                  className="inline-flex items-center justify-center w-7 min-h-[44px] lg:min-h-[36px] -ml-2 rounded-lg text-ink-secondary hover:text-brand hover:bg-surface-subtle transition-colors duration-150 shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              ) : shouldShowMobileMenuButton({ backTo }) && onOpenMobileMenu ? (
                <button
                  type="button"
                  data-testid="mobile-menu-trigger"
                  aria-label="Buka menu navigasi"
                  aria-expanded={isMobileMenuOpen}
                  aria-controls="mobile-sidebar-drawer"
                  onClick={onOpenMobileMenu}
                  className="lg:hidden inline-flex items-center justify-center w-9 h-9 -ml-1.5 rounded-lg border border-border-base bg-surface text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 cursor-pointer shrink-0"
                >
                  <Menu className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
                </button>
              ) : null}

              <div className="min-w-0 flex-1">
                <h1 className="text-[15px] sm:text-base font-bold tracking-tight text-brand leading-tight truncate lg:text-lg lg:font-semibold lg:text-ink">
                  {title}
                </h1>

                <Link
                  to="/"
                  aria-label={DEFAULT_MOBILE_ORG_SUBLABEL}
                  className="lg:hidden block text-[11px] font-normal text-ink-muted leading-tight truncate hover:text-ink-secondary transition-colors duration-150 mt-0.5"
                >
                  {mobileSublabel}
                </Link>
              </div>
            </div>

            <div className="screen-only min-w-0 max-w-full flex items-center gap-1.5 sm:gap-2 shrink-0 justify-end">
              {search ? (
                <button
                  type="button"
                  data-testid="header-search-trigger"
                  onClick={() => setIsSearchOpen(true)}
                  aria-label={search.openAriaLabel ?? 'Cari'}
                  className={`relative w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors duration-150 cursor-pointer shrink-0 ${
                    hasActiveSearchOrFilter
                      ? 'bg-brand-soft border-brand/25 text-brand'
                      : 'bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong'
                  }`}
                >
                  <Search className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  {hasActiveSearchOrFilter ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-brand"
                    />
                  ) : null}
                </button>
              ) : null}
              {actions}
            </div>
          </>
        )}
      </div>
    </header>
  );
}
