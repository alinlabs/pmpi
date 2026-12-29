import { Suspense, lazy, useEffect, type ReactNode } from 'react';
import {
  Navigate,
  createBrowserRouter,
  useLocation,
  useParams,
  type RouteObject,
} from 'react-router';
import { AppShell } from '../components/app-shell';
import { BrandLoader } from '../components/brand-loader';
import { shouldRenderInlineLoader } from '../components/brand-loader-utils';
import { PageContainer } from '../components/page-container';
import {
  buildDocumentFormPath,
  resolveCategoryFromRouteParam,
} from '../features/documents/document-route-slugs';
import { buildDocumentPublicFormPath } from '../features/documents/document-share-links';
import {
  ESIGN_DOMAIN,
  FORM_DOMAIN,
  resolveHostMode,
  type PortalHostMode,
} from '../features/pwa/site-domain';
import { useIsPrintLoadingActive } from '../pdf-generator/print-loading-context';
import { RouteErrorFallback } from './app-error-boundary';

const RootLandingPage = lazy(() =>
  import('../pages/root-landing').then((m) => ({ default: m.RootLandingPage })),
);
const FormLandingPage = lazy(() =>
  import('../pages/dokumen/form-landing-page').then((m) => ({
    default: m.FormLandingPage,
  })),
);
const HomePage = lazy(() =>
  import('../pages/home').then((m) => ({ default: m.HomePage })),
);
const NotFoundPage = lazy(() =>
  import('../pages/not-found').then((m) => ({ default: m.NotFoundPage })),
);
const SopDirectoryPage = lazy(() =>
  import('../pages/sop').then((m) => ({ default: m.SopDirectoryPage })),
);
const SopDetailPage = lazy(() =>
  import('../pages/sop/detail').then((m) => ({ default: m.SopDetailPage })),
);
const PeraturanPerusahaanPage = lazy(() =>
  import('../pages/peraturan-perusahaan').then((m) => ({
    default: m.PeraturanPerusahaanPage,
  })),
);
const DokumenHrgaPage = lazy(() =>
  import('../pages/dokumen/hrga-page').then((m) => ({
    default: m.DokumenHrgaPage,
  })),
);
const DocumentHrgaHistoryPage = lazy(() =>
  import('../pages/dokumen/hrga-history-page').then((m) => ({
    default: m.DocumentHrgaHistoryPage,
  })),
);
const DokumenUmumPage = lazy(() =>
  import('../pages/dokumen/umum-page').then((m) => ({
    default: m.DokumenUmumPage,
  })),
);
const DocumentUmumHistoryPage = lazy(() =>
  import('../pages/dokumen/umum-history-page').then((m) => ({
    default: m.DocumentUmumHistoryPage,
  })),
);
const LetterNumberRegisterPage = lazy(() =>
  import('../pages/dokumen/register-nomor-page').then((m) => ({
    default: m.LetterNumberRegisterPage,
  })),
);
const LetterNumberFormatSettingsPage = lazy(() =>
  import('../pages/dokumen/register-nomor-settings-page').then((m) => ({
    default: m.LetterNumberFormatSettingsPage,
  })),
);
const LetterheadTemplatesPage = lazy(() =>
  import('../pages/dokumen/template-kop-page').then((m) => ({
    default: m.LetterheadTemplatesPage,
  })),
);
const DocumentFormPage = lazy(() =>
  import('../pages/dokumen/form-page').then((m) => ({
    default: m.DocumentFormPage,
  })),
);
const DocumentDetailPage = lazy(() =>
  import('../pages/dokumen/detail-page').then((m) => ({
    default: m.DocumentDetailPage,
  })),
);
const JobDeskDirectoryPage = lazy(() =>
  import('../pages/jobdesk').then((m) => ({ default: m.JobDeskDirectoryPage })),
);
const OrganistrukturPage = lazy(() =>
  import('../pages/organistruktur').then((m) => ({
    default: m.OrganistrukturPage,
  })),
);
const DepartmentDetailPage = lazy(() =>
  import('../pages/jobdesk/department').then((m) => ({ default: m.DepartmentDetailPage })),
);
const DepartmentSopDetailPage = lazy(() =>
  import('../pages/jobdesk/department-sop').then((m) => ({
    default: m.DepartmentSopDetailPage,
  })),
);
const PositionWorkspacePage = lazy(() =>
  import('../pages/jobdesk/position').then((m) => ({
    default: m.PositionWorkspacePage,
  })),
);
const KpiRecordPage = lazy(() =>
  import('../pages/kpi/record').then((m) => ({
    default: m.KpiRecordPage,
  })),
);
const KpiIndexRedirectPage = lazy(() =>
  import('../pages/kpi/legacy-redirect').then((m) => ({ default: m.KpiIndexRedirectPage })),
);
const KpiRoleRedirectPage = lazy(() =>
  import('../pages/kpi/legacy-redirect').then((m) => ({ default: m.KpiRoleRedirectPage })),
);
const LegacySopIndexRedirectPage = lazy(() =>
  import('../pages/kpi/legacy-redirect').then((m) => ({
    default: m.LegacySopIndexRedirectPage,
  })),
);
const LegacySopDetailRedirectPage = lazy(() =>
  import('../pages/kpi/legacy-redirect').then((m) => ({
    default: m.LegacySopDetailRedirectPage,
  })),
);
const LegacyPengajuanIndexRedirectPage = lazy(() =>
  import('../pages/kpi/legacy-redirect').then((m) => ({
    default: m.LegacyPengajuanIndexRedirectPage,
  })),
);
const LegacyPengajuanCategoryRedirectPage = lazy(() =>
  import('../pages/kpi/legacy-redirect').then((m) => ({
    default: m.LegacyPengajuanCategoryRedirectPage,
  })),
);
const EmployeeDatabasePage = lazy(() =>
  import('../pages/karyawan').then((m) => ({
    default: m.EmployeeDatabasePage,
  })),
);
const EmployeeFormPage = lazy(() =>
  import('../pages/karyawan/form-page').then((m) => ({
    default: m.EmployeeFormPage,
  })),
);
const SettingsPage = lazy(() =>
  import('../pages/pengaturan').then((m) => ({
    default: m.SettingsPage,
  })),
);
const ArchivePage = lazy(() =>
  import('../pages/arsip').then((m) => ({
    default: m.ArchivePage,
  })),
);
const ArchiveDocumentViewerPage = lazy(() =>
  import('../pages/arsip/viewer-page').then((m) => ({
    default: m.ArchiveDocumentViewerPage,
  })),
);
const AttendanceRecapPage = lazy(() =>
  import('../pages/presensi').then((m) => ({
    default: m.AttendanceRecapPage,
  })),
);
const EsignVerifyPage = lazy(() =>
  import('../pages/esign/verify-page').then((m) => ({
    default: m.EsignVerifyPage,
  })),
);
const EsignHistoryPage = lazy(() =>
  import('../pages/esign/history-page').then((m) => ({
    default: m.EsignHistoryPage,
  })),
);
const EsignSignRoutePage = lazy(() =>
  import('../pages/esign/sign-route-page').then((m) => ({
    default: m.EsignSignRoutePage,
  })),
);

function RouteLoadingFallback() {
  const printOverlayActive = useIsPrintLoadingActive();
  if (!shouldRenderInlineLoader({ printOverlayActive })) {
    return null;
  }

  return (
    <PageContainer>
      <BrandLoader
        variant="page"
        label="Memuat halaman..."
        testId="route-suspense-loader"
      />
    </PageContainer>
  );
}

function withRouteSuspense(element: ReactNode) {
  return <Suspense fallback={<RouteLoadingFallback />}>{element}</Suspense>;
}

function LegacyPresensiRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/dokumen/hrga/rekap-presensi${search}`} replace />;
}

function LegacyDocumentBaruRedirect() {
  const { category: rawCategory } = useParams();
  const { search, state } = useLocation();
  const resolved = resolveCategoryFromRouteParam(rawCategory);
  if (!resolved) {
    return <Navigate to="/dokumen/hrga" replace />;
  }
  return (
    <Navigate
      to={buildDocumentFormPath(resolved, search)}
      replace
      state={state}
    />
  );
}

function LegacySubdomainFormRedirect() {
  const { category: rawCategory } = useParams();
  const { search, state } = useLocation();
  const resolved = resolveCategoryFromRouteParam(rawCategory);
  if (!resolved) {
    return <Navigate to="/" replace />;
  }
  const canonicalPath = buildDocumentPublicFormPath(resolved, {
    hostname: 'form.pmpi.my.id',
  });
  return <Navigate to={`${canonicalPath}${search}`} replace state={state} />;
}

function ExternalSubdomainRedirect({ baseOrigin, pathPrefix = '' }: { baseOrigin: string; pathPrefix?: string }) {
  const { category } = useParams();
  const { pathname, search } = useLocation();
  const targetPath = category
    ? `${pathPrefix}/${encodeURIComponent(category)}`
    : pathname;
  const targetUrl = `${baseOrigin}${targetPath}${search}`;

  useEffect(() => {
    window.location.replace(targetUrl);
  }, [targetUrl]);

  return withRouteSuspense(<RootLandingPage />);
}

function buildPortalRoutes(): RouteObject[] {
  return [
    {
      path: '/sign',
      element: withRouteSuspense(<EsignSignRoutePage />),
      errorElement: <RouteErrorFallback />,
    },
    {
      path: '/verify',
      element: withRouteSuspense(<EsignVerifyPage />),
      errorElement: <RouteErrorFallback />,
    },
    {
      path: '/history',
      element: withRouteSuspense(<EsignHistoryPage />),
      errorElement: <RouteErrorFallback />,
    },
    {
      path: '/form/:category',
      element: withRouteSuspense(<DocumentFormPage publicMode />),
      errorElement: <RouteErrorFallback />,
    },
    {
      path: '/',
      element: <AppShell />,
      errorElement: <RouteErrorFallback />,
      children: [
        {
          errorElement: <RouteErrorFallback />,
          children: [
            { index: true, element: withRouteSuspense(<HomePage />) },
            { path: 'dashboard', element: <Navigate to="/" replace /> },
            { path: 'aturan-umum', element: withRouteSuspense(<SopDirectoryPage />) },
            { path: 'aturan-umum/:slug', element: withRouteSuspense(<SopDetailPage />) },
            {
              path: 'peraturan-perusahaan',
              element: withRouteSuspense(<PeraturanPerusahaanPage />),
            },
            { path: 'sop', element: withRouteSuspense(<LegacySopIndexRedirectPage />) },
            { path: 'sop/:slug', element: withRouteSuspense(<LegacySopDetailRedirectPage />) },
            { path: 'dokumen', element: <Navigate to="/dokumen/hrga" replace /> },
            {
              path: 'dokumen/hrga',
              element: withRouteSuspense(<DokumenHrgaPage />),
            },
            {
              path: 'dokumen/hrga/draft',
              element: <Navigate to="/dokumen/hrga/riwayat?tab=draft" replace />,
            },
            {
              path: 'dokumen/hrga/riwayat',
              element: withRouteSuspense(<DocumentHrgaHistoryPage />),
            },
            {
              path: 'dokumen/hrga/rekap-presensi',
              element: withRouteSuspense(<AttendanceRecapPage />),
            },
            {
              path: 'dokumen/umum',
              element: withRouteSuspense(<DokumenUmumPage />),
            },
            {
              path: 'dokumen/umum/draft',
              element: <Navigate to="/dokumen/umum/riwayat?tab=draft" replace />,
            },
            {
              path: 'dokumen/umum/riwayat',
              element: withRouteSuspense(<DocumentUmumHistoryPage />),
            },
            {
              path: 'dokumen/draft',
              element: <Navigate to="/dokumen/hrga/riwayat?tab=draft" replace />,
            },
            {
              path: 'dokumen/riwayat',
              element: <Navigate to="/dokumen/hrga/riwayat" replace />,
            },
            {
              path: 'dokumen/register-nomor',
              element: withRouteSuspense(<LetterNumberRegisterPage />),
            },
            {
              path: 'dokumen/register-nomor/pengaturan',
              element: withRouteSuspense(<LetterNumberFormatSettingsPage />),
            },
            {
              path: 'dokumen/template-kop',
              element: withRouteSuspense(<LetterheadTemplatesPage />),
            },
            {
              path: 'dokumen/:category',
              element: withRouteSuspense(<DocumentFormPage />),
            },
            {
              path: 'dokumen/:category/baru',
              element: <LegacyDocumentBaruRedirect />,
            },
            {
              path: 'dokumen/:category/:id/ubah',
              element: withRouteSuspense(<DocumentFormPage />),
            },
            {
              path: 'dokumen/:category/:id',
              element: withRouteSuspense(<DocumentDetailPage />),
            },
            {
              path: 'pengajuan',
              element: withRouteSuspense(<LegacyPengajuanIndexRedirectPage />),
            },
            {
              path: 'pengajuan/:category/*',
              element: withRouteSuspense(<LegacyPengajuanCategoryRedirectPage />),
            },
            {
              path: 'pengajuan/:category',
              element: withRouteSuspense(<LegacyPengajuanCategoryRedirectPage />),
            },
            { path: 'jobdesk', element: withRouteSuspense(<JobDeskDirectoryPage />) },
            {
              path: 'jobdesk/:deptSlug/sop/:slug',
              element: withRouteSuspense(<DepartmentSopDetailPage />),
            },
            {
              path: 'jobdesk/:deptSlug/:roleSlug/record-kpi',
              element: withRouteSuspense(<KpiRecordPage />),
            },
            {
              path: 'jobdesk/:deptSlug/:roleSlug',
              element: withRouteSuspense(<PositionWorkspacePage />),
            },
            {
              path: 'jobdesk/:deptSlug',
              element: withRouteSuspense(<DepartmentDetailPage />),
            },
            { path: 'presensi', element: <LegacyPresensiRedirect /> },
            { path: 'karyawan', element: withRouteSuspense(<EmployeeDatabasePage />) },
            { path: 'organistruktur', element: withRouteSuspense(<OrganistrukturPage />) },
            { path: 'karyawan/baru', element: withRouteSuspense(<EmployeeFormPage />) },
            { path: 'karyawan/:id/ubah', element: withRouteSuspense(<EmployeeFormPage />) },
            { path: 'arsip', element: withRouteSuspense(<ArchivePage />) },
            {
              path: 'arsip/:itemId',
              element: withRouteSuspense(<ArchiveDocumentViewerPage />),
            },
            { path: 'pengaturan', element: withRouteSuspense(<SettingsPage />) },
            { path: 'kpi', element: withRouteSuspense(<KpiIndexRedirectPage />) },
            { path: 'kpi/:roleSlug', element: withRouteSuspense(<KpiRoleRedirectPage />) },
            { path: '*', element: withRouteSuspense(<NotFoundPage />) },
          ],
        },
      ],
    },
  ];
}

export function buildRoutesForHostMode(mode: PortalHostMode): RouteObject[] {
  if (mode === 'root') {
    return [
      {
        path: '/',
        element: withRouteSuspense(<RootLandingPage />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/form/:category',
        element: <ExternalSubdomainRedirect baseOrigin={FORM_DOMAIN} />,
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/verify',
        element: <ExternalSubdomainRedirect baseOrigin={ESIGN_DOMAIN} />,
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/history',
        element: <ExternalSubdomainRedirect baseOrigin={ESIGN_DOMAIN} />,
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/sign',
        element: <ExternalSubdomainRedirect baseOrigin={ESIGN_DOMAIN} />,
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '*',
        element: withRouteSuspense(<RootLandingPage />),
        errorElement: <RouteErrorFallback />,
      },
    ];
  }

  if (mode === 'form') {
    return [
      {
        path: '/',
        element: withRouteSuspense(<FormLandingPage />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/form/:category',
        element: <LegacySubdomainFormRedirect />,
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/verify',
        element: withRouteSuspense(<EsignVerifyPage />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/history',
        element: withRouteSuspense(<EsignHistoryPage />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/sign',
        element: withRouteSuspense(<EsignSignRoutePage />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/:category',
        element: withRouteSuspense(<DocumentFormPage publicMode />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '*',
        element: withRouteSuspense(<FormLandingPage />),
        errorElement: <RouteErrorFallback />,
      },
    ];
  }

  if (mode === 'esign') {
    return [
      {
        path: '/',
        element: withRouteSuspense(<EsignVerifyPage />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/verify',
        element: withRouteSuspense(<EsignVerifyPage />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/history',
        element: withRouteSuspense(<EsignHistoryPage />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '/sign',
        element: withRouteSuspense(<EsignSignRoutePage />),
        errorElement: <RouteErrorFallback />,
      },
      {
        path: '*',
        element: <Navigate to="/verify" replace />,
        errorElement: <RouteErrorFallback />,
      },
    ];
  }

  return buildPortalRoutes();
}

const activeHostMode = resolveHostMode(
  typeof window !== 'undefined' ? window.location.hostname : undefined,
);

export const router = createBrowserRouter(buildRoutesForHostMode(activeHostMode));
