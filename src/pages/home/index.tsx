import {
  ChevronRight,
  FilePlus2,
  FileText,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../../data/schemas/submission-type-schema';
import {
  buildDashboardSummary,
  DASHBOARD_CONTRACT_RENEWAL_LIMIT,
  DASHBOARD_RECENT_DOCUMENTS_LIMIT,
} from '../../features/dashboard/dashboard-summary';
import {
  buildDocumentLookupMaps,
  documentService,
  resolveDocumentSubtypeLabel,
} from '../../features/documents/document-service';
import type {
  ContractRenewalItem,
  ContractRenewalUrgency,
} from '../../features/employees/contract-renewal-summary';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import { employeeService } from '../../features/employees/employee-service';
import { formatDateOnlyIdShort } from '../../lib/date-only';
import { formatIsoTimestampId } from '../../lib/formatters';
import { summarizeDocumentMeta } from '../dokumen/document-list';
import { EmployeeDetailDialog } from '../karyawan/employee-detail-dialog';

const QUICK_DOCUMENT_SHORTCUTS: {
  category: SubmissionCategory;
  title: string;
  description: string;
}[] = [
  {
    category: 'surat-pkwt',
    title: 'Surat PKWT',
    description: 'Perjanjian kerja waktu tertentu',
  },
  {
    category: 'surat-offering',
    title: 'Offering Letter',
    description: 'Surat penawaran kerja kandidat',
  },
  {
    category: 'pakta-integritas',
    title: 'Pakta Integritas',
    description: 'Etika usaha dan pedoman perilaku',
  },
  {
    category: 'sk-kerja',
    title: 'SK Kerja',
    description: 'Surat keterangan aktif bekerja',
  },
  {
    category: 'permohonan-cuti',
    title: 'Permohonan Cuti',
    description: 'Pengajuan cuti tahunan atau khusus',
  },
  {
    category: 'surat-perintah',
    title: 'Surat Perintah',
    description: 'Penugasan dan perjalanan dinas',
  },
];

function getUrgencyToneClass(urgency: ContractRenewalUrgency): string {
  if (urgency === 'expired') return 'text-red-900 font-semibold';
  if (urgency === 'critical' || urgency === 'upcoming' || urgency === 'safe') {
    return 'text-red-600 font-semibold';
  }
  return 'text-ink-secondary font-medium';
}

interface ContractRenewalPanelProps {
  headingId: string;
  title: string;
  items: readonly ContractRenewalItem[];
  listTestId: string;
  emptyTestId: string;
  emptyTitle: string;
  emptyDescription: string;
  onViewEmployee: (employee: EmployeeRecord) => void;
}

function ContractRenewalPanel({
  headingId,
  title,
  items,
  listTestId,
  emptyTestId,
  emptyTitle,
  emptyDescription,
  onViewEmployee,
}: ContractRenewalPanelProps) {
  return (
    <div
      aria-labelledby={headingId}
      className="bg-surface border border-border-base rounded-lg overflow-hidden min-w-0"
    >
      <div className="px-4 py-3.5 border-b border-border-base flex items-center justify-between gap-3">
        <h2 id={headingId} className="text-sm font-semibold text-ink min-w-0">
          {title}
        </h2>

        <Link
          to="/karyawan?status=kontrak&active=aktif"
          className="text-xs font-medium text-brand hover:underline whitespace-nowrap shrink-0"
        >
          Lihat semua
        </Link>
      </div>

      {items.length === 0 ? (
        <div
          data-testid={emptyTestId}
          className="px-5 py-7 text-center space-y-2.5"
        >
          <p className="text-sm font-medium text-ink">{emptyTitle}</p>
          <p className="text-xs text-ink-secondary max-w-md mx-auto leading-relaxed">
            {emptyDescription}
          </p>
          <LinkButton to="/karyawan?status=kontrak&active=aktif" variant="secondary" size="sm">
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>Buka Karyawan Kontrak</span>
          </LinkButton>
        </div>
      ) : (
        <div data-testid={listTestId} className="divide-y divide-border-base">
          {items.map((item) => {
            const { employee } = item;
            const displayName = formatContractPersonName(employee.fullName);
            return (
              <article
                key={employee.id}
                onClick={() => onViewEmployee(employee)}
                className="px-4 py-3 hover:bg-surface-subtle transition-colors duration-150 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <button
                      type="button"
                      aria-label={`Lihat detail ${displayName}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onViewEmployee(employee);
                      }}
                      className="text-left text-sm font-semibold text-ink hover:text-brand hover:underline cursor-pointer"
                    >
                      {displayName}
                    </button>
                    <span
                      className={`text-xs tabular-nums ${getUrgencyToneClass(item.urgency)}`}
                    >
                      · {item.statusLabel}
                    </span>
                  </div>

                  <p className="text-xs text-ink-secondary [overflow-wrap:anywhere]">
                    {[employee.department, employee.position].filter(Boolean).join(' · ') ||
                      'Jabatan belum diisi'}
                  </p>

                  <p className="text-xs text-ink-muted tabular-nums">
                    {item.startDate ? formatDateOnlyIdShort(item.startDate) : 'Belum diisi'}
                    {' – '}
                    {item.endDate ? formatDateOnlyIdShort(item.endDate) : 'Belum diisi'}
                  </p>
                </div>

                <div
                  className="flex items-center shrink-0"
                  onClick={(event) => event.stopPropagation()}
                >
                  <Link
                    to={`/dokumen/surat-pkwt/baru?employeeId=${encodeURIComponent(employee.id)}`}
                    className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-xs font-medium bg-brand text-white hover:bg-brand-hover active:bg-brand-hover transition-colors duration-150 whitespace-nowrap"
                  >
                    Perpanjang
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();

  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRequest[]>([]);
  const [categories, setCategories] = useState<SubmissionCategoryCatalogItem[]>([]);
  const [jobRoles, setJobRoles] = useState<JobRole[]>([]);
  const [timeZone, setTimeZone] = useState('Asia/Jakarta');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [viewingEmployee, setViewingEmployee] = useState<EmployeeRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EmployeeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [catalogOptions, loadedEmployees, docConfig, loadedSubmissions] =
        await Promise.all([
          employeeService.loadCatalogOptions(),
          employeeService.list(),
          documentService.loadConfig(),
          documentService.list(),
        ]);
      if (!isMountedRef.current) return;

      setJobRoles(catalogOptions.jobRoles);
      setEmployees(loadedEmployees);
      setCategories(docConfig.categories);
      setSubmissions(loadedSubmissions);
      if (docConfig.settings.timeZone) {
        setTimeZone(docConfig.settings.timeZone);
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Ringkasan dashboard tidak dapat dimuat saat ini.',
      );
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const headerConfig = useMemo(
    () => ({
      title: 'Dashboard',
      mobileDescription: 'Ringkasan karyawan, kontrak & dokumen',
      actions: (
        <LinkButton to="/dokumen/hrga" variant="primary" size="sm">
          <FilePlus2 className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Buat Dokumen</span>
          <span className="sm:hidden">Dokumen</span>
        </LinkButton>
      ),
    }),
    [],
  );

  usePageHeader(headerConfig);

  const summary = useMemo(
    () =>
      buildDashboardSummary({
        employees,
        submissions,
        categories,
        timeZone,
        contractRenewalLimit: DASHBOARD_CONTRACT_RENEWAL_LIMIT,
        recentDocumentsLimit: DASHBOARD_RECENT_DOCUMENTS_LIMIT,
      }),
    [employees, submissions, categories, timeZone],
  );

  const { categoryLabelMap, subtypeLabelMap } = useMemo(
    () => buildDocumentLookupMaps(categories, submissions),
    [categories, submissions],
  );

  const openEditPage = useCallback(
    (employee: EmployeeRecord) => {
      navigate(`/karyawan/${employee.id}/ubah`);
    },
    [navigate],
  );

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await employeeService.delete(pendingDelete.id);
      setEmployees((prev) => prev.filter((item) => item.id !== pendingDelete.id));
      if (viewingEmployee?.id === pendingDelete.id) {
        setViewingEmployee(null);
      }
      setFeedbackMessage(
        `Data karyawan ${formatContractPersonName(pendingDelete.fullName)} berhasil dihapus.`,
      );
      setPendingDelete(null);
    } catch (error) {
      setFeedbackMessage(
        error instanceof Error ? error.message : 'Gagal menghapus data karyawan.',
      );
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  const { employeeStats, documentStats, catalogStats } = summary;
  const due90Count = employeeStats.dueWithin30Count + employeeStats.dueWithin90Count;

  return (
    <PageContainer className="space-y-6">
      {feedbackMessage ? (
        <div
          role="status"
          className="rounded-lg border border-border-base bg-surface px-4 py-3 text-sm text-ink flex items-center justify-between gap-3"
        >
          <span>{feedbackMessage}</span>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
          >
            Tutup
          </button>
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Memuat ringkasan dashboard..." rows={5} />
      ) : errorMessage ? (
        <ErrorState
          title="Ringkasan tidak dapat dimuat"
          description={errorMessage}
          action={
            <Button variant="primary" onClick={() => void loadData()}>
              Coba Lagi
            </Button>
          }
        />
      ) : (
        <>
          {/* Top KPI Summary Cards */}
          <section
            aria-label="Statistik Ringkasan HRGA"
            className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <Link
              to="/karyawan?active=aktif"
              className="rounded-lg border border-border-base bg-surface p-4 hover:bg-surface-subtle transition-colors duration-150 block"
            >
              <p className="text-xs font-medium text-ink-secondary">
                Karyawan Aktif
              </p>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
                {employeeStats.totalEmployees}
              </p>
              <p className="mt-1 text-xs text-ink-muted tabular-nums">
                {employeeStats.permanentCount} tetap · {employeeStats.contractCount} kontrak
                {summary.inactiveEmployeesCount > 0
                  ? ` · ${summary.inactiveEmployeesCount} nonaktif`
                  : ''}
              </p>
            </Link>

            <Link
              to="/karyawan?status=kontrak&active=aktif"
              className="rounded-lg border border-border-base bg-surface p-4 hover:bg-surface-subtle transition-colors duration-150 block"
            >
              <p className="text-xs font-medium text-ink-secondary">
                Menunggu Diperpanjang
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-red-600">
                {employeeStats.needsRenewalCount}
              </p>
              <p className="mt-1 text-xs text-ink-muted tabular-nums">
                {employeeStats.expiredCount} berakhir · {due90Count} ≤ 90 hari
              </p>
            </Link>

            <Link
              to="/dokumen/hrga/riwayat"
              className="rounded-lg border border-border-base bg-surface p-4 hover:bg-surface-subtle transition-colors duration-150 block"
            >
              <p className="text-xs font-medium text-ink-secondary">
                Dokumen Tersimpan
              </p>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
                {documentStats.totalDocuments}
              </p>
              <p className="mt-1 text-xs text-ink-muted tabular-nums">
                {documentStats.totalDocuments > 0
                  ? `${documentStats.savedDocuments} tersimpan · ${documentStats.draftDocuments} draf`
                  : 'Belum ada dokumen tersimpan'}
              </p>
            </Link>
          </section>

          {/* Quick Document Shortcuts: 6 cards per row on xl, 3 on sm/md/lg, 2 on mobile (no horizontal scroll) */}
          <section
            aria-labelledby="quick-documents-heading"
            className="space-y-3"
          >
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="quick-documents-heading"
                  className="text-base font-semibold text-ink"
                >
                  Buat Dokumen Cepat
                </h2>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Akses cepat pembuatan dokumen HRGA dan pengajuan administrasi umum.
                </p>
              </div>
              <Link
                to="/dokumen/hrga"
                className="text-xs font-medium text-brand hover:underline whitespace-nowrap shrink-0"
              >
                Semua {catalogStats.totalCategories} jenis
              </Link>
            </div>

            <div
              data-testid="dashboard-quick-documents"
              className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3"
            >
              {QUICK_DOCUMENT_SHORTCUTS.map((shortcut) => (
                <Link
                  key={shortcut.category}
                  to={`/dokumen/${shortcut.category}/baru`}
                  className="group bg-surface border border-border-base rounded-lg px-3.5 py-3 hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 flex flex-col min-w-0"
                >
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <span className="text-[13px] font-semibold text-ink group-hover:text-brand transition-colors duration-150 truncate">
                      {shortcut.title}
                    </span>
                    <ChevronRight
                      className="w-3.5 h-3.5 text-ink-muted group-hover:text-brand shrink-0 transition-colors duration-150"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-xs leading-snug text-ink-secondary mt-1">
                    {shortcut.description}
                  </p>
                </Link>
              ))}
            </div>
          </section>

          {/* Contracts Awaiting Renewal: 5 Upcoming + 5 Most Recent Expired / Unrenewed */}
          <section
            aria-label="Kontrak Menunggu Diperpanjang"
            data-testid="dashboard-pending-renewals"
            className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start"
          >
            <ContractRenewalPanel
              headingId="upcoming-renewals-heading"
              title="Kontrak Akan Datang"
              items={summary.upcomingRenewals}
              listTestId="dashboard-upcoming-renewals"
              emptyTestId="dashboard-upcoming-renewals-empty"
              emptyTitle="Belum ada kontrak yang akan berakhir"
              emptyDescription="Belum ada karyawan kontrak aktif dengan tanggal berakhir hari ini atau mendatang."
              onViewEmployee={setViewingEmployee}
            />

            <ContractRenewalPanel
              headingId="recent-expired-renewals-heading"
              title="Kontrak Terakhir (Lewat Tanggal)"
              items={summary.recentExpiredRenewals}
              listTestId="dashboard-recent-expired-renewals"
              emptyTestId="dashboard-recent-expired-renewals-empty"
              emptyTitle="Tidak ada kontrak lewat tanggal"
              emptyDescription="Semua karyawan kontrak aktif yang melewati tanggal berakhir sudah memiliki perpanjangan PKWT."
              onViewEmployee={setViewingEmployee}
            />
          </section>

          {/* Recent Documents */}
          <section
            aria-labelledby="recent-documents-heading"
            className="space-y-3"
          >
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="recent-documents-heading"
                  className="text-base font-semibold text-ink"
                >
                  Dokumen Terbaru
                </h2>
                <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                  {documentStats.totalDocuments > 0
                    ? `${summary.recentDocuments.length} dari ${documentStats.totalDocuments} dokumen terakhir`
                    : 'Aktivitas surat & pengajuan terbaru'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 text-xs font-medium">
                <Link
                  to="/dokumen/hrga/riwayat"
                  className="text-brand hover:underline whitespace-nowrap"
                >
                  Riwayat HRGA
                </Link>
                <span aria-hidden="true" className="text-ink-muted">·</span>
                <Link
                  to="/dokumen/umum/riwayat"
                  className="text-brand hover:underline whitespace-nowrap"
                >
                  Umum
                </Link>
              </div>
            </div>

            {summary.recentDocuments.length === 0 ? (
              <div
                data-testid="dashboard-recent-documents-empty"
                className="bg-surface border border-border-base rounded-lg px-5 py-8 text-center space-y-3"
              >
                <p className="text-sm font-medium text-ink">
                  Belum ada dokumen yang dibuat
                </p>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Dokumen HRGA maupun pengajuan umum yang baru Anda buat atau simpan sebagai
                  draf akan tampil di ringkasan ini.
                </p>
                <LinkButton to="/dokumen/hrga" variant="secondary" size="sm">
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Pilih Jenis Dokumen</span>
                </LinkButton>
              </div>
            ) : (
              <div
                data-testid="dashboard-recent-documents"
                className="bg-surface border border-border-base rounded-lg divide-y divide-border-base"
              >
                {summary.recentDocuments.map((doc) => {
                  const categoryLabel =
                    categoryLabelMap.get(doc.category) ??
                    resolveDocumentSubtypeLabel(doc, subtypeLabelMap);
                  const meta = summarizeDocumentMeta(doc);
                  const isDraft = doc.status === 'draft';

                  return (
                    <Link
                      key={doc.id}
                      to={`/dokumen/${doc.category}/${doc.id}`}
                      state={{ from: isDraft ? 'draft' : 'riwayat' }}
                      className="px-4 py-3.5 hover:bg-surface-subtle transition-colors duration-150 flex items-center justify-between gap-3 first:rounded-t-lg last:rounded-b-lg"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-sm font-semibold text-ink">
                            {categoryLabel}
                          </span>
                          <span
                            className={`text-xs font-medium ${
                              isDraft ? 'text-warning' : 'text-success'
                            }`}
                          >
                            · {isDraft ? 'Draf' : 'Tersimpan'}
                          </span>
                        </div>

                        <p className="text-xs text-ink-secondary truncate">
                          {doc.employee.fullName.trim()
                            ? formatContractPersonName(doc.employee.fullName)
                            : 'Formulir Kosong (6/A4)'}{' '}
                          ·{' '}
                          <span className="tabular-nums">{doc.documentNumber}</span>
                        </p>

                        <p className="text-xs text-ink-muted truncate tabular-nums">
                          {meta.primary} · {formatIsoTimestampId(doc.updatedAt, timeZone)}
                        </p>
                      </div>

                      <ChevronRight
                        className="w-4 h-4 text-ink-muted shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      <EmployeeDetailDialog
        employee={viewingEmployee}
        jobRoles={jobRoles}
        employees={employees}
        onClose={() => setViewingEmployee(null)}
        onEdit={openEditPage}
        onRequestDelete={(employee) => setPendingDelete(employee)}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus data karyawan?"
        description={
          pendingDelete
            ? `Data karyawan ${pendingDelete.employeeCode ? `${pendingDelete.fullName} (${pendingDelete.employeeCode})` : pendingDelete.fullName} akan dihapus dari browser ini dan tidak dapat dikembalikan.`
            : ''
        }
        confirmLabel="Hapus Karyawan"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </PageContainer>
  );
}
