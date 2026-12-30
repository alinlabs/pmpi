import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import { getRepositories } from '../../data/services/repository-factory';
import {
  buildDocumentDetailPath,
  buildDocumentEditPath,
  buildDocumentFormPath,
  isCanonicalDocumentSlug,
  resolveCategoryFromRouteParam,
} from '../../features/documents/document-route-slugs';
import {
  findMatchingEmployeeForDocument,
  resolveEmployeeDirectSupervisorDetails,
} from '../../features/documents/document-employee-resolver';
import { resolveDispensasiApprover } from '../../features/documents/document-signature-config';
import {
  findMatchingEmployeeByCodeOrName,
  PMPI_OFFICIAL_ENTITY,
} from '../../features/documents/hrga-legal-helpers';
import {
  resolveDocumentDraftPath,
  resolveDocumentGroupBasePath,
  resolveDocumentGroupForCategory,
  resolveDocumentGroupLabel,
  resolveDocumentHistoryPath,
} from '../../features/documents/document-group-routing';
import {
  documentService,
  resolveSubtypeLabel,
  resolveSubtypeMeta,
  type DocumentConfig,
} from '../../features/documents/document-service';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import { employeeService } from '../../features/employees/employee-service';
import { formatWorkWeekSummary } from '../../features/leave-requests/leave-day-calculator';
import type { SubmissionDocumentPdfPayload } from '../../pdf-generator/types';
import { PdfHeaderControls } from '../../pdf-generator/header-controls';
import { usePrintLoadingOverlay } from '../../pdf-generator/print-loading-context';
import {
  PdfDocumentViewer,
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';

interface DocumentNavigationState {
  from?: 'riwayat' | 'draft';
}

export function DocumentDetailPage() {
  const { category: rawCategory, id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const navigationFrom = (location.state as DocumentNavigationState | null)?.from;
  const pdfViewerRef = useRef<PdfDocumentViewerHandle | null>(null);
  const category = resolveCategoryFromRouteParam(rawCategory);

  const [config, setConfig] = useState<DocumentConfig | null>(null);
  const [record, setRecord] = useState<SubmissionRequest | null>(null);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [jobRoles, setJobRoles] = useState<JobRole[]>([]);
  const [matchedEmployee, setMatchedEmployee] = useState<EmployeeRecord | null>(null);
  const [matchedRepresentative, setMatchedRepresentative] = useState<EmployeeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingJpg, setExportingJpg] = useState(false);
  const [pdfReady, setPdfReady] = useState(false);
  const [zoom, setZoom] = useState<PdfZoomPreset>(1);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  usePrintLoadingOverlay(printing, 'Menyiapkan dokumen cetak...');

  useEffect(() => {
    let active = true;

    async function load() {
      if (!category) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMessage(null);
      setPdfReady(false);
      try {
        if (!id) {
          setRecord(null);
          return;
        }
        const [loadedConfig, found, loadedEmployees, loadedJobRoles] =
          await Promise.all([
            documentService.loadConfig(),
            documentService.getById(id),
            employeeService.list().catch(() => [] as EmployeeRecord[]),
            getRepositories().jobRoles.list().catch(() => [] as JobRole[]),
          ]);
        if (!active) return;
        const matchedRecord = found && found.category === category ? found : null;
        setConfig(loadedConfig);
        setRecord(matchedRecord);
        setEmployees(loadedEmployees);
        setJobRoles(loadedJobRoles);
        setMatchedEmployee(
          matchedRecord
            ? findMatchingEmployeeForDocument(loadedEmployees, matchedRecord.employee)
            : null,
        );
        const repEmpNo =
          matchedRecord?.category === 'surat-teguran'
            ? matchedRecord.details.representativeEmployeeNumber
            : undefined;
        const repName =
          matchedRecord && 'representativeName' in matchedRecord.details
            ? matchedRecord.details.representativeName
            : undefined;
        setMatchedRepresentative(
          matchedRecord
            ? findMatchingEmployeeByCodeOrName(loadedEmployees, {
                employeeNumber: repEmpNo,
                name: repName?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
              })
            : null,
        );
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Detail dokumen tidak dapat dimuat saat ini.',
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

  const categoryCatalog = useMemo(() => {
    if (!config || !category) return null;
    return config.categories.find((item) => item.category === category) ?? null;
  }, [config, category]);

  const pdfPayload = useMemo<SubmissionDocumentPdfPayload | null>(() => {
    if (!record || !config || !categoryCatalog) return null;
    const workWeekSummary = formatWorkWeekSummary(config.settings.workWeek);
    const subtypeMeta = resolveSubtypeMeta(categoryCatalog, record.details.typeCode);
    const subtypeLabel = resolveSubtypeLabel(categoryCatalog, record.details.typeCode);
    const supervisorDetails = resolveEmployeeDirectSupervisorDetails({
      employee: matchedEmployee,
      employees,
      jobRoles,
    });
    const usesDeptApprover =
      record.category === 'permohonan-cuti' ||
      record.category === 'izin-masuk-terlambat' ||
      record.category === 'izin-keluar' ||
      record.category === 'izin-sakit' ||
      record.category === 'izin-tidak-masuk-kerja' ||
      record.category === 'lupa-absen' ||
      record.category === 'dispensasi-karyawan';
    const hierarchyApprover = usesDeptApprover
      ? resolveDispensasiApprover({
          department: matchedEmployee?.department || record.employee.department,
          position: matchedEmployee?.position || record.employee.position,
          employees,
          roles: jobRoles,
        })
      : null;
    return {
      kind: 'submission-document',
      request: record,
      categoryCatalog,
      companyName: config.settings.company.name,
      subtypeLabel,
      requiresAttachment: subtypeMeta?.requiresAttachment ?? false,
      workWeek: config.settings.workWeek,
      holidays: config.holidays,
      workWeekSummary,
      employeeRecord: matchedEmployee,
      representativeRecord: matchedRepresentative,
      supervisorName:
        (usesDeptApprover
          ? hierarchyApprover?.name || supervisorDetails.supervisorName
          : supervisorDetails.supervisorName) || null,
      supervisorPosition:
        (usesDeptApprover
          ? hierarchyApprover?.title || supervisorDetails.supervisorPosition
          : supervisorDetails.supervisorPosition) || null,
      employees,
      jobRoles,
    };
  }, [
    record,
    config,
    categoryCatalog,
    matchedEmployee,
    matchedRepresentative,
    employees,
    jobRoles,
  ]);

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

  const headerConfig = useMemo(() => {
    if (!category) {
      return {
        title: 'Jenis dokumen tidak ditemukan',
        backTo: '/dokumen/hrga',
        backLabel: 'Kembali ke Dokumen HRGA',
      };
    }

    const group = resolveDocumentGroupForCategory(category);
    const groupLabel = resolveDocumentGroupLabel(group);
    const backTo =
      navigationFrom === 'draft'
        ? resolveDocumentDraftPath(group)
        : navigationFrom === 'riwayat'
          ? resolveDocumentHistoryPath(group)
          : resolveDocumentGroupBasePath(group);
    const backLabel =
      navigationFrom === 'draft' || navigationFrom === 'riwayat'
        ? `Kembali ke Riwayat ${groupLabel}`
        : `Kembali ke ${groupLabel}`;

    if (loading) {
      return {
        title: 'Memuat Pratinjau Dokumen',
        backTo,
        backLabel,
      };
    }

    if (errorMessage) {
      return {
        title: 'Pratinjau Dokumen',
        backTo,
        backLabel,
      };
    }

    if (!record || !config || !categoryCatalog) {
      return {
        title: 'Dokumen tidak ditemukan',
        backTo,
        backLabel,
      };
    }

    const isDraft = record.status === 'draft';

    return {
      title: record.documentNumber,
      backTo,
      backLabel,
      actions: (
        <>
          {isDraft ? (
            <>
              <LinkButton
                to={buildDocumentEditPath(category, record.id)}
                state={navigationFrom ? { from: navigationFrom } : undefined}
                variant="secondary"
                size="sm"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Ubah Draf</span>
                <span className="sm:hidden">Ubah</span>
              </LinkButton>
              <Button
                variant="tertiary"
                size="sm"
                onClick={() => setConfirmDeleteOpen(true)}
                className="text-danger hover:bg-danger-soft hover:text-danger"
                aria-label="Hapus Draf"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Hapus Draf</span>
              </Button>
            </>
          ) : null}

          {category === 'checklist-daily' ? (
            <LinkButton
              to={buildDocumentFormPath(
                'daily-report',
                `fromChecklist=${encodeURIComponent(record.id)}`,
              )}
              variant="secondary"
              size="sm"
              data-testid="detail-create-daily-report"
              title="Daily Report terperinci dari Checklist Daily ini"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Daily Report</span>
            </LinkButton>
          ) : null}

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
  }, [
    category,
    navigationFrom,
    loading,
    errorMessage,
    record,
    config,
    categoryCatalog,
    zoom,
    handlePrint,
    handleDownload,
    handleDownloadDocx,
    handleDownloadJpg,
    printing,
    exportingDocx,
    exportingJpg,
    pdfReady,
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

  if (id && !isCanonicalDocumentSlug(rawCategory, category)) {
    return (
      <Navigate
        to={`${buildDocumentDetailPath(category, id)}${location.search}`}
        replace
        state={location.state}
      />
    );
  }

  const group = resolveDocumentGroupForCategory(category);
  const groupLabel = resolveDocumentGroupLabel(group);
  const groupBackPath =
    navigationFrom === 'draft'
      ? resolveDocumentDraftPath(group)
      : navigationFrom === 'riwayat'
        ? resolveDocumentHistoryPath(group)
        : resolveDocumentGroupBasePath(group);
  const groupBackLabel =
    navigationFrom === 'draft' || navigationFrom === 'riwayat'
      ? `Kembali ke Riwayat ${groupLabel}`
      : `Kembali ke ${groupLabel}`;

  async function handleDeleteDraft() {
    if (!record || !category) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await documentService.deleteDraft(record.id);
      navigate(groupBackPath, {
        replace: true,
      });
    } catch (error) {
      setConfirmDeleteOpen(false);
      setDeleteError(
        error instanceof Error ? error.message : 'Gagal menghapus draf dokumen.',
      );
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <PageContainer>
        <LoadingState label="Memuat pratinjau formulir A4..." rows={5} />
      </PageContainer>
    );
  }

  if (errorMessage) {
    return (
      <PageContainer>
        <ErrorState
          title="Gagal memuat dokumen"
          description={errorMessage}
          action={
            <LinkButton to={groupBackPath} variant="secondary">
              {groupBackLabel}
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  if (!record || !config || !categoryCatalog || !pdfPayload) {
    return (
      <PageContainer>
        <EmptyState
          title="Data tidak tersedia"
          description="Dokumen mungkin telah dihapus atau dibuat pada browser/perangkat lain."
          action={
            <LinkButton to={groupBackPath} variant="primary">
              {groupBackLabel}
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer className="print:py-0">
      {deleteError ? (
        <div
          role="alert"
          className="screen-only mb-4 rounded-lg bg-danger-soft border border-danger/30 px-4 py-3 text-sm text-danger flex items-start sm:items-center justify-between gap-3"
        >
          <p className="leading-relaxed">{deleteError}</p>
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => setDeleteError(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

      <PdfDocumentViewer
        ref={pdfViewerRef}
        source={pdfPayload}
        zoom={zoom}
        onPdfReady={() => setPdfReady(true)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Hapus draf dokumen?"
        description={`Draf ${record.documentNumber} ${record.employee.fullName.trim() ? `atas nama ${formatContractPersonName(record.employee.fullName)}` : record.category === 'internal-memo' || record.category === 'surat-pemberitahuan' ? `untuk ${record.details.recipientName?.trim() || 'Seluruh Karyawan'}` : record.category === 'dispensasi-karyawan' ? '(Formulir Manual — Dispensasi)' : record.category === 'lupa-absen' ? '(Laporan Karyawan Lupa/ Tidak Absen)' : '(Formulir Kosong — Rekap HRD)'} akan dihapus dari browser ini dan tidak dapat dikembalikan.`}
        confirmLabel="Hapus Draf"
        destructive
        loading={deleting}
        onConfirm={() => void handleDeleteDraft()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </PageContainer>
  );
}
