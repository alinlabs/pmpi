import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import {
  usePageHeader,
  type HeaderSearchFilterOption,
} from '../../components/page-header-context';
import {
  jobDeskService,
  type OrganizationHierarchyResult,
} from '../../features/job-desk/job-desk-service';
import { OrgStructureTree } from '../jobdesk/org-structure-tree';

export function OrganistrukturPage() {
  const [hierarchy, setHierarchy] = useState<OrganizationHierarchyResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [departmentFilterCode, setDepartmentFilterCode] = useState('');

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      try {
        const orgHierarchy = await jobDeskService.getOrganizationHierarchy();
        if (!active) return;
        setHierarchy(orgHierarchy);
      } catch {
        if (!active) return;
        setErrorMessage(
          'Struktur organisasi tidak dapat dimuat saat ini. Silakan muat ulang halaman.',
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

  const departmentFilterOptions = useMemo<HeaderSearchFilterOption[]>(() => {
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
      title: 'Organistruktur',
      search:
        !loading && !errorMessage && (hierarchy?.tree.length ?? 0) > 0
          ? {
              value: query,
              onChange: setQuery,
              placeholder: 'Cari posisi, kode jabatan, departemen, atau atasan langsung...',
              ariaLabel: 'Cari posisi di struktur organisasi',
              openAriaLabel: 'Cari posisi di struktur organisasi',
              filterValue: departmentFilterCode,
              onFilterChange: setDepartmentFilterCode,
              filterLabel: 'Filter Departemen',
              filterOptions: departmentFilterOptions,
            }
          : undefined,
    }),
    [
      loading,
      errorMessage,
      hierarchy?.tree.length,
      query,
      departmentFilterCode,
      departmentFilterOptions,
    ],
  );

  usePageHeader(headerConfig);

  if (loading) {
    return (
      <PageContainer>
        <LoadingState label="Memuat struktur organisasi..." rows={4} />
      </PageContainer>
    );
  }

  if (errorMessage) {
    return (
      <PageContainer>
        <ErrorState
          title="Gagal memuat struktur organisasi"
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

  if (!hierarchy || hierarchy.tree.length === 0) {
    return (
      <PageContainer>
        <EmptyState
          title="Belum ada struktur organisasi"
          description="Bagan struktur organisasi akan tampil di sini setelah data posisi tersedia."
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <OrgStructureTree
        nodes={hierarchy.tree}
        departmentFilterCode={departmentFilterCode}
        query={query}
        onResetFilters={() => {
          setQuery('');
          setDepartmentFilterCode('');
        }}
      />
    </PageContainer>
  );
}
