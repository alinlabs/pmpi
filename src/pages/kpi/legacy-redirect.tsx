import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import {
  buildDocumentFormPath,
  resolveCategoryFromRouteParam,
} from '../../features/documents/document-route-slugs';
import { jobDeskService } from '../../features/job-desk/job-desk-service';

export function KpiIndexRedirectPage() {
  return <Navigate to="/jobdesk" replace />;
}

export function KpiRoleRedirectPage() {
  const { roleSlug } = useParams();
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function resolve() {
      if (!roleSlug) {
        if (active) setTarget('/jobdesk');
        return;
      }

      const resolved = await jobDeskService.resolveRoleRedirectTarget(roleSlug);
      if (!active) return;

      if (resolved) {
        setTarget(`/jobdesk/${resolved.departmentSlug}/${resolved.roleSlug}?tab=kpi`);
      } else {
        setTarget('/jobdesk');
      }
    }

    void resolve();
    return () => {
      active = false;
    };
  }, [roleSlug]);

  if (target) {
    return <Navigate to={target} replace />;
  }

  return (
    <PageContainer>
      <LoadingState label="Mengalihkan ke halaman KPI posisi..." rows={2} />
    </PageContainer>
  );
}

export function LegacySopIndexRedirectPage() {
  return <Navigate to="/aturan-umum" replace />;
}

export function LegacySopDetailRedirectPage() {
  const { slug } = useParams();
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function resolve() {
      if (!slug) {
        if (active) setTarget('/aturan-umum');
        return;
      }

      const resolved = await jobDeskService.resolveSopRedirectPath(slug);
      if (!active) return;

      setTarget(resolved ?? `/aturan-umum/${slug}`);
    }

    void resolve();
    return () => {
      active = false;
    };
  }, [slug]);

  if (target) {
    return <Navigate to={target} replace />;
  }

  return (
    <PageContainer>
      <LoadingState label="Mengalihkan ke dokumen..." rows={2} />
    </PageContainer>
  );
}

const LEGACY_PENGAJUAN_CATEGORY_MAP: Record<string, string> = {
  cuti: 'permohonan-cuti',
  'izin-tidak-masuk': 'izin-sakit',
  'izin-jam-kerja': 'izin-keluar',
  'tugas-luar': 'surat-perintah',
};

export function LegacyPengajuanIndexRedirectPage() {
  return <Navigate to="/dokumen/umum" replace />;
}

export function LegacyPengajuanCategoryRedirectPage() {
  const { category } = useParams();
  const mapped = category ? (LEGACY_PENGAJUAN_CATEGORY_MAP[category] ?? category) : '';
  const resolved = resolveCategoryFromRouteParam(mapped);
  return <Navigate to={resolved ? buildDocumentFormPath(resolved) : '/dokumen/umum'} replace />;
}

