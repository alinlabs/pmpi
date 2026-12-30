import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import {
  jobDeskService,
  type DepartmentOverviewResult,
  type DepartmentRoleItem,
} from '../../features/job-desk/job-desk-service';
import {
  getOrgNodeId,
  type OrgTreeNode,
} from '../../features/organization/org-hierarchy';

function DepartmentHierarchyNodes({
  nodes,
  departmentSlug,
  roleInfoByCode,
  isRootLevel,
}: {
  nodes: readonly OrgTreeNode[];
  departmentSlug: string;
  roleInfoByCode: Map<string, DepartmentRoleItem>;
  isRootLevel: boolean;
}) {
  return (
    <ul
      className={
        isRootLevel
          ? 'space-y-3'
          : 'mt-2.5 ml-2.5 sm:ml-5 pl-3 sm:pl-5 border-l border-border-base space-y-2.5'
      }
    >
      {nodes.map((node) => {
        const nodeId = getOrgNodeId(node);
        const info = roleInfoByCode.get(node.role.code);
        const kpiCount = info?.kpiCount ?? 0;
        const supervisorTitle =
          node.parentDisplayTitle ??
          info?.supervisorRole?.title ??
          node.parentRole?.title ??
          null;
        const headingText = node.displayTitle
          ? node.person?.isUnassignedBucket
            ? `${node.displayTitle} (${node.role.title})`
            : `${node.displayTitle} — ${node.person?.position || node.role.title}`
          : node.role.title;

        return (
          <li key={nodeId}>
            <Link
              to={`/jobdesk/${departmentSlug}/${node.role.slug}`}
              className="group flex items-start sm:items-center justify-between gap-4 px-4 py-3.5 sm:px-5 sm:py-4 rounded-lg border border-border-base bg-surface hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150"
            >
              <div className="min-w-0 space-y-1.5">
                <h2 className="text-[0.9375rem] sm:text-base font-semibold text-ink group-hover:text-brand transition-colors duration-150 leading-snug">
                  {headingText}
                </h2>
                <p className="text-sm text-ink-secondary leading-relaxed max-w-3xl">
                  {node.role.purpose}
                </p>
                <p className="text-xs text-ink-muted tabular-nums [overflow-wrap:anywhere]">
                  Kode {node.role.code}
                  {node.person?.employeeCode ? ` · ID ${node.person.employeeCode}` : ''}
                  {supervisorTitle
                    ? ` · Atasan langsung: ${supervisorTitle}`
                    : ' · Puncak Struktur Organisasi'}
                  {node.children.length > 0
                    ? ` · Membawahi ${node.children.length} ${
                        node.role.code === 'SLS-SPV' ? 'Sales' : 'posisi'
                      }`
                    : ''}
                  {` · ${kpiCount} indikator KPI`}
                </p>
              </div>
              <ArrowRight
                className="w-4 h-4 mt-1 sm:mt-0 text-ink-muted group-hover:text-brand shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </Link>

            {node.children.length > 0 ? (
              <DepartmentHierarchyNodes
                nodes={node.children}
                departmentSlug={departmentSlug}
                roleInfoByCode={roleInfoByCode}
                isRootLevel={false}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function DepartmentDetailPage() {
  const { deptSlug } = useParams();
  const [overview, setOverview] = useState<DepartmentOverviewResult | null>(null);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      setRedirectTo(null);
      try {
        if (!deptSlug) {
          setOverview(null);
          return;
        }

        const result = await jobDeskService.getDepartmentOverview(deptSlug);
        if (!active) return;

        if (!result) {
          const legacyRoleTarget = await jobDeskService.resolveRoleRedirectTarget(deptSlug);
          if (!active) return;
          if (legacyRoleTarget) {
            setRedirectTo(
              `/jobdesk/${legacyRoleTarget.departmentSlug}/${legacyRoleTarget.roleSlug}`,
            );
            return;
          }
        }

        setOverview(result);
      } catch {
        if (!active) return;
        setErrorMessage('Data departemen tidak dapat dimuat saat ini.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [deptSlug]);

  const headerConfig = useMemo(() => {
    if (loading) {
      return {
        title: 'Memuat Departemen',
        backTo: '/jobdesk',
        backLabel: 'Kembali ke Daftar Departemen',
      };
    }

    if (errorMessage) {
      return {
        title: 'Detail Departemen',
        backTo: '/jobdesk',
        backLabel: 'Kembali ke Daftar Departemen',
      };
    }

    if (!overview) {
      return {
        title: 'Departemen tidak ditemukan',
        backTo: '/jobdesk',
        backLabel: 'Kembali ke Daftar Departemen',
      };
    }

    return {
      title: overview.department.name,
      backTo: '/jobdesk',
      backLabel: 'Kembali ke Daftar Departemen',
    };
  }, [loading, errorMessage, overview]);

  usePageHeader(headerConfig);

  if (redirectTo) {
    return <Navigate to={redirectTo} replace />;
  }

  if (loading) {
    return (
      <PageContainer>
        <LoadingState label="Memuat data departemen..." rows={4} />
      </PageContainer>
    );
  }

  if (errorMessage) {
    return (
      <PageContainer>
        <ErrorState
          title="Gagal memuat departemen"
          description={errorMessage}
          action={
            <div className="flex items-center gap-3 flex-wrap">
              <Button variant="primary" onClick={() => window.location.reload()}>
                Muat Ulang
              </Button>
              <LinkButton to="/jobdesk" variant="secondary">
                Kembali ke Daftar Departemen
              </LinkButton>
            </div>
          }
        />
      </PageContainer>
    );
  }

  if (!overview) {
    const isDireksiSlug = deptSlug?.trim().toLowerCase() === 'direksi';
    return (
      <PageContainer>
        <EmptyState
          title={
            isDireksiSlug
              ? 'Direksi tidak diatur pada Job Deskripsi'
              : 'Data departemen tidak tersedia'
          }
          description={
            isDireksiSlug
              ? 'Posisi Direksi tidak memiliki uraian jabatan di menu ini, namun tetap tampil sebagai puncak Organistruktur.'
              : 'Periksa kembali tautan yang dibuka atau pilih departemen lain dari daftar Job Deskripsi.'
          }
          action={
            <div className="flex flex-wrap items-center gap-3">
              {isDireksiSlug ? (
                <LinkButton to="/organistruktur" variant="primary">
                  Lihat Organistruktur
                </LinkButton>
              ) : null}
              <LinkButton
                to="/jobdesk"
                variant={isDireksiSlug ? 'secondary' : 'primary'}
              >
                Buka Daftar Departemen
              </LinkButton>
            </div>
          }
        />
      </PageContainer>
    );
  }

  const { department, roles, orgTree } = overview;
  const roleInfoByCode = new Map(roles.map((item) => [item.role.code, item]));

  return (
    <PageContainer>
      {roles.length === 0 ? (
        <EmptyState
          title="Belum ada posisi terdaftar"
          description={`Belum ada uraian jabatan yang terdaftar pada departemen ${department.name}.`}
        />
      ) : (
        <div className="space-y-3" data-testid="department-positions-list">
          <p className="text-xs text-ink-muted tabular-nums">
            Menampilkan {roles.length} posisi sesuai hirarki departemen {department.name}
          </p>
          <DepartmentHierarchyNodes
            nodes={orgTree}
            departmentSlug={department.slug}
            roleInfoByCode={roleInfoByCode}
            isRootLevel
          />
        </div>
      )}
    </PageContainer>
  );
}
