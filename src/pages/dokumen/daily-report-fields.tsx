import {
  CheckCheck,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Unlink,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/button';
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
  type ComboboxOption,
} from '../../components/form-field';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import {
  addDailyReportEntry,
  buildDailyReportEntriesFromChecklist,
  buildDefaultDailyReportEntries,
  calculateDailyReportSummary,
  DAILY_REPORT_CATEGORIES,
  DAILY_REPORT_STATUS_OPTIONS,
  isDailyReportPeriodMode,
  listSelectableDailyChecklists,
  mergeDailyReportEntries,
  removeDailyReportEntry,
  setAllDailyReportEntriesStatus,
  updateDailyReportEntry,
  type DailyReportEntry,
  type DailyReportItemStatus,
  type DailyReportSubtypeCode,
  type SelectableDailyChecklistOption,
} from '../../features/documents/daily-report';
import { getTodayDateOnly } from '../../lib/date-only';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';

export interface DailyReportFieldsProps {
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  workWeek?: readonly number[];
  holidays?: readonly string[];
  existingDocuments?: readonly SubmissionRequest[];
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
  onPatchFields?: (patch: Partial<DocumentFormValues>) => void;
}

const STATUS_ACCENT_CLASS: Record<DailyReportItemStatus, string> = {
  SELESAI: 'border-l-emerald-600',
  PROSES: 'border-l-amber-500',
  BELUM: 'border-l-slate-300',
  TIDAK_RELEVAN: 'border-l-slate-200',
};

const STATUS_SELECT_CLASS: Record<DailyReportItemStatus, string> = {
  SELESAI: 'border-emerald-300 bg-emerald-50/70 text-emerald-900',
  PROSES: 'border-amber-300 bg-amber-50/70 text-amber-900',
  BELUM: 'border-border-strong bg-surface text-ink',
  TIDAK_RELEVAN: 'border-border-base bg-surface-subtle text-ink-secondary',
};

export function DailyReportFields({
  values,
  errors,
  workWeek = [1, 2, 3, 4, 5, 6],
  holidays = [],
  existingDocuments = [],
  onFieldChange,
  onPatchFields,
}: DailyReportFieldsProps) {
  const [selectedChecklistId, setSelectedChecklistId] = useState(
    values.dailyReportSourceChecklistId || '',
  );
  const [newEntryLabel, setNewEntryLabel] = useState('');
  const [newEntryCategory, setNewEntryCategory] = useState<string>(DAILY_REPORT_CATEGORIES[0]);
  const [collapsedCodes, setCollapsedCodes] = useState<Record<string, boolean>>({});
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const isPeriodMode = isDailyReportPeriodMode(values.typeCode);
  const entries = useMemo(
    () =>
      values.dailyReportEntries.length > 0
        ? values.dailyReportEntries
        : buildDefaultDailyReportEntries(),
    [values.dailyReportEntries],
  );
  const summary = useMemo(() => calculateDailyReportSummary(entries), [entries]);

  const selectableChecklists = useMemo(
    () => listSelectableDailyChecklists(existingDocuments, workWeek, holidays),
    [existingDocuments, workWeek, holidays],
  );

  const checklistOptions = useMemo<ComboboxOption[]>(
    () =>
      selectableChecklists.map((item) => ({
        value: item.id,
        label: `${item.documentNumber} — ${item.periodLabel}`,
        trailingText: `${item.totalChecks} centang · ${item.completionRatePercent}%`,
        keywords: `${item.documentNumber} ${item.employeeName} ${item.periodLabel}`,
      })),
    [selectableChecklists],
  );

  const linkedChecklist = useMemo<SelectableDailyChecklistOption | null>(() => {
    if (!values.dailyReportSourceChecklistId) return null;
    return (
      selectableChecklists.find((item) => item.id === values.dailyReportSourceChecklistId) ??
      null
    );
  }, [selectableChecklists, values.dailyReportSourceChecklistId]);

  const allCollapsed = entries.length > 0 && entries.every((item) => collapsedCodes[item.code]);

  function commitEntries(next: DailyReportEntry[]) {
    onFieldChange('dailyReportEntries', next);
  }

  function applyPatch(patch: Partial<DocumentFormValues>) {
    if (onPatchFields) {
      onPatchFields(patch);
      return;
    }
    for (const [key, val] of Object.entries(patch)) {
      onFieldChange(key as keyof DocumentFormValues, val as never);
    }
  }

  function handleImportChecklist(targetId: string) {
    const picked = selectableChecklists.find((item) => item.id === targetId);
    if (!picked) return;
    const isSingleDay = picked.startDate === picked.endDate;
    const preferredMode: DailyReportSubtypeCode = isPeriodMode
      ? 'DAILY_REPORT_PERIODE'
      : isSingleDay
        ? 'DAILY_REPORT_HARIAN'
        : 'DAILY_REPORT_PERIODE';

    const result = buildDailyReportEntriesFromChecklist({
      checklist: picked.record,
      mode: preferredMode,
      reportDate: values.dailyReportDate || getTodayDateOnly('Asia/Jakarta'),
      existingEntries: entries,
      workWeek,
      holidays,
    });

    applyPatch({
      typeCode: result.typeCode,
      dailyReportDate: result.reportDate,
      startDate: result.startDate,
      endDate: result.endDate,
      dailyReportSourceChecklistId: result.sourceChecklistId,
      dailyReportSourceChecklistNumber: result.sourceChecklistNumber,
      dailyReportSourceChecklistPeriod: result.sourceChecklistPeriod,
      dailyReportEntries: result.entries,
      ...(!values.dailyReportSummary.trim() && result.suggestedSummary
        ? { dailyReportSummary: result.suggestedSummary }
        : {}),
      ...(!values.representativeName.trim() && result.suggestedRepresentativeName
        ? {
            representativeName: result.suggestedRepresentativeName,
            representativeTitle: result.suggestedRepresentativeTitle ?? '',
          }
        : {}),
    });
    setSelectedChecklistId(picked.id);
    setCollapsedCodes({});
    setSyncNotice(
      `Berhasil menarik ${result.importedCount} aktivitas dari ${result.sourceChecklistNumber} (${result.sourceChecklistPeriod}). Penjabaran yang sudah ditulis tetap dipertahankan.`,
    );
  }

  function handleUnlinkChecklist() {
    applyPatch({
      dailyReportSourceChecklistId: '',
      dailyReportSourceChecklistNumber: '',
      dailyReportSourceChecklistPeriod: '',
      dailyReportEntries: entries.map((item) => ({
        ...item,
        fromChecklist: false,
      })),
    });
    setSelectedChecklistId('');
    setSyncNotice('Tautan Checklist Daily dilepas. Seluruh isian aktivitas tetap tersimpan.');
  }

  function handleToggleExpand(code: string) {
    setCollapsedCodes((prev) => ({ ...prev, [code]: !prev[code] }));
  }

  function handleToggleExpandAll() {
    if (allCollapsed) {
      setCollapsedCodes({});
    } else {
      const next: Record<string, boolean> = {};
      for (const item of entries) next[item.code] = true;
      setCollapsedCodes(next);
    }
  }

  function handleAddEntry() {
    const trimmed = newEntryLabel.trim();
    if (!trimmed) return;
    commitEntries(addDailyReportEntry(entries, trimmed, newEntryCategory));
    setNewEntryLabel('');
  }

  return (
    <div className="space-y-6">
      {/* A. Sumber Checklist Daily (Sinkronisasi Opsional) */}
      <div className="rounded-lg border border-border-base bg-surface-subtle p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <ClipboardCheck className="w-4 h-4 text-brand mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-xs font-semibold text-ink">
              Tarik Data dari Checklist Daily (Opsional)
            </h3>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Pilih Checklist Daily tersimpan agar daftar aktivitas, jumlah centang, dan status
              pelaksanaannya terisi otomatis. Anda lalu dapat menambahkan penjabaran detail tiap
              poin untuk dilaporkan ke atasan.
            </p>
          </div>
        </div>

        {values.dailyReportSourceChecklistId ? (
          <div
            data-testid="daily-report-linked-banner"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-brand/30 bg-surface px-3.5 py-2.5 text-xs"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-ink">
                Terhubung ke {values.dailyReportSourceChecklistNumber || 'Checklist Daily'}
              </p>
              <p className="text-ink-secondary">
                Periode: {values.dailyReportSourceChecklistPeriod || '—'}
                {linkedChecklist ? ` · ${linkedChecklist.totalChecks} centang` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {linkedChecklist ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  data-testid="daily-report-resync-checklist"
                  onClick={() => handleImportChecklist(linkedChecklist.id)}
                  className="!h-8 !min-h-[32px] text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sinkronkan Ulang</span>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="tertiary"
                size="sm"
                onClick={handleUnlinkChecklist}
                className="!h-8 !min-h-[32px] text-xs"
              >
                <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lepas Tautan</span>
              </Button>
            </div>
          </div>
        ) : null}

        {selectableChecklists.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 items-end">
            <div>
              <label htmlFor="doc-daily-report-source-checklist" className="sr-only">
                Pilih Checklist Daily tersimpan
              </label>
              <SelectInput
                id="doc-daily-report-source-checklist"
                value={selectedChecklistId}
                options={checklistOptions}
                placeholder="Pilih Checklist Daily tersimpan..."
                searchPlaceholder="Cari nomor dokumen, nama PIC, atau periode..."
                emptyText="Checklist Daily tidak ditemukan."
                onValueChange={(nextVal) => setSelectedChecklistId(nextVal)}
                clearable
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="daily-report-import-checklist"
              disabled={!selectedChecklistId}
              onClick={() => handleImportChecklist(selectedChecklistId)}
              className="!min-h-[40px]"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tarik Item</span>
            </Button>
          </div>
        ) : (
          <p className="text-xs text-ink-secondary">
            Belum ada Checklist Daily tersimpan di browser ini. Anda tetap dapat mengisi langsung
            dengan 9 aktivitas standar HRD di bawah, atau{' '}
            <Link
              to="/dokumen/checklist-daily/baru"
              className="font-medium text-brand underline underline-offset-2 hover:text-brand-strong"
            >
              buat Checklist Daily terlebih dahulu
            </Link>
            .
          </p>
        )}

        {syncNotice ? (
          <p role="status" className="text-xs text-brand font-medium">
            {syncNotice}
          </p>
        ) : null}
      </div>

      {/* B. Tanggal / Periode Laporan */}
      {isPeriodMode ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <FormField
            id="doc-daily-report-start-date"
            label="Tanggal Awal Periode"
            required
            error={errors.startDate}
          >
            <TextInput
              id="doc-daily-report-start-date"
              name="startDate"
              type="date"
              value={values.startDate}
              onChange={(event) => onFieldChange('startDate', event.target.value)}
              hasError={Boolean(errors.startDate)}
              className="tabular-nums"
              required
            />
          </FormField>

          <FormField
            id="doc-daily-report-end-date"
            label="Tanggal Akhir Periode"
            required
            error={errors.endDate}
          >
            <TextInput
              id="doc-daily-report-end-date"
              name="endDate"
              type="date"
              value={values.endDate}
              min={values.startDate || undefined}
              onChange={(event) => onFieldChange('endDate', event.target.value)}
              hasError={Boolean(errors.endDate)}
              className="tabular-nums"
              required
            />
          </FormField>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <FormField
            id="doc-daily-report-date"
            label="Tanggal Kerja yang Dilaporkan"
            required
            helperText="Dapat sama dengan Tanggal Dokumen atau berbeda bila laporan dibuat keesokan harinya."
            error={errors.dailyReportDate}
          >
            <TextInput
              id="doc-daily-report-date"
              name="dailyReportDate"
              type="date"
              value={values.dailyReportDate}
              onChange={(event) => onFieldChange('dailyReportDate', event.target.value)}
              hasError={Boolean(errors.dailyReportDate)}
              className="tabular-nums"
              required
            />
          </FormField>
        </div>
      )}

      {/* C. Ringkasan Capaian */}
      <div
        className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
        aria-label="Ringkasan capaian Daily Report"
        data-testid="daily-report-summary-strip"
      >
        <div className="rounded-lg border border-border-base bg-surface px-3 py-2.5">
          <p className="text-[11px] font-medium text-ink-secondary">Total Aktivitas</p>
          <p className="text-lg font-semibold text-ink tabular-nums mt-0.5">{summary.total}</p>
        </div>
        <div className="rounded-lg border border-border-base bg-surface px-3 py-2.5">
          <p className="text-[11px] font-medium text-emerald-700">Selesai</p>
          <p className="text-lg font-semibold text-emerald-800 tabular-nums mt-0.5">
            {summary.selesai}
          </p>
        </div>
        <div className="rounded-lg border border-border-base bg-surface px-3 py-2.5">
          <p className="text-[11px] font-medium text-amber-700">Dalam Proses</p>
          <p className="text-lg font-semibold text-amber-800 tabular-nums mt-0.5">
            {summary.proses}
          </p>
        </div>
        <div className="rounded-lg border border-border-base bg-surface px-3 py-2.5">
          <p className="text-[11px] font-medium text-ink-secondary">Belum</p>
          <p className="text-lg font-semibold text-ink tabular-nums mt-0.5">{summary.belum}</p>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-lg border border-border-base bg-surface px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-ink-secondary">Capaian</p>
            <p className="text-sm font-semibold text-brand tabular-nums">
              {summary.completionPercent}%
            </p>
          </div>
          <progress
            max={100}
            value={summary.completionPercent}
            aria-label={`Persentase capaian ${summary.completionPercent} persen`}
            className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle [&::-webkit-progress-bar]:bg-surface-subtle [&::-webkit-progress-value]:bg-brand [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:bg-brand [&::-moz-progress-bar]:rounded-full"
          />
        </div>
      </div>

      {/* D. Rincian & Penjabaran Aktivitas */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-ink">
              Rincian &amp; Penjabaran Aktivitas ({summary.withDetailCount}/{summary.total}{' '}
              dijabarkan)
            </h3>
            <p className="text-xs text-ink-secondary">
              Uraikan detail pengerjaan, hasil/output, kendala, serta tindak lanjut setiap item.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="daily-report-mark-all-done"
              onClick={() => commitEntries(setAllDailyReportEntriesStatus(entries, 'SELESAI'))}
              className="!h-8 !min-h-[32px] text-xs"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Semua Selesai</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleToggleExpandAll}
              className="!h-8 !min-h-[32px] text-xs"
            >
              {allCollapsed ? (
                <>
                  <ChevronsUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Buka Semua</span>
                </>
              ) : (
                <>
                  <ChevronsDownUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ringkas Semua</span>
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="tertiary"
              size="sm"
              onClick={() => commitEntries(mergeDailyReportEntries(buildDefaultDailyReportEntries()))}
              className="!h-8 !min-h-[32px] text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset 9 Standar</span>
            </Button>
          </div>
        </div>

        {errors.dailyReportEntries ? (
          <p role="alert" className="text-xs text-danger">
            {errors.dailyReportEntries}
          </p>
        ) : null}

        <div className="space-y-3" data-testid="daily-report-entries-list">
          {entries.map((entry, idx) => {
            const isCollapsed = Boolean(collapsedCodes[entry.code]);
            const hasChecklistCount =
              entry.fromChecklist &&
              typeof entry.checkedCount === 'number' &&
              typeof entry.totalTargetDays === 'number';
            return (
              <div
                key={entry.code}
                className={`rounded-lg border border-border-base border-l-4 ${STATUS_ACCENT_CLASS[entry.status]} bg-surface overflow-hidden`}
              >
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-surface-subtle/70 px-3.5 py-2.5 border-b border-border-base/80">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => handleToggleExpand(entry.code)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-surface border border-border-base text-[11px] font-semibold text-ink-secondary tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink truncate group-hover:text-brand transition-colors">
                        {entry.label || `Aktivitas ${idx + 1}`}
                      </span>
                      <span className="block text-[11px] text-ink-secondary truncate">
                        {entry.category || 'Operasional HRD'}
                        {hasChecklistCount
                          ? ` · Checklist: ${entry.checkedCount}/${entry.totalTargetDays} hari`
                          : ''}
                        {isCollapsed && entry.detail?.trim() ? ` · ${entry.detail.trim()}` : ''}
                      </span>
                    </span>
                    {isCollapsed ? (
                      <ChevronDown
                        className="w-4 h-4 text-ink-muted shrink-0 ml-auto"
                        aria-hidden="true"
                      />
                    ) : (
                      <ChevronUp
                        className="w-4 h-4 text-ink-muted shrink-0 ml-auto"
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto justify-end">
                    <label htmlFor={`dr-status-${entry.code}`} className="sr-only">
                      Status {entry.label}
                    </label>
                    <select
                      id={`dr-status-${entry.code}`}
                      value={entry.status}
                      onChange={(event) =>
                        commitEntries(
                          updateDailyReportEntry(entries, entry.code, {
                            status: event.target.value as DailyReportItemStatus,
                          }),
                        )
                      }
                      className={`min-h-[34px] rounded-md border px-2.5 text-xs font-medium focus:outline-none focus:border-brand cursor-pointer ${STATUS_SELECT_CLASS[entry.status]}`}
                    >
                      {DAILY_REPORT_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {entries.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => commitEntries(removeDailyReportEntry(entries, entry.code))}
                        aria-label={`Hapus aktivitas ${entry.label}`}
                        title="Hapus aktivitas"
                        className="p-1.5 rounded text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>

                {!isCollapsed ? (
                  <div className="p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                      <FormField
                        id={`dr-label-${entry.code}`}
                        label="Nama Aktivitas"
                        className="sm:col-span-2"
                      >
                        <TextInput
                          id={`dr-label-${entry.code}`}
                          value={entry.label}
                          onChange={(event) =>
                            commitEntries(
                              updateDailyReportEntry(entries, entry.code, {
                                label: event.target.value,
                              }),
                            )
                          }
                          className="min-h-[38px] text-xs font-medium"
                        />
                      </FormField>
                      <FormField id={`dr-cat-${entry.code}`} label="Kategori">
                        <select
                          id={`dr-cat-${entry.code}`}
                          value={entry.category || 'Operasional HRD'}
                          onChange={(event) =>
                            commitEntries(
                              updateDailyReportEntry(entries, entry.code, {
                                category: event.target.value,
                              }),
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-border-strong bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-brand"
                        >
                          {DAILY_REPORT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </FormField>
                    </div>

                    <FormField
                      id={`dr-detail-${entry.code}`}
                      label="Penjabaran / Detail Pelaksanaan"
                      optionalText="opsional"
                    >
                      <TextArea
                        id={`dr-detail-${entry.code}`}
                        minLines={2}
                        maxLines={8}
                        value={entry.detail ?? ''}
                        placeholder="Jelaskan secara rinci apa yang dikerjakan, jumlah data/karyawan, kronologi singkat, atau proses verifikasi yang dilakukan..."
                        onChange={(event) =>
                          commitEntries(
                            updateDailyReportEntry(entries, entry.code, {
                              detail: event.target.value,
                            }),
                          )
                        }
                        className="text-xs"
                      />
                    </FormField>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                      <FormField
                        id={`dr-output-${entry.code}`}
                        label="Hasil / Output"
                        optionalText="opsional"
                      >
                        <TextArea
                          id={`dr-output-${entry.code}`}
                          minLines={1}
                          maxLines={4}
                          value={entry.output ?? ''}
                          placeholder="Contoh: 118 hadir tepat waktu, 3 terlambat terkonfirmasi, 2 PKWT selesai dicetak"
                          onChange={(event) =>
                            commitEntries(
                              updateDailyReportEntry(entries, entry.code, {
                                output: event.target.value,
                              }),
                            )
                          }
                          className="text-xs"
                        />
                      </FormField>

                      <FormField
                        id={`dr-obstacle-${entry.code}`}
                        label="Kendala / Hambatan"
                        optionalText="opsional"
                      >
                        <TextArea
                          id={`dr-obstacle-${entry.code}`}
                          minLines={1}
                          maxLines={4}
                          value={entry.obstacle ?? ''}
                          placeholder="Contoh: 1 karyawan belum mengirim surat dokter / menunggu tanda tangan SPV"
                          onChange={(event) =>
                            commitEntries(
                              updateDailyReportEntry(entries, entry.code, {
                                obstacle: event.target.value,
                              }),
                            )
                          }
                          className="text-xs"
                        />
                      </FormField>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                      <FormField
                        id={`dr-followup-${entry.code}`}
                        label="Rencana Tindak Lanjut"
                        optionalText="opsional"
                      >
                        <TextInput
                          id={`dr-followup-${entry.code}`}
                          value={entry.followUp ?? ''}
                          placeholder="Contoh: Follow up besok pukul 09.00 WIB"
                          onChange={(event) =>
                            commitEntries(
                              updateDailyReportEntry(entries, entry.code, {
                                followUp: event.target.value,
                              }),
                            )
                          }
                          className="min-h-[38px] text-xs"
                        />
                      </FormField>

                      <FormField
                        id={`dr-evidence-${entry.code}`}
                        label="Bukti / Referensi Dokumen"
                        optionalText="opsional"
                      >
                        <TextInput
                          id={`dr-evidence-${entry.code}`}
                          value={entry.evidenceNote ?? ''}
                          placeholder="Contoh: Rekap Jpayroll, 2 form dispensasi, PMPI-PKWT-..."
                          onChange={(event) =>
                            commitEntries(
                              updateDailyReportEntry(entries, entry.code, {
                                evidenceNote: event.target.value,
                              }),
                            )
                          }
                          className="min-h-[38px] text-xs"
                        />
                      </FormField>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Add Custom Activity */}
        <div className="rounded-lg border border-border-base bg-surface-subtle p-3.5 space-y-2.5">
          <p className="text-xs font-semibold text-ink">
            Tambah Aktivitas Tambahan / Ad-Hoc (Opsional)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px_auto] gap-2.5 items-end">
            <div>
              <label htmlFor="doc-daily-report-new-label" className="sr-only">
                Nama aktivitas tambahan
              </label>
              <TextInput
                id="doc-daily-report-new-label"
                value={newEntryLabel}
                placeholder="Contoh: Onboarding Karyawan Baru / Koordinasi Audit BPJS"
                onChange={(event) => setNewEntryLabel(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleAddEntry();
                  }
                }}
                className="min-h-[40px]"
              />
            </div>
            <div>
              <label htmlFor="doc-daily-report-new-cat" className="sr-only">
                Kategori aktivitas tambahan
              </label>
              <select
                id="doc-daily-report-new-cat"
                value={newEntryCategory}
                onChange={(event) => setNewEntryCategory(event.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-border-strong bg-surface px-3 text-xs text-ink focus:outline-none focus:border-brand"
              >
                {DAILY_REPORT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="daily-report-add-entry"
              disabled={!newEntryLabel.trim()}
              onClick={handleAddEntry}
              className="!min-h-[40px]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Aktivitas</span>
            </Button>
          </div>
        </div>
      </div>

      {/* E. Ringkasan Eksekutif & Rencana Berikutnya */}
      <div className="space-y-4 pt-4 border-t border-border-base/70">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-ink">
            Ringkasan Eksekutif untuk Atasan (Opsional)
          </h3>
          <p className="text-xs text-ink-secondary">
            Berikan gambaran cepat pencapaian utama, kendala yang butuh eskalasi, dan prioritas
            kerja berikutnya.
          </p>
        </div>

        <FormField
          id="doc-daily-report-summary"
          label="Ringkasan Umum & Pencapaian Utama"
          optionalText="opsional"
        >
          <TextArea
            id="doc-daily-report-summary"
            name="dailyReportSummary"
            minLines={2}
            maxLines={6}
            value={values.dailyReportSummary}
            placeholder="Contoh: Seluruh rutinitas presensi dan administrasi berjalan lancar; 2 dokumen PKWT perpanjangan selesai diverifikasi dan siap ditandatangani."
            onChange={(event) => onFieldChange('dailyReportSummary', event.target.value)}
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <FormField
            id="doc-daily-report-obstacles"
            label="Kendala Utama & Dukungan yang Dibutuhkan"
            optionalText="opsional"
          >
            <TextArea
              id="doc-daily-report-obstacles"
              name="dailyReportObstacles"
              minLines={2}
              maxLines={5}
              value={values.dailyReportObstacles}
              placeholder="Contoh: Menunggu persetujuan jadwal interview dari kepala unit gudang untuk 2 kandidat."
              onChange={(event) => onFieldChange('dailyReportObstacles', event.target.value)}
            />
          </FormField>

          <FormField
            id="doc-daily-report-next-plan"
            label={
              isPeriodMode
                ? 'Rencana Kerja Periode Berikutnya'
                : 'Rencana Kerja Hari Berikutnya'
            }
            optionalText="opsional"
          >
            <TextArea
              id="doc-daily-report-next-plan"
              name="dailyReportNextDayPlan"
              minLines={2}
              maxLines={5}
              value={values.dailyReportNextDayPlan}
              placeholder="Contoh: Finalisasi rekap lembur mingguan, distribusi surat teguran, dan arsip berkas karyawan baru."
              onChange={(event) => onFieldChange('dailyReportNextDayPlan', event.target.value)}
            />
          </FormField>
        </div>

        <FormField
          id="doc-daily-report-attachment"
          label="Daftar Lampiran / Bukti Pendukung"
          optionalText="opsional"
          error={errors.attachmentNote}
        >
          <TextArea
            id="doc-daily-report-attachment"
            name="attachmentNote"
            minLines={1}
            maxLines={4}
            value={values.attachmentNote}
            placeholder="Contoh: Export presensi harian, scan surat dokter, lembar Checklist Daily terlampir."
            onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
          />
        </FormField>
      </div>
    </div>
  );
}
