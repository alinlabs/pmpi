import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import {
  useHeaderSearchOpen,
  usePageHeader,
} from '../../components/page-header-context';
import {
  filterJobRoles,
  jobDeskService,
  type DepartmentSummary,
} from '../../features/job-desk/job-desk-service';

function DepartmentListRow({
  summary,
  showKindPrefix = false,
}: {
  summary: DepartmentSummary;
  showKindPrefix?: boolean;
}) {
  return (
    <Link
      to={`/jobdesk/${summary.department.slug}`}
      className="group flex items-start sm:items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 hover:bg-surface-subtle transition-colors duration-150 first:rounded-t-lg last:rounded-b-lg"
    >
      <div className="min-w-0 space-y-1.5">
        <h2 className="text-[0.9375rem] sm:text-base font-semibold text-ink group-hover:text-brand transition-colors duration-150 leading-snug">
          {summary.department.name}
        </h2>
        <p className="text-sm text-ink-secondary leading-relaxed max-w-3xl">
          {summary.department.description}
        </p>
        <p className="text-xs text-ink-muted tabular-nums">
          {showKindPrefix ? 'Departemen · ' : ''}
          {summary.roleCount} posisi
        </p>
      </div>
      <ArrowRight
        className="w-4 h-4 mt-1 sm:mt-0 text-ink-muted group-hover:text-brand shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </Link>
  );
}

export function JobDeskDirectoryPage() {
  const [searchParams] = useSearchParams();
  const [summaries, setSummaries] = useState<DepartmentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const isSearchMode = useHeaderSearchOpen();
  const shouldRedirectToOrgStructure = searchParams.get('tab') === 'struktur';

  useEffect(() => {
    if (shouldRedirectToOrgStructure) {
      return;
    }

    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      try {
        const deptSummaries = await jobDeskService.listDepartmentSummaries();
        if (!active) return;
        setSummaries(deptSummaries);
      } catch {
        if (!active) return;
        setErrorMessage(
          'Daftar departemen tidak dapat dimuat saat ini. Silakan muat ulang halaman.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [shouldRedirectToOrgStructure]);

  const headerConfig = useMemo(
    () => ({
      title: 'Job Deskripsi',
      search:
        !loading && !errorMessage && summaries.length > 0
          ? {
              value: query,
              onChange: setQuery,
              placeholder:
                'Cari nama departemen, posisi, kode jabatan, atau tanggung jawab...',
              ariaLabel: 'Cari departemen atau posisi',
              openAriaLabel: 'Cari departemen atau posisi',
            }
          : undefined,
    }),
    [loading, errorMessage, summaries.length, query],
  );

  usePageHeader(headerConfig);

  const searchResults = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');
    if (!normalizedQuery) {
      return {
        departments: summaries,
        matchedRoles: [] as Array<{
          departmentSlug: string;
          departmentName: string;
          roleTitle: string;
          roleSlug: string;
          roleCode: string;
          supervisorTitle: string | null;
          purpose: string;
          kpiCount: number;
        }>,
      };
    }

    const matchingDepartments = summaries.filter(({ department, roles }) => {
      const matchesDept =
        department.name.toLocaleLowerCase('id-ID').includes(normalizedQuery) ||
        department.description.toLocaleLowerCase('id-ID').includes(normalizedQuery) ||
        department.code.toLocaleLowerCase('id-ID').includes(normalizedQuery);
      if (matchesDept) return true;

      return roles.some(({ role }) =>
        filterJobRoles([role], { query: normalizedQuery }).length > 0,
      );
    });

    const matchedRoles = summaries.flatMap(({ department, roles }) =>
      roles
        .filter(({ role }) => filterJobRoles([role], { query: normalizedQuery }).length > 0)
        .map(({ role, kpiCount, supervisorRole }) => ({
          departmentSlug: department.slug,
          departmentName: department.name,
          roleTitle: role.title,
          roleSlug: role.slug,
          roleCode: role.code,
          supervisorTitle: supervisorRole?.title ?? null,
          purpose: role.purpose,
          kpiCount,
        })),
    );

    return {
      departments: matchingDepartments,
      matchedRoles,
    };
  }, [summaries, query]);

  const hasQuery = query.trim().length > 0;

  if (shouldRedirectToOrgStructure) {
    return <Navigate to="/organistruktur" replace />;
  }

  if (loading) {
    return (
      <PageContainer>
        <LoadingState label="Memuat daftar departemen dan posisi..." rows={4} />
      </PageContainer>
    );
  }

  if (errorMessage) {
    return (
      <PageContainer>
        <ErrorState
          title="Gagal memuat daftar departemen"
          description={errorMessage}
          action={
            <Button variant="primary" onClick={() => window.location.reload()}>
              Muat Ulang
            </Button>
          }
        />
      </PageContainer>
    );
  }

  if (summaries.length === 0) {
    return (
      <PageContainer>
        <EmptyState
          title="Belum ada departemen"
          description="Daftar departemen akan tampil di sini setelah katalog tersedia."
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {searchResults.departments.length === 0 && searchResults.matchedRoles.length === 0 ? (
        <EmptyState
          title="Departemen atau posisi tidak ditemukan"
          description="Tidak ada departemen maupun posisi yang sesuai dengan kata kunci pencarian."
          action={
            <Button variant="secondary" onClick={() => setQuery('')}>
              Tampilkan Semua Departemen
            </Button>
          }
        />
      ) : isSearchMode ? (
        <div
          data-testid="jobdesk-search-results"
          className="bg-surface border border-border-base rounded-lg divide-y divide-border-base"
        >
          {searchResults.departments.map((summary) => (
            <DepartmentListRow
              key={summary.department.code}
              summary={summary}
              showKindPrefix={hasQuery}
            />
          ))}
          {hasQuery
            ? searchResults.matchedRoles.map((item) => (
                <Link
                  key={item.roleCode}
                  to={`/jobdesk/${item.departmentSlug}/${item.roleSlug}`}
                  className="group flex items-start sm:items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 hover:bg-surface-subtle transition-colors duration-150 first:rounded-t-lg last:rounded-b-lg"
                >
                  <div className="min-w-0 space-y-1.5">
                    <h2 className="text-[0.9375rem] sm:text-base font-semibold text-ink group-hover:text-brand transition-colors duration-150 leading-snug">
                      {item.roleTitle}
                    </h2>
                    <p className="text-sm text-ink-secondary leading-relaxed max-w-3xl">
                      {item.purpose}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      Posisi · {item.departmentName} · Kode {item.roleCode}
                      {item.supervisorTitle
                        ? ` · Atasan langsung: ${item.supervisorTitle}`
                        : ' · Puncak Struktur'}
                      {` · ${item.kpiCount} indikator KPI`}
                    </p>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 mt-1 sm:mt-0 text-ink-muted group-hover:text-brand shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </Link>
              ))
            : null}
        </div>
      ) : (
        <div
          data-testid="jobdesk-department-list"
          className="bg-surface border border-border-base rounded-lg divide-y divide-border-base"
        >
          {summaries.map((summary) => (
            <DepartmentListRow key={summary.department.code} summary={summary} />
          ))}
        </div>
      )}
    </PageContainer>
  );
}
