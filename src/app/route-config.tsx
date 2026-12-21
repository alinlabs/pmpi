import { Suspense, lazy, type ReactNode } from 'react';
import { Navigate, createBrowserRouter } from 'react-router';
import { AppShell } from '../components/app-shell';
import { BrandLoader } from '../components/brand-loader';
import { shouldRenderInlineLoader } from '../components/brand-loader-utils';
import { PageContainer } from '../components/page-container';
import { useIsPrintLoadingActive } from '../pdf-generator/print-loading-context';
import { RouteErrorFallback } from './app-error-boundary';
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

export const router = createBrowserRouter([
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
            path: 'dokumen/:category',
            element: <Navigate to="/dokumen/hrga" replace />,
          },
          {
            path: 'dokumen/:category/baru',
            element: withRouteSuspense(<DocumentFormPage />),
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
          { path: 'karyawan', element: withRouteSuspense(<EmployeeDatabasePage />) },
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
]);
