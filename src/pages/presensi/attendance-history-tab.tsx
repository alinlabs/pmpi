import { Copy, Download, FilePlus2, Pencil, Search, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { Combobox, TextInput } from '../../components/form-field';
import { ATTENDANCE_ABSENCE_TYPES, type AttendanceRecapRecord } from '../../data/schemas/attendance-recap-schema';
import {
  calculateAttendanceRecapSummary,
  filterAttendanceRecapRecords,
  formatAttendanceDateWithDay,
} from '../../features/attendance/attendance-recap-service';
import { formatIsoTimestampId } from '../../lib/formatters';

export interface AttendanceHistoryTabProps {
  records: readonly AttendanceRecapRecord[];
  query: string;
  absenceTypeFilter: string;
  totalActiveEmployees: number;
  timeZone: string;
  onQueryChange: (value: string) => void;
  onAbsenceTypeFilterChange: (value: string) => void;
  onResetFilters: () => void;
  onOpenDate: (dateIso: string) => void;
  onCopyRecord: (record: AttendanceRecapRecord) => void;
  onRequestDelete: (record: AttendanceRecapRecord) => void;
  onExportCsv: (filteredRecords: AttendanceRecapRecord[]) => void;
  onStartToday: () => void;
}

export function AttendanceHistoryTab({
  records,
  query,
  absenceTypeFilter,
  totalActiveEmployees,
  timeZone,
  onQueryChange,
  onAbsenceTypeFilterChange,
  onResetFilters,
  onOpenDate,
  onCopyRecord,
  onRequestDelete,
  onExportCsv,
  onStartToday,
}: AttendanceHistoryTabProps) {
  const filterTypeOptions = useMemo(
    () => [
      { value: '', label: 'Semua jenis ketidakhadiran' },
      ...ATTENDANCE_ABSENCE_TYPES.map((type) => ({
        value: type,
        label: type,
      })),
    ],
    [],
  );

  const filteredRecords = useMemo(
    () =>
      filterAttendanceRecapRecords(records, {
        query,
        absenceType: absenceTypeFilter,
      }),
    [records, query, absenceTypeFilter],
  );

  const aggregateStats = useMemo(() => {
    let totalEntries = 0;
    const byType = new Map<string, number>();
    for (const rec of filteredRecords) {
      totalEntries += rec.entries.length;
      for (const entry of rec.entries) {
        if (!entry.absenceType) continue;
        byType.set(entry.absenceType, (byType.get(entry.absenceType) ?? 0) + 1);
      }
    }
    return {
      totalEntries,
      topTypes: ATTENDANCE_ABSENCE_TYPES.map((label) => ({
        label,
        count: byType.get(label) ?? 0,
      })).filter((item) => item.count > 0),
    };
  }, [filteredRecords]);

  const hasFilters = query.trim().length > 0 || absenceTypeFilter.trim().length > 0;

  if (records.length === 0) {
    return (
      <EmptyState
        title="Belum ada riwayat rekap presensi"
        description="Simpan rekap presensi harian beserta catatan lainnya terlebih dahulu agar arsip setiap tanggal tampil di sini."
        action={
          <Button variant="primary" size="sm" onClick={onStartToday}>
            Mulai Rekap Hari Ini
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar: Search + Absence Type Filter + CSV Export */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-ink-muted pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <label htmlFor="attendance-history-search" className="sr-only">
            Cari riwayat rekap presensi
          </label>
          <TextInput
            id="attendance-history-search"
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Cari tanggal, nama, atau catatan..."
            className="pl-9"
          />
        </div>

        <div className="w-full sm:w-64 shrink-0">
          <label htmlFor="attendance-history-type-filter" className="sr-only">
            Filter jenis ketidakhadiran
          </label>
          <Combobox
            id="attendance-history-type-filter"
            aria-label="Filter jenis ketidakhadiran"
            value={absenceTypeFilter}
            options={filterTypeOptions}
            clearable
            placeholder="Semua jenis ketidakhadiran"
            searchPlaceholder="Cari jenis..."
            onValueChange={onAbsenceTypeFilterChange}
          />
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onExportCsv(filteredRecords)}
          disabled={filteredRecords.length === 0}
          className="min-h-10 shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Ekspor CSV</span>
        </Button>
      </div>

      {/* Quiet unboxed summary line */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary tabular-nums px-0.5">
        <span className="font-medium text-ink">
          {filteredRecords.length} tanggal tersimpan
        </span>
        <span>{aggregateStats.totalEntries} catatan ketidakhadiran</span>
        {aggregateStats.topTypes.map((item) => (
          <span key={item.label}>
            {item.label}: {item.count}
          </span>
        ))}
        {hasFilters ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="ml-auto text-brand font-medium hover:underline cursor-pointer"
          >
            Reset filter
          </button>
        ) : null}
      </div>

      {filteredRecords.length === 0 ? (
        <div className="bg-surface border border-border-base rounded-lg px-6 py-10 text-center space-y-3">
          <p className="text-sm font-medium text-ink">
            Tidak ada rekap yang cocok
          </p>
          <p className="text-xs text-ink-secondary">
            Ubah kata kunci pencarian atau pilih jenis ketidakhadiran lainnya.
          </p>
          <Button variant="secondary" size="sm" onClick={onResetFilters}>
            Tampilkan Semua Riwayat
          </Button>
        </div>
      ) : (
        <div
          data-testid="attendance-history-list"
          className="bg-surface border border-border-base rounded-lg divide-y divide-border-base overflow-hidden"
        >
          {filteredRecords.map((record) => {
            const summary = calculateAttendanceRecapSummary(
              record.entries,
              totalActiveEmployees,
            );
            const dateTitle = formatAttendanceDateWithDay(record.date);

            return (
              <article
                key={record.date}
                className="p-4 sm:p-5 hover:bg-surface-subtle/40 transition-colors duration-100 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenDate(record.date)}
                        className="text-sm font-semibold text-ink hover:text-brand hover:underline text-left cursor-pointer"
                      >
                        {dateTitle}
                      </button>
                      <span className="text-xs text-ink-muted tabular-nums">
                        ·{' '}
                        {summary.totalEntries === 0
                          ? 'Nihil (semua hadir)'
                          : `${summary.totalEntries} catatan`}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted tabular-nums">
                      Diperbarui {formatIsoTimestampId(record.updatedAt, timeZone)}
                      {totalActiveEmployees > 0
                        ? ` · Estimasi hadir ${summary.estimatedPresentCount}/${totalActiveEmployees}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenDate(record.date)}
                      aria-label={`Buka rekap ${dateTitle}`}
                      className="min-h-8 px-2.5 text-xs"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Buka</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onCopyRecord(record)}
                      aria-label={`Salin ringkasan ${dateTitle}`}
                      className="min-h-8 px-2.5 text-xs"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Salin</span>
                    </Button>
                    <Link
                      to={`/dokumen/daily-report?fromPresensi=${encodeURIComponent(record.date)}`}
                      aria-label={`Buat Daily Report untuk ${dateTitle}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-base bg-surface px-2.5 min-h-8 text-xs font-medium text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors whitespace-nowrap"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Daily Report</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(record)}
                      aria-label={`Hapus rekap ${dateTitle}`}
                      title="Hapus rekap"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {record.entries.length > 0 ? (
                  <div className="border-t border-border-base/70 pt-2.5 overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="text-ink-muted border-b border-border-base/70">
                          <th className="py-1.5 pr-3 font-medium">Karyawan</th>
                          <th className="py-1.5 pr-3 font-medium">Jenis</th>
                          <th className="py-1.5 font-medium">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-base/50">
                        {record.entries.map((entry) => (
                          <tr key={entry.id}>
                            <td className="py-1.5 pr-3 font-medium text-ink whitespace-nowrap">
                              {entry.employeeName}
                            </td>
                            <td className="py-1.5 pr-3 text-ink-secondary whitespace-nowrap">
                              {entry.absenceType}
                            </td>
                            <td className="py-1.5 text-ink-secondary [overflow-wrap:anywhere]">
                              {entry.notes || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {record.generalNotes.trim() ? (
                  <div className="border-t border-border-base/70 pt-2.5">
                    <p className="text-[11px] font-medium text-ink-muted">
                      Catatan Lainnya / Daily Report
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary whitespace-pre-line leading-relaxed">
                      {record.generalNotes}
                    </p>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
