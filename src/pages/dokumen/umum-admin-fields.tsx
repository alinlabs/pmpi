import { FormField, SelectInput, TextArea, TextInput } from '../../components/form-field';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import { PTK_EMPLOYMENT_TYPE_OPTIONS } from '../../features/documents/umum-form-helpers';
import type { WorkingDayCalculationResult } from '../../features/leave-requests/leave-day-calculator';
import { formatWorkingDaysLabel } from '../../lib/formatters';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';
import { HrgaSummonSeekbar } from './hrga-summon-seekbar';

export interface UmumAdminFieldsProps {
  category: SubmissionCategory;
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  dayCalculation: WorkingDayCalculationResult;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
  onStartDateChange: (nextStart: string) => void;
}

export function UmumAdminFields({
  category,
  values,
  errors,
  dayCalculation,
  onFieldChange,
  onStartDateChange,
}: UmumAdminFieldsProps) {
  if (category === 'pengajuan-tali-asih') {
    return (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-event-date"
            label="Tanggal Kejadian / Peristiwa"
            required
            error={errors.eventDate}
          >
            <TextInput
              id="doc-event-date"
              type="date"
              value={values.eventDate}
              onChange={(event) => onFieldChange('eventDate', event.target.value)}
              hasError={Boolean(errors.eventDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <FormField
            id="doc-recipient-relation"
            label="Hubungan / Penerima Manfaat"
            required
            error={errors.recipientRelation}
          >
            <TextInput
              id="doc-recipient-relation"
              value={values.recipientRelation}
              onChange={(event) => onFieldChange('recipientRelation', event.target.value)}
              hasError={Boolean(errors.recipientRelation)}
              required
            />
          </FormField>

          <FormField
            id="doc-requested-amount"
            label="Nominal Pengajuan / Estimasi"
            optionalText="opsional"
            helperText="Masukkan angka saja (misal: 500000) atau keterangan teks lengkap."
            error={errors.requestedAmount}
          >
            <TextInput
              id="doc-requested-amount"
              value={values.requestedAmount}
              onChange={(event) => onFieldChange('requestedAmount', event.target.value)}
              hasError={Boolean(errors.requestedAmount)}
              placeholder="Contoh: 500000"
            />
          </FormField>
        </div>

        <FormField
          id="doc-reason"
          label="Keterangan Pengajuan Tali Asih"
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

        <div className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-xs text-ink-secondary leading-relaxed">
          Ketentuan pencairan Tali Asih: pengajuan sebelum/sampai tanggal 15 ditransfer bersamaan
          dengan gaji bulan berjalan, sedangkan setelah tanggal 15 ditransfer pada gaji bulan
          berikutnya.
        </div>
      </>
    );
  }

  if (category === 'surat-perintah') {
    return (
      <>
        <FormField
          id="doc-location"
          label="Lokasi Penugasan"
          required
          error={errors.location}
        >
          <TextInput
            id="doc-location"
            value={values.location}
            onChange={(event) => onFieldChange('location', event.target.value)}
            hasError={Boolean(errors.location)}
            required
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

          <FormField
            id="doc-start-date"
            label="Tanggal Mulai Penugasan"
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
            label="Tanggal Selesai Penugasan"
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

          <FormField
            id="doc-cmd-start-time"
            label="Jam Mulai Penugasan / Lembur"
            optionalText="opsional"
            error={errors.startTime}
          >
            <TextInput
              id="doc-cmd-start-time"
              type="time"
              value={values.startTime}
              onChange={(event) => onFieldChange('startTime', event.target.value)}
              hasError={Boolean(errors.startTime)}
              className="min-h-[44px]"
            />
          </FormField>

          <FormField
            id="doc-cmd-end-time"
            label="Jam Selesai Penugasan / Lembur"
            optionalText="opsional"
            error={errors.endTime}
          >
            <TextInput
              id="doc-cmd-end-time"
              type="time"
              value={values.endTime}
              onChange={(event) => onFieldChange('endTime', event.target.value)}
              hasError={Boolean(errors.endTime)}
              className="min-h-[44px]"
            />
          </FormField>
        </div>

        <div className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm">
          {!values.startDate || !values.endDate ? (
            <p className="text-ink-secondary text-sm">
              Pilih tanggal mulai dan tanggal selesai untuk menghitung durasi penugasan.
            </p>
          ) : dayCalculation.valid ? (
            <p className="font-medium text-ink tabular-nums">
              Durasi penugasan: {formatWorkingDaysLabel(dayCalculation.workingDays)} (
              {dayCalculation.totalCalendarDays} hari kalender)
            </p>
          ) : (
            <p className="text-danger text-sm">{dayCalculation.error}</p>
          )}
        </div>

        <FormField
          id="doc-reason"
          label="Instruksi / Uraian Tugas yang Diperintahkan"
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
          id="doc-transport-note"
          label="Fasilitas / Catatan Akomodasi"
          optionalText="opsional"
          error={errors.transportNote}
        >
          <TextInput
            id="doc-transport-note"
            value={values.transportNote}
            onChange={(event) => onFieldChange('transportNote', event.target.value)}
            hasError={Boolean(errors.transportNote)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'permohonan-tenaga-kerja') {
    const isReplacement = values.typeCode === 'PTK_PENGGANTIAN';

    return (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-requested-position"
            label="Jabatan yang Dibutuhkan"
            required
            error={errors.requestedPosition}
          >
            <TextInput
              id="doc-requested-position"
              value={values.requestedPosition}
              onChange={(event) => onFieldChange('requestedPosition', event.target.value)}
              hasError={Boolean(errors.requestedPosition)}
              required
            />
          </FormField>

          <FormField
            id="doc-target-department"
            label="Departemen Penempatan"
            required
            error={errors.targetDepartment}
          >
            <TextInput
              id="doc-target-department"
              value={values.targetDepartment}
              onChange={(event) => onFieldChange('targetDepartment', event.target.value)}
              hasError={Boolean(errors.targetDepartment)}
              required
            />
          </FormField>

          <FormField
            id="doc-division"
            label="Bagian / Sub Unit"
            optionalText="opsional"
            error={errors.division}
          >
            <TextInput
              id="doc-division"
              value={values.division}
              onChange={(event) => onFieldChange('division', event.target.value)}
              placeholder="Contoh: Gudang / Produksi"
            />
          </FormField>

          <FormField
            id="doc-ptk-grade"
            label="Grade / Golongan"
            optionalText="opsional"
            error={errors.grade}
          >
            <TextInput
              id="doc-ptk-grade"
              value={values.grade}
              onChange={(event) => onFieldChange('grade', event.target.value)}
              placeholder="Contoh: G03"
            />
          </FormField>

          <FormField
            id="doc-headcount"
            label="Jumlah Kebutuhan (Orang)"
            required
            error={errors.headcount}
          >
            <TextInput
              id="doc-headcount"
              type="number"
              min={1}
              max={500}
              value={values.headcount}
              onChange={(event) => onFieldChange('headcount', event.target.value)}
              hasError={Boolean(errors.headcount)}
              required
            />
          </FormField>

          <FormField
            id="doc-target-join-date"
            label="Target Tanggal Bergabung"
            required
            error={errors.targetJoinDate}
          >
            <TextInput
              id="doc-target-join-date"
              type="date"
              value={values.targetJoinDate}
              onChange={(event) => onFieldChange('targetJoinDate', event.target.value)}
              hasError={Boolean(errors.targetJoinDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <FormField
            id="doc-ptk-location"
            label="Lokasi Dibutuhkan"
            optionalText="opsional"
            error={errors.workLocation}
          >
            <TextInput
              id="doc-ptk-location"
              value={values.workLocation}
              onChange={(event) => onFieldChange('workLocation', event.target.value)}
              placeholder="Contoh: Kantor Pusat Jakarta"
            />
          </FormField>

          <FormField
            id="doc-ptk-employment-type"
            label="Hubungan Kerja"
            optionalText="opsional"
            error={errors.employmentType}
          >
            <SelectInput
              id="doc-ptk-employment-type"
              value={values.employmentType}
              onValueChange={(nextValue) =>
                onFieldChange(
                  'employmentType',
                  nextValue as DocumentFormValues['employmentType'],
                )
              }
              options={[
                { value: '', label: 'Sesuai kebutuhan HRGA' },
                ...PTK_EMPLOYMENT_TYPE_OPTIONS.map((item) => ({
                  value: item.code,
                  label: item.label,
                })),
              ]}
            />
          </FormField>
        </div>

        <div className="space-y-3 pt-2">
          {isReplacement ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                id="doc-replaced-employee"
                label="Nama Karyawan yang Digantikan"
                optionalText="opsional"
                error={errors.replacedEmployeeName}
              >
                <TextInput
                  id="doc-replaced-employee"
                  value={values.replacedEmployeeName}
                  onChange={(event) =>
                    onFieldChange('replacedEmployeeName', event.target.value)
                  }
                  placeholder="Nama karyawan sebelumnya"
                />
              </FormField>

              <FormField
                id="doc-replaced-resign-date"
                label="Tanggal Berhenti Karyawan Sebelumnya"
                optionalText="opsional"
                error={errors.replacedEmployeeResignDate}
              >
                <TextInput
                  id="doc-replaced-resign-date"
                  type="date"
                  value={values.replacedEmployeeResignDate}
                  onChange={(event) =>
                    onFieldChange('replacedEmployeeResignDate', event.target.value)
                  }
                  className="min-h-[44px]"
                />
              </FormField>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                id="doc-current-headcount"
                label="Jumlah Tenaga Kerja Saat Ini"
                optionalText="opsional"
                error={errors.currentHeadcount}
              >
                <TextInput
                  id="doc-current-headcount"
                  value={values.currentHeadcount}
                  onChange={(event) => onFieldChange('currentHeadcount', event.target.value)}
                  placeholder="Contoh: 4 orang"
                />
              </FormField>

              <FormField
                id="doc-shift-count"
                label="Jumlah Shift Kerja"
                optionalText="opsional"
                error={errors.shiftCount}
              >
                <TextInput
                  id="doc-shift-count"
                  value={values.shiftCount}
                  onChange={(event) => onFieldChange('shiftCount', event.target.value)}
                  placeholder="Contoh: 1 shift / 2 shift"
                />
              </FormField>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <label
              htmlFor="doc-is-mpp"
              className="inline-flex items-center gap-2.5 min-h-[44px] px-3 rounded-lg border border-border-base bg-surface text-sm text-ink cursor-pointer hover:bg-surface-subtle transition-colors duration-150"
            >
              <input
                id="doc-is-mpp"
                type="checkbox"
                checked={values.isMpp}
                onChange={(event) => onFieldChange('isMpp', event.target.checked)}
                className="w-4 h-4 rounded border-border-strong accent-brand cursor-pointer"
              />
              <span className="font-medium">Sesuai Man Power Planning (MPP)</span>
            </label>

            {!values.isMpp ? (
              <FormField
                id="doc-mpp-note"
                label="Penjelasan Kebutuhan Di Luar MPP"
                optionalText="disarankan"
                error={errors.mppNote}
              >
                <TextInput
                  id="doc-mpp-note"
                  value={values.mppNote}
                  onChange={(event) => onFieldChange('mppNote', event.target.value)}
                  placeholder="Jelaskan urgensi di luar MPP"
                />
              </FormField>
            ) : null}
          </div>
        </div>

        <FormField
          id="doc-reason"
          label="Latar Belakang / Alasan Permintaan"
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

        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField
              id="doc-education"
              label="Pendidikan Minimal"
              optionalText="opsional"
              error={errors.education}
            >
              <TextInput
                id="doc-education"
                value={values.education}
                onChange={(event) => onFieldChange('education', event.target.value)}
                placeholder="Min. S1 / D3 / SMA"
              />
            </FormField>

            <FormField
              id="doc-experience"
              label="Pengalaman Kerja"
              optionalText="opsional"
              error={errors.experience}
            >
              <TextInput
                id="doc-experience"
                value={values.experience}
                onChange={(event) => onFieldChange('experience', event.target.value)}
                placeholder="Min. 1-2 tahun"
              />
            </FormField>

            <FormField
              id="doc-skills"
              label="Skill / Keahlian"
              optionalText="opsional"
              error={errors.skills}
            >
              <TextInput
                id="doc-skills"
                value={values.skills}
                onChange={(event) => onFieldChange('skills', event.target.value)}
                placeholder="Excel, komunikasi, dll."
              />
            </FormField>
          </div>

          <FormField
            id="doc-qualifications"
            label="Spesifikasi Jabatan & Kualifikasi Tambahan"
            optionalText="opsional"
            error={errors.qualifications}
          >
            <TextArea
              id="doc-qualifications"
              rows={2}
              value={values.qualifications}
              onChange={(event) => onFieldChange('qualifications', event.target.value)}
              hasError={Boolean(errors.qualifications)}
            />
          </FormField>
        </div>
      </>
    );
  }

  if (category === 'mutasi-demosi') {
    return (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-employee-category"
            label="Kategori Karyawan"
            optionalText="opsional"
            error={errors.employeeCategory}
          >
            <SelectInput
              id="doc-employee-category"
              value={values.employeeCategory || 'INTERNAL'}
              onValueChange={(nextValue) =>
                onFieldChange(
                  'employeeCategory',
                  nextValue as DocumentFormValues['employeeCategory'],
                )
              }
              options={[
                { value: 'INTERNAL', label: 'Karyawan PMPI' },
                { value: 'ALIH_DAYA', label: 'Karyawan Alih Daya' },
              ]}
            />
          </FormField>

          <FormField
            id="doc-effective-date"
            label="Tanggal Efektif Perubahan"
            required
            error={errors.effectiveDate}
          >
            <TextInput
              id="doc-effective-date"
              type="date"
              value={values.effectiveDate}
              onChange={(event) => onFieldChange('effectiveDate', event.target.value)}
              hasError={Boolean(errors.effectiveDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <FormField
            id="doc-new-position"
            label="Jabatan Baru yang Diusulkan"
            required
            error={errors.newPosition}
          >
            <TextInput
              id="doc-new-position"
              value={values.newPosition}
              onChange={(event) => onFieldChange('newPosition', event.target.value)}
              hasError={Boolean(errors.newPosition)}
              required
            />
          </FormField>

          <FormField
            id="doc-new-department"
            label="Departemen / Unit Baru"
            required
            error={errors.newDepartment}
          >
            <TextInput
              id="doc-new-department"
              value={values.newDepartment}
              onChange={(event) => onFieldChange('newDepartment', event.target.value)}
              hasError={Boolean(errors.newDepartment)}
              required
            />
          </FormField>
        </div>

        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-ink-secondary">
              Perbandingan Kondisi Saat Ini vs Usulan
            </p>
            <span className="text-xs text-ink-muted">
              Opsional · Mengisi tabel perbandingan pada formulir resmi
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="doc-current-site"
              label="Site / Lokasi Saat Ini"
              error={errors.currentSite}
            >
              <TextInput
                id="doc-current-site"
                value={values.currentSite}
                onChange={(event) => onFieldChange('currentSite', event.target.value)}
                placeholder="Contoh: Kantor Pusat Jakarta"
              />
            </FormField>

            <FormField
              id="doc-new-site"
              label="Site / Lokasi Usulan"
              error={errors.newSite}
            >
              <TextInput
                id="doc-new-site"
                value={values.newSite}
                onChange={(event) => onFieldChange('newSite', event.target.value)}
                placeholder="Contoh: Cabang Sunter"
              />
            </FormField>

            <FormField
              id="doc-current-subdept"
              label="Sub Departemen Saat Ini"
              error={errors.currentSubDepartment}
            >
              <TextInput
                id="doc-current-subdept"
                value={values.currentSubDepartment}
                onChange={(event) => onFieldChange('currentSubDepartment', event.target.value)}
              />
            </FormField>

            <FormField
              id="doc-new-subdept"
              label="Sub Departemen Usulan"
              error={errors.newSubDepartment}
            >
              <TextInput
                id="doc-new-subdept"
                value={values.newSubDepartment}
                onChange={(event) => onFieldChange('newSubDepartment', event.target.value)}
              />
            </FormField>

            <FormField
              id="doc-current-grade"
              label="Grade Saat Ini"
              error={errors.currentGrade}
            >
              <TextInput
                id="doc-current-grade"
                value={values.currentGrade}
                onChange={(event) => onFieldChange('currentGrade', event.target.value)}
                placeholder="Otomatis dari profil jika tersedia"
              />
            </FormField>

            <FormField
              id="doc-new-grade"
              label="Grade Usulan"
              error={errors.newGrade}
            >
              <TextInput
                id="doc-new-grade"
                value={values.newGrade}
                onChange={(event) => onFieldChange('newGrade', event.target.value)}
                placeholder="Contoh: G04"
              />
            </FormField>

            <FormField
              id="doc-current-status"
              label="Status Karyawan Saat Ini"
              error={errors.currentStatus}
            >
              <TextInput
                id="doc-current-status"
                value={values.currentStatus}
                onChange={(event) => onFieldChange('currentStatus', event.target.value)}
                placeholder="Otomatis dari profil jika tersedia"
              />
            </FormField>

            <FormField
              id="doc-new-status"
              label="Status Karyawan Usulan"
              error={errors.newStatus}
            >
              <TextInput
                id="doc-new-status"
                value={values.newStatus}
                onChange={(event) => onFieldChange('newStatus', event.target.value)}
                placeholder="Contoh: Karyawan Tetap"
              />
            </FormField>
          </div>
        </div>

        <FormField
          id="doc-reason"
          label="Dasar Pertimbangan / Alasan Perubahan"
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
          id="doc-evaluation-result"
          label="Hasil Evaluasi Kinerja"
          optionalText="opsional"
          error={errors.evaluationResult}
        >
          <TextArea
            id="doc-evaluation-result"
            rows={2}
            value={values.evaluationResult}
            onChange={(event) => onFieldChange('evaluationResult', event.target.value)}
            placeholder="Ringkasan hasil evaluasi kinerja karyawan selama periode berjalan"
          />
        </FormField>
      </>
    );
  }

  if (category === 'surat-peringatan') {
    return (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-incident-date"
            label="Tanggal Kejadian / Pelanggaran"
            required
            error={errors.incidentDate}
          >
            <TextInput
              id="doc-incident-date"
              type="date"
              value={values.incidentDate}
              onChange={(event) => onFieldChange('incidentDate', event.target.value)}
              hasError={Boolean(errors.incidentDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <FormField
            id="doc-effective-date"
            label="Tanggal Mulai Berlaku SP"
            optionalText="opsional"
            error={errors.effectiveDate}
          >
            <TextInput
              id="doc-effective-date"
              type="date"
              value={values.effectiveDate}
              onChange={(event) => onFieldChange('effectiveDate', event.target.value)}
              hasError={Boolean(errors.effectiveDate)}
              className="min-h-[44px]"
            />
          </FormField>
        </div>

        <FormField
          id="doc-reason"
          label="Kronologi & Uraian Pelanggaran"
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
          id="doc-corrective-action"
          label="Tindak Lanjut / Pembinaan yang Diharapkan"
          optionalText="opsional"
          error={errors.correctiveAction}
        >
          <TextArea
            id="doc-corrective-action"
            rows={2}
            value={values.correctiveAction}
            onChange={(event) => onFieldChange('correctiveAction', event.target.value)}
            hasError={Boolean(errors.correctiveAction)}
          />
        </FormField>

        <HrgaSummonSeekbar
          summonToHrga={values.summonToHrga}
          summonScheduleNote={values.summonScheduleNote}
          onToggleChange={(next) => onFieldChange('summonToHrga', next)}
          onScheduleNoteChange={(next) => onFieldChange('summonScheduleNote', next)}
          scheduleError={errors.summonScheduleNote}
        />
      </>
    );
  }

  if (category === 'surat-pengunduran-diri') {
    return (
      <>
        <div className="rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary leading-relaxed">
          Template surat pengunduran diri pribadi untuk karyawan <strong>tanpa kop surat perusahaan</strong>. Jarak tanda tangan otomatis mengikuti tinggi meterai Rp10.000 (28,95 mm).
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-recipient-title"
            label="Kepada / Tujuan Surat"
            optionalText="opsional"
            error={errors.recipientTitle}
          >
            <TextInput
              id="doc-recipient-title"
              value={values.recipientTitle}
              onChange={(event) => onFieldChange('recipientTitle', event.target.value)}
              placeholder="HRGA Department / Pimpinan"
            />
          </FormField>

          <FormField
            id="doc-effective-date"
            label="Tanggal Efektif / Hari Terakhir Bekerja"
            required
            error={errors.effectiveDate}
          >
            <TextInput
              id="doc-effective-date"
              type="date"
              value={values.effectiveDate}
              onChange={(event) => onFieldChange('effectiveDate', event.target.value)}
              hasError={Boolean(errors.effectiveDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>
        </div>

        <FormField
          id="doc-reason"
          label="Alasan Pengunduran Diri"
          optionalText="opsional"
          helperText="Kosongkan untuk redaksi standar atas kemauan sendiri tanpa paksaan."
          error={errors.reason}
        >
          <TextArea
            id="doc-reason"
            rows={2}
            value={values.reason}
            onChange={(event) => onFieldChange('reason', event.target.value)}
            placeholder="Contoh: kepentingan keluarga / melanjutkan studi / pindah domisili"
          />
        </FormField>

        <FormField
          id="doc-handover-note"
          label="Komitmen Serah Terima Tugas"
          optionalText="opsional"
          helperText="Kosongkan untuk menggunakan kalimat serah terima standar."
          error={errors.handoverNote}
        >
          <TextArea
            id="doc-handover-note"
            rows={2}
            value={values.handoverNote}
            onChange={(event) => onFieldChange('handoverNote', event.target.value)}
          />
        </FormField>

        <FormField
          id="doc-gratitude-note"
          label="Ucapan Terima Kasih & Permohonan Maaf"
          optionalText="opsional"
          helperText="Kosongkan untuk menggunakan paragraf penutup standar."
          error={errors.gratitudeNote}
        >
          <TextArea
            id="doc-gratitude-note"
            rows={2}
            value={values.gratitudeNote}
            onChange={(event) => onFieldChange('gratitudeNote', event.target.value)}
          />
        </FormField>
      </>
    );
  }

  return null;
}
