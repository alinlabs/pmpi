import { Download, Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { LetterNumberRegisterEntry } from '../../data/schemas/letter-number-register-schema';
import type {
  CreateSubmissionInput,
  SubmissionRequest,
  SubmissionStatus,
} from '../../data/schemas/submission-request-schema';
import {
  submissionCategorySchema,
  type SubmissionCategoryCatalogItem,
} from '../../data/schemas/submission-type-schema';
import { getRepositories } from '../../data/services/repository-factory';
import {
  resolveDocumentDraftPath,
  resolveDocumentGroupBasePath,
  resolveDocumentGroupForCategory,
  resolveDocumentGroupLabel,
} from '../../features/documents/document-group-routing';
import {
  documentService,
  type DocumentConfig,
} from '../../features/documents/document-service';
import { letterNumberRegisterService } from '../../features/documents/letter-number-register-service';
import { employeeService } from '../../features/employees/employee-service';
import { getTodayDateOnly } from '../../lib/date-only';
import {
  buildBatchEmployeesPdf,
  resolveBatchTargetEmployees,
} from '../../pdf-generator/batch-employees-pdf';
import { downloadPdfBlob } from '../../pdf-generator/generator';
import { PdfHeaderControls } from '../../pdf-generator/header-controls';
import { usePrintLoadingOverlay } from '../../pdf-generator/print-loading-context';
import {
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';
import { DocumentForm } from './document-form';
import type { DocumentFormValues } from './document-form-helpers';

export function DocumentFormPage() {
  const { category: rawCategory, id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const navigationFrom = (location.state as { from?: 'riwayat' | 'draft' } | null)?.from;
  const parsedCategory = submissionCategorySchema.safeParse(rawCategory);
  const category = parsedCategory.success ? parsedCategory.data : null;
  const isEdit = Boolean(id);
  const preselectedEmployeeId = !isEdit ? searchParams.get('employeeId') : null;
  const preselectedChecklistId = !isEdit ? searchParams.get('fromChecklist') : null;

  const pdfViewerRef = useRef<PdfDocumentViewerHandle | null>(null);
  const getFormValuesRef = useRef<(() => DocumentFormValues) | null>(null);
  const savedScrollTopRef = useRef<number>(0);
  const wasPreviewOpenRef = useRef<boolean>(false);

  const [config, setConfig] = useState<DocumentConfig | null>(null);
  const [categoryCatalog, setCategoryCatalog] =
    useState<SubmissionCategoryCatalogItem | null>(null);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [jobRoles, setJobRoles] = useState<JobRole[]>([]);
  const [existingDocuments, setExistingDocuments] = useState<SubmissionRequest[]>([]);
  const [registerEntries, setRegisterEntries] = useState<LetterNumberRegisterEntry[]>([]);
  const [existingRecord, setExistingRecord] = useState<SubmissionRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [batchDownloading, setBatchDownloading] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [exportingJpg, setExportingJpg] = useState(false);
  const [pdfReady, setPdfReady] = useState(false);
  const [zoom, setZoom] = useState<PdfZoomPreset>(1);

  usePrintLoadingOverlay(
    batchDownloading || printing,
    batchDownloading
      ? 'Menyiapkan PDF semua karyawan...'
      : 'Menyiapkan dokumen cetak...',
  );

  useEffect(() => {
    let active = true;

    async function load() {
      if (!category) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError(null);
      try {
        const [
          loadedConfig,
          loadedEmployees,
          loadedJobRoles,
          loadedCategoryDocuments,
          loadedRegisterEntries,
        ] = await Promise.all([
          documentService.loadConfig(),
          employeeService.list().catch(() => [] as EmployeeRecord[]),
          getRepositories().jobRoles.list().catch(() => [] as JobRole[]),
          documentService.list().catch(() => [] as SubmissionRequest[]),
          letterNumberRegisterService
            .list()
            .catch(() => [] as LetterNumberRegisterEntry[]),
        ]);
        if (!active) return;

        const matchedCatalog =
          loadedConfig.categories.find((item) => item.category === category) ?? null;
        setConfig(loadedConfig);
        setCategoryCatalog(matchedCatalog);
        setEmployees(loadedEmployees);
        setJobRoles(loadedJobRoles);
        setExistingDocuments(loadedCategoryDocuments);
        setRegisterEntries(loadedRegisterEntries);

        if (id) {
          const found = await documentService.getById(id);
          if (!active) return;
          setExistingRecord(found && found.category === category ? found : null);
        } else {
          setExistingRecord(null);
        }
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'Formulir dokumen tidak dapat dimuat saat ini.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [category, id]);

  const canRenderForm = Boolean(
    category &&
      !loading &&
      !loadError &&
      config &&
      categoryCatalog &&
      !(isEdit && (!existingRecord || existingRecord.status !== 'draft')),
  );
  const isPdfPreview = canRenderForm && searchParams.get('preview') === 'pdf';

  useEffect(() => {
    const mainEl = document.getElementById('main-content');
    if (isPdfPreview && !wasPreviewOpenRef.current) {
      savedScrollTopRef.current = mainEl?.scrollTop ?? 0;
      if (mainEl) {
        mainEl.scrollTo({ top: 0, behavior: 'auto' });
      }
    } else if (!isPdfPreview && wasPreviewOpenRef.current) {
      setPdfReady(false);
      const restoreTop = savedScrollTopRef.current;
      requestAnimationFrame(() => {
        document.getElementById('main-content')?.scrollTo({ top: restoreTop, behavior: 'auto' });
      });
    }
    wasPreviewOpenRef.current = isPdfPreview;
  }, [isPdfPreview]);

  const handleOpenPdfPreview = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setPdfReady(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('preview', 'pdf');
    navigate(
      {
        pathname: location.pathname,
        search: `?${nextParams.toString()}`,
      },
      {
        state: {
          ...((location.state as Record<string, unknown> | null) ?? {}),
          pdfPreviewFromForm: true,
        },
      },
    );
  }, [location.pathname, location.state, navigate, searchParams]);

  const handleClosePdfPreview = useCallback(() => {
    const stateObj = location.state as { pdfPreviewFromForm?: boolean } | null;
    if (stateObj?.pdfPreviewFromForm) {
      navigate(-1);
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('preview');
    const cleanSearch = nextParams.toString();
    navigate(
      {
        pathname: location.pathname,
        search: cleanSearch ? `?${cleanSearch}` : '',
      },
      { replace: true, state: location.state },
    );
  }, [location.pathname, location.state, navigate, searchParams]);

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

  const handleDownloadJpg = useCallback(async () => {
    setExportingJpg(true);
    try {
      await pdfViewerRef.current?.downloadJpg();
    } finally {
      setExportingJpg(false);
    }
  }, []);

  const batchTargetEmployees = useMemo(() => {
    if (!category) return [];
    return resolveBatchTargetEmployees(category, employees);
  }, [category, employees]);

  const handleDownloadAllEmployeesPdf = useCallback(async () => {
    if (!config || !categoryCatalog) return;
    setBatchDownloading(true);
    setBatchError(null);
    try {
      const { formatWorkWeekSummary } = await import(
        '../../features/leave-requests/leave-day-calculator'
      );
      const result = await buildBatchEmployeesPdf({
        categoryCatalog,
        employees,
        jobRoles,
        templateValues: getFormValuesRef.current?.() ?? null,
        companyName: config.settings.company.name,
        workWeek: config.settings.workWeek,
        holidays: config.holidays,
        workWeekSummary: formatWorkWeekSummary(config.settings.workWeek),
        todayIso: getTodayDateOnly(config.settings.timeZone),
        existingDocuments,
        registerEntries,
      });
      downloadPdfBlob(result.blob, result.filename);
    } catch (error) {
      setBatchError(
        error instanceof Error
          ? error.message
          : 'Gagal menyiapkan PDF semua karyawan.',
      );
    } finally {
      setBatchDownloading(false);
    }
  }, [
    categoryCatalog,
    config,
    employees,
    existingDocuments,
    jobRoles,
    registerEntries,
  ]);

  const label = categoryCatalog?.label ?? 'Dokumen';

  const headerConfig = useMemo(() => {
    if (!category) {
      return {
        title: 'Jenis dokumen tidak ditemukan',
        backTo: '/dokumen/hrga',
        backLabel: 'Kembali ke Dokumen HRGA',
      };
    }

    const group = resolveDocumentGroupForCategory(category);
    const groupBasePath = resolveDocumentGroupBasePath(group);
    const groupLabel = resolveDocumentGroupLabel(group);
    const groupDraftPath = resolveDocumentDraftPath(group);

    const defaultBackTo =
      isEdit && navigationFrom === 'draft'
        ? groupDraftPath
        : isEdit && id
          ? `/dokumen/${category}/${id}`
          : groupBasePath;
    const defaultBackLabel =
      isEdit && navigationFrom === 'draft'
        ? `Kembali ke Riwayat ${groupLabel}`
        : isEdit
          ? 'Kembali ke Pratinjau Dokumen'
          : `Kembali ke ${groupLabel}`;

    if (!canRenderForm) {
      return {
        title: isEdit ? `Ubah Draf ${label}` : `Buat ${label}`,
        backTo: defaultBackTo,
        backLabel: defaultBackLabel,
      };
    }

    if (isPdfPreview) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('preview');
      const cleanSearch = nextParams.toString();
      const formUrl = `${location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`;
      return {
        title: `Pratinjau ${label}`,
        backTo: formUrl,
        backLabel: 'Kembali ke Formulir',
        onBack: handleClosePdfPreview,
        actions: (
          <PdfHeaderControls
            zoom={zoom}
            onZoomChange={setZoom}
            ready={pdfReady}
            printing={printing}
            exportingJpg={exportingJpg}
            onPrint={() => void handlePrint()}
            onDownload={handleDownload}
            onDownloadJpg={() => void handleDownloadJpg()}
          />
        ),
      };
    }

    return {
      title: isEdit ? `Ubah Draf ${label}` : `Buat ${label}`,
      backTo: defaultBackTo,
      backLabel: defaultBackLabel,
      actions: (
        <div className="flex items-center gap-1.5 sm:gap-2">
          {category !== 'checklist-interview' &&
          category !== 'checklist-daily' &&
          category !== 'notulensi' &&
          category !== 'daily-report' ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="form-header-download-all-employees"
              loading={batchDownloading}
              disabled={batchTargetEmployees.length === 0}
              onClick={() => void handleDownloadAllEmployeesPdf()}
              title={
                batchTargetEmployees.length > 0
                  ? `Unduh 1 PDF semua karyawan (${batchTargetEmployees.length} karyawan)`
                  : 'Belum ada data karyawan di Database Karyawan'
              }
              className="!h-9 !min-h-[36px] !px-2.5 sm:!px-3 text-xs whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Semua Karyawan</span>
            </Button>
          ) : null}
          <button
            type="button"
            data-testid="form-header-print-preview"
            onClick={handleOpenPdfPreview}
            aria-label="Lihat pratinjau PDF dokumen"
            title="Lihat pratinjau PDF dokumen"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 cursor-pointer shrink-0"
          >
            <Printer className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ),
    };
  }, [
    category,
    isEdit,
    id,
    navigationFrom,
    label,
    canRenderForm,
    isPdfPreview,
    searchParams,
    location.pathname,
    handleClosePdfPreview,
    handleOpenPdfPreview,
    handleDownloadAllEmployeesPdf,
    batchDownloading,
    batchTargetEmployees.length,
    zoom,
    pdfReady,
    printing,
    exportingJpg,
    handlePrint,
    handleDownload,
    handleDownloadJpg,
  ]);

  usePageHeader(headerConfig);

  if (!category) {
    return (
      <PageContainer>
        <EmptyState
          title="Kategori tidak tersedia"
          description="Pilih salah satu jenis dokumen yang tersedia pada halaman Dokumen HRGA atau Dokumen Umum."
          action={
            <LinkButton to="/dokumen/hrga" variant="primary">
              Kembali ke Dokumen HRGA
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  const group = resolveDocumentGroupForCategory(category);
  const groupBasePath = resolveDocumentGroupBasePath(group);
  const groupLabel = resolveDocumentGroupLabel(group);

  async function handleSubmit(
    payload: CreateSubmissionInput & { status: SubmissionStatus },
  ) {
    if (!category) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const saved =
        isEdit && id
          ? await documentService.updateDraft(id, payload)
          : await documentService.create(payload);

      const nextFrom: 'draft' | 'riwayat' =
        saved.status === 'draft' ? 'draft' : navigationFrom === 'draft' ? 'riwayat' : (navigationFrom ?? 'riwayat');
      navigate(`/dokumen/${category}/${saved.id}`, {
        replace: isEdit,
        state: { from: nextFrom },
      });
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Gagal menyimpan dokumen. Periksa kembali isian Anda.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PageContainer className={isPdfPreview ? 'print:py-0' : undefined}>
      {loading ? (
        <LoadingState label="Menyiapkan formulir dokumen..." rows={4} />
      ) : loadError || !config || !categoryCatalog ? (
        <ErrorState
          title="Formulir tidak dapat dimuat"
          description={loadError ?? 'Pengaturan jenis dokumen tidak tersedia.'}
          action={
            <LinkButton to={groupBasePath} variant="secondary">
              Kembali ke {groupLabel}
            </LinkButton>
          }
        />
      ) : isEdit && !existingRecord ? (
        <EmptyState
          title="Draf tidak ditemukan"
          description="Draf dokumen yang ingin diubah tidak tersedia pada browser ini."
          action={
            <LinkButton to={groupBasePath} variant="primary">
              Kembali ke {groupLabel}
            </LinkButton>
          }
        />
      ) : isEdit && existingRecord && existingRecord.status !== 'draft' ? (
        <EmptyState
          title="Dokumen tidak dapat diubah"
          description="Hanya dokumen berstatus draf lokal yang dapat diubah. Anda tetap dapat melihat dan mencetak dokumen A4."
          action={
            <LinkButton
              to={`/dokumen/${category}/${existingRecord.id}`}
              variant="primary"
            >
              Lihat Pratinjau A4
            </LinkButton>
          }
        />
      ) : (
        <>
          {batchError ? (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              {batchError}
            </div>
          ) : null}
          <DocumentForm
            categoryCatalog={categoryCatalog}
            companyName={config.settings.company.name}
            workWeek={config.settings.workWeek}
            holidays={config.holidays}
            timeZone={config.settings.timeZone}
            employees={employees}
            jobRoles={jobRoles}
            existingDocuments={existingDocuments}
            registerEntries={registerEntries}
            initialRecord={existingRecord}
            initialEmployeeId={preselectedEmployeeId}
            initialChecklistId={preselectedChecklistId}
            submitting={submitting}
            submitError={submitError}
            previewOpen={isPdfPreview}
            onOpenPdfPreview={handleOpenPdfPreview}
            pdfViewerRef={pdfViewerRef}
            pdfZoom={zoom}
            onPdfReady={() => setPdfReady(true)}
            getValuesRef={getFormValuesRef}
            onSubmit={handleSubmit}
          />
        </>
      )}
    </PageContainer>
  );
}
