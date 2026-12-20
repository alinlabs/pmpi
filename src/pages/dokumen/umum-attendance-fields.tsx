import { Button } from '../../components/button';
import { FormField, TextArea, TextInput } from '../../components/form-field';
import type { SubmissionCategory, SubmissionSubtype } from '../../data/schemas/submission-type-schema';
import { getIndonesianWeekdayLabel } from '../../features/documents/umum-form-helpers';
import type { WorkingDayCalculationResult } from '../../features/leave-requests/leave-day-calculator';
import { formatDateOnlyId } from '../../lib/date-only';
import { formatWorkingDaysLabel } from '../../lib/formatters';
import { formatDurationMinutesId, type TimeDurationResult } from '../../lib/time-range';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';

export interface UmumAttendanceFieldsProps {
  category: SubmissionCategory;
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  selectedSubtype: SubmissionSubtype | null;
  dayCalculation: WorkingDayCalculationResult;
  timeCalculation: TimeDurationResult | null;
  workWeekSummary: string;
  holidaysCount: number;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
  onStartDateChange: (nextStart: string) => void;
  onOpenPdfPreview?: () => void;
  onResetDispensasiManual?: () => void;
}

export function UmumAttendanceFields({
  category,
  values,
  errors,
  selectedSubtype,
  dayCalculation,
  timeCalculation,
  workWeekSummary,
  holidaysCount,
  onFieldChange,
  onStartDateChange,
  onOpenPdfPreview,
  onResetDispensasiManual,
}: UmumAttendanceFieldsProps) {
  if (category === 'permohonan-cuti') {
    const typeCode = (values.typeCode || 'CUTI_TAHUNAN').toUpperCase();
    const isTahunan = typeCode === 'CUTI_TAHUNAN';
    const isPenting = typeCode === 'CUTI_PENTING';
    const isKhusus = typeCode === 'CUTI_KHUSUS';
    const effectiveUnit = isTahunan ? 'hk' : values.leaveDayUnit === 'k' ? 'k' : 'hk';

    const activeDayCount = dayCalculation.valid
      ? effectiveUnit === 'k'
        ? dayCalculation.totalCalendarDays
        : dayCalculation.workingDays
      : 0;
    const paddedCount =
      activeDayCount > 0 ? String(activeDayCount).padStart(2, '0') : '..';
    const formattedDateRange =
      values.startDate && values.endDate
        ? `dari tgl ${formatDateOnlyId(values.startDate)} s/d tgl. ${formatDateOnlyId(values.endDate)}`
        : 'dari tgl. ............... s/d tgl. ...............';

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

    const leaveCategoryChoices: Array<{
      code: 'CUTI_TAHUNAN' | 'CUTI_PENTING' | 'CUTI_KHUSUS';
      title: string;
      formLine: string;
    }> = [
      {
        code: 'CUTI_TAHUNAN',
        title: 'Cuti Tahunan',
        formLine: 'Jumlah cuti yang diminta (hk.)',
      },
      {
        code: 'CUTI_PENTING',
        title: 'Izin Dibayar Perusahaan',
        formLine: 'Izin dibayar perusahaan (hk./ k.)',
      },
      {
        code: 'CUTI_KHUSUS',
        title: 'Izin Tidak Dibayar Perusahaan',
        formLine: 'Izin tidak dibayar perusahaan (hk./ k.)',
      },
    ];

    return (
      <div className="space-y-4">
        {/* Header Bar matching PMPI-HRD-FRM-01-001 */}
        <div className="rounded-lg border border-border-base bg-surface overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] divide-y md:divide-y-0 md:divide-x divide-border-base bg-surface-subtle">
            <div className="px-4 py-3 space-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink">
                FORM PERMOHONAN CUTI TAHUNAN DAN IZIN TIDAK MASUK KERJA
              </p>
              <p className="text-xs text-ink-muted tabular-nums">
                PMPI-HRD-FRM-01-001 · Effective Date: 07 Desember 2025
              </p>
            </div>
            <div className="px-4 py-3 flex items-center text-xs sm:text-sm text-ink">
              <span className="text-ink-secondary mr-1.5">Dept./ Bagian :</span>
              <span className="font-medium">
                {values.department.trim() || '.......'}
              </span>
            </div>
          </div>

          <div className="p-4 space-y-4 border-t border-border-base">
            {/* 3 Jenis Permohonan Cuti / Izin matching PDF rows */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink-secondary">
                Kategori Permohonan
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {leaveCategoryChoices.map((choice) => {
                  const active = typeCode === choice.code;
                  return (
                    <label
                      key={choice.code}
                      className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors duration-150 ${
                        active
                          ? 'border-brand bg-brand-soft/40'
                          : 'border-border-base bg-surface hover:bg-surface-subtle'
                      }`}
                    >
                      <input
                        type="radio"
                        name="permohonanCutiType"
                        value={choice.code}
                        checked={active}
                        onChange={() => {
                          onFieldChange('typeCode', choice.code);
                          if (choice.code === 'CUTI_TAHUNAN') {
                            onFieldChange('leaveDayUnit', 'hk');
                          }
                        }}
                        className="mt-0.5 w-4 h-4 accent-brand cursor-pointer shrink-0"
                      />
                      <span className="space-y-0.5 min-w-0">
                        <span className="block text-sm font-medium text-ink">
                          {choice.title}
                        </span>
                        <span className="block text-xs text-ink-secondary">
                          {choice.formLine}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Tanggal Pelaksanaan & Satuan hk./ k. */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <FormField
                id="doc-start-date"
                label="Pelaksanaan — Dari Tanggal"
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
                  className="min-h-[44px] tabular-nums"
                  required
                />
              </FormField>

              <FormField
                id="doc-end-date"
                label="Pelaksanaan — s/d Tanggal"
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
                  className="min-h-[44px] tabular-nums"
                  required
                />
              </FormField>
            </div>

            {!isTahunan ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5">
                <div className="text-xs text-ink-secondary">
                  Satuan hari pada formulir cetak ({isPenting ? 'Izin dibayar' : 'Izin tidak dibayar'}):
                </div>
                <div className="inline-flex rounded-md border border-border-base bg-surface p-0.5">
                  <button
                    type="button"
                    data-testid="doc-leave-unit-hk"
                    onClick={() => onFieldChange('leaveDayUnit', 'hk')}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                      effectiveUnit === 'hk'
                        ? 'bg-brand text-white'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    hk. (Hari Kerja)
                  </button>
                  <button
                    type="button"
                    data-testid="doc-leave-unit-k"
                    onClick={() => onFieldChange('leaveDayUnit', 'k')}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                      effectiveUnit === 'k'
                        ? 'bg-brand text-white'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    k. (Kalender)
                  </button>
                </div>
              </div>
            ) : null}

            {/* Live Form Mirror Strip matching Left Side of PDF */}
            <div className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-xs space-y-1.5">
              {!values.startDate || !values.endDate ? (
                <p className="text-ink-secondary">
                  Pilih tanggal mulai dan tanggal selesai untuk menghitung otomatis jumlah{' '}
                  {effectiveUnit === 'k' ? 'hari kalender (k.)' : 'hari kerja (hk.)'}.
                </p>
              ) : dayCalculation.valid ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 tabular-nums text-ink">
                    <p className={isTahunan ? 'font-semibold text-ink' : 'text-ink-muted'}>
                      Jumlah cuti yang diminta :{' '}
                      {isTahunan ? `${paddedCount} hk.` : '.. ( ... ) hk.'}
                    </p>
                    <p className={isTahunan ? 'font-semibold text-ink' : 'text-ink-muted'}>
                      Pelaksanaan cuti tahunan :{' '}
                      {isTahunan
                        ? formattedDateRange
                        : 'dari tgl. ......... s/d tgl. .........'}
                    </p>
                    <p className={isPenting ? 'font-semibold text-ink' : 'text-ink-muted'}>
                      Izin dibayar perusahaan :{' '}
                      {isPenting ? `${paddedCount} ${effectiveUnit}.` : '.. ( ... ) hk./ k.'}
                    </p>
                    <p className={isPenting ? 'font-semibold text-ink' : 'text-ink-muted'}>
                      Pelaksanaan izin dibayar :{' '}
                      {isPenting
                        ? formattedDateRange
                        : 'dari tgl. ......... s/d tgl. .........'}
                    </p>
                    <p className={isKhusus ? 'font-semibold text-ink' : 'text-ink-muted'}>
                      Izin tidak dibayar perusahaan :{' '}
                      {isKhusus
                        ? `${paddedCount} ${effectiveUnit}.`
                        : '.... ( .... ) hk.'}
                    </p>
                    <p className={isKhusus ? 'font-semibold text-ink' : 'text-ink-muted'}>
                      Pelaksanaan izin tidak dibayar :{' '}
                      {isKhusus
                        ? formattedDateRange
                        : 'dari tgl. ......... s/d tgl. .........'}
                    </p>
                  </div>
                  <p className="text-[11px] text-ink-secondary pt-1 border-t border-border-base/60 leading-relaxed">
                    *hk : hari kerja · *k. : kalender · Acuan {workWeekSummary} (
                    {dayCalculation.workingDays} hk / {dayCalculation.totalCalendarDays} k ·{' '}
                    {holidaysCount} hari libur terdaftar).
                  </p>
                </>
              ) : (
                <p className="text-danger text-sm">{dayCalculation.error}</p>
              )}
            </div>
          </div>
        </div>

        {/* 2-Column Right-Panel Mirror: Generate by sistem Jpayroll & KETERANGAN */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="rounded-lg border border-border-base bg-surface p-4 space-y-3">
            <div className="space-y-0.5 pb-2 border-b border-border-base">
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

          <div className="rounded-lg border border-border-base bg-surface overflow-hidden flex flex-col">
            <div className="bg-surface-subtle border-b border-border-base px-4 py-2 text-center">
              <p className="text-xs font-semibold tracking-wide text-ink">KETERANGAN</p>
            </div>
            <div className="p-4 flex-1 flex flex-col">
              <FormField
                id="doc-reason"
                label="* Alasan izin/ cuti :"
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
        </div>
      </div>
    );
  }

  if (category === 'izin-sakit') {
    return (
      <>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border-base">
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

        <FormField
          id="doc-attachment-note"
          label="Catatan Lampiran / Dokumen Pendukung"
          optionalText={
            selectedSubtype?.requiresAttachment ? 'disarankan' : 'opsional'
          }
          error={errors.attachmentNote}
        >
          <TextInput
            id="doc-attachment-note"
            value={values.attachmentNote}
            onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
            hasError={Boolean(errors.attachmentNote)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'izin-tidak-masuk-kerja') {
    const activeDate = values.requestDate || values.date;
    const weekday = getIndonesianWeekdayLabel(activeDate);

    return (
      <>
        <div className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm space-y-1">
          {activeDate ? (
            <>
              <p className="font-medium text-ink tabular-nums">
                Durasi izin: 1 hari ({weekday ? `${weekday}, ` : ''}
                {formatDateOnlyId(activeDate)})
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Izin tidak masuk kerja dibatasi 1 hari saja dan tanggal izin mengikuti
                Tanggal Dokumen di atas.
              </p>
            </>
          ) : (
            <p className="text-ink-secondary text-sm">
              Pilih tanggal izin & dokumen di atas (berlaku untuk 1 hari).
            </p>
          )}
        </div>

        <FormField
          id="doc-custom-reason-label"
          label="Kategori / Keperluan Singkat"
          optionalText="opsional"
          helperText="Boleh dikosongkan, atau isi label singkat (mis. Urusan Keluarga, Pengurusan Dokumen, Kendala Pribadi)."
          error={errors.customReasonLabel}
        >
          <TextInput
            id="doc-custom-reason-label"
            name="customReasonLabel"
            value={values.customReasonLabel}
            placeholder="Mis. Keperluan Keluarga / Urusan Pribadi"
            onChange={(event) => onFieldChange('customReasonLabel', event.target.value)}
            hasError={Boolean(errors.customReasonLabel)}
          />
        </FormField>

        <FormField
          id="doc-reason"
          label="Alasan Tidak Masuk Kerja (Manual)"
          required
          helperText="Tuliskan alasan tidak masuk kerja secara bebas dan jelas sesuai kebutuhan."
          error={errors.reason}
        >
          <TextArea
            id="doc-reason"
            rows={3}
            value={values.reason}
            placeholder="Tuliskan alasan tidak masuk kerja apa pun secara manual..."
            onChange={(event) => onFieldChange('reason', event.target.value)}
            hasError={Boolean(errors.reason)}
            required
          />
        </FormField>

        <FormField
          id="doc-attachment-note"
          label="Catatan Lampiran / Dokumen Pendukung"
          optionalText={
            selectedSubtype?.requiresAttachment ? 'disarankan' : 'opsional'
          }
          error={errors.attachmentNote}
        >
          <TextInput
            id="doc-attachment-note"
            value={values.attachmentNote}
            onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
            hasError={Boolean(errors.attachmentNote)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'izin-masuk-terlambat') {
    return (
      <>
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
            id="doc-arrival-time"
            label="Jam Perkiraan Tiba"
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
    return (
      <>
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

          <FormField
            id="doc-start-time"
            label={values.typeCode === 'PULANG_AWAL' ? 'Jam Rencana Pulang' : 'Jam Keluar'}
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
            optionalText={values.typeCode === 'KELUAR_SEMENTARA' ? undefined : 'opsional'}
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
        </div>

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
                : 'Jam selesai bersifat opsional untuk pulang lebih awal atau keluar dinas.'}
            </p>
          )}
        </div>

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
    return (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField id="doc-date" label="Tanggal Kehadiran" required error={errors.date}>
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
            id="doc-witness-name"
            label="Saksi yang Mengetahui"
            optionalText="opsional"
            error={errors.witnessName}
          >
            <TextInput
              id="doc-witness-name"
              value={values.witnessName}
              onChange={(event) => onFieldChange('witnessName', event.target.value)}
              hasError={Boolean(errors.witnessName)}
            />
          </FormField>

          <FormField
            id="doc-actual-in"
            label="Jam Masuk Aktual"
            required={
              values.typeCode === 'LUPA_ABSEN_MASUK' ||
              values.typeCode === 'LUPA_ABSEN_MASUK_PULANG'
            }
            optionalText={values.typeCode === 'LUPA_ABSEN_PULANG' ? 'opsional' : undefined}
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
            label="Jam Pulang Aktual"
            required={
              values.typeCode === 'LUPA_ABSEN_PULANG' ||
              values.typeCode === 'LUPA_ABSEN_MASUK_PULANG'
            }
            optionalText={values.typeCode === 'LUPA_ABSEN_MASUK' ? 'opsional' : undefined}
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

        <FormField
          id="doc-reason"
          label="Alasan / Kendala Absensi"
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
      </>
    );
  }

  if (category === 'dispensasi-karyawan') {
    const isTerlambat = values.typeCode === 'DISPENSASI_TERLAMBAT_DATANG';
    const isPulangCepat = values.typeCode === 'DISPENSASI_PULANG_CEPAT';
    const isLupaAbsen = values.typeCode === 'DISPENSASI_LUPA_ABSEN';
    const isLupaMasuk = values.typeCode === 'DISPENSASI_LUPA_ABSEN_MASUK';
    const isLupaPulang = values.typeCode === 'DISPENSASI_LUPA_ABSEN_PULANG';
    const isTidakBisaAbsen = values.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN';
    const isManual = values.typeCode === 'DISPENSASI_MANUAL';

    return (
      <>
        {isManual ? (
          <div className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3.5 text-sm space-y-2.5">
            <div className="space-y-1">
              <p className="font-semibold text-ink">
                Mode Manual — Formulir Siap Cetak Kosong (Masuk &amp; Pulang)
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Seluruh kolom bersifat opsional agar dapat langsung dicetak kosong untuk diisi
                tulisan tangan, atau diisi sebagian untuk sinkronisasi: &ldquo;Tidak Melakukan
                Presensi ............................, Pada Hari ................ Tanggal
                ........................ dengan jam aktual tercatat Masuk Pukul ..........................
                WIB &amp; Pulang Pukul .......................... WIB&rdquo;.
              </p>
            </div>
            {onOpenPdfPreview || onResetDispensasiManual ? (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {onOpenPdfPreview ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-testid="doc-dispensasi-manual-preview"
                    onClick={onOpenPdfPreview}
                  >
                    Lihat Pratinjau Cetak (Manual)
                  </Button>
                ) : null}
                {onResetDispensasiManual ? (
                  <Button
                    type="button"
                    variant="tertiary"
                    size="sm"
                    data-testid="doc-dispensasi-manual-reset"
                    onClick={onResetDispensasiManual}
                  >
                    Kosongkan Semua Isian
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm space-y-1">
            <p className="font-medium text-ink">
              Dispensasi Karyawan berlaku khusus kurang dari 1 hari
            </p>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Untuk pengajuan Terlambat Datang, Pulang Lebih Cepat, Lupa Absensi (Full / Masuk /
              Pulang), atau Tidak Bisa Absensi pada tanggal kejadian yang sama.
            </p>
          </div>
        )}

        {isManual ? (
          <FormField
            id="doc-manual-presensi-type"
            label="Jenis Tidak Melakukan Presensi"
            optionalText="opsional — kosongkan untuk titik-titik"
            helperText="Contoh: Masuk / Pulang / Masuk dan Pulang. Kosongkan agar tercetak 'Tidak Melakukan Presensi ............................' untuk diisi manual."
            error={errors.manualPresensiType}
          >
            <TextInput
              id="doc-manual-presensi-type"
              name="manualPresensiType"
              value={values.manualPresensiType}
              placeholder="Kosongkan untuk cetak manual, atau ketik Masuk / Pulang / Masuk & Pulang"
              onChange={(event) => onFieldChange('manualPresensiType', event.target.value)}
              hasError={Boolean(errors.manualPresensiType)}
            />
          </FormField>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-date"
            label="Tanggal Kejadian"
            required={!isManual}
            optionalText={isManual ? 'opsional — kosongkan untuk titik-titik' : undefined}
            error={errors.date}
          >
            <TextInput
              id="doc-date"
              type="date"
              value={values.date}
              onChange={(event) => onFieldChange('date', event.target.value)}
              hasError={Boolean(errors.date)}
              className="min-h-[44px]"
              required={!isManual}
            />
          </FormField>

          <FormField
            id="doc-witness-name"
            label="Saksi yang Mengetahui"
            optionalText="opsional"
            error={errors.witnessName}
          >
            <TextInput
              id="doc-witness-name"
              value={values.witnessName}
              onChange={(event) => onFieldChange('witnessName', event.target.value)}
              hasError={Boolean(errors.witnessName)}
            />
          </FormField>

          <FormField
            id="doc-actual-in"
            label={isLupaPulang ? 'Jam Masuk Tercatat' : 'Jam Masuk Aktual'}
            required={isTerlambat}
            optionalText={
              isTerlambat
                ? undefined
                : isManual
                  ? 'opsional — kosongkan untuk ...... WIB'
                  : isLupaAbsen
                    ? 'opsional (full in/out lupa)'
                    : isLupaMasuk
                      ? 'opsional (lupa absen masuk)'
                      : isLupaPulang
                        ? 'opsional (kosongkan / ketik manual)'
                        : isTidakBisaAbsen
                          ? 'isi jika tidak bisa absen masuk'
                          : 'opsional'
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
              required={isTerlambat}
            />
          </FormField>

          <FormField
            id="doc-actual-out"
            label={
              isPulangCepat
                ? 'Jam Pulang Lebih Cepat'
                : isLupaMasuk
                  ? 'Jam Pulang Tercatat'
                  : 'Jam Pulang Aktual'
            }
            required={isPulangCepat}
            optionalText={
              isPulangCepat
                ? undefined
                : isManual
                  ? 'opsional — kosongkan untuk ...... WIB'
                  : isLupaAbsen
                    ? 'opsional (full in/out lupa)'
                    : isLupaMasuk
                      ? 'opsional (kosongkan / ketik manual)'
                      : isLupaPulang
                        ? 'opsional (lupa absen pulang)'
                        : isTidakBisaAbsen
                          ? 'isi jika tidak bisa absen pulang'
                          : 'opsional'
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
              required={isPulangCepat}
            />
          </FormField>
        </div>

        <FormField
          id="doc-attachment-note"
          label="Catatan Lampiran / Dokumen Pendukung"
          optionalText="opsional"
          error={errors.attachmentNote}
        >
          <TextInput
            id="doc-attachment-note"
            value={values.attachmentNote}
            onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
            hasError={Boolean(errors.attachmentNote)}
          />
        </FormField>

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
