import { Pencil, Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { COMPANY_NAME } from '../../components/navigation-items';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { CreateKpiRecordInput } from '../../data/schemas/kpi-record-schema';
import { getRepositories } from '../../data/services/repository-factory';
import { employeeService } from '../../features/employees/employee-service';
import {
  jobDeskService,
  type PositionWorkspaceDetailResult,
} from '../../features/job-desk/job-desk-service';
import { buildInitialRecordDraftValues } from '../../features/kpi/kpi-record-service';
import { resolveDirectSupervisorForPosition } from '../../features/organization/org-hierarchy';
import { getTodayDateOnly } from '../../lib/date-only';
import { PdfHeaderControls } from '../../pdf-generator/header-controls';
import { usePrintLoadingOverlay } from '../../pdf-generator/print-loading-context';
import type { KpiRecordPdfPayload } from '../../pdf-generator/types';
import {
  PdfDocumentViewer,
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';
import { KpiRecordForm, type KpiRecordFormHandle } from './components/kpi-record-form';
import { getDefaultMonthYearLabel, useKpiWorkspaceState } from './use-kpi-workspace';

type RecordPageViewMode = 'form' | 'preview';

export function KpiRecordPage() {
  const { deptSlug, roleSlug } = useParams();
  const formRef = useRef<KpiRecordFormHandle | null>(null);
  const pdfViewerRef = useRef<PdfDocumentViewerHandle | null>(null);

  const [detail, setDetail] = useState<PositionWorkspaceDetailResult | null>(null);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [jobRoles, setJobRoles] = useState<JobRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<RecordPageViewMode>('form');
  const [submittedRecord, setSubmittedRecord] = useState<CreateKpiRecordInput | null>(null);
  const [formResetVersion, setFormResetVersion] = useState(0);
  const [printing, setPrinting] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingJpg, setExportingJpg] = useState(false);
  const [pendingPrint, setPendingPrint] = useState(false);
  const [pdfReady, setPdfReady] = useState(false);
  const [zoom, setZoom] = useState<PdfZoomPreset>(1);

  usePrintLoadingOverlay(
    printing || pendingPrint,
    'Menyiapkan cetak Record KPI...',
  );

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      try {
        if (!deptSlug || !roleSlug) {
          setDetail(null);
          return;
        }
        const [loaded, loadedEmployees, loadedJobRoles] = await Promise.all([
          jobDeskService.getPositionWorkspaceDetail(deptSlug, roleSlug),
          employeeService.list().catch(() => [] as EmployeeRecord[]),
          getRepositories().jobRoles.list().catch(() => [] as JobRole[]),
        ]);
        if (!active) return;
        setDetail(loaded);
        setEmployees(loadedEmployees);
        setJobRoles(loadedJobRoles);
      } catch {
        if (!active) return;
        setErrorMessage('Formulir Record KPI tidak dapat dimuat saat ini.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [deptSlug, roleSlug]);

  const roleCode = detail?.role.code;
  const kpiState = useKpiWorkspaceState(roleCode);

  const initialDraftValues = useMemo(() => {
    if (!detail || !kpiState.generalConfig) return null;
    const hierarchyResolution =
      jobRoles.length > 0
        ? resolveDirectSupervisorForPosition({
            positionTitle: detail.role.title,
            departmentName: detail.department.name,
            roles: jobRoles,
            employees,
          })
        : null;
    const supervisorRole =
      hierarchyResolution?.supervisorRole ?? detail.supervisorRole;
    const roleMatches =
      hierarchyResolution?.assignedSupervisors ??
      (supervisorRole
        ? employees.filter(
            (emp) =>
              emp.position.trim().toLocaleLowerCase('id-ID') ===
                supervisorRole.title.trim().toLocaleLowerCase('id-ID') &&
              emp.department.trim().toLocaleLowerCase('id-ID') ===
                supervisorRole.department.trim().toLocaleLowerCase('id-ID'),
          )
        : []);
    const matchedSupervisor =
      roleMatches.length === 1 ? roleMatches[0] : undefined;

    return buildInitialRecordDraftValues({
      role: detail.role,
      departmentCode: detail.department.code,
      departmentName: detail.department.name,
      roleKpis: detail.kpiItems,
      generalConfig: kpiState.generalConfig,
      todayIso: getTodayDateOnly(),
      defaultPeriodLabel: getDefaultMonthYearLabel(),
      defaultEvaluatorTitle: supervisorRole?.title ?? '',
      defaultEvaluatorName: matchedSupervisor?.fullName ?? '',
    });
  }, [detail, employees, jobRoles, kpiState.generalConfig]);

  const pdfPayload = useMemo<KpiRecordPdfPayload | null>(() => {
    if (!submittedRecord) return null;
    return {
      kind: 'kpi-record',
      record: submittedRecord,
      companyName: COMPANY_NAME,
    };
  }, [submittedRecord]);

  const handlePrint = useCallback(async () => {
    setPrinting(true);
    try {
      await pdfViewerRef.current?.print();
    } finally {
      setPrinting(false);
    }
  }, []);

  const handleDownload = useCallback(() => {
    pdfViewerRef.current?.download();
  }, []);

  const handleDownloadDocx = useCallback(async () => {
    setExportingDocx(true);
    try {
      await pdfViewerRef.current?.downloadDocx();
    } finally {
      setExportingDocx(false);
    }
  }, []);

  const handleDownloadJpg = useCallback(async () => {
    setExportingJpg(true);
    try {
      await pdfViewerRef.current?.downloadJpg();
    } finally {
      setExportingJpg(false);
    }
  }, []);

  const handleViewerRenderComplete = useCallback(() => {
    setPdfReady(true);
    if (pendingPrint) {
      setPendingPrint(false);
      void handlePrint();
    }
  }, [pendingPrint, handlePrint]);

  const handleOpenPreview = useCallback((validInput: CreateKpiRecordInput) => {
    setPdfReady(false);
    setSubmittedRecord(validInput);
    setViewMode('preview');
    if (typeof document !== 'undefined') {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleHeaderPrintFromForm = useCallback(() => {
    const validInput = formRef.current?.submitForPreview();
    if (!validInput) return;
    setPdfReady(false);
    setPendingPrint(false);
    setSubmittedRecord(validInput);
    setViewMode('preview');
    if (typeof document !== 'undefined') {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleResetForm = useCallback(() => {
    setSubmittedRecord(null);
    setPdfReady(false);
    setPendingPrint(false);
    setViewMode('form');
    setFormResetVersion((prev) => prev + 1);
    if (typeof document !== 'undefined') {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const standarkpiBackTo =
    deptSlug && roleSlug
      ? `/jobdesk/${deptSlug}/${roleSlug}?tab=kpi`
      : deptSlug
        ? `/jobdesk/${deptSlug}`
        : '/jobdesk';

  const headerConfig = useMemo(() => {
    if (loading || kpiState.generalLoading) {
      return {
        title: 'Memuat Record KPI',
        backTo: standarkpiBackTo,
        backLabel: 'Kembali ke Standar KPI',
      };
    }

    if (errorMessage) {
      return {
        title: 'Record KPI',
        backTo: standarkpiBackTo,
        backLabel: 'Kembali ke Standar KPI',
      };
    }

    if (!detail) {
      return {
        title: 'Posisi tidak ditemukan',
        backTo: deptSlug ? `/jobdesk/${deptSlug}` : '/jobdesk',
        backLabel: 'Kembali ke Departemen',
      };
    }

    const backToKpi = `/jobdesk/${detail.department.slug}/${detail.role.slug}?tab=kpi`;

    if (viewMode === 'preview' && submittedRecord) {
      return {
        title: `Pratinjau Record KPI — ${detail.role.title}`,
        backTo: backToKpi,
        backLabel: `Kembali ke Standar KPI ${detail.role.title}`,
        actions: (
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setViewMode('form')}
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Ubah Isian</span>
              <span className="sm:hidden">Ubah</span>
            </Button>
            <PdfHeaderControls
              zoom={zoom}
              onZoomChange={setZoom}
              ready={pdfReady}
              printing={printing}
              exportingDocx={exportingDocx}
              exportingJpg={exportingJpg}
              onPrint={() => void handlePrint()}
              onDownload={handleDownload}
              onDownloadDocx={() => void handleDownloadDocx()}
              onDownloadJpg={() => void handleDownloadJpg()}
            />
          </>
        ),
      };
    }

    return {
      title: `Record KPI — ${detail.role.title}`,
      backTo: backToKpi,
      backLabel: `Kembali ke Standar KPI ${detail.role.title}`,
      actions: (
        <button
          type="button"
          data-testid="kpi-record-header-print-preview"
          onClick={handleHeaderPrintFromForm}
          aria-label="Lihat pratinjau dokumen Record KPI"
          title="Lihat pratinjau PDF / Cetak"
          className="w-9 h-9 inline-flex items-center justify-center rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <Printer className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      ),
    };
  }, [
    loading,
    kpiState.generalLoading,
    errorMessage,
    detail,
    deptSlug,
    standarkpiBackTo,
    viewMode,
    submittedRecord,
    printing,
    exportingDocx,
    exportingJpg,
    pdfReady,
    zoom,
    handlePrint,
    handleDownload,
    handleDownloadDocx,
    handleDownloadJpg,
    handleHeaderPrintFromForm,
  ]);

  usePageHeader(headerConfig);

  if (loading || kpiState.generalLoading) {
    return (
      <PageContainer>
        <LoadingState label="Menyiapkan formulir pengisian Record KPI..." rows={5} />
      </PageContainer>
    );
  }

  if (errorMessage) {
    return (
      <PageContainer>
        <ErrorState
          title="Gagal memuat Record KPI"
          description={errorMessage}
          action={
            <LinkButton to={standarkpiBackTo} variant="secondary">
              Kembali ke Standar KPI
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  if (!detail || !initialDraftValues) {
    return (
      <PageContainer>
        <EmptyState
          title="Data posisi tidak tersedia"
          description="Periksa kembali tautan yang dibuka atau pilih posisi lain dari halaman departemen."
          action={
            <LinkButton to={deptSlug ? `/jobdesk/${deptSlug}` : '/jobdesk'} variant="primary">
              Kembali ke Departemen
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  const activeFormValues = submittedRecord ?? initialDraftValues;

  return (
    <PageContainer className="print:py-0">
      {viewMode === 'preview' && submittedRecord && pdfPayload ? (
        <PdfDocumentViewer
          ref={pdfViewerRef}
          source={pdfPayload}
          zoom={zoom}
          onPdfReady={() => setPdfReady(true)}
          onRenderComplete={handleViewerRenderComplete}
        />
      ) : (
        <KpiRecordForm
          ref={formRef}
          key={`${detail.role.code}-${formResetVersion}`}
          initialValues={activeFormValues}
          onPreview={handleOpenPreview}
          onReset={handleResetForm}
        />
      )}
    </PageContainer>
  );
}
