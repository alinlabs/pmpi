import { RotateCcw, Trash2 } from 'lucide-react';
import { memo } from 'react';
import { Combobox, TextInput, type ComboboxOption } from '../../components/form-field';
import {
  ATTENDANCE_PRESENT_STATUS,
  type AttendanceRecapEntry,
} from '../../data/schemas/attendance-recap-schema';
import {
  formatAttendanceShortName,
  isAttendancePresentStatus,
} from '../../features/attendance/attendance-recap-service';

export const ATTENDANCE_ROW_GRID_CLASS =
  'lg:grid-cols-[2rem_minmax(9.5rem,12.5rem)_minmax(12.5rem,15rem)_minmax(0,1fr)]';

export interface AttendanceEntryRowProps {
  index: number;
  entry: AttendanceRecapEntry;
  isRosterRow: boolean;
  employeeOptions: readonly ComboboxOption[];
  statusOptions: readonly ComboboxOption[];
  employeeError?: string;
  absenceTypeError?: string;
  onEmployeeChange: (rowId: string, value: string) => void;
  onAbsenceTypeChange: (rowId: string, value: string) => void;
  onNotesChange: (rowId: string, value: string) => void;
  onRemove: (rowId: string) => void;
}

export const AttendanceEntryRow = memo(function AttendanceEntryRow({
  index,
  entry,
  isRosterRow,
  employeeOptions,
  statusOptions,
  employeeError,
  absenceTypeError,
  onEmployeeChange,
  onAbsenceTypeChange,
  onNotesChange,
  onRemove,
}: AttendanceEntryRowProps) {
  const rowNumber = index + 1;
  const displayName = entry.employeeName || `baris ${rowNumber}`;
  const shortName = formatAttendanceShortName(entry.employeeName);
  const isNameShortened = shortName !== entry.employeeName.trim();
  const selectedEmployeeValue = entry.employeeId?.trim() || entry.employeeName;
  const statusValue = entry.absenceType.trim() || ATTENDANCE_PRESENT_STATUS;
  const isPresent = isAttendancePresentStatus(statusValue);
  const positionLabel = entry.position?.trim() || entry.department?.trim() || '';
  const showResetAction = isRosterRow && (!isPresent || entry.notes.trim().length > 0);

  return (
    <div
      data-testid={`attendance-row-${index}`}
      data-attendance-status={statusValue}
      className={`px-4 py-3 sm:px-5 sm:py-2.5 grid grid-cols-1 ${ATTENDANCE_ROW_GRID_CLASS} gap-2.5 lg:items-center transition-colors duration-100 ${
        isPresent
          ? 'hover:bg-surface-subtle/50'
          : 'bg-brand-soft/35 border-l-2 border-l-brand hover:bg-brand-soft/45'
      }`}
    >
      {/* Row number (desktop inline, mobile header with action button) */}
      <div className="flex items-center justify-between lg:justify-center">
        <span className="text-xs font-medium text-ink-muted tabular-nums">
          <span className="lg:hidden">Baris </span>
          {rowNumber}
        </span>

        {isRosterRow ? (
          showResetAction ? (
            <button
              type="button"
              onClick={() => {
                onAbsenceTypeChange(entry.id, ATTENDANCE_PRESENT_STATUS);
                if (entry.notes) onNotesChange(entry.id, '');
              }}
              aria-label={`Kembalikan ${displayName} ke Hadir`}
              className="lg:hidden inline-flex items-center gap-1 px-2 h-8 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hadir</span>
            </button>
          ) : null
        ) : (
          <button
            type="button"
            onClick={() => onRemove(entry.id)}
            aria-label={`Hapus baris ${displayName}`}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Nama Karyawan: [Posisi] kecil tipis / [Nama max 2 kata] tebal besar */}
      <div className="min-w-0">
        {isRosterRow ? (
          <div className="min-w-0 flex flex-col lg:pr-1">
            {positionLabel ? (
              <span className="text-[11px] font-normal text-ink-muted leading-tight truncate">
                {positionLabel}
              </span>
            ) : null}
            <span
              title={isNameShortened ? entry.employeeName : undefined}
              className="text-[15px] font-semibold text-ink leading-snug truncate"
            >
              {shortName}
            </span>
          </div>
        ) : (
          <div className="space-y-1 min-w-0">
            <label
              htmlFor={`att-emp-${entry.id}`}
              className="block lg:sr-only text-xs font-medium text-ink-secondary"
            >
              Nama Karyawan<span className="sr-only"> baris {rowNumber}</span>
            </label>
            <Combobox
              id={`att-emp-${entry.id}`}
              aria-label={`Nama karyawan baris ${rowNumber}`}
              value={selectedEmployeeValue}
              options={employeeOptions}
              allowCustomValue
              clearable
              hasError={Boolean(employeeError)}
              placeholder="Pilih atau ketik nama karyawan..."
              searchPlaceholder="Cari nama, posisi, atau ID karyawan..."
              customOptionLabelPrefix="Gunakan nama"
              emptyText="Nama karyawan tidak ditemukan."
              onValueChange={(val) => onEmployeeChange(entry.id, val)}
            />
            {positionLabel && !employeeError ? (
              <p className="px-0.5 text-[11px] text-ink-muted truncate">
                {positionLabel}
              </p>
            ) : null}
            {employeeError ? (
              <p role="alert" className="text-xs text-danger leading-snug">
                {employeeError}
              </p>
            ) : null}
          </div>
        )}
      </div>

      {/* Status Kehadiran / Jenis Ketidakhadiran Combobox */}
      <div className="min-w-0 space-y-1">
        <label
          htmlFor={`att-type-${entry.id}`}
          className="block lg:sr-only text-xs font-medium text-ink-secondary"
        >
          Status Kehadiran<span className="sr-only"> {displayName}</span>
        </label>
        <Combobox
          id={`att-type-${entry.id}`}
          aria-label={`Status kehadiran ${displayName}`}
          value={statusValue}
          options={statusOptions}
          allowCustomValue
          clearable={!isPresent}
          hasError={Boolean(absenceTypeError)}
          placeholder="Pilih status..."
          searchPlaceholder="Cari Hadir, Izin, Sakit, Tanpa Keterangan..."
          customOptionLabelPrefix="Gunakan status"
          onValueChange={(val) =>
            onAbsenceTypeChange(entry.id, val.trim() || ATTENDANCE_PRESENT_STATUS)
          }
        />
        {absenceTypeError ? (
          <p role="alert" className="text-xs text-danger leading-snug">
            {absenceTypeError}
          </p>
        ) : null}
      </div>

      {/* Keterangan full sampai kanan (tombol reset/hapus hanya muncul saat diperlukan) */}
      <div className="min-w-0 space-y-1">
        <label
          htmlFor={`att-note-${entry.id}`}
          className="block lg:sr-only text-xs font-medium text-ink-secondary"
        >
          Keterangan<span className="sr-only"> {displayName}</span>
        </label>
        <div className="flex items-center gap-2 min-w-0 w-full">
          <div className="flex-1 min-w-0">
            <TextInput
              id={`att-note-${entry.id}`}
              aria-label={`Keterangan ${displayName}`}
              type="text"
              value={entry.notes}
              maxLength={300}
              placeholder={
                isPresent ? 'Opsional' : 'Keterangan (jam, alasan, surat dokter...)'
              }
              onChange={(event) => onNotesChange(entry.id, event.target.value)}
            />
          </div>

          {showResetAction ? (
            <button
              type="button"
              onClick={() => {
                onAbsenceTypeChange(entry.id, ATTENDANCE_PRESENT_STATUS);
                if (entry.notes) onNotesChange(entry.id, '');
              }}
              aria-label={`Kembalikan ${displayName} ke Hadir`}
              title="Kembalikan ke Hadir"
              className="hidden lg:inline-flex items-center justify-center shrink-0 w-8 h-8 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : !isRosterRow ? (
            <button
              type="button"
              onClick={() => onRemove(entry.id)}
              aria-label={`Hapus baris ${displayName}`}
              title="Hapus baris"
              className="hidden lg:inline-flex items-center justify-center shrink-0 w-8 h-8 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
});
