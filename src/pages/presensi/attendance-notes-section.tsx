import { FilePlus2, Plus, StickyNote, Trash2, UserPlus } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../../components/button';
import { Combobox, TextInput, type ComboboxOption } from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import type {
  AttendanceNoteItem,
  AttendanceNoteKind,
} from '../../data/schemas/attendance-recap-schema';

export interface AttendanceNotesSectionProps {
  noteItems: readonly AttendanceNoteItem[];
  employeeOptions: readonly ComboboxOption[];
  dailyReportHref?: string | null;
  onAddNote: (kind: AttendanceNoteKind) => void;
  onContentChange: (noteId: string, content: string) => void;
  onEmployeeChange: (noteId: string, value: string) => void;
  onRemoveNote: (noteId: string) => void;
}

export function AttendanceNotesSection({
  noteItems,
  employeeOptions,
  dailyReportHref,
  onAddNote,
  onContentChange,
  onEmployeeChange,
  onRemoveNote,
}: AttendanceNotesSectionProps) {
  return (
    <FormSectionCard
      title="Catatan Lainnya"
      headerExtra={
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-start sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="attendance-add-custom-note-btn"
            onClick={() => onAddNote('custom')}
            className="min-h-9 text-xs whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Catatan Kustom</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="attendance-add-employee-note-btn"
            onClick={() => onAddNote('employee')}
            className="min-h-9 text-xs whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>Catatan Karyawan</span>
          </Button>
        </div>
      }
    >
      {noteItems.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong/70 bg-surface-subtle/30 px-4 py-6 text-center space-y-1">
          <p className="text-sm font-medium text-ink">Belum ada catatan tambahan</p>
          <p className="text-xs text-ink-secondary">
            Gunakan tombol Catatan Kustom untuk catatan umum atau Catatan Karyawan untuk catatan per orang.
          </p>
        </div>
      ) : (
        <div data-testid="attendance-notes-list" className="space-y-2.5">
          {noteItems.map((item, idx) => {
            const rowNumber = idx + 1;
            const isEmployeeNote = item.kind === 'employee';
            const selectedEmployeeValue =
              item.employeeId?.trim() || item.employeeName?.trim() || '';
            const labelText = isEmployeeNote
              ? `Catatan Karyawan ${rowNumber}`
              : `Catatan Kustom ${rowNumber}`;

            return (
              <div
                key={item.id}
                data-testid={`attendance-note-card-${idx}`}
                data-note-kind={item.kind}
                className="rounded-lg border border-border-base bg-surface-subtle/40 p-3 sm:p-3.5 space-y-2.5 lg:space-y-1.5 transition-colors hover:border-border-strong/80"
              >
                {/* Label + Mobile delete header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                    {isEmployeeNote ? (
                      <UserPlus className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                    ) : (
                      <StickyNote className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                    )}
                    <span>{labelText}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveNote(item.id)}
                    aria-label={`Hapus ${labelText}`}
                    title="Hapus catatan"
                    className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {isEmployeeNote ? (
                  <div className="grid grid-cols-1 lg:grid-cols-[15.5rem_minmax(0,1fr)_2.25rem] gap-2.5 lg:items-center">
                    <div className="min-w-0">
                      <label
                        htmlFor={`att-note-emp-${item.id}`}
                        className="block lg:sr-only text-xs font-medium text-ink-secondary mb-1"
                      >
                        Nama Karyawan
                      </label>
                      <Combobox
                        id={`att-note-emp-${item.id}`}
                        aria-label={`Nama karyawan untuk ${labelText}`}
                        value={selectedEmployeeValue}
                        options={employeeOptions}
                        allowCustomValue
                        clearable
                        placeholder="Pilih nama karyawan..."
                        searchPlaceholder="Cari nama, posisi, atau ID..."
                        customOptionLabelPrefix="Gunakan nama"
                        emptyText="Nama karyawan tidak ditemukan."
                        onValueChange={(val) => onEmployeeChange(item.id, val)}
                      />
                    </div>

                    <div className="min-w-0">
                      <label
                        htmlFor={`att-note-content-${item.id}`}
                        className="block lg:sr-only text-xs font-medium text-ink-secondary mb-1"
                      >
                        Keterangan
                      </label>
                      <TextInput
                        id={`att-note-content-${item.id}`}
                        type="text"
                        value={item.content}
                        maxLength={500}
                        placeholder="Tulis catatan untuk karyawan ini (mis. edit checklock, pengajuan)..."
                        onChange={(event) => onContentChange(item.id, event.target.value)}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveNote(item.id)}
                      aria-label={`Hapus ${labelText}`}
                      title="Hapus catatan"
                      className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_2.25rem] gap-2.5 lg:items-center">
                    <div className="min-w-0">
                      <label htmlFor={`att-note-content-${item.id}`} className="sr-only">
                        Isi {labelText}
                      </label>
                      <TextInput
                        id={`att-note-content-${item.id}`}
                        type="text"
                        value={item.content}
                        maxLength={500}
                        placeholder="Contoh: Koordinasi pengiriman selesai, server absensi normal..."
                        onChange={(event) => onContentChange(item.id, event.target.value)}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveNote(item.id)}
                      aria-label={`Hapus ${labelText}`}
                      title="Hapus catatan"
                      className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {dailyReportHref ? (
        <div className="pt-2 border-t border-border-base flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
          <span>Ingin menjadikannya dokumen resmi Daily Report A4?</span>
          <Link
            to={dailyReportHref}
            className="inline-flex items-center gap-1.5 font-medium text-brand hover:underline"
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buka di Form Daily Report</span>
          </Link>
        </div>
      ) : null}
    </FormSectionCard>
  );
}
