import { ArrowLeft, Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  BottomActionProvider,
  BottomActionSlot,
  useBottomActionState,
} from '../../components/bottom-action';
import { LinkButton } from '../../components/button';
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
import { type SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import { getRepositories } from '../../data/services/repository-factory';
import {
  resolveDocumentDraftPath,
  resolveDocumentGroupBasePath,
  resolveDocumentGroupForCategory,
  resolveDocumentGroupLabel,
} from '../../features/documents/document-group-routing';
import {
  buildDocumentDetailPath,
  buildDocumentFormPath,
  isCanonicalDocumentSlug,
  resolveCategoryFromRouteParam,
} from '../../features/documents/document-route-slugs';
import {
  documentService,
  type DocumentConfig,
} from '../../features/documents/document-service';
import { buildDocumentPublicFormPath } from '../../features/documents/document-share-links';
import { letterNumberRegisterService } from '../../features/documents/letter-number-register-service';
import { employeeService } from '../../features/employees/employee-service';
import { PdfHeaderControls } from '../../pdf-generator/header-controls';
import { usePrintLoadingOverlay } from '../../pdf-generator/print-loading-context';
import {
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';
import { DocumentForm } from './document-form';
import { DocumentShareButton } from './document-share-button';

export interface DocumentFormPageProps {
  publicMode?: boolean;
}

export function DocumentFormPage({ publicMode = false }: DocumentFormPageProps = {}) {
  const { category: rawCategory, id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const navigationFrom = (location.state as { from?: 'riwayat' | 'draft' } | null)?.from;
  const category = resolveCategoryFromRouteParam(rawCategory);
  const isEdit = !publicMode && Boolean(id);
  const preselectedEmployeeId = !isEdit ? searchParams.get('employeeId') : null;
  const preselectedChecklistId = !isEdit ? searchParams.get('fromChecklist') : null;
  const preselectedPresensiDate = !isEdit ? searchParams.get('fromPresensi') : null;

  const pdfViewerRef = useRef<PdfDocumentViewerHandle | null>(null);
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
  const [printing, setPrinting] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingJpg, setExportingJpg] = useState(false);
  const [pdfReady, setPdfReady] = useState(false);
  const [zoom, setZoom] = useState<PdfZoomPreset>(1);

  usePrintLoadingOverlay(printing, 'Menyiapkan dokumen cetak...');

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

        if (!publicMode && id) {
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
  }, [category, id, publicMode]);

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

  const label = categoryCatalog?.label ?? 'Dokumen';
  const displayTitle = category === 'surat-pkwt' ? 'Perjanjian Kerja' : label;
  const formTitle = isEdit ? `Ubah Draf ${displayTitle}` : displayTitle;
  const previewTitle =
    category === 'surat-pkwt' ? 'Perjanjian Kerja' : `Pratinjau ${displayTitle}`;

  const headerConfig = useMemo(() => {
    if (publicMode) {
      return null;
    }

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
          ? buildDocumentDetailPath(category, id)
          : groupBasePath;
    const defaultBackLabel =
      isEdit && navigationFrom === 'draft'
        ? `Kembali ke Riwayat ${groupLabel}`
        : isEdit
          ? 'Kembali ke Pratinjau Dokumen'
          : `Kembali ke ${groupLabel}`;

    if (!canRenderForm) {
      return {
        title: formTitle,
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
        title: previewTitle,
        backTo: formUrl,
        backLabel: 'Kembali ke Formulir',
        onBack: handleClosePdfPreview,
        actions: (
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
        ),
      };
    }

    return {
      title: formTitle,
      backTo: defaultBackTo,
      backLabel: defaultBackLabel,
      actions: (
        <div className="flex items-center gap-2 shrink-0">
          <DocumentShareButton category={category} />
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
    publicMode,
    category,
    isEdit,
    id,
    navigationFrom,
    formTitle,
    previewTitle,
    canRenderForm,
    isPdfPreview,
    searchParams,
    location.pathname,
    handleClosePdfPreview,
    handleOpenPdfPreview,
    zoom,
    pdfReady,
    printing,
    exportingDocx,
    exportingJpg,
    handlePrint,
    handleDownload,
    handleDownloadDocx,
    handleDownloadJpg,
  ]);

  usePageHeader(headerConfig);

  if (!category) {
    return (
      <div className={publicMode ? 'min-h-dvh bg-canvas flex flex-col' : undefined}>
        <PageContainer>
          <EmptyState
            title="Kategori tidak tersedia"
            description={
              publicMode
                ? 'Tautan formulir tidak valid atau jenis dokumen tidak ditemukan.'
                : 'Pilih salah satu jenis dokumen yang tersedia pada halaman Dokumen HRGA atau Dokumen Umum.'
            }
            action={
              publicMode ? undefined : (
                <LinkButton to="/dokumen/hrga" variant="primary">
                  Kembali ke Dokumen HRGA
                </LinkButton>
              )
            }
          />
        </PageContainer>
      </div>
    );
  }

  if (!isCanonicalDocumentSlug(rawCategory, category)) {
    const canonicalPath = publicMode
      ? buildDocumentPublicFormPath(category, {
          hostname: typeof window !== 'undefined' ? window.location.hostname : undefined,
        })
      : isEdit && id
        ? `${buildDocumentDetailPath(category, id)}/ubah`
        : buildDocumentFormPath(category);
    return (
      <Navigate
        to={`${canonicalPath}${location.search}`}
        replace
        state={location.state}
      />
    );
  }

  const group = resolveDocumentGroupForCategory(category);
  const groupBasePath = resolveDocumentGroupBasePath(group);
  const groupLabel = resolveDocumentGroupLabel(group);

  async function handleSubmit(
    payload: CreateSubmissionInput & { status: SubmissionStatus },
  ) {
    if (!category) return;
    if (publicMode) {
      setSubmitError(null);
      handleOpenPdfPreview();
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const saved =
        isEdit && id
          ? await documentService.updateDraft(id, payload)
          : await documentService.create(payload);

      const nextFrom: 'draft' | 'riwayat' =
        saved.status === 'draft' ? 'draft' : navigationFrom === 'draft' ? 'riwayat' : (navigationFrom ?? 'riwayat');
      navigate(buildDocumentDetailPath(category, saved.id), {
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

  const pageBody = (
    <PageContainer className={isPdfPreview ? 'print:py-0' : undefined}>
      {loading ? (
        <LoadingState label="Menyiapkan formulir dokumen..." rows={4} />
      ) : loadError || !config || !categoryCatalog ? (
        <ErrorState
          title="Formulir tidak dapat dimuat"
          description={loadError ?? 'Pengaturan jenis dokumen tidak tersedia.'}
          action={
            publicMode ? undefined : (
              <LinkButton to={groupBasePath} variant="secondary">
                Kembali ke {groupLabel}
              </LinkButton>
            )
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
              to={buildDocumentDetailPath(category, existingRecord.id)}
              variant="primary"
            >
              Lihat Pratinjau A4
            </LinkButton>
          }
        />
      ) : (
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
          initialPresensiDate={preselectedPresensiDate}
          submitting={submitting}
          submitError={submitError}
          previewOpen={isPdfPreview}
          publicMode={publicMode}
          onOpenPdfPreview={handleOpenPdfPreview}
          pdfViewerRef={pdfViewerRef}
          pdfZoom={zoom}
          onPdfReady={() => setPdfReady(true)}
          onSubmit={handleSubmit}
        />
      )}
    </PageContainer>
  );

  if (!publicMode) {
    return pageBody;
  }

  return (
    <BottomActionProvider>
      <div
        data-testid="public-form-shell"
        className="print-shell-viewport relative h-dvh overflow-hidden bg-page text-ink flex flex-col"
      >
        <header
          data-testid="public-form-header"
          className="screen-only shrink-0 z-30 h-16 bg-surface border-b border-border-base px-4 sm:px-6 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            {isPdfPreview ? (
              <button
                type="button"
                data-testid="public-form-back-to-form"
                onClick={handleClosePdfPreview}
                aria-label="Kembali ke formulir"
                title="Kembali ke formulir"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-border-base bg-surface text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : (
              <img
                src="/gambar/logo-1x1.webp"
                alt="Logo PT PMPI"
                className="w-8 h-8 object-contain shrink-0"
              />
            )}
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-ink truncate">
                {isPdfPreview ? previewTitle : displayTitle}
              </h1>
            </div>
          </div>

          {canRenderForm ? (
            isPdfPreview ? (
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
            ) : (
              <button
                type="button"
                data-testid="public-form-header-print-preview"
                onClick={handleOpenPdfPreview}
                aria-label="Lihat pratinjau cetak dokumen"
                title="Lihat pratinjau cetak dokumen"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 cursor-pointer shrink-0"
              >
                <Printer className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )
          ) : null}
        </header>

        <div className="print-main relative flex-1 min-h-0 flex flex-col overflow-hidden">
          <main
            id="main-content"
            tabIndex={-1}
            className="print-main relative flex-1 min-h-0 overflow-y-auto overscroll-y-contain custom-scrollbar focus:outline-none"
          >
            {pageBody}
          </main>
        </div>

        <PublicBottomActionSpacer />
        <BottomActionSlot alignWithSidebar={false} />
      </div>
    </BottomActionProvider>
  );
}

function PublicBottomActionSpacer() {
  const bottomActionConfig = useBottomActionState();
  if (!bottomActionConfig) return null;
  return (
    <div
      aria-hidden="true"
      className={`screen-only shrink-0 h-[calc(var(--sidebar-footer-height)+env(safe-area-inset-bottom))] ${
        bottomActionConfig.mobileOnly ? 'lg:hidden' : ''
      }`.trim()}
    />
  );
}
