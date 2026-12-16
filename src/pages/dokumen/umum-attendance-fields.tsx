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
}: UmumAttendanceFieldsProps) {
  if (category === 'permohonan-cuti' || category === 'izin-sakit') {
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
          label={
            category === 'izin-sakit'
              ? 'Keluhan / Keterangan Kesehatan'
              : 'Alasan / Keterangan'
          }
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

        {category === 'permohonan-cuti' ? (
          <div className="space-y-4 pt-3 border-t border-border-base">
            <div className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-medium text-ink-secondary">
                  Rekap Hak Cuti (Jpayroll)
                </p>
                <span className="text-xs text-ink-muted">Opsional · Tercetak di kotak kanan atas</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
                    className="tabular-nums"
                  />
                </FormField>
                <FormField
                  id="doc-leave-quota"
                  label="Hak Cuti (hk)"
                  error={errors.leaveQuotaDays}
                >
                  <TextInput
                    id="doc-leave-quota"
                    value={values.leaveQuotaDays}
                    onChange={(event) => onFieldChange('leaveQuotaDays', event.target.value)}
                    placeholder="12"
                    className="tabular-nums"
                  />
                </FormField>
                <FormField
                  id="doc-leave-taken"
                  label="Sudah Diambil"
                  error={errors.leaveTakenDays}
                >
                  <TextInput
                    id="doc-leave-taken"
                    value={values.leaveTakenDays}
                    onChange={(event) => onFieldChange('leaveTakenDays', event.target.value)}
                    placeholder="2"
                    className="tabular-nums"
                  />
                </FormField>
                <FormField
                  id="doc-leave-remaining"
                  label="Sisa Cuti"
                  error={errors.leaveRemainingDays}
                >
                  <TextInput
                    id="doc-leave-remaining"
                    value={values.leaveRemainingDays}
                    onChange={(event) => onFieldChange('leaveRemainingDays', event.target.value)}
                    placeholder="10"
                    className="tabular-nums"
                  />
                </FormField>
              </div>
            </div>
          </div>
        ) : null}

        {category === 'izin-sakit' ? (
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
        ) : null}

        {category === 'izin-sakit' ? (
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
        ) : null}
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
    const isTidakBisaAbsen = values.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN';

    return (
      <>
        <div className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm space-y-1">
          <p className="font-medium text-ink">
            Dispensasi Karyawan berlaku khusus kurang dari 1 hari
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Untuk pengajuan Terlambat Datang, Pulang Lebih Cepat, Lupa Absensi, atau Tidak Bisa
            Absensi (misalnya kendala sistem presensi) pada tanggal kejadian yang sama.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField id="doc-date" label="Tanggal Kejadian" required error={errors.date}>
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
            required={isTerlambat}
            optionalText={
              isTerlambat
                ? undefined
                : isLupaAbsen
                  ? 'isi jika lupa absen masuk'
                  : isTidakBisaAbsen
                    ? 'isi jika terkendala absen masuk'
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
            label={isPulangCepat ? 'Jam Pulang Lebih Cepat' : 'Jam Pulang Aktual'}
            required={isPulangCepat}
            optionalText={
              isPulangCepat
                ? undefined
                : isLupaAbsen
                  ? 'isi jika lupa absen pulang'
                  : isTidakBisaAbsen
                    ? 'isi jika terkendala absen pulang'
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

  return null;
}
