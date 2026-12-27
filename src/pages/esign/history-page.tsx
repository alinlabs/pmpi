import {
  Check,
  Copy,
  ExternalLink,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { LoadingState } from '../../components/loading-state';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import { employeeService } from '../../features/employees/employee-service';
import {
  buildEsignVerifyUrl,
  evaluateEsignStatus,
  formatEsignCreatedLabel,
  formatEsignExpiryLabel,
  resolveEmployeeByEsignId,
  resolveEsignAppPaths,
  type EsignVerifyRecord,
} from '../../features/esign/esign-verify-helpers';
import { esignService } from '../../features/esign/esign-service';
import { getTodayDateOnly } from '../../lib/date-only';
import { EsignQrImage, EsignQrModal } from './esign-qr-preview';
import { EsignStandaloneHeader } from './esign-standalone-header';

export function EsignHistoryPage() {
  const [records, setRecords] = useState<EsignVerifyRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EsignVerifyRecord | null>(null);
  const [selectedQrRow, setSelectedQrRow] = useState<{
    record: EsignVerifyRecord;
    employeeName?: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const todayIso = useMemo(() => getTodayDateOnly('Asia/Jakarta'), []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedRecords, loadedEmployees] = await Promise.all([
        esignService.listHistory(),
        employeeService.list().catch(() => [] as EmployeeRecord[]),
      ]);
      setRecords(loadedRecords);
      setEmployees(loadedEmployees);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const enrichedRows = useMemo(() => {
    return records.map((record) => {
      const employee = resolveEmployeeByEsignId(record.employee_id, employees);
      const status = evaluateEsignStatus(record, todayIso);
      return { record, employee, status };
    });
  }, [records, employees, todayIso]);

  const counts = useMemo(() => {
    let valid = 0;
    let expired = 0;
    for (const row of enrichedRows) {
      if (row.status === 'valid') valid += 1;
      else if (row.status === 'expired') expired += 1;
    }
    return { total: enrichedRows.length, valid, expired };
  }, [enrichedRows]);

  const filteredRows = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return enrichedRows;
    return enrichedRows.filter(({ record, employee }) => {
      return (
        record.employee_id.toLowerCase().includes(clean) ||
        record.document_type.toLowerCase().includes(clean) ||
        record.token.toLowerCase().includes(clean) ||
        record.description.toLowerCase().includes(clean) ||
        (employee?.fullName.toLowerCase().includes(clean) ?? false) ||
        (employee?.position.toLowerCase().includes(clean) ?? false) ||
        (employee?.department.toLowerCase().includes(clean) ?? false)
      );
    });
  }, [enrichedRows, query]);

  async function handleCopyLink(record: EsignVerifyRecord) {
    const url = buildEsignVerifyUrl(record.token, {
      currentOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(record.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === record.id ? null : prev)), 1800);
    } catch {
      setCopiedId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await esignService.deleteRecord(pendingDelete.id);
      setRecords((prev) => prev.filter((item) => item.id !== pendingDelete.id));
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="min-h-dvh bg-page flex flex-col">
      <EsignStandaloneHeader
        title="Riwayat Tanda Tangan QR Verify"
        subtitle="PT Putra Mandiri Perkasa Indonesia"
        activePage="history"
      />

      <main className="flex-1 w-full px-5 sm:px-10 lg:px-16 xl:px-24 py-6 sm:py-8 space-y-6">
        {/* Compact Summary Row */}
        <section className="grid grid-cols-3 gap-3 sm:gap-4" aria-label="Ringkasan verifikasi">
          <div className="rounded-xl border border-border-base bg-surface px-4 py-3.5">
            <p className="text-xs text-ink-secondary">Total Token</p>
            <p className="text-xl sm:text-2xl font-semibold text-ink tabular-nums mt-0.5">
              {counts.total}
            </p>
          </div>
          <div className="rounded-xl border border-border-base bg-surface px-4 py-3.5">
            <p className="text-xs text-ink-secondary">Aktif / Valid</p>
            <p className="text-xl sm:text-2xl font-semibold text-emerald-700 tabular-nums mt-0.5">
              {counts.valid}
            </p>
          </div>
          <div className="rounded-xl border border-border-base bg-surface px-4 py-3.5">
            <p className="text-xs text-ink-secondary">Kedaluwarsa</p>
            <p className="text-xl sm:text-2xl font-semibold text-danger tabular-nums mt-0.5">
              {counts.expired}
            </p>
          </div>
        </section>

        {/* Search Input */}
        <div className="relative">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari ID karyawan, nama, token, atau keterangan dokumen..."
            aria-label="Cari riwayat tanda tangan QR Verify"
            data-testid="esign-history-search"
            className="w-full h-11 pl-10 pr-10 rounded-lg border border-border-base bg-surface text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 transition-colors"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* History List / Table */}
        {loading ? (
          <div className="rounded-xl border border-border-base bg-surface p-6">
            <LoadingState label="Memuat riwayat verifikasi tanda tangan..." rows={4} />
          </div>
        ) : filteredRows.length === 0 ? (
          <EmptyState
            title={query ? 'Tidak ada hasil yang cocok' : 'Belum ada riwayat QR Verify'}
            description={
              query
                ? 'Ubah kata kunci pencarian untuk melihat rekaman tanda tangan lainnya.'
                : 'Buat tanda tangan QR Verify dari formulir dokumen untuk mencatat tautan verifikasi di sini.'
            }
          />
        ) : (
          <div className="rounded-xl border border-border-base bg-surface overflow-hidden shadow-xs">
            {/* Desktop table */}
            <div className="hidden lg:block overflow-x-auto">
              <table
                data-testid="esign-history-table"
                className="w-full text-left border-collapse"
              >
                <thead>
                  <tr className="border-b border-border-base bg-surface-subtle/60 text-xs font-medium text-ink-secondary">
                    <th className="px-4 py-3 whitespace-nowrap w-[84px]">QR</th>
                    <th className="px-4 py-3 whitespace-nowrap w-[220px]">Karyawan</th>
                    <th className="px-3.5 py-3 whitespace-nowrap w-[140px]">Dibuat Pada</th>
                    <th className="px-3.5 py-3 whitespace-nowrap w-[148px]">Masa Berlaku</th>
                    <th className="px-4 py-3 min-w-[260px]">Jenis Dokumen &amp; Keterangan</th>
                    <th className="px-3.5 py-3 whitespace-nowrap w-[136px]">Token</th>
                    <th className="px-3 py-3 whitespace-nowrap w-[108px]">Status</th>
                    <th className="px-4 py-3 whitespace-nowrap text-right w-[124px]">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-base text-sm">
                  {filteredRows.map(({ record, employee, status }) => {
                    const verifyUrl = buildEsignVerifyUrl(record.token, {
                      currentOrigin:
                        typeof window !== 'undefined' ? window.location.origin : undefined,
                    });
                    return (
                      <tr
                        key={record.id}
                        data-testid={`esign-history-row-${record.token}`}
                        className="hover:bg-surface-subtle/40 transition-colors"
                      >
                        <td className="px-4 py-3 align-top">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedQrRow({
                                record,
                                employeeName: employee?.fullName,
                              })
                            }
                            aria-label={`Perbesar QR token ${record.token}`}
                            title="Klik untuk memperbesar / mengunduh QR"
                            className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring hover:opacity-90 transition-opacity cursor-pointer"
                          >
                            <EsignQrImage
                              value={verifyUrl}
                              alt={`QR Verify ${record.token}`}
                              className="w-14 h-14 shadow-2xs"
                            />
                          </button>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-medium text-ink">
                            {employee?.fullName ?? 'Karyawan Tidak Ditemukan'}
                          </div>
                          <div className="text-xs text-ink-muted tabular-nums mt-0.5">
                            {record.employee_id}
                            {employee?.department ? ` · ${employee.department}` : ''}
                          </div>
                        </td>
                        <td className="px-3.5 py-3.5 align-top whitespace-nowrap tabular-nums text-ink-secondary text-xs">
                          {formatEsignCreatedLabel(record.created_at)}
                        </td>
                        <td className="px-3.5 py-3.5 align-top whitespace-nowrap tabular-nums text-ink-secondary text-xs">
                          {formatEsignExpiryLabel(record.expires_at)}
                        </td>
                        <td className="px-4 py-3.5 align-top text-xs leading-relaxed min-w-[260px]">
                          <div className="font-medium text-ink mb-0.5">
                            {record.document_type}
                          </div>
                          <div className="text-ink-secondary">{record.description}</div>
                        </td>
                        <td className="px-3.5 py-3.5 align-top whitespace-nowrap">
                          <code className="font-mono text-xs bg-surface-subtle border border-border-base px-2 py-0.5 rounded text-ink">
                            {record.token}
                          </code>
                        </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${
                            status === 'valid'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : status === 'expired'
                                ? 'bg-danger-soft text-danger border-danger/25'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {status === 'valid'
                            ? 'Valid'
                            : status === 'expired'
                              ? 'Kedaluwarsa'
                              : 'Belum Berlaku'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            to={
                              resolveEsignAppPaths(
                                record.token,
                                typeof window !== 'undefined'
                                  ? window.location.origin
                                  : undefined,
                              ).verifyPath
                            }
                            aria-label={`Lihat verifikasi token ${record.token}`}
                            title="Buka halaman verifikasi"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-brand hover:bg-brand-soft transition-colors"
                          >
                            <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleCopyLink(record)}
                            aria-label={`Salin tautan verifikasi ${record.token}`}
                            title="Salin tautan verifikasi"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                          >
                            {copiedId === record.id ? (
                              <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(record)}
                            aria-label={`Hapus rekaman ${record.token}`}
                            title="Hapus rekaman"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-ink-secondary hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & tablet cards */}
            <ul className="lg:hidden divide-y divide-border-base">
              {filteredRows.map(({ record, employee, status }) => {
                const verifyUrl = buildEsignVerifyUrl(record.token, {
                  currentOrigin:
                    typeof window !== 'undefined' ? window.location.origin : undefined,
                });
                return (
                <li key={record.id} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedQrRow({
                          record,
                          employeeName: employee?.fullName,
                        })
                      }
                      aria-label={`Perbesar QR token ${record.token}`}
                      className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring cursor-pointer"
                    >
                      <EsignQrImage
                        value={verifyUrl}
                        alt={`QR Verify ${record.token}`}
                        className="w-16 h-16 shadow-2xs"
                      />
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink truncate">
                            {employee?.fullName ?? 'Karyawan Tidak Ditemukan'}
                          </p>
                          <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                            ID: {record.employee_id}
                            {employee?.position ? ` · ${employee.position}` : ''}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border shrink-0 ${
                            status === 'valid'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : status === 'expired'
                                ? 'bg-danger-soft text-danger border-danger/25'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {status === 'valid'
                            ? 'Valid'
                            : status === 'expired'
                              ? 'Kedaluwarsa'
                              : 'Belum Berlaku'}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-ink-secondary">
                        {record.document_type}
                      </p>
                      <p className="text-xs text-ink leading-relaxed">{record.description}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-ink-muted block">Dibuat Pada</span>
                      <span className="font-medium text-ink tabular-nums">
                        {formatEsignCreatedLabel(record.created_at)}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-muted block">Masa Berlaku</span>
                      <span className="font-medium text-ink tabular-nums">
                        {formatEsignExpiryLabel(record.expires_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-base">
                    <code className="font-mono text-xs bg-surface-subtle border border-border-base px-2 py-0.5 rounded text-ink">
                      {record.token}
                    </code>
                    <div className="flex items-center gap-1.5">
                      <Link
                        to={
                          resolveEsignAppPaths(
                            record.token,
                            typeof window !== 'undefined'
                              ? window.location.origin
                              : undefined,
                          ).verifyPath
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-soft text-brand px-2.5 py-1 text-xs font-medium"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Lihat</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleCopyLink(record)}
                        aria-label={`Salin tautan ${record.token}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-border-base text-ink-secondary cursor-pointer"
                      >
                        {copiedId === record.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(record)}
                        aria-label={`Hapus ${record.token}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-border-base text-danger cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
                );
              })}
            </ul>
          </div>
        )}
      </main>

      <EsignQrModal
        open={Boolean(selectedQrRow)}
        record={selectedQrRow?.record ?? null}
        employeeName={selectedQrRow?.employeeName}
        onClose={() => setSelectedQrRow(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Hapus Riwayat QR Verify?"
        description={
          pendingDelete
            ? `Token ${pendingDelete.token} akan dihapus sehingga tautan verifikasinya tidak lagi aktif.`
            : ''
        }
        confirmLabel="Hapus"
        destructive
        loading={deleting}
      />
    </div>
  );
}
