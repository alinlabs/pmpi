import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import {
  useHeaderSearchOpen,
  usePageHeader,
  type HeaderSearchFilterOption,
} from '../../components/page-header-context';
import { Tabs, type TabItem } from '../../components/tabs';
import {
  filterJobRoles,
  jobDeskService,
  type DepartmentSummary,
  type OrganizationHierarchyResult,
} from '../../features/job-desk/job-desk-service';
import { OrgStructureTree } from './org-structure-tree';

type JobDeskTabId = 'departemen' | 'struktur';

function normalizeJobDeskTab(rawTab: string | null): JobDeskTabId {
  return rawTab === 'struktur' ? 'struktur' : 'departemen';
}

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
          {summary.roleCount} posisi · {summary.divisionSopCount} SOP divisi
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
  const [searchParams, setSearchParams] = useSearchParams();
  const [summaries, setSummaries] = useState<DepartmentSummary[]>([]);
  const [hierarchy, setHierarchy] = useState<OrganizationHierarchyResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [structureQuery, setStructureQuery] = useState('');
  const [structureDeptCode, setStructureDeptCode] = useState('');
  const isSearchMode = useHeaderSearchOpen();

  const activeTab = normalizeJobDeskTab(searchParams.get('tab'));

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      try {
        const [deptSummaries, orgHierarchy] = await Promise.all([
          jobDeskService.listDepartmentSummaries(),
          jobDeskService.getOrganizationHierarchy(),
        ]);
        if (!active) return;
        setSummaries(deptSummaries);
        setHierarchy(orgHierarchy);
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
  }, []);

  const structureDeptFilterOptions = useMemo<HeaderSearchFilterOption[]>(() => {
    const depts = hierarchy?.departments ?? [];
    if (depts.length === 0) return [];

    const countByDeptCode = new Map<string, number>();
    const countBranch = (nodeList: NonNullable<typeof hierarchy>['tree']) => {
      for (const node of nodeList) {
        countByDeptCode.set(
          node.role.departmentCode,
          (countByDeptCode.get(node.role.departmentCode) ?? 0) + 1,
        );
        if (node.children.length > 0) {
          countBranch(node.children);
        }
      }
    };
    if (hierarchy?.tree) {
      countBranch(hierarchy.tree);
    }

    return [
      { value: '', label: 'Semua departemen', count: hierarchy?.totalRoles ?? 0 },
      ...depts.map((department) => ({
        value: department.code,
        label: department.name,
        count: countByDeptCode.get(department.code) ?? 0,
      })),
    ];
  }, [hierarchy]);

  const headerConfig = useMemo(
    () => ({
      title: 'Job Desk & Departemen',
      search:
        !loading && !errorMessage && summaries.length > 0
          ? activeTab === 'struktur'
            ? {
                value: structureQuery,
                onChange: setStructureQuery,
                placeholder: 'Cari posisi, kode jabatan, departemen, atau atasan langsung...',
                ariaLabel: 'Cari posisi di struktur organisasi',
                openAriaLabel: 'Cari posisi di struktur organisasi',
                filterValue: structureDeptCode,
                onFilterChange: setStructureDeptCode,
                filterLabel: 'Filter Departemen',
                filterOptions: structureDeptFilterOptions,
              }
            : {
                value: query,
                onChange: setQuery,
                placeholder:
                  'Cari nama departemen, posisi, kode jabatan, atau tanggung jawab...',
                ariaLabel: 'Cari departemen atau posisi',
                openAriaLabel: 'Cari departemen atau posisi',
              }
          : undefined,
    }),
    [
      loading,
      errorMessage,
      summaries.length,
      activeTab,
      query,
      structureQuery,
      structureDeptCode,
      structureDeptFilterOptions,
    ],
  );

  usePageHeader(headerConfig);

  function handleTabChange(nextTab: JobDeskTabId) {
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'departemen') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', nextTab);
    }
    setSearchParams(nextParams, { replace: true });
    if (typeof document !== 'undefined') {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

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

  if (loading) {
    return (
      <PageContainer>
        <LoadingState label="Memuat daftar departemen dan struktur organisasi..." rows={4} />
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

  const tabItems: TabItem<JobDeskTabId>[] = [
    {
      id: 'departemen',
      label: 'Departemen & Posisi',
      content:
        searchResults.departments.length === 0 && searchResults.matchedRoles.length === 0 ? (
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
        ),
    },
    {
      id: 'struktur',
      label: 'Struktur Organisasi',
      content: (
        <OrgStructureTree
          nodes={hierarchy?.tree ?? []}
          departmentFilterCode={structureDeptCode}
          query={structureQuery}
          onResetFilters={() => {
            setStructureQuery('');
            setStructureDeptCode('');
          }}
        />
      ),
    },
  ];

  return (
    <Tabs
      sticky
      ariaLabel="Navigasi Job Desk dan Struktur Organisasi"
      items={tabItems}
      activeId={activeTab}
      onChange={handleTabChange}
    />
  );
}
