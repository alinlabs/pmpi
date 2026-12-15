import { ChevronLeft, Search, Settings } from 'lucide-react';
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
      title: 'Job Desk & Departemen',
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
      title: 'Aturan Umum',
    };
  }
  if (pathname.startsWith('/aturan-umum/')) {
    return {
      title: 'Detail Aturan Umum',
      backTo: '/aturan-umum',
      backLabel: 'Kembali ke Aturan Umum',
    };
  }
  if (pathname === '/arsip') {
    return {
      title: 'Arsip',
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

export const DEFAULT_MOBILE_HOME_SUBLABEL = 'Portal dokumen internal';

export function resolveMobileSublabel(
  config: Pick<PageHeaderConfig, 'title' | 'mobileDescription'>,
): string {
  if (config.mobileDescription) {
    return config.mobileDescription;
  }
  if (config.title === APP_NAME) {
    return DEFAULT_MOBILE_HOME_SUBLABEL;
  }
  return config.title;
}

export function AppHeader() {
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
            <div className="flex items-center gap-0.5 min-w-0 flex-1">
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
              ) : null}

              <div className="min-w-0 flex-1">
                <Link
                  to="/"
                  aria-label={APP_NAME}
                  className="lg:hidden inline-flex items-center gap-1 text-[0.9375rem] font-bold tracking-tight leading-tight truncate hover:opacity-90 transition-opacity duration-150"
                >
                  <span className="text-[#dc2626]">HR</span>
                  <span className="text-brand">PMPI</span>
                </Link>

                <h1 className="text-xs font-normal text-ink-secondary leading-snug truncate lg:text-lg lg:font-semibold lg:tracking-tight lg:text-ink lg:leading-tight">
                  <span className="lg:hidden">{mobileSublabel}</span>
                  <span className="hidden lg:inline">{title}</span>
                </h1>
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
              <Link
                to="/pengaturan"
                data-testid="header-settings-link"
                aria-label="Pengaturan"
                title="Pengaturan"
                className={`lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors duration-150 shrink-0 ${
                  pathname === '/pengaturan'
                    ? 'bg-brand-soft border-brand/25 text-brand'
                    : 'bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong'
                }`}
              >
                <Settings className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
