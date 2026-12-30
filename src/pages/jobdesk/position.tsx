import { Plus, Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { COMPANY_NAME } from '../../components/navigation-items';
import { PageContainer } from '../../components/page-container';
import {
  usePageHeader,
  type HeaderSearchFilterGroup,
} from '../../components/page-header-context';
import { Tabs, type TabItem } from '../../components/tabs';
import type { KpiFrequency } from '../../data/schemas/kpi-definition-schema';
import type { KpiGeneralConfig } from '../../data/schemas/kpi-general-schema';
import {
  jobDeskService,
  type PositionWorkspaceDetailResult,
} from '../../features/job-desk/job-desk-service';
import { formatKpiFrequencyLabel } from '../../lib/formatters';
import { PdfHeaderControls } from '../../pdf-generator/header-controls';
import { usePrintLoadingOverlay } from '../../pdf-generator/print-loading-context';
import type {
  JobDeskPdfPayload,
  KpiScorecardPdfPayload,
} from '../../pdf-generator/types';
import {
  PdfDocumentViewer,
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';
import {
  KPI_FREQUENCIES,
  type UnifiedKpiGroupFilter,
} from '../kpi/components/kpi-role-scorecard';
import { KpiWorkspace, type KpiWorkspaceView } from '../kpi/components/kpi-workspace';
import { useKpiWorkspaceState } from '../kpi/use-kpi-workspace';
import { JobDeskDetailView } from './components/job-desk-detail-view';

type PositionTabId = 'jobdesk' | 'kpi';

const LEGACY_RECORD_KPI_VIEWS = new Set(['record', 'baru', 'ubah', 'detail']);

function normalizePositionTab(rawTab: string | null): PositionTabId {
  return rawTab === 'kpi' ? 'kpi' : 'jobdesk';
}

function normalizeKpiView(rawView: string | null): KpiWorkspaceView {
  return rawView === 'hrd' ? 'hrd' : 'standar';
}

export function PositionWorkspacePage() {
  const { deptSlug, roleSlug } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const jobdeskPdfRef = useRef<PdfDocumentViewerHandle | null>(null);
  const kpiScorecardPdfRef = useRef<PdfDocumentViewerHandle | null>(null);

  const [detail, setDetail] = useState<PositionWorkspaceDetailResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingJpg, setExportingJpg] = useState(false);
  const [jobdeskPdfReady, setJobdeskPdfReady] = useState(false);
  const [kpiPdfReady, setKpiPdfReady] = useState(false);
  const [jobdeskZoom, setJobdeskZoom] = useState<PdfZoomPreset>(1);
  const [kpiZoom, setKpiZoom] = useState<PdfZoomPreset>(1);
  const [kpiQuery, setKpiQuery] = useState('');
  const [kpiGroupFilter, setKpiGroupFilter] = useState<UnifiedKpiGroupFilter>('all');
  const [kpiFrequencyFilter, setKpiFrequencyFilter] = useState<KpiFrequency | ''>('');

  const resetKpiFilters = useCallback(() => {
    setKpiQuery('');
    setKpiGroupFilter('all');
    setKpiFrequencyFilter('');
  }, []);

  const rawKpiView = searchParams.get('kpiView');
  const activeTab = normalizePositionTab(searchParams.get('tab'));
  const activeKpiView = normalizeKpiView(rawKpiView);
  const isPreviewMode = searchParams.get('preview') === 'pdf';
  const showJobdeskPdf = activeTab === 'jobdesk' && isPreviewMode;
  const showKpiPdf =
    activeTab === 'kpi' && activeKpiView === 'standar' && isPreviewMode;
  const shouldRedirectToRecordPage =
    Boolean(deptSlug && roleSlug) &&
    activeTab === 'kpi' &&
    rawKpiView !== null &&
    LEGACY_RECORD_KPI_VIEWS.has(rawKpiView);

  usePrintLoadingOverlay(
    printing,
    activeTab === 'kpi'
      ? 'Menyiapkan cetak Standar KPI...'
      : 'Menyiapkan cetak Uraian Jabatan...',
  );

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      setJobdeskPdfReady(false);
      setKpiPdfReady(false);
      resetKpiFilters();
      try {
        if (!deptSlug || !roleSlug) {
          setDetail(null);
          return;
        }
        const loaded = await jobDeskService.getPositionWorkspaceDetail(deptSlug, roleSlug);
        if (!active) return;
        setDetail(loaded);
      } catch {
        if (!active) return;
        setErrorMessage('Detail posisi tidak dapat dimuat saat ini.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [deptSlug, roleSlug, resetKpiFilters]);

  const roleCode = detail?.role.code;
  const kpiState = useKpiWorkspaceState(roleCode);

  const jobdeskPdfPayload = useMemo<JobDeskPdfPayload | null>(() => {
    if (!detail) return null;
    return {
      kind: 'job-desk',
      role: detail.role,
      companyName: COMPANY_NAME,
      supervisorTitle: detail.supervisorRole?.title ?? null,
      subordinateTitles: detail.subordinateRoles.map((item) => item.role.title),
    };
  }, [detail]);

  const kpiScorecardPdfPayload = useMemo<KpiScorecardPdfPayload | null>(() => {
    if (!detail) return null;
    return {
      kind: 'kpi-scorecard',
      scorecard: {
        role: detail.role,
        items: detail.kpiItems,
        weightSummary: detail.weightSummary,
      },
      generalConfig: kpiState.generalConfig,
      companyName: COMPANY_NAME,
    };
  }, [detail, kpiState.generalConfig]);

  const handleOpenPreview = useCallback(() => {
    if (activeTab === 'jobdesk') {
      setJobdeskPdfReady(false);
    } else {
      setKpiPdfReady(false);
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('preview', 'pdf');
    setSearchParams(nextParams, { replace: false });
    if (typeof document !== 'undefined') {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeTab, searchParams, setSearchParams]);

  const handleClosePreview = useCallback(() => {
    setJobdeskPdfReady(false);
    setKpiPdfReady(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('preview');
    setSearchParams(nextParams, { replace: true });
    if (typeof document !== 'undefined') {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [searchParams, setSearchParams]);

  const handleTabChange = useCallback(
    (nextTab: PositionTabId) => {
      setJobdeskPdfReady(false);
      setKpiPdfReady(false);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('tab', nextTab);
      nextParams.delete('preview');
      if (nextTab !== 'kpi') {
        nextParams.delete('kpiView');
        nextParams.delete('recordId');
      }
      setSearchParams(nextParams, { replace: true });
      if (typeof document !== 'undefined') {
        document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [searchParams, setSearchParams],
  );

  const handleKpiViewChange = useCallback(
    (nextView: KpiWorkspaceView) => {
      setKpiPdfReady(false);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('tab', 'kpi');
      nextParams.delete('recordId');
      nextParams.delete('preview');
      if (nextView === 'standar') {
        nextParams.delete('kpiView');
      } else {
        nextParams.set('kpiView', nextView);
      }
      setSearchParams(nextParams, { replace: false });
      if (typeof document !== 'undefined') {
        document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [searchParams, setSearchParams],
  );

  const handleOpenRecordPage = useCallback(() => {
    if (!detail) return;
    navigate(`/jobdesk/${detail.department.slug}/${detail.role.slug}/record-kpi`);
  }, [detail, navigate]);

  const handlePrint = useCallback(async () => {
    setPrinting(true);
    try {
      if (activeTab === 'jobdesk') {
        await jobdeskPdfRef.current?.print();
      } else {
        await kpiScorecardPdfRef.current?.print();
      }
    } finally {
      setPrinting(false);
    }
  }, [activeTab]);

  const handleDownloadJobdesk = useCallback(() => {
    jobdeskPdfRef.current?.download();
  }, []);

  const handleDownloadJobdeskDocx = useCallback(async () => {
    setExportingDocx(true);
    try {
      await jobdeskPdfRef.current?.downloadDocx();
    } finally {
      setExportingDocx(false);
    }
  }, []);

  const handleDownloadJobdeskJpg = useCallback(async () => {
    setExportingJpg(true);
    try {
      await jobdeskPdfRef.current?.downloadJpg();
    } finally {
      setExportingJpg(false);
    }
  }, []);

  const handleDownloadKpi = useCallback(() => {
    kpiScorecardPdfRef.current?.download();
  }, []);

  const handleDownloadKpiDocx = useCallback(async () => {
    setExportingDocx(true);
    try {
      await kpiScorecardPdfRef.current?.downloadDocx();
    } finally {
      setExportingDocx(false);
    }
  }, []);

  const handleDownloadKpiJpg = useCallback(async () => {
    setExportingJpg(true);
    try {
      await kpiScorecardPdfRef.current?.downloadJpg();
    } finally {
      setExportingJpg(false);
    }
  }, []);

  const handleGeneralConfigSaved = useCallback(
    (nextConfig: KpiGeneralConfig, notice: string) => {
      kpiState.setGeneralConfig(nextConfig);
      kpiState.setFeedbackMessage(notice);
    },
    [kpiState],
  );

  const kpiSearchFilterGroups = useMemo<HeaderSearchFilterGroup[]>(() => {
    if (!detail) return [];
    const activeGeneralItems = kpiState.generalConfig
      ? kpiState.generalConfig.items.filter((item) => item.active)
      : [];
    const generalSharePercent =
      kpiState.generalConfig && activeGeneralItems.length > 0
        ? kpiState.generalConfig.generalSharePercent
        : 0;
    const roleSharePercent = Math.round((100 - generalSharePercent) * 100) / 100;
    const generalCount = generalSharePercent > 0 ? activeGeneralItems.length : 0;
    const roleCount = detail.kpiItems.length;
    const totalCount = generalCount + roleCount;

    const groups: HeaderSearchFilterGroup[] = [];
    if (generalCount > 0) {
      groups.push({
        id: 'group',
        label: 'Kelompok KPI',
        value: kpiGroupFilter,
        defaultValue: 'all',
        onChange: (nextVal) =>
          setKpiGroupFilter(
            nextVal === 'general' || nextVal === 'role' ? nextVal : 'all',
          ),
        options: [
          { value: 'all', label: 'Semua kelompok', count: totalCount },
          {
            value: 'general',
            label: `KPI Umum (${generalSharePercent}%)`,
            count: generalCount,
          },
          {
            value: 'role',
            label: `KPI Posisi (${roleSharePercent}%)`,
            count: roleCount,
          },
        ],
      });
    }

    const freqCounts = new Map<KpiFrequency, number>();
    if (generalCount > 0) {
      for (const item of activeGeneralItems) {
        freqCounts.set(item.frequency, (freqCounts.get(item.frequency) ?? 0) + 1);
      }
    }
    for (const item of detail.kpiItems) {
      freqCounts.set(item.frequency, (freqCounts.get(item.frequency) ?? 0) + 1);
    }

    const availableFrequencies = KPI_FREQUENCIES.filter(
      (freq) => (freqCounts.get(freq) ?? 0) > 0,
    );
    if (availableFrequencies.length > 1) {
      groups.push({
        id: 'frequency',
        label: 'Frekuensi Penilaian',
        value: kpiFrequencyFilter,
        defaultValue: '',
        onChange: (nextVal) => setKpiFrequencyFilter(nextVal as KpiFrequency | ''),
        options: [
          { value: '', label: 'Semua frekuensi', count: totalCount },
          ...availableFrequencies.map((freq) => ({
            value: freq,
            label: formatKpiFrequencyLabel(freq),
            count: freqCounts.get(freq) ?? 0,
          })),
        ],
      });
    }

    return groups;
  }, [detail, kpiState.generalConfig, kpiGroupFilter, kpiFrequencyFilter]);

  const fallbackBackTo = deptSlug ? `/jobdesk/${deptSlug}` : '/jobdesk';

  const headerConfig = useMemo(() => {
    if (loading) {
      return {
        title: 'Memuat Posisi',
        backTo: fallbackBackTo,
        backLabel: 'Kembali ke Departemen',
      };
    }

    if (errorMessage) {
      return {
        title: 'Detail Posisi',
        backTo: fallbackBackTo,
        backLabel: 'Kembali ke Departemen',
      };
    }

    if (!detail) {
      return {
        title: 'Posisi tidak ditemukan',
        backTo: fallbackBackTo,
        backLabel: 'Kembali ke Departemen',
      };
    }

    const departmentBackTo = `/jobdesk/${detail.department.slug}`;
    const positionBasePath = `/jobdesk/${detail.department.slug}/${detail.role.slug}`;

    if (activeTab === 'jobdesk') {
      if (showJobdeskPdf) {
        return {
          title: `Pratinjau Jobdesk — ${detail.role.title}`,
          mobileDescription: detail.role.title,
          backTo: positionBasePath,
          backLabel: `Kembali ke Jobdesk ${detail.role.title}`,
          onBack: handleClosePreview,
          actions: (
            <PdfHeaderControls
              zoom={jobdeskZoom}
              onZoomChange={setJobdeskZoom}
              ready={jobdeskPdfReady}
              printing={printing}
              exportingDocx={exportingDocx}
              exportingJpg={exportingJpg}
              onPrint={() => void handlePrint()}
              onDownload={handleDownloadJobdesk}
              onDownloadDocx={() => void handleDownloadJobdeskDocx()}
              onDownloadJpg={() => void handleDownloadJobdeskJpg()}
            />
          ),
        };
      }

      return {
        title: detail.role.title,
        backTo: departmentBackTo,
        backLabel: `Kembali ke ${detail.department.name}`,
        actions: (
          <button
            type="button"
            data-testid="jobdesk-header-print-preview"
            aria-label="Lihat pratinjau dokumen Uraian Jabatan"
            title="Lihat pratinjau PDF / Cetak"
            onClick={handleOpenPreview}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Printer className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ),
      };
    }

    if (activeKpiView === 'hrd') {
      return {
        title: detail.role.title,
        backTo: departmentBackTo,
        backLabel: `Kembali ke ${detail.department.name}`,
        actions: (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleKpiViewChange('standar')}
          >
            <span className="hidden sm:inline">Kembali ke Standar KPI</span>
            <span className="sm:hidden">Standar KPI</span>
          </Button>
        ),
      };
    }

    if (showKpiPdf) {
      return {
        title: `Pratinjau Standar KPI — ${detail.role.title}`,
        mobileDescription: detail.role.title,
        backTo: `${positionBasePath}?tab=kpi`,
        backLabel: `Kembali ke Standar KPI ${detail.role.title}`,
        onBack: handleClosePreview,
        actions: (
          <PdfHeaderControls
            zoom={kpiZoom}
            onZoomChange={setKpiZoom}
            ready={kpiPdfReady}
            printing={printing}
            exportingDocx={exportingDocx}
            exportingJpg={exportingJpg}
            onPrint={() => void handlePrint()}
            onDownload={handleDownloadKpi}
            onDownloadDocx={() => void handleDownloadKpiDocx()}
            onDownloadJpg={() => void handleDownloadKpiJpg()}
          />
        ),
      };
    }

    const recordKpiPath = `${positionBasePath}/record-kpi`;
    const activeGeneralCount =
      kpiState.generalConfig && kpiState.generalConfig.generalSharePercent > 0
        ? kpiState.generalConfig.items.filter((item) => item.active).length
        : 0;
    const hasKpiSearchableRows =
      !kpiState.generalLoading && activeGeneralCount + detail.kpiItems.length > 0;

    return {
      title: detail.role.title,
      backTo: departmentBackTo,
      backLabel: `Kembali ke ${detail.department.name}`,
      search: hasKpiSearchableRows
        ? {
            value: kpiQuery,
            onChange: setKpiQuery,
            placeholder: 'Cari kode, nama indikator, rumus, atau sumber bukti...',
            ariaLabel: 'Cari indikator KPI',
            openAriaLabel: 'Cari indikator KPI',
            filterLabel: 'Filter Indikator KPI',
            filterGroups:
              kpiSearchFilterGroups.length > 0 ? kpiSearchFilterGroups : undefined,
          }
        : undefined,
      actions: (
        <>
          <button
            type="button"
            data-testid="kpi-header-print-preview"
            aria-label="Lihat pratinjau dokumen Standar KPI"
            title="Lihat pratinjau PDF / Cetak"
            onClick={handleOpenPreview}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Printer className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <LinkButton to={recordKpiPath} variant="primary" size="sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Record KPI</span>
          </LinkButton>
        </>
      ),
    };
  }, [
    loading,
    errorMessage,
    detail,
    fallbackBackTo,
    activeTab,
    activeKpiView,
    showJobdeskPdf,
    showKpiPdf,
    jobdeskPdfReady,
    kpiPdfReady,
    jobdeskZoom,
    kpiZoom,
    printing,
    exportingDocx,
    exportingJpg,
    kpiState.generalConfig,
    kpiState.generalLoading,
    kpiQuery,
    kpiSearchFilterGroups,
    handleOpenPreview,
    handleClosePreview,
    handlePrint,
    handleDownloadJobdesk,
    handleDownloadJobdeskDocx,
    handleDownloadJobdeskJpg,
    handleDownloadKpi,
    handleDownloadKpiDocx,
    handleDownloadKpiJpg,
    handleKpiViewChange,
  ]);

  usePageHeader(headerConfig);

  if (shouldRedirectToRecordPage && deptSlug && roleSlug) {
    return <Navigate to={`/jobdesk/${deptSlug}/${roleSlug}/record-kpi`} replace />;
  }

  if (loading) {
    return (
      <PageContainer>
        <LoadingState label="Memuat detail posisi dan KPI..." rows={5} />
      </PageContainer>
    );
  }

  if (errorMessage) {
    return (
      <PageContainer>
        <ErrorState
          title="Gagal memuat detail posisi"
          description={errorMessage}
          action={
            <LinkButton to={fallbackBackTo} variant="secondary">
              Kembali ke Departemen
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  if (!detail) {
    return (
      <PageContainer>
        <EmptyState
          title="Data posisi tidak tersedia"
          description="Periksa kembali tautan yang dibuka atau pilih posisi lain dari halaman departemen."
          action={
            <LinkButton to={fallbackBackTo} variant="primary">
              Kembali ke Departemen
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  const {
    role,
    supervisorRole,
    supervisorDepartment,
    subordinateRoles,
    kpiItems,
    weightSummary,
  } = detail;

  if (showJobdeskPdf && jobdeskPdfPayload) {
    return (
      <PageContainer className="print:py-0">
        <div data-testid="jobdesk-pdf-preview" className="pb-12">
          <PdfDocumentViewer
            ref={jobdeskPdfRef}
            source={jobdeskPdfPayload}
            zoom={jobdeskZoom}
            onPdfReady={() => setJobdeskPdfReady(true)}
          />
        </div>
      </PageContainer>
    );
  }

  if (showKpiPdf && kpiScorecardPdfPayload) {
    return (
      <PageContainer className="print:py-0">
        <div data-testid="kpi-pdf-preview" className="pb-12">
          <PdfDocumentViewer
            ref={kpiScorecardPdfRef}
            source={kpiScorecardPdfPayload}
            zoom={kpiZoom}
            onPdfReady={() => setKpiPdfReady(true)}
          />
        </div>
      </PageContainer>
    );
  }

  const tabItems: TabItem<PositionTabId>[] = [
    {
      id: 'jobdesk',
      label: 'Jobdesk',
      content: (
        <JobDeskDetailView
          role={role}
          supervisorRole={supervisorRole}
          supervisorDepartmentSlug={supervisorDepartment?.slug ?? null}
          subordinateRoles={subordinateRoles.map((item) => ({
            role: item.role,
            departmentSlug: item.department.slug,
          }))}
          kpiCount={kpiItems.length}
          onOpenKpiTab={() => handleTabChange('kpi')}
        />
      ),
    },
    {
      id: 'kpi',
      label: 'KPI',
      content: (
        <KpiWorkspace
          view={activeKpiView}
          onChangeView={handleKpiViewChange}
          onCreateRecord={handleOpenRecordPage}
          role={role}
          roleKpis={kpiItems}
          weightSummary={weightSummary}
          generalConfig={kpiState.generalConfig}
          generalLoading={kpiState.generalLoading}
          feedbackMessage={kpiState.feedbackMessage}
          onDismissFeedback={() => kpiState.setFeedbackMessage(null)}
          onGeneralConfigSaved={handleGeneralConfigSaved}
          searchQuery={kpiQuery}
          groupFilter={kpiGroupFilter}
          frequencyFilter={kpiFrequencyFilter}
          onResetSearchFilters={resetKpiFilters}
        />
      ),
    },
  ];

  return (
    <Tabs
      sticky
      ariaLabel={`Informasi posisi ${role.title}`}
      items={tabItems}
      activeId={activeTab}
      onChange={handleTabChange}
      panelClassName="print:mt-0"
    />
  );
}
