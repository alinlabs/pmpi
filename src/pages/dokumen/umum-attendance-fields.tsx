import { HelpCircle, Info, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/button';
import { Combobox } from '../../components/custom-select';
import { FloatingPopover } from '../../components/floating-popover';
import { FormField, TextArea, TextInput } from '../../components/form-field';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionCategory, SubmissionSubtype } from '../../data/schemas/submission-type-schema';
import {
  formatLeaveExecutionDateText,
  getIndonesianWeekdayLabel,
} from '../../features/documents/umum-form-helpers';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import {
  filterWorkingDates,
  groupConsecutiveDates,
  normalizeSelectedLeaveDates,
  type WorkingDayCalculationResult,
} from '../../features/leave-requests/leave-day-calculator';
import {
  ANNUAL_LEAVE_RULES,
  buildAbsencePickerOptions,
  calculateLeavePaidUnpaidSplit,
  findAbsenceCodeEntry,
  findPaidLeaveReasonById,
  getAbsenceCodesForCategory,
  PAID_LEAVE_MECHANISM_STEPS,
  resolveAutoFillForAbsenceCode,
} from '../../features/leave-requests/leave-policy-catalog';
import { formatDateOnlyId, isValidDateOnly } from '../../lib/date-only';
import { formatWorkingDaysLabel } from '../../lib/formatters';
import { formatDurationMinutesId, type TimeDurationResult } from '../../lib/time-range';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';

export interface PermohonanCutiTypePickerProps {
  values: DocumentFormValues;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
  onPatchFields?: (patch: Partial<DocumentFormValues>) => void;
}

export function PermohonanCutiTypePicker({
  values,
  onFieldChange,
  onPatchFields,
}: PermohonanCutiTypePickerProps) {
  const leaveInfoAnchorRef = useRef<HTMLButtonElement | null>(null);
  const [showLeavePolicyPopover, setShowLeavePolicyPopover] = useState(false);

  const typeCode = (values.typeCode || 'CUTI_TAHUNAN').toUpperCase();
  const isTahunan = typeCode === 'CUTI_TAHUNAN';
  const leavePickerOptions = buildAbsencePickerOptions('permohonan-cuti');
  const activeLeaveCode = isTahunan
    ? 'AL'
    : leavePickerOptions.some(
          (opt) => opt.value === values.leaveAbsenceCode.trim().toUpperCase(),
        )
      ? values.leaveAbsenceCode.trim().toUpperCase()
      : '';
  const selectedAbsenceEntry = activeLeaveCode
    ? findAbsenceCodeEntry(activeLeaveCode)
    : null;
  const selectedPaid = activeLeaveCode
    ? findPaidLeaveReasonById(activeLeaveCode)
    : null;

  const handlePickLeaveCode = (rawValue: string) => {
    const patch = resolveAutoFillForAbsenceCode('permohonan-cuti', rawValue);
    if (onPatchFields) {
      onPatchFields({
        leaveAbsenceCode: patch.leaveAbsenceCode,
        ...(patch.typeCode ? { typeCode: patch.typeCode } : {}),
        ...(patch.leaveDayUnit ? { leaveDayUnit: patch.leaveDayUnit } : {}),
      });
    } else {
      onFieldChange('leaveAbsenceCode', patch.leaveAbsenceCode);
      if (patch.typeCode) onFieldChange('typeCode', patch.typeCode);
      if (patch.leaveDayUnit) onFieldChange('leaveDayUnit', patch.leaveDayUnit);
    }
  };

  return (
    <div data-testid="doc-leave-absence-picker">
      <FormField
        id="doc-leave-absence-code"
        label="Jenis Permohonan Cuti / Izin & Kode"
        required
      >
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <Combobox
              id="doc-leave-absence-code"
              name="leaveAbsenceCode"
              value={activeLeaveCode}
              onValueChange={handlePickLeaveCode}
              options={leavePickerOptions}
              placeholder="Pilih jenis cuti / izin dibayar..."
              searchPlaceholder="Ketik keperluan (mis. Kematian, Baptis, Menikah) atau kode..."
              emptyText="Jenis cuti atau kode tidak ditemukan."
              className="min-h-[40px]"
            />
          </div>

          {activeLeaveCode && selectedAbsenceEntry ? (
            <div className="shrink-0">
              <button
                ref={leaveInfoAnchorRef}
                type="button"
                data-testid="doc-leave-info-trigger"
                aria-label={`Informasi dan ketentuan ${selectedAbsenceEntry.label}`}
                aria-expanded={showLeavePolicyPopover}
                onClick={() => setShowLeavePolicyPopover((prev) => !prev)}
                title="Lihat informasi & ketentuan cuti/izin"
                className={`h-10 w-10 rounded-full border inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring cursor-pointer ${
                  showLeavePolicyPopover
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-border-strong bg-surface text-brand hover:bg-brand-soft hover:border-brand/50'
                }`}
              >
                <Info className="w-4 h-4" aria-hidden="true" />
              </button>

              <FloatingPopover
                open={showLeavePolicyPopover}
                anchorRef={leaveInfoAnchorRef}
                onClose={() => setShowLeavePolicyPopover(false)}
                align="end"
                minWidth={300}
                maxWidth={400}
                estimatedHeight={300}
                className="p-4"
              >
                <div
                  data-testid="doc-leave-info-popover"
                  className="space-y-3 text-xs text-ink-secondary [overflow-wrap:anywhere]"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-border-base pb-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-ink leading-snug">
                        {selectedAbsenceEntry.label}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {selectedAbsenceEntry.group} ·{' '}
                        {selectedAbsenceEntry.entitlementLabel
                          ? `Hak: ${selectedAbsenceEntry.entitlementLabel}`
                          : selectedAbsenceEntry.paidStatus}
                      </p>
                    </div>
                    <span className="text-xs text-ink-muted tabular-nums shrink-0 pt-0.5">
                      {selectedAbsenceEntry.code}
                    </span>
                  </div>

                  <p className="leading-relaxed text-ink-secondary">
                    {selectedAbsenceEntry.description}
                  </p>

                  {activeLeaveCode === 'AL' ? (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-ink">
                        Ketentuan Cuti Tahunan:
                      </p>
                      <ul className="list-disc pl-4 space-y-1 leading-relaxed">
                        {ANNUAL_LEAVE_RULES.bullets.map((bullet) => (
                          <li key={bullet}>{bullet}</li>
                        ))}
                      </ul>
                    </div>
                  ) : selectedPaid ? (
                    <div className="space-y-2.5">
                      {selectedPaid.note ? (
                        <p className="text-ink-secondary leading-relaxed">
                          {selectedPaid.note}
                        </p>
                      ) : null}
                      <div className="rounded-lg border border-brand/25 bg-brand-soft/40 px-3 py-2 text-ink space-y-0.5">
                        <p className="text-[11px] text-ink-secondary">
                          Dokumen wajib dilampirkan:
                        </p>
                        <p className="font-semibold">
                          {selectedPaid.requiredDocument}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="font-semibold text-ink">
                          Mekanisme Pengajuan:
                        </p>
                        <ol className="list-decimal pl-4 space-y-0.5 leading-relaxed">
                          {PAID_LEAVE_MECHANISM_STEPS.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between gap-2 border-t border-border-base pt-2 text-[11px]">
                    <span className="text-ink-muted">
                      Kelebihan hari otomatis masuk Izin Tidak Dibayar.
                    </span>
                    <Link
                      to="/aturan-umum/pengajuan-cuti-dan-izin"
                      onClick={() => setShowLeavePolicyPopover(false)}
                      className="font-medium text-brand hover:underline shrink-0"
                    >
                      Regulasi Lengkap
                    </Link>
                  </div>
                </div>
              </FloatingPopover>
            </div>
          ) : null}
        </div>
      </FormField>
    </div>
  );
}

export interface IzinTidakMasukTypePickerProps {
  subtypes?: readonly SubmissionSubtype[];
  values: DocumentFormValues;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
  onPatchFields?: (patch: Partial<DocumentFormValues>) => void;
}

export function IzinTidakMasukTypePicker({
  subtypes = [],
  values,
  onFieldChange,
  onPatchFields,
}: IzinTidakMasukTypePickerProps) {
  const izinInfoAnchorRef = useRef<HTMLButtonElement | null>(null);
  const [showIzinPolicyPopover, setShowIzinPolicyPopover] = useState(false);

  const absenceCodes = getAbsenceCodesForCategory('izin-tidak-masuk-kerja');
  const fdEntry = absenceCodes[0] ?? null;
  const templateSubtypes = subtypes.filter(
    (sub) => sub.code !== 'IZIN_TIDAK_MASUK_MANUAL',
  );
  const effectiveValue = templateSubtypes.some((sub) => sub.code === values.typeCode)
    ? values.typeCode
    : (templateSubtypes[0]?.code ?? '');
  const activeSubtype =
    templateSubtypes.find((sub) => sub.code === effectiveValue) ??
    templateSubtypes[0] ??
    null;
  const pickerOptions =
    templateSubtypes.length > 0
      ? templateSubtypes.map((sub) => ({
          value: sub.code,
          label: sub.label,
          subtitle: 'Potongan Gaji / Tidak Dibayar',
          trailingText: 'FD',
          showTrailingInTrigger: true,
          preserveFullLabel: true,
          group: 'Izin Tidak Dibayar',
          keywords: `FD ${sub.label} ${sub.description}`,
        }))
      : buildAbsencePickerOptions('izin-tidak-masuk-kerja');

  const handlePickIzin = (nextValue: string) => {
    if (templateSubtypes.length > 0) {
      if (onPatchFields) {
        onPatchFields({ typeCode: nextValue, leaveAbsenceCode: 'FD' });
      } else {
        onFieldChange('typeCode', nextValue);
        onFieldChange('leaveAbsenceCode', 'FD');
      }
    } else {
      onFieldChange('leaveAbsenceCode', 'FD');
    }
  };

  return (
    <div data-testid="doc-tidak-masuk-absence-picker" className="space-y-1.5">
      <div className="flex items-center gap-1.5 min-h-[20px]">
        <label
          htmlFor="doc-tidak-masuk-absence-code"
          className="text-xs font-medium leading-snug text-ink-secondary"
        >
          <span>Jenis Permohonan Izin &amp; Kode</span>
          <span className="text-danger ml-0.5" aria-hidden="true">
            *
          </span>
        </label>
        {fdEntry ? (
          <div className="shrink-0 flex items-center">
            <button
              ref={izinInfoAnchorRef}
              type="button"
              data-testid="doc-izin-info-trigger"
              aria-label={`Informasi dan ketentuan ${activeSubtype?.label ?? fdEntry.label}`}
              aria-expanded={showIzinPolicyPopover}
              onClick={() => setShowIzinPolicyPopover((prev) => !prev)}
              title="Lihat informasi & ketentuan izin tidak dibayar"
              className={`w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-ring cursor-pointer ${
                showIzinPolicyPopover
                  ? 'text-brand bg-brand-soft'
                  : 'text-ink-muted hover:text-brand hover:bg-brand-soft'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <FloatingPopover
              open={showIzinPolicyPopover}
              anchorRef={izinInfoAnchorRef}
              onClose={() => setShowIzinPolicyPopover(false)}
              align="start"
              minWidth={300}
              maxWidth={400}
              estimatedHeight={260}
              className="p-4"
            >
              <div
                data-testid="doc-izin-info-popover"
                className="space-y-3 text-xs text-ink-secondary [overflow-wrap:anywhere]"
              >
                <div className="flex items-start justify-between gap-3 border-b border-border-base pb-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-bold text-ink leading-snug">
                      {activeSubtype?.label ?? fdEntry.label}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Izin Tidak Dibayar · {fdEntry.paidStatus}
                    </p>
                  </div>
                  <span className="text-xs text-ink-muted tabular-nums shrink-0 pt-0.5">
                    {fdEntry.code}
                  </span>
                </div>

                <p className="leading-relaxed text-ink-secondary">
                  {activeSubtype?.description ?? fdEntry.description}
                </p>

                {activeSubtype?.note ? (
                  <p className="text-ink-secondary leading-relaxed">
                    {activeSubtype.note}
                  </p>
                ) : null}

                <div className="rounded-lg border border-border-base bg-surface-subtle px-3 py-2 text-ink space-y-0.5">
                  <p className="text-[11px] text-ink-secondary">
                    Kode &amp; Status Penggajian Jpayroll:
                  </p>
                  <p className="font-semibold">
                    {fdEntry.code} — {fdEntry.paidStatus}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border-base pt-2 text-[11px]">
                  <span className="text-ink-muted">
                    Tidak memotong saldo cuti tahunan.
                  </span>
                  <Link
                    to="/aturan-umum/pengajuan-cuti-dan-izin"
                    onClick={() => setShowIzinPolicyPopover(false)}
                    className="font-medium text-brand hover:underline shrink-0"
                  >
                    Regulasi Lengkap
                  </Link>
                </div>
              </div>
            </FloatingPopover>
          </div>
        ) : null}
      </div>

      <Combobox
        id="doc-tidak-masuk-absence-code"
        name="leaveAbsenceCode"
        value={templateSubtypes.length > 0 ? effectiveValue : 'FD'}
        onValueChange={handlePickIzin}
        options={pickerOptions}
        placeholder="Pilih kategori izin tidak dibayar..."
        searchPlaceholder="Ketik alasan (mis. Keluarga, Mendesak) atau kode FD..."
        emptyText="Jenis izin tidak ditemukan."
        className="min-h-[40px]"
      />
    </div>
  );
}

export interface UmumAttendanceFieldsProps {
  category: SubmissionCategory;
  subtypes?: readonly SubmissionSubtype[];
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  selectedSubtype: SubmissionSubtype | null;
  dayCalculation: WorkingDayCalculationResult;
  timeCalculation: TimeDurationResult | null;
  workWeek?: readonly number[];
  holidays?: readonly string[];
  workWeekSummary: string;
  holidaysCount: number;
  employees?: readonly EmployeeRecord[];
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
  onPatchFields?: (patch: Partial<DocumentFormValues>) => void;
  onStartDateChange: (nextStart: string) => void;
  onOpenPdfPreview?: () => void;
  onResetDispensasiManual?: () => void;
}

export function UmumAttendanceFields({
  category,
  subtypes = [],
  values,
  errors,
  selectedSubtype,
  dayCalculation,
  timeCalculation,
  workWeek,
  holidays,
  workWeekSummary,
  holidaysCount,
  employees = [],
  onFieldChange,
  onPatchFields,
  onStartDateChange,
  onOpenPdfPreview,
}: UmumAttendanceFieldsProps) {

  if (category === 'permohonan-cuti') {
    const typeCode = (values.typeCode || 'CUTI_TAHUNAN').toUpperCase();
    const isTahunan = typeCode === 'CUTI_TAHUNAN';
    const isPenting = typeCode === 'CUTI_PENTING';
    const isKhusus = typeCode === 'CUTI_KHUSUS';
    const effectiveUnit = isTahunan ? 'hk' : values.leaveDayUnit === 'k' ? 'k' : 'hk';

    const rawLeaveDates =
      values.leaveDates && values.leaveDates.length > 0 ? values.leaveDates : [''];
    const validSortedLeaveDates = normalizeSelectedLeaveDates(rawLeaveDates);
    const leaveDateSegments = groupConsecutiveDates(validSortedLeaveDates);

    const dateOccurrenceCounts = new Map<string, number>();
    for (const d of rawLeaveDates) {
      const clean = d.trim();
      if (clean && isValidDateOnly(clean)) {
        dateOccurrenceCounts.set(clean, (dateOccurrenceCounts.get(clean) ?? 0) + 1);
      }
    }
    const hasDuplicateDates = Array.from(dateOccurrenceCounts.values()).some(
      (count) => count > 1,
    );

    const commitLeaveDates = (nextRows: string[]) => {
      const safeRows = nextRows.length > 0 ? nextRows : [''];
      const sorted = normalizeSelectedLeaveDates(safeRows);
      const nextStart = sorted.length > 0 ? sorted[0] : '';
      const nextEnd = sorted.length > 0 ? sorted[sorted.length - 1] : '';
      if (onPatchFields) {
        onPatchFields({
          leaveDates: safeRows,
          startDate: nextStart,
          endDate: nextEnd,
        });
      } else {
        onFieldChange('leaveDates', safeRows);
        onFieldChange('startDate', nextStart);
        onFieldChange('endDate', nextEnd);
      }
    };

    const handleLeaveDateRowChange = (index: number, nextDate: string) => {
      const nextRows = rawLeaveDates.map((item, idx) => (idx === index ? nextDate : item));
      commitLeaveDates(nextRows);
    };

    const handleAddLeaveDateRow = () => {
      const nextIndex = rawLeaveDates.length;
      const nextRows = [...rawLeaveDates, ''];
      commitLeaveDates(nextRows);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          const el = document.getElementById(`doc-leave-date-${nextIndex}`);
          if (el instanceof HTMLInputElement) {
            el.focus();
          }
        });
      }
    };

    const handleRemoveLeaveDateRow = (index: number) => {
      if (rawLeaveDates.length <= 1) {
        commitLeaveDates(['']);
        return;
      }
      commitLeaveDates(rawLeaveDates.filter((_, idx) => idx !== index));
    };

    const isPaidLeaveSelected =
      Boolean(findPaidLeaveReasonById(values.leaveAbsenceCode)) ||
      (!isTahunan && isPenting);
    const activeDayCount = dayCalculation.valid
      ? isPaidLeaveSelected || effectiveUnit === 'k'
        ? validSortedLeaveDates.length
        : dayCalculation.workingDays
      : 0;
    const effectiveCountedDates =
      !isPaidLeaveSelected && effectiveUnit === 'hk' && workWeek
        ? filterWorkingDates(validSortedLeaveDates, workWeek, holidays ?? [])
        : validSortedLeaveDates;
    const leaveSplit = calculateLeavePaidUnpaidSplit({
      typeCode,
      absenceCode: values.leaveAbsenceCode,
      requestedDays: activeDayCount,
      leaveRemainingDays: values.leaveRemainingDays,
      dates:
        effectiveCountedDates.length === activeDayCount
          ? effectiveCountedDates
          : validSortedLeaveDates,
    });
    const isPaidLeaveActive = leaveSplit.isPaidSpecial;
    const padDays = (count: number) =>
      count > 0 ? String(count).padStart(2, '0') : '..';
    const formattedDateRange = formatLeaveExecutionDateText(
      values.startDate,
      values.endDate,
      {
        format: 'display',
        separator: ' s/d tgl. ',
        leaveDates: validSortedLeaveDates,
        emptyPlaceholder: 'dari tgl. ......... s/d tgl. .........',
      },
    );
    const paidDateRange =
      leaveSplit.paidDays > 0
        ? leaveSplit.paidDates.length > 0
          ? formatLeaveExecutionDateText(
              leaveSplit.paidDates[0],
              leaveSplit.paidDates[leaveSplit.paidDates.length - 1],
              {
                format: 'display',
                separator: ' s/d tgl. ',
                leaveDates: leaveSplit.paidDates,
                emptyPlaceholder: 'dari tgl. ......... s/d tgl. .........',
              },
            )
          : leaveSplit.unpaidDays === 0
            ? formattedDateRange
            : `sesuai ${leaveSplit.paidDays} hari awal`
        : 'dari tgl. ......... s/d tgl. .........';
    const unpaidDateRange =
      leaveSplit.unpaidDays > 0
        ? leaveSplit.unpaidDates.length > 0
          ? formatLeaveExecutionDateText(
              leaveSplit.unpaidDates[0],
              leaveSplit.unpaidDates[leaveSplit.unpaidDates.length - 1],
              {
                format: 'display',
                separator: ' s/d tgl. ',
                leaveDates: leaveSplit.unpaidDates,
                emptyPlaceholder: 'dari tgl. ......... s/d tgl. .........',
              },
            )
          : leaveSplit.paidDays === 0
            ? formattedDateRange
            : 'sesuai sisa kelebihan hari'
        : 'dari tgl. ......... s/d tgl. .........';
    const leaveDateError = errors.leaveDates || errors.startDate || errors.endDate;

    const handleLeaveQuotaOrTakenChange = (
      field: 'leaveQuotaDays' | 'leaveTakenDays',
      rawVal: string,
    ) => {
      onFieldChange(field, rawVal);
      const nextQuotaStr = field === 'leaveQuotaDays' ? rawVal : values.leaveQuotaDays;
      const nextTakenStr = field === 'leaveTakenDays' ? rawVal : values.leaveTakenDays;
      const q = Number(nextQuotaStr.trim());
      const t = Number(nextTakenStr.trim());
      if (
        nextQuotaStr.trim() !== '' &&
        nextTakenStr.trim() !== '' &&
        Number.isFinite(q) &&
        Number.isFinite(t)
      ) {
        onFieldChange('leaveRemainingDays', String(Math.max(0, q - t)));
      }
    };

    return (
      <div className="space-y-4">
        {/* Tanggal Pelaksanaan (1 tanggal tunggal atau tambah beberapa tanggal) */}
        <div className="space-y-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-xs font-semibold text-ink">
                Tanggal Pelaksanaan Cuti / Izin <span className="text-danger">*</span>
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="doc-leave-add-date-btn"
                onClick={handleAddLeaveDateRow}
                className="h-7 px-2.5 text-xs shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah Tanggal</span>
              </Button>
            </div>
            <p className="text-[11px] text-ink-secondary leading-snug">
              Isi 1 tanggal untuk sehari. Tambah tanggal lain jika perlu — hari berurutan otomatis menjadi rentang (s/d), tanggal loncat menjadi tanggal tunggal.
            </p>
          </div>

              <div
                className={`grid grid-cols-1 gap-3 ${
                  rawLeaveDates.length === 1
                    ? 'sm:grid-cols-2'
                    : 'sm:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {rawLeaveDates.map((dateVal, idx) => {
                  const cleanDate = dateVal.trim();
                  const isValid = isValidDateOnly(cleanDate);
                  const weekdayLabel = isValid ? getIndonesianWeekdayLabel(cleanDate) : '';
                  const isDuplicate =
                    isValid && (dateOccurrenceCounts.get(cleanDate) ?? 0) > 1;
                  const inputId = idx === 0 ? 'doc-start-date' : `doc-leave-date-${idx}`;

                  return (
                    <div
                      key={idx}
                      data-testid={`doc-leave-date-row-${idx}`}
                      className="space-y-1"
                    >
                      <div
                        className={`flex items-center justify-between gap-2 ${
                          rawLeaveDates.length > 1 ? 'pr-[46px]' : ''
                        }`}
                      >
                        <label
                          htmlFor={inputId}
                          className="text-xs font-medium text-ink"
                        >
                          Tanggal {idx + 1}
                        </label>
                        {isDuplicate ? (
                          <span className="text-[11px] font-medium text-danger">
                            Duplikat
                          </span>
                        ) : weekdayLabel ? (
                          <span className="text-[11px] text-ink-muted tabular-nums">
                            {weekdayLabel}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <TextInput
                          id={inputId}
                          name={idx === 0 ? 'startDate' : `leaveDate-${idx}`}
                          type="date"
                          value={dateVal}
                          onChange={(event) =>
                            handleLeaveDateRowChange(idx, event.target.value)
                          }
                          aria-label={`Tanggal cuti ${idx + 1}`}
                          hasError={Boolean(isDuplicate || (leaveDateError && !cleanDate))}
                          className="min-h-[44px] tabular-nums flex-1 min-w-0"
                          required
                        />
                        {rawLeaveDates.length > 1 ? (
                          <button
                            type="button"
                            data-testid={`doc-leave-remove-date-${idx}`}
                            onClick={() => handleRemoveLeaveDateRow(idx)}
                            aria-label={`Hapus tanggal ${idx + 1}`}
                            title={`Hapus tanggal ${idx + 1}`}
                            className="inline-flex h-[44px] w-10 shrink-0 items-center justify-center rounded-lg border border-border-base bg-surface text-ink-muted hover:bg-danger-soft hover:text-danger hover:border-danger/30 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {hasDuplicateDates ? (
                <p className="text-xs text-danger" role="alert">
                  Ada tanggal duplikat. Tanggal yang sama hanya dihitung 1 kali — silakan hapus salah satu baris.
                </p>
              ) : null}
              {leaveDateError ? (
                <p className="text-xs text-danger" role="alert" data-testid="doc-leave-dates-error">
                  {leaveDateError}
                </p>
              ) : null}
            </div>

            {/* Live summary & automatic paid/unpaid breakdown (flat, no card wrapper) */}
            {validSortedLeaveDates.length > 0 ? (
              <div
                data-testid="doc-leave-summary-strip"
                className="text-xs space-y-2.5 pt-1"
              >
                {dayCalculation.valid ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-ink-secondary">
                        Pengelompokan:
                      </span>
                      {leaveDateSegments.map((seg) => (
                        <span
                          key={`${seg.startDate}-${seg.endDate}`}
                          data-testid="doc-leave-segment-item"
                          className="inline-flex items-center gap-1.5 rounded-md border border-border-base bg-surface px-2.5 py-1 text-[11px] font-medium text-ink tabular-nums"
                        >
                          <span>
                            {seg.isSingleDay
                              ? formatDateOnlyId(seg.startDate)
                              : `${formatDateOnlyId(seg.startDate)} s/d ${formatDateOnlyId(seg.endDate)}`}
                          </span>
                          <span className="text-ink-muted font-normal">
                            · {seg.isSingleDay ? '1 hari (tunggal)' : `${seg.days} hari`}
                          </span>
                        </span>
                      ))}
                    </div>

                    {leaveSplit.hasUnpaidExcess ? (
                      <div
                        data-testid="doc-leave-auto-split-notice"
                        className="rounded-md border border-warning/35 bg-warning-soft/50 px-3 py-2 text-xs text-ink leading-relaxed"
                      >
                        <span className="font-semibold">Otomatis terbagi ke Izin Tidak Dibayar:</span>{' '}
                        Pengajuan <span className="font-semibold tabular-nums">{leaveSplit.requestedDays} {effectiveUnit}.</span> melebihi{' '}
                        {isTahunan
                          ? `sisa cuti tahunan (${leaveSplit.entitlementDays} hk.)`
                          : `batas hak (${leaveSplit.entitlementDays} hari)`}{' '}
                        — otomatis tercatat{' '}
                        <span className="font-semibold tabular-nums">
                          {leaveSplit.paidDays} {effectiveUnit}. {isTahunan ? 'Cuti Tahunan' : 'Izin Dibayar'}
                        </span>{' '}
                        dan{' '}
                        <span className="font-semibold tabular-nums">
                          {leaveSplit.unpaidDays} {effectiveUnit}. Izin Tidak Dibayar
                        </span>.
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 tabular-nums text-ink border-t border-border-base/70 pt-2">
                      {isTahunan ? (
                        <>
                          <p className={leaveSplit.paidDays > 0 ? 'font-semibold text-ink' : 'text-ink-muted'}>
                            Jumlah cuti tahunan :{' '}
                            {leaveSplit.paidDays > 0 ? `${padDays(leaveSplit.paidDays)} hk.` : '.. hk.'}
                          </p>
                          <p className={leaveSplit.paidDays > 0 ? 'font-semibold text-ink' : 'text-ink-muted'}>
                            Pelaksanaan cuti tahunan :{' '}
                            {leaveSplit.paidDays > 0 ? paidDateRange : '—'}
                          </p>
                        </>
                      ) : null}
                      {isPaidLeaveActive ? (
                        <>
                          <p className={leaveSplit.paidDays > 0 ? 'font-semibold text-ink' : 'text-ink-muted'}>
                            Izin dibayar perusahaan :{' '}
                            {leaveSplit.paidDays > 0
                              ? `${padDays(leaveSplit.paidDays)} ${effectiveUnit}.`
                              : `.. ${effectiveUnit}.`}
                          </p>
                          <p className={leaveSplit.paidDays > 0 ? 'font-semibold text-ink' : 'text-ink-muted'}>
                            Pelaksanaan izin dibayar :{' '}
                            {leaveSplit.paidDays > 0 ? paidDateRange : '—'}
                          </p>
                        </>
                      ) : null}
                      {leaveSplit.unpaidDays > 0 || isKhusus ? (
                        <>
                          <p className="font-semibold text-ink">
                            Izin tidak dibayar perusahaan :{' '}
                            {leaveSplit.unpaidDays > 0
                              ? `${padDays(leaveSplit.unpaidDays)} ${effectiveUnit}.`
                              : `00 ${effectiveUnit}.`}
                          </p>
                          <p className="font-semibold text-ink">
                            Pelaksanaan izin tidak dibayar :{' '}
                            {leaveSplit.unpaidDays > 0 ? unpaidDateRange : '—'}
                          </p>
                        </>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-ink-secondary pt-0.5 leading-relaxed">
                      {isPaidLeaveActive
                        ? `Total ${validSortedLeaveDates.length} tanggal dipilih${
                            leaveSplit.entitlementDays !== null
                              ? ` · hak izin dibayar maksimal ${leaveSplit.entitlementDays} hari, selebihnya otomatis tercatat ke Izin Tidak Dibayar.`
                              : '.'
                          }`
                        : `Acuan ${workWeekSummary} (${dayCalculation.workingDays} hk / ${dayCalculation.totalCalendarDays} tanggal dipilih · ${holidaysCount} hari libur terdaftar).`}
                    </p>
                  </>
                ) : (
                  <p className="text-danger text-sm">{dayCalculation.error}</p>
                )}
              </div>
            ) : null}

        {/* Catatan Jpayroll (khusus Cuti Tahunan) & Alasan izin / cuti */}
        <div
          className={`grid grid-cols-1 gap-4 items-start ${
            isTahunan ? 'lg:grid-cols-2' : ''
          }`}
        >
          {isTahunan ? (
            <div
              data-testid="doc-leave-jpayroll-notes-card"
              className="rounded-lg border border-border-base bg-surface p-4 space-y-3"
            >
              <div className="space-y-0.5 pb-1">
                <p className="text-xs italic text-ink-secondary">
                  Generate by sistem Jpayroll
                </p>
                <p className="text-sm font-semibold text-ink">Catatan</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  id="doc-leave-year"
                  label="Tahun Hak Cuti"
                  error={errors.leaveEntitlementYear}
                >
                  <TextInput
                    id="doc-leave-year"
                    value={values.leaveEntitlementYear}
                    onChange={(event) =>
                      onFieldChange('leaveEntitlementYear', event.target.value)
                    }
                    placeholder="2026"
                    className="tabular-nums min-h-[44px]"
                  />
                </FormField>
                <FormField
                  id="doc-leave-quota"
                  label="Hak cuti tahun (hk.)"
                  error={errors.leaveQuotaDays}
                >
                  <TextInput
                    id="doc-leave-quota"
                    value={values.leaveQuotaDays}
                    onChange={(event) =>
                      handleLeaveQuotaOrTakenChange('leaveQuotaDays', event.target.value)
                    }
                    placeholder="12"
                    className="tabular-nums min-h-[44px]"
                  />
                </FormField>
                <FormField
                  id="doc-leave-taken"
                  label="Cuti yang diambil (hk.)"
                  error={errors.leaveTakenDays}
                >
                  <TextInput
                    id="doc-leave-taken"
                    value={values.leaveTakenDays}
                    onChange={(event) =>
                      handleLeaveQuotaOrTakenChange('leaveTakenDays', event.target.value)
                    }
                    placeholder="2"
                    className="tabular-nums min-h-[44px]"
                  />
                </FormField>
                <FormField
                  id="doc-leave-remaining"
                  label="Sisa cuti tahunan (hk.)"
                  error={errors.leaveRemainingDays}
                >
                  <TextInput
                    id="doc-leave-remaining"
                    value={values.leaveRemainingDays}
                    onChange={(event) =>
                      onFieldChange('leaveRemainingDays', event.target.value)
                    }
                    placeholder="10"
                    className="tabular-nums min-h-[44px]"
                  />
                </FormField>
              </div>
            </div>
          ) : null}

          <FormField
            id="doc-reason"
            label="Alasan Izin / Cuti"
            required
            error={errors.reason}
          >
            <TextArea
              id="doc-reason"
              rows={5}
              value={values.reason}
              placeholder="Tuliskan alasan cuti / izin tidak masuk kerja..."
              onChange={(event) => onFieldChange('reason', event.target.value)}
              hasError={Boolean(errors.reason)}
              required
            />
          </FormField>
        </div>
      </div>
    );
  }

  if (category === 'izin-sakit') {
    const sickOptions = buildAbsencePickerOptions('izin-sakit');
    const activeSickCode = findAbsenceCodeEntry(values.leaveAbsenceCode);
    const showSickCodeHint =
      activeSickCode && sickOptions.some((opt) => opt.value === activeSickCode.code)
        ? activeSickCode
        : null;

    const handlePickSickCode = (rawValue: string) => {
      const patch = resolveAutoFillForAbsenceCode('izin-sakit', rawValue);
      if (onPatchFields) {
        onPatchFields({
          leaveAbsenceCode: patch.leaveAbsenceCode,
          ...(patch.typeCode ? { typeCode: patch.typeCode } : {}),
          ...(patch.hasDoctorNote !== undefined ? { hasDoctorNote: patch.hasDoctorNote } : {}),
          ...(patch.isInpatient !== undefined ? { isInpatient: patch.isInpatient } : {}),
        });
      } else {
        onFieldChange('leaveAbsenceCode', patch.leaveAbsenceCode);
        if (patch.typeCode) onFieldChange('typeCode', patch.typeCode);
        if (patch.hasDoctorNote !== undefined) onFieldChange('hasDoctorNote', patch.hasDoctorNote);
        if (patch.isInpatient !== undefined) onFieldChange('isInpatient', patch.isInpatient);
      }
    };

    return (
      <>
        <div className="space-y-2.5" data-testid="doc-sakit-absence-picker">
          <FormField
            id="doc-sakit-absence-code"
            label="Jenis Izin Sakit & Kode Jpayroll"
            optionalText="disarankan"
            helperText="Pilih jenis sakit (OP, HOS, HOSWA, atau OPWA) — jenis dokumen serta centang Surat Dokter / Opname otomatis menyesuaikan."
          >
            <Combobox
              id="doc-sakit-absence-code"
              name="leaveAbsenceCode"
              value={showSickCodeHint ? showSickCodeHint.code : ''}
              onValueChange={handlePickSickCode}
              options={sickOptions}
              placeholder="Pilih jenis izin sakit..."
              searchPlaceholder="Ketik dokter, rawat inap, kecelakaan, OP, HOS..."
              emptyText="Jenis izin sakit tidak ditemukan."
              className="min-h-[44px]"
            />
          </FormField>
          {showSickCodeHint ? (
            <div className="rounded-md border border-brand/25 bg-brand-soft/40 px-3 py-2 text-xs text-ink space-y-0.5">
              <p className="font-semibold">
                <span className="font-mono">{showSickCodeHint.code}</span> — {showSickCodeHint.label} · {showSickCodeHint.paidStatus}
              </p>
              <p className="text-ink-secondary">{showSickCodeHint.description}</p>
              {showSickCodeHint.requiredDocument ? (
                <p className="text-ink-secondary">
                  Lampiran:{' '}
                  <span className="font-medium text-ink">
                    {showSickCodeHint.requiredDocument}
                  </span>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-start-date"
            label="Tanggal Mulai"
            required
            error={errors.startDate}
          >
            <TextInput
              id="doc-start-date"
              name="startDate"
              type="date"
              value={values.startDate}
              onChange={(event) => onStartDateChange(event.target.value)}
              hasError={Boolean(errors.startDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <FormField
            id="doc-end-date"
            label="Tanggal Selesai"
            required
            error={errors.endDate}
          >
            <TextInput
              id="doc-end-date"
              name="endDate"
              type="date"
              value={values.endDate}
              onChange={(event) => onFieldChange('endDate', event.target.value)}
              hasError={Boolean(errors.endDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>
        </div>

        <div className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm space-y-1">
          {!values.startDate || !values.endDate ? (
            <p className="text-ink-secondary text-sm">
              Pilih tanggal mulai dan tanggal selesai untuk menghitung perkiraan durasi hari
              kerja.
            </p>
          ) : dayCalculation.valid ? (
            <>
              <p className="font-medium text-ink tabular-nums">
                Perkiraan durasi: {formatWorkingDaysLabel(dayCalculation.workingDays)}
                {dayCalculation.totalCalendarDays !== dayCalculation.workingDays
                  ? ` (dari ${dayCalculation.totalCalendarDays} hari kalender, di luar ${dayCalculation.weekendDays} akhir pekan${
                      dayCalculation.holidayDays > 0
                        ? ` dan ${dayCalculation.holidayDays} hari libur terdaftar`
                        : ''
                    })`
                  : ''}
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Acuan hari kerja {workWeekSummary} dengan daftar hari libur perusahaan
                tercatat {holidaysCount} tanggal.
              </p>
            </>
          ) : (
            <p className="text-danger text-sm">{dayCalculation.error}</p>
          )}
        </div>

        <FormField
          id="doc-reason"
          label="Keluhan / Keterangan Kesehatan"
          required
          error={errors.reason}
        >
          <TextArea
            id="doc-reason"
            rows={3}
            value={values.reason}
            onChange={(event) => onFieldChange('reason', event.target.value)}
            hasError={Boolean(errors.reason)}
            required
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <label
            htmlFor="doc-has-doctor-note"
            className="inline-flex items-center gap-2.5 min-h-[44px] px-3 rounded-lg border border-border-base bg-surface text-sm text-ink cursor-pointer hover:bg-surface-subtle transition-colors duration-150"
          >
            <input
              id="doc-has-doctor-note"
              type="checkbox"
              checked={values.hasDoctorNote}
              onChange={(event) => onFieldChange('hasDoctorNote', event.target.checked)}
              className="w-4 h-4 rounded border-border-strong accent-brand cursor-pointer"
            />
            <span className="font-medium">Melampirkan Surat Dokter</span>
          </label>

          <label
            htmlFor="doc-is-inpatient"
            className="inline-flex items-center gap-2.5 min-h-[44px] px-3 rounded-lg border border-border-base bg-surface text-sm text-ink cursor-pointer hover:bg-surface-subtle transition-colors duration-150"
          >
            <input
              id="doc-is-inpatient"
              type="checkbox"
              checked={values.isInpatient}
              onChange={(event) => onFieldChange('isInpatient', event.target.checked)}
              className="w-4 h-4 rounded border-border-strong accent-brand cursor-pointer"
            />
            <span className="font-medium">Sedang Rawat Inap (Opname)</span>
          </label>
        </div>
      </>
    );
  }

  if (category === 'izin-tidak-masuk-kerja') {
    const rawLeaveDates =
      values.leaveDates && values.leaveDates.length > 0
        ? values.leaveDates
        : values.date.trim()
          ? [values.date]
          : [''];
    const dateOccurrenceCounts = new Map<string, number>();
    for (const d of rawLeaveDates) {
      const clean = d.trim();
      if (clean && isValidDateOnly(clean)) {
        dateOccurrenceCounts.set(clean, (dateOccurrenceCounts.get(clean) ?? 0) + 1);
      }
    }
    const hasDuplicateDates = Array.from(dateOccurrenceCounts.values()).some(
      (count) => count > 1,
    );

    const commitIzinDates = (nextRows: string[]) => {
      const safeRows = nextRows.length > 0 ? nextRows : [''];
      const sorted = normalizeSelectedLeaveDates(safeRows);
      const nextPrimary = sorted.length > 0 ? sorted[0] : '';
      const nextEnd = sorted.length > 0 ? sorted[sorted.length - 1] : '';
      if (onPatchFields) {
        onPatchFields({
          leaveDates: safeRows,
          date: nextPrimary,
          startDate: nextPrimary,
          endDate: nextEnd,
        });
      } else {
        onFieldChange('leaveDates', safeRows);
        onFieldChange('date', nextPrimary);
        onFieldChange('startDate', nextPrimary);
        onFieldChange('endDate', nextEnd);
      }
    };

    const handleIzinDateRowChange = (index: number, nextDate: string) => {
      const nextRows = rawLeaveDates.map((item, idx) => (idx === index ? nextDate : item));
      commitIzinDates(nextRows);
    };

    const handleAddIzinDateRow = () => {
      const nextIndex = rawLeaveDates.length;
      const nextRows = [...rawLeaveDates, ''];
      commitIzinDates(nextRows);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          const el = document.getElementById(`doc-leave-date-${nextIndex}`);
          if (el instanceof HTMLInputElement) {
            el.focus();
          }
        });
      }
    };

    const handleRemoveIzinDateRow = (index: number) => {
      if (rawLeaveDates.length <= 1) {
        commitIzinDates(['']);
        return;
      }
      commitIzinDates(rawLeaveDates.filter((_, idx) => idx !== index));
    };

    const leaveDateError = errors.leaveDates || errors.date || errors.startDate || errors.endDate;

    return (
      <div className="space-y-4">
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3">
            {rawLeaveDates.map((dateVal, idx) => {
              const cleanDate = dateVal.trim();
              const isValid = isValidDateOnly(cleanDate);
              const weekdayLabel = isValid ? getIndonesianWeekdayLabel(cleanDate) : '';
              const isDuplicate =
                isValid && (dateOccurrenceCounts.get(cleanDate) ?? 0) > 1;
              const inputId = idx === 0 ? 'doc-date' : `doc-leave-date-${idx}`;

              return (
                <div
                  key={idx}
                  data-testid={`doc-leave-date-row-${idx}`}
                  className="space-y-1 w-full sm:flex-1 sm:min-w-[200px]"
                >
                  <div
                    className={`flex items-center justify-between gap-2 ${
                      rawLeaveDates.length > 1 ? 'pr-[46px]' : ''
                    }`}
                  >
                    <label htmlFor={inputId} className="text-xs font-medium text-ink">
                      Tanggal {idx + 1}
                    </label>
                    {isDuplicate ? (
                      <span className="text-[11px] font-medium text-danger">
                        Duplikat
                      </span>
                    ) : weekdayLabel ? (
                      <span className="text-[11px] text-ink-muted tabular-nums">
                        {weekdayLabel}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <TextInput
                      id={inputId}
                      name={idx === 0 ? 'date' : `leaveDate-${idx}`}
                      type="date"
                      value={dateVal}
                      onChange={(event) =>
                        handleIzinDateRowChange(idx, event.target.value)
                      }
                      aria-label={`Tanggal izin ${idx + 1}`}
                      hasError={Boolean(isDuplicate || (leaveDateError && !cleanDate))}
                      className="min-h-[44px] tabular-nums flex-1 min-w-0"
                      required
                    />
                    {rawLeaveDates.length > 1 ? (
                      <button
                        type="button"
                        data-testid={`doc-leave-remove-date-${idx}`}
                        onClick={() => handleRemoveIzinDateRow(idx)}
                        aria-label={`Hapus tanggal ${idx + 1}`}
                        title={`Hapus tanggal ${idx + 1}`}
                        className="inline-flex h-[44px] w-10 shrink-0 items-center justify-center rounded-lg border border-border-base bg-surface text-ink-muted hover:bg-danger-soft hover:text-danger hover:border-danger/30 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              data-testid="doc-leave-add-date-btn"
              onClick={handleAddIzinDateRow}
              aria-label="Tambah tanggal izin"
              title="Tambah tanggal izin"
              className="inline-flex h-[44px] w-full sm:w-[44px] shrink-0 items-center justify-center rounded-lg border border-border-strong bg-surface text-ink-secondary hover:bg-brand-soft hover:text-brand hover:border-brand/50 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {hasDuplicateDates ? (
            <p className="text-xs text-danger" role="alert">
              Ada tanggal duplikat. Tanggal yang sama hanya dihitung 1 kali — silakan hapus salah satu baris.
            </p>
          ) : null}
          {leaveDateError ? (
            <p className="text-xs text-danger" role="alert" data-testid="doc-leave-dates-error">
              {leaveDateError}
            </p>
          ) : null}
          {!dayCalculation.valid ? (
            <p className="text-danger text-sm" role="alert">
              {dayCalculation.error}
            </p>
          ) : null}
        </div>

        <div className="space-y-4">
          <FormField
            id="doc-reason"
            label="Alasan Izin"
            required
            error={errors.reason}
          >
            <TextArea
              id="doc-reason"
              rows={5}
              value={values.reason}
              placeholder="Tuliskan alasan izin tidak masuk kerja..."
              onChange={(event) => onFieldChange('reason', event.target.value)}
              hasError={Boolean(errors.reason)}
              required
            />
          </FormField>
        </div>
      </div>
    );
  }

  if (category === 'izin-masuk-terlambat') {
    const lateOptions = buildAbsencePickerOptions('izin-masuk-terlambat');
    const activeLateCode = findAbsenceCodeEntry(values.leaveAbsenceCode);
    const showLateCodeHint =
      activeLateCode && lateOptions.some((opt) => opt.value === activeLateCode.code)
        ? activeLateCode
        : null;

    return (
      <>
        <div className="space-y-2.5" data-testid="doc-terlambat-absence-picker">
          <FormField
            id="doc-terlambat-absence-code"
            label="Jenis Izin Terlambat & Kode Jpayroll"
            optionalText="disarankan"
            helperText="Pilih kategori keterlambatan (LT atau PLT)."
          >
            <Combobox
              id="doc-terlambat-absence-code"
              name="leaveAbsenceCode"
              value={showLateCodeHint ? showLateCodeHint.code : ''}
              onValueChange={(raw) => {
                const patch = resolveAutoFillForAbsenceCode('izin-masuk-terlambat', raw);
                onFieldChange('leaveAbsenceCode', patch.leaveAbsenceCode);
              }}
              options={lateOptions}
              placeholder="Pilih jenis izin terlambat..."
              searchPlaceholder="Ketik terlambat, izin, LT, PLT..."
              emptyText="Jenis izin terlambat tidak ditemukan."
              className="min-h-[44px]"
            />
          </FormField>
          {showLateCodeHint ? (
            <div className="rounded-md border border-brand/25 bg-brand-soft/40 px-3 py-2 text-xs text-ink space-y-0.5">
              <p className="font-semibold">
                <span className="font-mono">{showLateCodeHint.code}</span> — {showLateCodeHint.label} · {showLateCodeHint.paidStatus}
              </p>
              <p className="text-ink-secondary">{showLateCodeHint.description}</p>
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          <FormField id="doc-date" label="Tanggal Izin" required error={errors.date}>
            <TextInput
              id="doc-date"
              type="date"
              value={values.date}
              onChange={(event) => onFieldChange('date', event.target.value)}
              hasError={Boolean(errors.date)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="doc-scheduled-in"
              label="Jadwal Masuk"
              error={errors.scheduledStartTime}
            >
              <TextInput
                id="doc-scheduled-in"
                type="time"
                value={values.scheduledStartTime}
                onChange={(event) => onFieldChange('scheduledStartTime', event.target.value)}
                hasError={Boolean(errors.scheduledStartTime)}
                className="min-h-[44px]"
              />
            </FormField>

            <FormField
              id="doc-arrival-time"
              label="Jam Masuk Tercatat"
              required
              error={errors.arrivalTime}
            >
              <TextInput
                id="doc-arrival-time"
                type="time"
                value={values.arrivalTime}
                onChange={(event) => onFieldChange('arrivalTime', event.target.value)}
                hasError={Boolean(errors.arrivalTime)}
                className="min-h-[44px]"
                required
              />
            </FormField>
          </div>
        </div>

        <FormField
          id="doc-reason"
          label="Alasan Keterlambatan"
          required
          error={errors.reason}
        >
          <TextArea
            id="doc-reason"
            rows={3}
            value={values.reason}
            onChange={(event) => onFieldChange('reason', event.target.value)}
            hasError={Boolean(errors.reason)}
            required
          />
        </FormField>

        <FormField
          id="doc-work-plan"
          label="Rencana Penyesuaian Pekerjaan"
          optionalText="opsional"
          error={errors.workContinuationPlan}
        >
          <TextArea
            id="doc-work-plan"
            rows={2}
            value={values.workContinuationPlan}
            onChange={(event) => onFieldChange('workContinuationPlan', event.target.value)}
            hasError={Boolean(errors.workContinuationPlan)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'izin-keluar') {
    const earlyLeaveOptions = buildAbsencePickerOptions('izin-keluar');
    const activeEarlyCode = findAbsenceCodeEntry(values.leaveAbsenceCode);
    const showEarlyCodeHint =
      activeEarlyCode &&
      earlyLeaveOptions.some((opt) => opt.value === activeEarlyCode.code)
        ? activeEarlyCode
        : null;

    const handlePickEarlyCode = (rawValue: string) => {
      const patch = resolveAutoFillForAbsenceCode('izin-keluar', rawValue);
      if (onPatchFields) {
        onPatchFields({
          leaveAbsenceCode: patch.leaveAbsenceCode,
          ...(patch.typeCode ? { typeCode: patch.typeCode } : {}),
        });
      } else {
        onFieldChange('leaveAbsenceCode', patch.leaveAbsenceCode);
        if (patch.typeCode) onFieldChange('typeCode', patch.typeCode);
      }
    };

    return (
      <>
        <div className="space-y-2.5" data-testid="doc-keluar-absence-picker">
          <FormField
            id="doc-keluar-absence-code"
            label="Jenis Izin Pulang Cepat & Kode Jpayroll"
            optionalText="disarankan"
            helperText="Pilih kategori pulang cepat (LE atau PLE) — jenis dokumen otomatis menyesuaikan ke Izin Pulang Lebih Awal."
          >
            <Combobox
              id="doc-keluar-absence-code"
              name="leaveAbsenceCode"
              value={showEarlyCodeHint ? showEarlyCodeHint.code : ''}
              onValueChange={handlePickEarlyCode}
              options={earlyLeaveOptions}
              placeholder="Pilih jenis izin pulang cepat..."
              searchPlaceholder="Ketik pulang cepat, awal, LE, PLE..."
              emptyText="Jenis izin pulang cepat tidak ditemukan."
              className="min-h-[44px]"
            />
          </FormField>
          {showEarlyCodeHint ? (
            <div className="rounded-md border border-brand/25 bg-brand-soft/40 px-3 py-2 text-xs text-ink space-y-0.5">
              <p className="font-semibold">
                <span className="font-mono">{showEarlyCodeHint.code}</span> — {showEarlyCodeHint.label} · {showEarlyCodeHint.paidStatus}
              </p>
              <p className="text-ink-secondary">{showEarlyCodeHint.description}</p>
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField id="doc-date" label="Tanggal Izin" required error={errors.date}>
            <TextInput
              id="doc-date"
              type="date"
              value={values.date}
              onChange={(event) => onFieldChange('date', event.target.value)}
              hasError={Boolean(errors.date)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <FormField
            id="doc-destination"
            label="Lokasi / Tujuan Keluar"
            optionalText="opsional"
            error={errors.destination}
          >
            <TextInput
              id="doc-destination"
              value={values.destination}
              onChange={(event) => onFieldChange('destination', event.target.value)}
              hasError={Boolean(errors.destination)}
            />
          </FormField>

          {values.typeCode === 'PULANG_AWAL' ? (
            <>
              <FormField
                id="doc-scheduled-out"
                label="Jadwal Pulang"
                error={errors.scheduledEndTime}
              >
                <TextInput
                  id="doc-scheduled-out"
                  type="time"
                  value={values.scheduledEndTime}
                  onChange={(event) =>
                    onFieldChange('scheduledEndTime', event.target.value)
                  }
                  hasError={Boolean(errors.scheduledEndTime)}
                  className="min-h-[44px]"
                />
              </FormField>

              <FormField
                id="doc-start-time"
                label="Jam Pulang Tercatat"
                required
                error={errors.startTime}
              >
                <TextInput
                  id="doc-start-time"
                  type="time"
                  value={values.startTime}
                  onChange={(event) => onFieldChange('startTime', event.target.value)}
                  hasError={Boolean(errors.startTime)}
                  className="min-h-[44px]"
                  required
                />
              </FormField>
            </>
          ) : (
            <>
              <FormField
                id="doc-start-time"
                label="Jam Keluar"
                required
                error={errors.startTime}
              >
                <TextInput
                  id="doc-start-time"
                  type="time"
                  value={values.startTime}
                  onChange={(event) => onFieldChange('startTime', event.target.value)}
                  hasError={Boolean(errors.startTime)}
                  className="min-h-[44px]"
                  required
                />
              </FormField>

              <FormField
                id="doc-end-time"
                label={
                  values.typeCode === 'KELUAR_SEMENTARA'
                    ? 'Jam Perkiraan Kembali'
                    : 'Jam Selesai'
                }
                required={values.typeCode === 'KELUAR_SEMENTARA'}
                optionalText={
                  values.typeCode === 'KELUAR_SEMENTARA' ? undefined : 'opsional'
                }
                error={errors.endTime}
              >
                <TextInput
                  id="doc-end-time"
                  type="time"
                  value={values.endTime}
                  onChange={(event) => onFieldChange('endTime', event.target.value)}
                  hasError={Boolean(errors.endTime)}
                  className="min-h-[44px]"
                  required={values.typeCode === 'KELUAR_SEMENTARA'}
                />
              </FormField>
            </>
          )}
        </div>

        {values.typeCode === 'PULANG_AWAL' ? null : (
          <div className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm">
            {timeCalculation ? (
              timeCalculation.valid ? (
                <p className="font-medium text-ink tabular-nums">
                  Perkiraan durasi izin keluar:{' '}
                  {formatDurationMinutesId(timeCalculation.minutes)} ({values.startTime}–
                  {values.endTime})
                </p>
              ) : (
                <p className="text-danger text-sm">{timeCalculation.error}</p>
              )
            ) : (
              <p className="text-xs text-ink-secondary">
                {values.typeCode === 'KELUAR_SEMENTARA'
                  ? 'Isi jam perkiraan kembali untuk menghitung perkiraan durasi keluar kantor.'
                  : 'Jam selesai bersifat opsional untuk keluar dinas.'}
              </p>
            )}
          </div>
        )}

        <FormField
          id="doc-reason"
          label="Keperluan Keluar"
          required
          error={errors.reason}
        >
          <TextArea
            id="doc-reason"
            rows={3}
            value={values.reason}
            onChange={(event) => onFieldChange('reason', event.target.value)}
            hasError={Boolean(errors.reason)}
            required
          />
        </FormField>

        <FormField
          id="doc-work-plan"
          label="Rencana / Pengalihan Pekerjaan"
          optionalText="opsional"
          error={errors.workContinuationPlan}
        >
          <TextArea
            id="doc-work-plan"
            rows={2}
            value={values.workContinuationPlan}
            onChange={(event) => onFieldChange('workContinuationPlan', event.target.value)}
            hasError={Boolean(errors.workContinuationPlan)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'lupa-absen') {
    const entries = values.lupaAbsenEntries;
    const uniqueDepartments = Array.from(
      new Set(employees.map((e) => e.department.trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b, 'id'));
    const employeeByNameMap = new Map<
      string,
      { value: string; eyebrow?: string; label: string; trailingText?: string; keywords: string }
    >();
    for (const emp of employees) {
      const cleanName = formatContractPersonName(emp.fullName);
      if (!cleanName || employeeByNameMap.has(cleanName.toLowerCase())) continue;
      employeeByNameMap.set(cleanName.toLowerCase(), {
        value: cleanName,
        eyebrow: emp.position.trim() || emp.department.trim() || undefined,
        label: cleanName,
        trailingText: emp.employeeCode.trim() || undefined,
        keywords: [cleanName, emp.employeeCode, emp.position, emp.department]
          .filter(Boolean)
          .join(' '),
      });
    }
    const employeeNameOptions = Array.from(employeeByNameMap.values()).sort((a, b) =>
      a.label.localeCompare(b.label, 'id'),
    );

    const weekdayPreview = values.date ? getIndonesianWeekdayLabel(values.date) : '';
    const dateHelper = values.date
      ? `Tercetak: ${weekdayPreview}, ${formatDateOnlyId(values.date)}`
      : 'Format cetak: Hari, Tanggal Bulan Tahun';

    const updateEntry = (
      index: number,
      patch: Partial<(typeof entries)[number]>,
    ) => {
      const next = entries.map((row, idx) => (idx === index ? { ...row, ...patch } : row));
      onFieldChange('lupaAbsenEntries', next);
    };

    const addRow = () => {
      const nextIndex = entries.length + 1;
      onFieldChange('lupaAbsenEntries', [
        ...entries,
        {
          id: `row-${Date.now()}-${nextIndex}`,
          employeeName: '',
          checkInTime: '',
          checkOutTime: '',
          shift: '',
          keterangan: '',
        },
      ]);
    };

    const removeRow = (index: number) => {
      if (entries.length <= 1) {
        onFieldChange('lupaAbsenEntries', [
          {
            id: 'row-1',
            employeeName: '',
            checkInTime: '',
            checkOutTime: '',
            shift: '',
            keterangan: '',
          },
        ]);
        return;
      }
      onFieldChange(
        'lupaAbsenEntries',
        entries.filter((_, idx) => idx !== index),
      );
    };

    const clearAllRows = () => {
      onFieldChange('lupaAbsenEntries', [
        {
          id: 'row-1',
          employeeName: '',
          checkInTime: '',
          checkOutTime: '',
          shift: '',
          keterangan: '',
        },
      ]);
    };

    return (
      <div className="space-y-5">
        <div className="rounded-lg border border-border-base bg-surface-subtle/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">
              KARYAWAN LUPA/ TIDAK ABSEN
            </p>
            <p className="text-xs text-ink-secondary">
              PMPI-HRD-FRM-01-006 · Effective Date: 07 Desember 2026
            </p>
          </div>
          {onOpenPdfPreview ? (
            <Button type="button" variant="secondary" size="sm" onClick={onOpenPdfPreview}>
              Pratinjau PDF
            </Button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-date"
            label="Hari / Tanggal"
            required
            helperText={dateHelper}
            error={errors.date}
          >
            <TextInput
              id="doc-date"
              type="date"
              value={values.date}
              onChange={(event) => onFieldChange('date', event.target.value)}
              hasError={Boolean(errors.date)}
              className="min-h-[44px] tabular-nums"
              required
            />
          </FormField>

          <FormField
            id="doc-lupa-dept"
            label="Dept./ Bagian"
            optionalText="opsional"
            helperText="Kosongkan agar tercetak titik-titik (..........) untuk ditulis tangan."
            error={errors.department}
          >
            <Combobox
              id="doc-lupa-dept"
              value={values.lupaAbsenDepartmentLabel}
              options={uniqueDepartments.map((dept) => ({ value: dept, label: dept }))}
              allowCustomValue
              clearable
              placeholder="Pilih atau ketik departemen..."
              searchPlaceholder="Ketik nama departemen..."
              emptyText="Belum ada departemen."
              onValueChange={(nextValue) =>
                onFieldChange('lupaAbsenDepartmentLabel', nextValue)
              }
              className="min-h-[44px]"
            />
          </FormField>

          <FormField
            id="doc-lupa-company"
            label="Nama Perusahaan / Judul Bawah"
            optionalText="opsional"
            helperText="Bawaan: PT DEXTONE LEMINDO"
          >
            <TextInput
              id="doc-lupa-company"
              value={values.lupaAbsenCompanySubtitle}
              onChange={(event) =>
                onFieldChange('lupaAbsenCompanySubtitle', event.target.value)
              }
              placeholder="PT DEXTONE LEMINDO"
              className="min-h-[44px]"
            />
          </FormField>

          <FormField
            id="doc-lupa-supervisor-title"
            label="Mengetahui Atasan (Jabatan)"
            optionalText="opsional"
            helperText="Kosongkan agar tercetak '....... Manager' sesuai formulir resmi."
          >
            <TextInput
              id="doc-lupa-supervisor-title"
              value={values.lupaAbsenSupervisorTitle}
              onChange={(event) =>
                onFieldChange('lupaAbsenSupervisorTitle', event.target.value)
              }
              placeholder="Contoh: Operation Manager"
              className="min-h-[44px]"
            />
          </FormField>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-ink">
                Nama-nama yang tidak absen dibawah ini:
              </p>
              <p className="text-xs text-ink-secondary">
                Tambahkan 1 atau beberapa karyawan. Pada PDF, tabel otomatis dilengkapi baris kosong minimal 9 baris.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="tertiary" size="sm" onClick={clearAllRows}>
                Kosongkan
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={addRow}>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Baris</span>
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border-base bg-surface">
            <table className="w-full min-w-[760px] text-sm border-collapse">
              <thead>
                <tr className="border-b border-border-base bg-surface-subtle text-xs font-semibold text-ink-secondary">
                  <th className="w-10 px-2 py-2.5 text-center">No</th>
                  <th className="min-w-[200px] px-2 py-2.5 text-left">Nama</th>
                  <th className="w-32 px-2 py-2.5 text-center">Jam Masuk</th>
                  <th className="w-32 px-2 py-2.5 text-center">Jam Keluar</th>
                  <th className="w-36 px-2 py-2.5 text-center">Shift</th>
                  <th className="min-w-[185px] px-2 py-2.5 text-center">Keterangan</th>
                  <th className="w-12 px-2 py-2.5 text-center" aria-label="Hapus baris" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border-base">
                {entries.map((row, idx) => (
                  <tr key={row.id || idx} className="align-middle">
                    <td className="px-2 py-2 text-center text-xs font-medium text-ink-secondary tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-2 py-2">
                      <Combobox
                        value={row.employeeName}
                        options={employeeNameOptions}
                        allowCustomValue
                        clearable
                        placeholder="Pilih / ketik nama"
                        searchPlaceholder="Ketik nama karyawan..."
                        emptyText="Karyawan tidak ditemukan."
                        aria-label={`Nama karyawan baris ${idx + 1}`}
                        onValueChange={(nextName) => {
                          updateEntry(idx, { employeeName: nextName });
                          if (!values.lupaAbsenDepartmentLabel.trim()) {
                            const matched = employees.find(
                              (emp) =>
                                formatContractPersonName(emp.fullName).toLowerCase() ===
                                nextName.trim().toLowerCase(),
                            );
                            if (matched?.department.trim()) {
                              onFieldChange(
                                'lupaAbsenDepartmentLabel',
                                matched.department.trim(),
                              );
                            }
                          }
                        }}
                        className="min-h-[38px] text-sm"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <TextInput
                        type="time"
                        value={row.checkInTime ?? ''}
                        onChange={(event) =>
                          updateEntry(idx, { checkInTime: event.target.value })
                        }
                        aria-label={`Jam masuk baris ${idx + 1}`}
                        className="min-h-[38px] text-sm tabular-nums"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <TextInput
                        type="time"
                        value={row.checkOutTime ?? ''}
                        onChange={(event) =>
                          updateEntry(idx, { checkOutTime: event.target.value })
                        }
                        aria-label={`Jam keluar baris ${idx + 1}`}
                        className="min-h-[38px] text-sm tabular-nums"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <TextInput
                        value={row.shift ?? ''}
                        onChange={(event) => updateEntry(idx, { shift: event.target.value })}
                        placeholder="Mis. Shift 1"
                        aria-label={`Shift baris ${idx + 1}`}
                        className="min-h-[38px] text-sm"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <Combobox
                        value={row.keterangan ?? ''}
                        options={[
                          { value: 'Tidak Absen Masuk', label: 'Tidak Absen Masuk' },
                          { value: 'Tidak Absen Keluar', label: 'Tidak Absen Keluar' },
                          {
                            value: 'Tidak Absen Masuk & Keluar',
                            label: 'Tidak Absen Masuk & Keluar',
                          },
                          { value: 'Lupa Absen Masuk', label: 'Lupa Absen Masuk' },
                          { value: 'Lupa Absen Keluar', label: 'Lupa Absen Keluar' },
                        ]}
                        allowCustomValue
                        clearable
                        placeholder="Tidak Absen Keluar"
                        searchPlaceholder="Pilih atau ketik keterangan..."
                        aria-label={`Keterangan baris ${idx + 1}`}
                        onValueChange={(nextValue) =>
                          updateEntry(idx, { keterangan: nextValue })
                        }
                        className="min-h-[38px] text-sm"
                      />
                    </td>
                    <td className="px-1.5 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        aria-label={`Hapus baris ${idx + 1}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (category === 'dispensasi-karyawan') {
    const isTerlambat = values.typeCode === 'DISPENSASI_TERLAMBAT_DATANG';
    const isPulangCepat = values.typeCode === 'DISPENSASI_PULANG_CEPAT';
    const isLupaAbsen = values.typeCode === 'DISPENSASI_LUPA_ABSEN';
    const isTidakBisaAbsen = values.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN';
    const isManual = values.typeCode === 'DISPENSASI_MANUAL';
    const showLegacyDualTimes = isLupaAbsen || isTidakBisaAbsen || isManual;

    return (
      <>
        {isTerlambat ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 items-end">
            <FormField
              id="doc-scheduled-in"
              label="Jadwal Masuk"
              error={errors.scheduledStartTime}
            >
              <TextInput
                id="doc-scheduled-in"
                type="time"
                value={values.scheduledStartTime}
                onChange={(event) => onFieldChange('scheduledStartTime', event.target.value)}
                hasError={Boolean(errors.scheduledStartTime)}
                className="min-h-[44px]"
              />
            </FormField>

            <FormField
              id="doc-actual-in"
              label="Jam Masuk Tercatat"
              required
              error={errors.actualInTime}
            >
              <TextInput
                id="doc-actual-in"
                type="time"
                value={values.actualInTime}
                onChange={(event) => onFieldChange('actualInTime', event.target.value)}
                hasError={Boolean(errors.actualInTime)}
                className="min-h-[44px]"
                required
              />
            </FormField>
          </div>
        ) : isPulangCepat ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 items-end">
            <FormField
              id="doc-scheduled-out"
              label="Jadwal Pulang"
              error={errors.scheduledEndTime}
            >
              <TextInput
                id="doc-scheduled-out"
                type="time"
                value={values.scheduledEndTime}
                onChange={(event) => onFieldChange('scheduledEndTime', event.target.value)}
                hasError={Boolean(errors.scheduledEndTime)}
                className="min-h-[44px]"
              />
            </FormField>

            <FormField
              id="doc-actual-out"
              label="Jam Pulang Tercatat"
              required
              error={errors.actualOutTime}
            >
              <TextInput
                id="doc-actual-out"
                type="time"
                value={values.actualOutTime}
                onChange={(event) => onFieldChange('actualOutTime', event.target.value)}
                hasError={Boolean(errors.actualOutTime)}
                className="min-h-[44px]"
                required
              />
            </FormField>
          </div>
        ) : showLegacyDualTimes ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 items-end">
            <FormField
              id="doc-actual-in"
              label="Jam Masuk Tercatat"
              optionalText={
                isManual
                  ? 'opsional — kosongkan untuk ...... WIB'
                  : isLupaAbsen
                    ? 'opsional (full in/out lupa)'
                    : 'isi jika tidak bisa absen masuk'
              }
              error={errors.actualInTime}
            >
              <TextInput
                id="doc-actual-in"
                type="time"
                value={values.actualInTime}
                onChange={(event) => onFieldChange('actualInTime', event.target.value)}
                hasError={Boolean(errors.actualInTime)}
                className="min-h-[44px]"
              />
            </FormField>

            <FormField
              id="doc-actual-out"
              label="Jam Pulang Tercatat"
              optionalText={
                isManual
                  ? 'opsional — kosongkan untuk ...... WIB'
                  : isLupaAbsen
                    ? 'opsional (full in/out lupa)'
                    : 'isi jika tidak bisa absen pulang'
              }
              error={errors.actualOutTime}
            >
              <TextInput
                id="doc-actual-out"
                type="time"
                value={values.actualOutTime}
                onChange={(event) => onFieldChange('actualOutTime', event.target.value)}
                hasError={Boolean(errors.actualOutTime)}
                className="min-h-[44px]"
              />
            </FormField>
          </div>
        ) : null}

        <FormField
          id="doc-reason"
          label="Alasan Dispensasi"
          required={!isManual}
          optionalText={
            isManual ? 'opsional — kosongkan untuk diisi tulisan tangan' : undefined
          }
          error={errors.reason}
        >
          <TextArea
            id="doc-reason"
            rows={3}
            value={values.reason}
            onChange={(event) => onFieldChange('reason', event.target.value)}
            hasError={Boolean(errors.reason)}
            required={!isManual}
          />
        </FormField>
      </>
    );
  }

  return null;
}
