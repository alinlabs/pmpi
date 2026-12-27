import {
  AlertTriangle,
  Award,
  BadgeCheck,
  CalendarOff,
  ChevronRight,
  Clock,
  FileSignature,
  FileText,
  MailCheck,
  Megaphone,
  NotebookPen,
  Plus,
  Send,
  ShieldCheck,
  StickyNote,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { ErrorState } from '../../components/error-state';
import { FieldInfoButton } from '../../components/form-field';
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
  buildDocumentDetailPath,
  buildDocumentFormPath,
} from '../../features/documents/document-route-slugs';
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
import { formatDateRangeIdShort } from '../../lib/date-only';
import { formatIsoTimestampId } from '../../lib/formatters';
import { summarizeDocumentMeta } from '../dokumen/document-list';
import { EmployeeDetailDialog } from '../karyawan/employee-detail-dialog';

const QUICK_DOCUMENT_SHORTCUTS: {
  category: SubmissionCategory;
  title: string;
  icon: LucideIcon;
}[] = [
  {
    category: 'surat-pkwt',
    title: 'Surat PKWT',
    icon: FileSignature,
  },
  {
    category: 'surat-offering',
    title: 'Offering Letter',
    icon: MailCheck,
  },
  {
    category: 'pakta-integritas',
    title: 'Pakta Integritas',
    icon: ShieldCheck,
  },
  {
    category: 'sk-kerja',
    title: 'SK Kerja',
    icon: BadgeCheck,
  },
  {
    category: 'permohonan-cuti',
    title: 'Permohonan Cuti',
    icon: CalendarOff,
  },
  {
    category: 'surat-perintah',
    title: 'Surat Perintah',
    icon: Send,
  },
  {
    category: 'internal-memo',
    title: 'Internal Memo',
    icon: StickyNote,
  },
  {
    category: 'notulensi',
    title: 'Notulensi',
    icon: NotebookPen,
  },
  {
    category: 'surat-peringatan-hrga',
    title: 'Surat Peringatan',
    icon: AlertTriangle,
  },
  {
    category: 'surat-referensi',
    title: 'Surat Referensi',
    icon: Award,
  },
  {
    category: 'surat-pemberitahuan',
    title: 'Pemberitahuan',
    icon: Megaphone,
  },
  {
    category: 'dispensasi-karyawan',
    title: 'Dispensasi',
    icon: Clock,
  },
];

function getUrgencyToneClass(urgency: ContractRenewalUrgency): string {
  if (
    urgency === 'expired' ||
    urgency === 'critical' ||
    urgency === 'upcoming' ||
    urgency === 'safe'
  ) {
    return 'text-red-600 font-normal';
  }
  return 'text-ink-muted font-normal';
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
    <div aria-labelledby={headingId} className="space-y-3 min-w-0">
      <h2 id={headingId} className="text-base font-semibold text-ink text-center">
        {title}
      </h2>

      {items.length === 0 ? (
        <div
          data-testid={emptyTestId}
          className="bg-surface border border-border-base rounded-lg px-5 py-7 text-center space-y-2.5"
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
        <div
          data-testid={listTestId}
          className="bg-surface border border-border-base rounded-lg overflow-hidden divide-y divide-border-base"
        >
          {items.map((item) => {
            const { employee } = item;
            const displayName = formatContractPersonName(employee.fullName);
            const periodText = formatDateRangeIdShort(item.startDate, item.endDate);
            return (
              <article
                key={employee.id}
                onClick={() => onViewEmployee(employee)}
                className="px-4 py-3 hover:bg-surface-subtle transition-colors duration-150 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-normal text-ink-muted [overflow-wrap:anywhere]">
                    {employee.position?.trim() ||
                      employee.department?.trim() ||
                      'Jabatan belum diisi'}
                  </p>

                  <button
                    type="button"
                    aria-label={`Lihat detail ${displayName}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onViewEmployee(employee);
                    }}
                    className="text-left text-[15px] font-bold text-ink hover:text-brand hover:underline cursor-pointer block leading-snug"
                  >
                    {displayName}
                  </button>

                  <p className="text-xs font-normal text-ink-muted tabular-nums flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    {periodText ? (
                      <>
                        <span>{periodText}</span>
                        <span className={getUrgencyToneClass(item.urgency)}>
                          · {item.statusLabel}
                        </span>
                      </>
                    ) : (
                      <span className={getUrgencyToneClass(item.urgency)}>
                        {item.statusLabel}
                      </span>
                    )}
                  </p>
                </div>

                <div
                  className="flex items-center shrink-0"
                  onClick={(event) => event.stopPropagation()}
                >
                  <Link
                    to={buildDocumentFormPath(
                      'surat-pkwt',
                      `employeeId=${encodeURIComponent(employee.id)}`,
                    )}
                    className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-700 active:bg-red-700 transition-colors duration-150 whitespace-nowrap"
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
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Dokumen</span>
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

  const { employeeStats, documentStats } = summary;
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
            <div className="relative rounded-lg border border-border-base bg-surface p-4 hover:bg-surface-subtle transition-colors duration-150">
              <div className="flex items-center gap-1">
                <Link
                  to="/karyawan?active=aktif"
                  className="text-xs font-medium text-ink-secondary hover:text-brand after:absolute after:inset-0 after:content-['']"
                >
                  Karyawan Aktif
                </Link>
                <div className="relative z-10 inline-flex items-center">
                  <FieldInfoButton
                    label="Karyawan Aktif"
                    infoId="dashboard-stat-info-employees"
                  >
                    <p className="tabular-nums">
                      {employeeStats.permanentCount} tetap · {employeeStats.contractCount}{' '}
                      kontrak
                      {summary.inactiveEmployeesCount > 0
                        ? ` · ${summary.inactiveEmployeesCount} nonaktif`
                        : ''}
                    </p>
                  </FieldInfoButton>
                </div>
              </div>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
                {employeeStats.totalEmployees}
              </p>
            </div>

            <div className="relative rounded-lg border border-border-base bg-surface p-4 hover:bg-surface-subtle transition-colors duration-150">
              <div className="flex items-center gap-1">
                <Link
                  to="/karyawan?status=kontrak&active=aktif"
                  className="text-xs font-medium text-ink-secondary hover:text-brand after:absolute after:inset-0 after:content-['']"
                >
                  Menunggu Diperpanjang
                </Link>
                <div className="relative z-10 inline-flex items-center">
                  <FieldInfoButton
                    label="Menunggu Diperpanjang"
                    infoId="dashboard-stat-info-renewals"
                  >
                    <p className="tabular-nums">
                      {employeeStats.expiredCount} berakhir · {due90Count} ≤ 90 hari
                    </p>
                  </FieldInfoButton>
                </div>
              </div>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-red-600">
                {employeeStats.needsRenewalCount}
              </p>
            </div>

            <div className="relative rounded-lg border border-border-base bg-surface p-4 hover:bg-surface-subtle transition-colors duration-150">
              <div className="flex items-center gap-1">
                <Link
                  to="/dokumen/hrga/riwayat"
                  className="text-xs font-medium text-ink-secondary hover:text-brand after:absolute after:inset-0 after:content-['']"
                >
                  Dokumen Tersimpan
                </Link>
                <div className="relative z-10 inline-flex items-center">
                  <FieldInfoButton
                    label="Dokumen Tersimpan"
                    infoId="dashboard-stat-info-documents"
                  >
                    <p className="tabular-nums">
                      {documentStats.totalDocuments > 0
                        ? `${documentStats.savedDocuments} tersimpan · ${documentStats.draftDocuments} draf`
                        : 'Belum ada dokumen tersimpan'}
                    </p>
                  </FieldInfoButton>
                </div>
              </div>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
                {documentStats.totalDocuments}
              </p>
            </div>
          </section>

          {/* Quick Document Shortcuts: 8 (4x2) on narrow, 12 (6x2) on medium, 8 (8x1) on full desktop */}
          <section
            aria-labelledby="quick-documents-heading"
            className="space-y-3"
          >
            <h2
              id="quick-documents-heading"
              className="text-base font-semibold text-ink text-center"
            >
              Buat Dokumen Cepat
            </h2>

            <div
              data-testid="dashboard-quick-documents"
              className="grid grid-cols-4 md:grid-cols-6 xl:grid-cols-8 gap-2 sm:gap-3"
            >
              {QUICK_DOCUMENT_SHORTCUTS.map((shortcut, index) => {
                const Icon = shortcut.icon;
                const visibilityClass =
                  index >= 8 ? 'hidden md:flex xl:hidden' : 'flex';
                return (
                  <Link
                    key={shortcut.category}
                    to={buildDocumentFormPath(shortcut.category)}
                    className={`group ${visibilityClass} flex-col items-center gap-1.5 sm:gap-2 min-w-0 py-1 focus-visible:outline-none`}
                  >
                    <div className="w-14 h-14 sm:w-16 sm:h-16 xl:w-[72px] xl:h-[72px] aspect-square rounded-xl bg-surface border border-border-base group-hover:border-border-strong shadow-xs flex items-center justify-center group-focus-visible:ring-2 group-focus-visible:ring-brand group-focus-visible:ring-offset-2 transition-colors duration-200 shrink-0">
                      <Icon
                        className="w-6 h-6 xl:w-7 xl:h-7 text-ink group-hover:text-brand transition-colors duration-200"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </div>
                    <span className="text-[11px] sm:text-xs xl:text-[13px] font-normal text-ink/70 group-hover:text-brand transition-colors duration-200 text-center leading-snug w-full">
                      {shortcut.title}
                    </span>
                  </Link>
                );
              })}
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
              title="Kontrak Terlewat"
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
            <div className="flex items-center justify-between gap-3">
              <h2
                id="recent-documents-heading"
                className="text-base font-semibold text-ink min-w-0"
              >
                Dokumen Terbaru
              </h2>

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
                      to={buildDocumentDetailPath(doc.category, doc.id)}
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
