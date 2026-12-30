import {
  FormField,
  NumberStepperInput,
  TextArea,
  TextInput,
} from '../../components/form-field';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionSubtype,
} from '../../data/schemas/submission-type-schema';
import type { PbCompensationCalculation } from '../../features/documents/hrga-legal-helpers';
import {
  computeAutoLetterNumberParts,
  type OfficialLetterNumberParts,
} from '../../features/documents/hrga-letter-number';
import { calculatePkwtDurationSummary } from '../../features/documents/pkwt-contract-data';
import {
  PKWT_MAX_DURATION_MONTHS,
  PKWT_MIN_DURATION_MONTHS,
} from '../../features/documents/pkwt-duration';
import {
  countCheckedFormChecklistItems,
  mergeFormChecklistItems,
} from '../../features/documents/form-checklist';
import { formatDateOnlyIdShort } from '../../lib/date-only';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';
import { DailyChecklistFields } from './daily-checklist-fields';
import { DailyReportFields } from './daily-report-fields';
import { InterviewChecklistContextFields } from './interview-checklist-fields';
import { NotulensiFields } from './notulensi-fields';
import { SuratPeringatanHrgaCoreFields } from './surat-peringatan-hrga-sections';
import { SuratTeguranCoreFields } from './surat-teguran-sections';
import {
  LetterNumberSegmentedInput,
  type LetterNumberSegmentKey,
} from './letter-number-input';

export interface HrgaDetailFieldsProps {
  category: SubmissionCategory;
  subtypes?: readonly SubmissionSubtype[];
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  workWeek?: readonly number[];
  holidays?: readonly string[];
  selectedEmployeeRecord?: EmployeeRecord | null;
  employees?: readonly EmployeeRecord[];
  existingDocuments?: readonly SubmissionRequest[];
  autoLetterParts?: OfficialLetterNumberParts;
  letterFormatCustomized?: boolean;
  onOpenLetterFormatSettings?: () => void;
  onLetterSegmentChange?: (segment: LetterNumberSegmentKey, value: string) => void;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
  onPatchFields?: (patch: Partial<DocumentFormValues>) => void;
  onStartDateChange: (nextStart: string) => void;
  onEndDateChange?: (nextEnd: string) => void;
  onPkwtDurationChange?: (nextDuration: string) => void;
  pbCompensationCalc?: PbCompensationCalculation | null;
  pbCompensationCustom?: boolean;
  onRecalculatePbCompensation?: () => void;
  onChecklistItemChange?: (
    code: string,
    patch: { checked?: boolean; note?: string },
  ) => void;
  onToggleAllChecklist?: (checked: boolean) => void;
}

export function HrgaDetailFields({
  category,
  subtypes = [],
  values,
  errors,
  workWeek,
  holidays,
  selectedEmployeeRecord = null,
  employees = [],
  existingDocuments = [],
  autoLetterParts,
  letterFormatCustomized = false,
  onOpenLetterFormatSettings,
  onLetterSegmentChange,
  onFieldChange,
  onPatchFields,
  onStartDateChange,
  onEndDateChange,
  onPkwtDurationChange,
  pbCompensationCalc = null,
  pbCompensationCustom = false,
  onRecalculatePbCompensation,
  onChecklistItemChange,
  onToggleAllChecklist,
}: HrgaDetailFieldsProps) {
  const effectiveAutoParts =
    autoLetterParts ??
    computeAutoLetterNumberParts({
      category,
      dateIso: category === 'surat-pkwt' ? values.startDate : values.requestDate,
    });

  function handleSegmentChange(segment: LetterNumberSegmentKey, nextValue: string) {
    if (onLetterSegmentChange) {
      onLetterSegmentChange(segment, nextValue);
      return;
    }
    const keyMap: Record<LetterNumberSegmentKey, keyof DocumentFormValues> = {
      seq: 'letterNoSeq',
      code: 'letterNoCode',
      day: 'letterNoDay',
      month: 'letterNoMonth',
      year: 'letterNoYear',
    };
    onFieldChange(keyMap[segment], nextValue);
  }

  function handleSeparatorChange(
    separatorKey: 'seqSeparator' | 'codeSeparator' | 'dateSeparator' | 'monthSeparator',
    nextValue: '/' | '.' | '-',
  ) {
    const keyMap = {
      seqSeparator: 'letterNoSeqSeparator',
      codeSeparator: 'letterNoCodeSeparator',
      dateSeparator: 'letterNoDateSeparator',
      monthSeparator: 'letterNoMonthSeparator',
    } as const;
    onFieldChange(keyMap[separatorKey], nextValue);
  }

  if (category === 'surat-pkwt') {
    const isPermanent = values.pkwtContractType === 'PKWTT';
    const pkwtAutoParts = isPermanent
      ? {
          ...effectiveAutoParts,
          code: effectiveAutoParts.code.replace(/\bPKWT\b/, 'PKWTT'),
        }
      : effectiveAutoParts;
    const duration = calculatePkwtDurationSummary(values.startDate, values.endDate);

    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-pkwt-letter"
          label={isPermanent ? 'Nomor Surat PKWTT' : 'Nomor Surat PKWT'}
          issueCity={isPermanent ? undefined : values.issueCity}
          issueCityError={isPermanent ? undefined : errors.issueCity}
          onIssueCityChange={
            isPermanent ? undefined : (nextCity) => onFieldChange('issueCity', nextCity)
          }
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={pkwtAutoParts}
          error={errors.contractNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        {isPermanent ? (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-4 w-full">
            <div className="flex-1 min-w-0">
              <FormField
                id="doc-issue-city"
                label="Kota Pembuatan"
                error={errors.issueCity}
              >
                <TextInput
                  id="doc-issue-city"
                  name="issueCity"
                  value={values.issueCity}
                  onChange={(event) => onFieldChange('issueCity', event.target.value)}
                  placeholder="Jakarta"
                  title="Kota pembuatan dokumen (kosongkan untuk default Jakarta)"
                  hasError={Boolean(errors.issueCity)}
                  className="min-h-[44px]"
                />
              </FormField>
            </div>

            <div className="flex-1 min-w-0">
              <FormField
                id="doc-start-date"
                label="Tanggal Mulai Kerja"
                required
                helperText="Berlaku untuk jangka waktu tidak tertentu (karyawan tetap) tanpa tanggal berakhir kontrak."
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
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <FormField
              id="doc-start-date"
              label="Tanggal Mulai Kontrak"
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
              id="doc-pkwt-duration"
              label="Durasi PKWT"
              optionalText="otomatis"
              helperText={
                !values.startDate || !values.endDate
                  ? 'Standar per bulan: mulai tgl 5 berakhir tgl 4 bulan berikutnya.'
                  : !duration.valid
                    ? duration.label
                    : duration.isExactMonths
                      ? `${duration.totalCalendarDays} hari kalender (evaluasi tgl berikutnya).`
                      : `Rentang kustom: ${duration.fullMonths >= 1 ? `${duration.fullMonths} bulan ${duration.remainingDays} hari` : `${duration.totalCalendarDays} hari`}. Isi angka bulan untuk hitung otomatis.`
              }
              error={errors.pkwtDurationMonths}
            >
              <NumberStepperInput
                id="doc-pkwt-duration"
                name="pkwtDurationMonths"
                min={PKWT_MIN_DURATION_MONTHS}
                max={PKWT_MAX_DURATION_MONTHS}
                step={1}
                value={values.pkwtDurationMonths || '0'}
                decrementLabel="Kurangi durasi kontrak 1 bulan"
                incrementLabel="Tambah durasi kontrak 1 bulan"
                decrementTestId="pkwt-duration-decrement"
                incrementTestId="pkwt-duration-increment"
                onValueChange={(nextValue) => {
                  if (onPkwtDurationChange) {
                    onPkwtDurationChange(nextValue);
                  } else {
                    onFieldChange('pkwtDurationMonths', nextValue);
                  }
                }}
                hasError={Boolean(errors.pkwtDurationMonths)}
              />
            </FormField>

            <FormField
              id="doc-end-date"
              label="Tanggal Berakhir Kontrak"
              required
              error={errors.endDate}
            >
              <TextInput
                id="doc-end-date"
                name="endDate"
                type="date"
                value={values.endDate}
                onChange={(event) => {
                  if (onEndDateChange) {
                    onEndDateChange(event.target.value);
                  } else {
                    onFieldChange('endDate', event.target.value);
                  }
                }}
                hasError={Boolean(errors.endDate)}
                className="min-h-[44px]"
                required
              />
            </FormField>
          </div>
        )}
      </>
    );
  }

  if (category === 'surat-offering') {
    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Surat Offering"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormField
            id="doc-request-date"
            label="Tanggal Dokumen"
            required
            error={errors.requestDate}
          >
            <TextInput
              id="doc-request-date"
              name="requestDate"
              type="date"
              value={values.requestDate}
              onChange={(event) => onFieldChange('requestDate', event.target.value)}
              hasError={Boolean(errors.requestDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <FormField
            id="doc-target-join-date"
            label="Tanggal Mulai Bekerja"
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
            id="doc-response-deadline"
            label="Batas Pengembalian Salinan"
            optionalText="opsional"
            error={errors.responseDeadline}
          >
            <TextInput
              id="doc-response-deadline"
              type="date"
              value={values.responseDeadline}
              onChange={(event) => onFieldChange('responseDeadline', event.target.value)}
              hasError={Boolean(errors.responseDeadline)}
              className="min-h-[44px]"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-employment-status-text"
            label="I.1 Status Kepegawaian"
            optionalText="Opsional"
            helperText="Bawaan: PKWT 6 bulan jika tidak diubah."
            error={errors.employmentStatusText}
          >
            <TextInput
              id="doc-employment-status-text"
              value={values.employmentStatusText}
              onChange={(event) => onFieldChange('employmentStatusText', event.target.value)}
              hasError={Boolean(errors.employmentStatusText)}
            />
          </FormField>

          <FormField
            id="doc-grade"
            label="I.3 Grade"
            optionalText="Opsional"
            error={errors.grade}
          >
            <TextInput
              id="doc-grade"
              value={values.grade}
              onChange={(event) => onFieldChange('grade', event.target.value)}
              hasError={Boolean(errors.grade)}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-direct-supervisor"
            label="I.4 Atasan Langsung"
            optionalText="Opsional"
            error={errors.directSupervisor}
          >
            <TextInput
              id="doc-direct-supervisor"
              value={values.directSupervisor}
              placeholder="Mis. HRGA SPV / Operation Manager"
              onChange={(event) => onFieldChange('directSupervisor', event.target.value)}
              hasError={Boolean(errors.directSupervisor)}
            />
          </FormField>

          <FormField
            id="doc-working-days-schedule"
            label="I.5 Hari Kerja"
            optionalText="Opsional"
            helperText="Bawaan: Senin – Sabtu."
            error={errors.workingDaysSchedule}
          >
            <TextInput
              id="doc-working-days-schedule"
              value={values.workingDaysSchedule}
              onChange={(event) => onFieldChange('workingDaysSchedule', event.target.value)}
              hasError={Boolean(errors.workingDaysSchedule)}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-resignation-notice"
            label="I.6 Ketentuan Pengunduran Diri"
            optionalText="Opsional"
            helperText="Bawaan: minimum 30 hari sebelum tanggal efektif pengunduran diri."
            error={errors.resignationNoticeDays}
          >
            <TextInput
              id="doc-resignation-notice"
              value={values.resignationNoticeDays}
              onChange={(event) => onFieldChange('resignationNoticeDays', event.target.value)}
              hasError={Boolean(errors.resignationNoticeDays)}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-base-salary"
            label="II.1 Gaji Pokok"
            optionalText="opsional"
            error={errors.baseSalary}
          >
            <TextInput
              id="doc-base-salary"
              value={values.baseSalary}
              onChange={(event) => onFieldChange('baseSalary', event.target.value)}
              hasError={Boolean(errors.baseSalary)}
              className="tabular-nums"
            />
          </FormField>

          <FormField
            id="doc-incentive"
            label="II.2 Insentif"
            optionalText="opsional"
            error={errors.incentive}
          >
            <TextInput
              id="doc-incentive"
              value={values.incentive}
              onChange={(event) => onFieldChange('incentive', event.target.value)}
              hasError={Boolean(errors.incentive)}
              className="tabular-nums"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-thr-note"
            label="II.3 THR"
            optionalText="Opsional"
            helperText="Bawaan: sesuai standar ketentuan perusahaan."
            error={errors.thrNote}
          >
            <TextInput
              id="doc-thr-note"
              value={values.thrNote}
              onChange={(event) => onFieldChange('thrNote', event.target.value)}
              hasError={Boolean(errors.thrNote)}
            />
          </FormField>

          <FormField
            id="doc-health-benefit"
            label="II.4.a Tunjangan Kesehatan"
            optionalText="Opsional"
            helperText="Bawaan: BPJS Kesehatan."
            error={errors.healthBenefit}
          >
            <TextInput
              id="doc-health-benefit"
              value={values.healthBenefit}
              onChange={(event) => onFieldChange('healthBenefit', event.target.value)}
              hasError={Boolean(errors.healthBenefit)}
            />
          </FormField>
        </div>
      </>
    );
  }

  if (category === 'pakta-integritas') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
        <FormField
          id="doc-issue-city"
          label="Kota Pembuatan Dokumen"
          optionalText="opsional"
          helperText="Kosongkan untuk menggunakan default Jakarta."
          error={errors.issueCity}
        >
          <TextInput
            id="doc-issue-city"
            name="issueCity"
            value={values.issueCity}
            onChange={(event) => onFieldChange('issueCity', event.target.value)}
            placeholder="Jakarta"
            hasError={Boolean(errors.issueCity)}
            className="min-h-[44px]"
          />
        </FormField>

        <FormField
          id="doc-effective-date"
          label="Tanggal Tanda Tangan"
          required
          helperText="Tanggal ini sekaligus menjadi tanggal diterbitkannya dokumen Pakta Integritas."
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
    );
  }

  if (category === 'pb-kompensasi') {
    const hasDistinctJoinAndContractStart = Boolean(
      selectedEmployeeRecord?.joinDate &&
        selectedEmployeeRecord?.employmentStartDate &&
        selectedEmployeeRecord.joinDate !== selectedEmployeeRecord.employmentStartDate,
    );

    const compensationHelper = pbCompensationCalc?.valid ? (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="tabular-nums">{pbCompensationCalc.formulaLabel}</span>
        {pbCompensationCustom && onRecalculatePbCompensation ? (
          <button
            type="button"
            onClick={onRecalculatePbCompensation}
            className="text-brand font-medium hover:underline cursor-pointer"
          >
            Gunakan hitungan otomatis
          </button>
        ) : null}
      </span>
    ) : (
      'Otomatis Rp 100.000 × bulan masa kontrak saat tanggal mulai & berakhir diisi.'
    );

    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Perjanjian Bersama"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-join-date"
            label="Tanggal Mulai Masa Kontrak / Bergabung"
            optionalText="opsional"
            helperText={
              hasDistinctJoinAndContractStart && selectedEmployeeRecord ? (
                <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>Pilih acuan tanggal mulai:</span>
                  {selectedEmployeeRecord.employmentStartDate ? (
                    <button
                      type="button"
                      onClick={() =>
                        onFieldChange(
                          'joinDate',
                          selectedEmployeeRecord.employmentStartDate ?? '',
                        )
                      }
                      className={`hover:underline cursor-pointer ${
                        values.joinDate === selectedEmployeeRecord.employmentStartDate
                          ? 'text-brand font-semibold'
                          : 'text-ink-secondary font-medium'
                      }`}
                    >
                      Kontrak berjalan (
                      {formatDateOnlyIdShort(selectedEmployeeRecord.employmentStartDate)})
                    </button>
                  ) : null}
                  {selectedEmployeeRecord.joinDate ? (
                    <button
                      type="button"
                      onClick={() =>
                        onFieldChange('joinDate', selectedEmployeeRecord.joinDate ?? '')
                      }
                      className={`hover:underline cursor-pointer ${
                        values.joinDate === selectedEmployeeRecord.joinDate
                          ? 'text-brand font-semibold'
                          : 'text-ink-secondary font-medium'
                      }`}
                    >
                      Bergabung awal (
                      {formatDateOnlyIdShort(selectedEmployeeRecord.joinDate)})
                    </button>
                  ) : null}
                </span>
              ) : undefined
            }
            error={errors.joinDate}
          >
            <TextInput
              id="doc-join-date"
              type="date"
              value={values.joinDate}
              onChange={(event) => onFieldChange('joinDate', event.target.value)}
              hasError={Boolean(errors.joinDate)}
              className="min-h-[44px] tabular-nums"
            />
          </FormField>

          <FormField
            id="doc-effective-date"
            label="Tanggal Berakhir Masa Kontrak"
            required
            error={errors.effectiveDate}
          >
            <TextInput
              id="doc-effective-date"
              type="date"
              value={values.effectiveDate}
              onChange={(event) => onFieldChange('effectiveDate', event.target.value)}
              hasError={Boolean(errors.effectiveDate)}
              className="min-h-[44px] tabular-nums"
              required
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            id="doc-pkwt-number"
            label="Nomor PKWT Acuan"
            optionalText="Otomatis"
            helperText="Terisi otomatis dari nomor referensi karyawan jika tersedia."
            error={errors.pkwtNumber}
          >
            <TextInput
              id="doc-pkwt-number"
              value={values.pkwtNumber}
              onChange={(event) => onFieldChange('pkwtNumber', event.target.value)}
              hasError={Boolean(errors.pkwtNumber)}
              className="tabular-nums"
            />
          </FormField>

          <FormField
            id="doc-pkwt-date"
            label="Tanggal Perjanjian PKWT"
            optionalText="Opsional"
            error={errors.pkwtDate}
          >
            <TextInput
              id="doc-pkwt-date"
              type="date"
              value={values.pkwtDate}
              onChange={(event) => onFieldChange('pkwtDate', event.target.value)}
              hasError={Boolean(errors.pkwtDate)}
              className="tabular-nums"
            />
          </FormField>

          <FormField
            id="doc-compensation-amount"
            label="Nominal Kompensasi (Rp)"
            optionalText={pbCompensationCustom ? 'Manual' : 'Otomatis'}
            helperText={compensationHelper}
            error={errors.compensationAmount}
          >
            <TextInput
              id="doc-compensation-amount"
              value={values.compensationAmount}
              onChange={(event) => onFieldChange('compensationAmount', event.target.value)}
              hasError={Boolean(errors.compensationAmount)}
              placeholder="Contoh: 600.000"
              className="tabular-nums"
            />
          </FormField>
        </div>
      </>
    );
  }

  if (category === 'surat-phk') {
    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Perjanjian Bersama"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-join-date"
            label="Tanggal Mulai Bekerja"
            optionalText="opsional"
            error={errors.joinDate}
          >
            <TextInput
              id="doc-join-date"
              type="date"
              value={values.joinDate}
              onChange={(event) => onFieldChange('joinDate', event.target.value)}
              hasError={Boolean(errors.joinDate)}
              className="min-h-[44px]"
            />
          </FormField>

          <FormField
            id="doc-effective-date"
            label="Tanggal Efektif Pengakhiran"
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-pkwt-number"
            label="Nomor PKWT Sebelumnya"
            optionalText="Otomatis"
            helperText="Terisi otomatis dari nomor referensi karyawan jika tersedia."
            error={errors.pkwtNumber}
          >
            <TextInput
              id="doc-pkwt-number"
              value={values.pkwtNumber}
              onChange={(event) => onFieldChange('pkwtNumber', event.target.value)}
              hasError={Boolean(errors.pkwtNumber)}
              className="tabular-nums"
            />
          </FormField>

          <FormField
            id="doc-pkwt-date"
            label="Tanggal PKWT Sebelumnya"
            optionalText="Opsional"
            error={errors.pkwtDate}
          >
            <TextInput
              id="doc-pkwt-date"
              type="date"
              value={values.pkwtDate}
              onChange={(event) => onFieldChange('pkwtDate', event.target.value)}
              hasError={Boolean(errors.pkwtDate)}
              className="min-h-[44px]"
            />
          </FormField>
        </div>
      </>
    );
  }

  if (category === 'pb-pengakhiran') {
    const isCustomReason = values.typeCode === 'PB_PENGAKHIRAN_KESEPAKATAN';
    const isResign = values.typeCode === 'PB_PENGAKHIRAN_RESIGN';
    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Perjanjian Bersama"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary leading-relaxed">
          {isResign
            ? 'Klausul Pasal 1 & poin 3 otomatis menggunakan redaksi Pengunduran Diri / Resign atas kemauan sendiri.'
            : isCustomReason
              ? 'Klausul Pasal 1 & poin 3 akan menggunakan alasan kustom yang Anda isi di bawah ini.'
              : 'Klausul Pasal 1 & poin 3 otomatis menggunakan redaksi Habis Kontrak (berakhir masa kontrak kerja) dengan ukuran font normal 12pt.'}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-join-date"
            label="Tanggal Mulai Bekerja"
            optionalText="opsional"
            error={errors.joinDate}
          >
            <TextInput
              id="doc-join-date"
              type="date"
              value={values.joinDate}
              onChange={(event) => onFieldChange('joinDate', event.target.value)}
              hasError={Boolean(errors.joinDate)}
              className="min-h-[44px]"
            />
          </FormField>

          <FormField
            id="doc-effective-date"
            label="Tanggal Efektif Pemutusan"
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

        {isCustomReason ? (
          <FormField
            id="doc-termination-reason-text"
            label="Alasan Pengakhiran Hubungan Kerja (Kustom)"
            optionalText="opsional"
            helperText="Contoh: adanya kesepakatan bersama antara Para Pihak"
            error={errors.terminationReasonText}
          >
            <TextArea
              id="doc-termination-reason-text"
              rows={2}
              value={values.terminationReasonText}
              onChange={(event) => onFieldChange('terminationReasonText', event.target.value)}
              placeholder="adanya kesepakatan bersama antara Para Pihak"
            />
          </FormField>
        ) : null}

        <FormField
          id="doc-compensation-note"
          label="Catatan Tambahan Hak / Kompensasi (Pasal 2)"
          optionalText="opsional"
          helperText="Akan ditambahkan di akhir kalimat Pasal 2 jika diisi."
          error={errors.compensationNote}
        >
          <TextArea
            id="doc-compensation-note"
            rows={2}
            value={values.compensationNote}
            onChange={(event) => onFieldChange('compensationNote', event.target.value)}
            placeholder="Contoh: Pembayaran dilaksanakan paling lambat 7 hari kerja setelah penandatanganan."
          />
        </FormField>
      </>
    );
  }

  if (category === 'risalah-bipartite') {
    const isCustomReason = values.typeCode === 'BIPARTITE_KESEPAKATAN';
    const isResign = values.typeCode === 'BIPARTITE_RESIGN';
    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Referensi Risalah (Arsip Internal)"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary leading-relaxed">
          {isResign
            ? 'Pendapat Perusahaan, Pendapat Pekerja, dan Pendirian Akhir otomatis memakai redaksi Pengunduran Diri / Resign. Halaman 3 memuat Daftar Hadir dengan kolom tanda tangan tinggi.'
            : isCustomReason
              ? 'Gunakan alasan kustom di bawah ini untuk menyesuaikan seluruh pendapat dan pendirian akhir para pihak.'
              : 'Seluruh isi otomatis memakai redaksi Habis Kontrak sesuai referensi Risalah Perundingan Bipartit 3 halaman + Daftar Hadir.'}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-effective-date"
            label="Tanggal Efektif Pemutusan"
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
            id="doc-meeting-time"
            label="Pukul (Daftar Hadir)"
            optionalText="opsional"
            error={errors.meetingTime}
          >
            <TextInput
              id="doc-meeting-time"
              value={values.meetingTime}
              onChange={(event) => onFieldChange('meetingTime', event.target.value)}
              placeholder="11:00 WIB – selesai"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-meeting-place"
            label="Tempat Perundingan"
            optionalText="opsional"
            error={errors.meetingPlace}
          >
            <TextInput
              id="doc-meeting-place"
              value={values.meetingPlace}
              onChange={(event) => onFieldChange('meetingPlace', event.target.value)}
              placeholder="PT Putra Mandiri Perkasa Indonesia"
            />
          </FormField>

          <FormField
            id="doc-meeting-agenda"
            label="Agenda Perundingan"
            optionalText="opsional"
            error={errors.meetingAgenda}
          >
            <TextInput
              id="doc-meeting-agenda"
              value={values.meetingAgenda}
              onChange={(event) => onFieldChange('meetingAgenda', event.target.value)}
              placeholder="Perundingan Bipartit"
            />
          </FormField>
        </div>

        {isCustomReason ? (
          <FormField
            id="doc-termination-reason-text"
            label="Alasan Pengakhiran Hubungan Kerja (Kustom)"
            optionalText="opsional"
            error={errors.terminationReasonText}
          >
            <TextArea
              id="doc-termination-reason-text"
              rows={2}
              value={values.terminationReasonText}
              onChange={(event) => onFieldChange('terminationReasonText', event.target.value)}
              placeholder="adanya kesepakatan bersama antara Para Pihak"
            />
          </FormField>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-company-opinion-note"
            label="Catatan Tambahan Pendapat Perusahaan"
            optionalText="opsional"
            error={errors.companyOpinionNote}
          >
            <TextArea
              id="doc-company-opinion-note"
              rows={2}
              value={values.companyOpinionNote}
              onChange={(event) => onFieldChange('companyOpinionNote', event.target.value)}
            />
          </FormField>

          <FormField
            id="doc-worker-opinion-note"
            label="Catatan Tambahan Pendapat Pekerja"
            optionalText="opsional"
            error={errors.workerOpinionNote}
          >
            <TextArea
              id="doc-worker-opinion-note"
              rows={2}
              value={values.workerOpinionNote}
              onChange={(event) => onFieldChange('workerOpinionNote', event.target.value)}
            />
          </FormField>
        </div>

        <FormField
          id="doc-final-agreement-note"
          label="Catatan Tambahan Pendirian Akhir Para Pihak"
          optionalText="opsional"
          error={errors.finalAgreementNote}
        >
          <TextArea
            id="doc-final-agreement-note"
            rows={2}
            value={values.finalAgreementNote}
            onChange={(event) => onFieldChange('finalAgreementNote', event.target.value)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'sk-kerja') {
    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Surat Keterangan"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-join-date"
            label="Tanggal Mulai Bekerja"
            required
            error={errors.joinDate}
          >
            <TextInput
              id="doc-join-date"
              type="date"
              value={values.joinDate}
              onChange={(event) => onFieldChange('joinDate', event.target.value)}
              hasError={Boolean(errors.joinDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <FormField
            id="doc-end-date"
            label="Sampai Dengan Tanggal"
            optionalText="opsional"
            error={errors.endDate}
          >
            <TextInput
              id="doc-end-date"
              type="date"
              value={values.endDate}
              onChange={(event) => onFieldChange('endDate', event.target.value)}
              hasError={Boolean(errors.endDate)}
              className="min-h-[44px]"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-reason-leaving"
            label="Alasan Berhenti (Indonesia)"
            optionalText="opsional"
            error={errors.reasonForLeaving}
          >
            <TextInput
              id="doc-reason-leaving"
              value={values.reasonForLeaving}
              onChange={(event) => onFieldChange('reasonForLeaving', event.target.value)}
              hasError={Boolean(errors.reasonForLeaving)}
            />
          </FormField>

          <FormField
            id="doc-reason-leaving-en"
            label="Reason for Leaving (Inggris)"
            optionalText="Otomatis"
            helperText="Diterjemahkan / diisi otomatis jika dikosongkan."
            error={errors.reasonForLeavingEn}
          >
            <TextInput
              id="doc-reason-leaving-en"
              value={values.reasonForLeavingEn}
              onChange={(event) => onFieldChange('reasonForLeavingEn', event.target.value)}
              hasError={Boolean(errors.reasonForLeavingEn)}
            />
          </FormField>
        </div>

        <FormField
          id="doc-purpose"
          label="Keperluan Penerbitan Surat"
          required
          error={errors.purpose}
        >
          <TextInput
            id="doc-purpose"
            value={values.purpose}
            onChange={(event) => onFieldChange('purpose', event.target.value)}
            hasError={Boolean(errors.purpose)}
            required
          />
        </FormField>
      </>
    );
  }

  if (category === 'surat-referensi') {
    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Surat Referensi"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-join-date"
            label="Tanggal Mulai Bekerja"
            required
            error={errors.joinDate}
          >
            <TextInput
              id="doc-join-date"
              type="date"
              value={values.joinDate}
              onChange={(event) => onFieldChange('joinDate', event.target.value)}
              hasError={Boolean(errors.joinDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>

          <FormField
            id="doc-end-date"
            label="Tanggal Berakhir Bekerja"
            required
            error={errors.endDate}
          >
            <TextInput
              id="doc-end-date"
              type="date"
              value={values.endDate}
              onChange={(event) => onFieldChange('endDate', event.target.value)}
              hasError={Boolean(errors.endDate)}
              className="min-h-[44px]"
              required
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-reason"
            label="Alasan Berhenti (Indonesia)"
            required
            error={errors.reason}
          >
            <TextInput
              id="doc-reason"
              value={values.reason}
              onChange={(event) => onFieldChange('reason', event.target.value)}
              hasError={Boolean(errors.reason)}
              required
            />
          </FormField>

          <FormField
            id="doc-reason-leaving-en"
            label="Reason for Leaving (Inggris)"
            optionalText="Otomatis"
            helperText="Diterjemahkan / diisi otomatis jika dikosongkan."
            error={errors.reasonForLeavingEn}
          >
            <TextInput
              id="doc-reason-leaving-en"
              value={values.reasonForLeavingEn}
              onChange={(event) => onFieldChange('reasonForLeavingEn', event.target.value)}
              hasError={Boolean(errors.reasonForLeavingEn)}
            />
          </FormField>
        </div>
      </>
    );
  }

  if (category === 'perjanjian-kerahasiaan') {
    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Perjanjian Kerahasiaan"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-effective-date"
            label="Tanggal Mulai Berlaku Perjanjian"
            required
            error={errors.effectiveDate}
          >
            <TextInput
              id="doc-effective-date"
              type="date"
              value={values.effectiveDate}
              onChange={(event) => onFieldChange('effectiveDate', event.target.value)}
              hasError={Boolean(errors.effectiveDate)}
              className="tabular-nums"
              required
            />
          </FormField>

          <FormField
            id="doc-post-employment-years"
            label="Masa Berlaku Tambahan Pasca Kerja"
            optionalText="Opsional"
            helperText="Opsional. Secara bawaan Pasal 5 ayat 4 mengikat tetap berlaku setelah hubungan kerja berakhir."
            error={errors.postEmploymentYears}
          >
            <TextInput
              id="doc-post-employment-years"
              value={values.postEmploymentYears}
              onChange={(event) => onFieldChange('postEmploymentYears', event.target.value)}
              hasError={Boolean(errors.postEmploymentYears)}
              placeholder="Contoh: 2 (dua) tahun"
            />
          </FormField>
        </div>

        <FormField
          id="doc-confidentiality-scope"
          label="Cakupan Informasi Rahasia Tambahan"
          optionalText="Opsional"
          helperText="Kosongkan untuk menggunakan definisi Informasi Rahasia standar PMPI pada Pasal 2, atau tambahkan rincian khusus."
          error={errors.confidentialityScope}
        >
          <TextArea
            id="doc-confidentiality-scope"
            rows={3}
            value={values.confidentialityScope}
            onChange={(event) => onFieldChange('confidentialityScope', event.target.value)}
            hasError={Boolean(errors.confidentialityScope)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'surat-teguran') {
    return (
      <SuratTeguranCoreFields
        values={values}
        errors={errors}
        autoParts={effectiveAutoParts}
        letterFormatCustomized={letterFormatCustomized}
        onOpenFormatSettings={onOpenLetterFormatSettings}
        onSegmentChange={handleSegmentChange}
        onFieldChange={onFieldChange}
      />
    );
  }

  if (category === 'surat-peringatan-hrga') {
    return (
      <SuratPeringatanHrgaCoreFields
        values={values}
        errors={errors}
        subtypes={subtypes}
        autoParts={effectiveAutoParts}
        letterFormatCustomized={letterFormatCustomized}
        onOpenFormatSettings={onOpenLetterFormatSettings}
        onSegmentChange={handleSegmentChange}
        onFieldChange={onFieldChange}
      />
    );
  }

  if (category === 'surat-umum') {
    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Surat"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <FormField
          id="doc-letter-title"
          label="Judul Surat (Tengah Atas)"
          optionalText="Opsional"
          helperText="Kosongkan untuk format surat resmi biasa (Nomor, Lampiran, Perihal tanpa kepala judul)."
          error={errors.letterTitle}
        >
          <TextInput
            id="doc-letter-title"
            value={values.letterTitle}
            onChange={(event) => onFieldChange('letterTitle', event.target.value)}
            hasError={Boolean(errors.letterTitle)}
            placeholder="Contoh: SURAT PEMBERITAHUAN"
          />
        </FormField>

        <FormField
          id="doc-letter-subject"
          label="Perihal / Pokok Surat"
          required
          error={errors.letterSubject}
        >
          <TextInput
            id="doc-letter-subject"
            value={values.letterSubject}
            onChange={(event) => onFieldChange('letterSubject', event.target.value)}
            hasError={Boolean(errors.letterSubject)}
            placeholder="Contoh: Pemberitahuan Penyesuaian Jadwal Operasional"
            required
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-recipient-name"
            label="Kepada Yth. (Penerima / Pihak Tujuan)"
            required
            helperText={
              values.fullName ? (
                <button
                  type="button"
                  onClick={() => onFieldChange('recipientName', values.fullName)}
                  className="text-brand font-medium hover:underline cursor-pointer text-left"
                >
                  Gunakan nama karyawan terpilih ({values.fullName})
                </button>
              ) : (
                'Tuliskan nama orang, jabatan, departemen, atau instansi tujuan.'
              )
            }
            error={errors.recipientName}
          >
            <TextInput
              id="doc-recipient-name"
              value={values.recipientName}
              onChange={(event) => onFieldChange('recipientName', event.target.value)}
              hasError={Boolean(errors.recipientName)}
              placeholder="Contoh: Seluruh Karyawan PT PMPI / Bapak Ahmad"
              required
            />
          </FormField>

          <FormField
            id="doc-salutation"
            label="Salam Pembuka"
            optionalText="Opsional"
            helperText="Bawaan: Dengan hormat,"
            error={errors.salutation}
          >
            <TextInput
              id="doc-salutation"
              value={values.salutation}
              onChange={(event) => onFieldChange('salutation', event.target.value)}
              hasError={Boolean(errors.salutation)}
              placeholder="Dengan hormat,"
            />
          </FormField>
        </div>

        <FormField
          id="doc-recipient-address"
          label="Alamat / Instansi / Keterangan Tujuan"
          optionalText="Opsional"
          helperText="Kosongkan untuk mencantumkan 'Di Tempat', atau tuliskan alamat/unit tujuan lengkap."
          error={errors.recipientAddress}
        >
          <TextArea
            id="doc-recipient-address"
            rows={2}
            value={values.recipientAddress}
            onChange={(event) => onFieldChange('recipientAddress', event.target.value)}
            hasError={Boolean(errors.recipientAddress)}
            placeholder="Di Tempat"
          />
        </FormField>

        <FormField
          id="doc-body-content"
          label="Isi Surat"
          required
          helperText="Ketik isi surat secara manual sesuai kebutuhan. Gunakan baris kosong antar paragraf, atau awali baris dengan '1. ' / '- ' untuk poin."
          error={errors.bodyContent}
        >
          <TextArea
            id="doc-body-content"
            rows={7}
            value={values.bodyContent}
            onChange={(event) => onFieldChange('bodyContent', event.target.value)}
            hasError={Boolean(errors.bodyContent)}
            required
          />
        </FormField>

        <FormField
          id="doc-closing-content"
          label="Kalimat Penutup"
          optionalText="Opsional"
          helperText="Kosongkan untuk memakai kalimat penutup standar resmi perusahaan."
          error={errors.closingContent}
        >
          <TextArea
            id="doc-closing-content"
            rows={2}
            value={values.closingContent}
            onChange={(event) => onFieldChange('closingContent', event.target.value)}
            hasError={Boolean(errors.closingContent)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'internal-memo') {
    const applyMemoTemplate = (template: {
      subject: string;
      recipient: string;
      body: string;
    }) => {
      onFieldChange('letterSubject', template.subject);
      if (
        values.broadcastTargetScope !== 'specific-employee' ||
        !values.fullName.trim()
      ) {
        onFieldChange('recipientName', template.recipient);
      }
      onFieldChange('bodyContent', template.body);
      if (!values.senderUnit.trim()) {
        onFieldChange('senderUnit', 'HRGA Department');
      }
    };

    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Memo"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="rounded-lg border border-border-base bg-surface-subtle/50 p-3.5 space-y-2">
          <p className="text-xs font-medium text-ink-secondary">
            Template Cepat Sebaran Internal
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                applyMemoTemplate({
                  subject: 'Pengingat Kedisiplinan Absensi & Jam Kerja',
                  recipient: 'Seluruh Karyawan PT PMPI',
                  body: 'Dalam rangka menjaga kelancaran operasional dan kedisiplinan kerja internal, bersama ini kami mengingatkan kembali kepada seluruh karyawan hal-hal berikut:\n\n1. Seluruh karyawan wajib melakukan absensi masuk dan pulang tepat waktu sesuai jadwal kerja yang berlaku.\n2. Keterlambatan atau kendala absensi wajib diinformasikan kepada atasan langsung dan HRGA pada hari yang sama.\n3. Kepala Unit/Departemen dimohon turut melakukan pemantauan terhadap kedisiplinan tim masing-masing.',
                })
              }
              className="rounded-md border border-border-base bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-border-strong hover:text-brand transition-colors cursor-pointer"
            >
              Pengingat Absensi
            </button>
            <button
              type="button"
              onClick={() =>
                applyMemoTemplate({
                  subject: 'Koordinasi Internal & Penyesuaian Alur Kerja',
                  recipient: 'Seluruh Kepala Departemen & SPV',
                  body: 'Sehubungan dengan penyesuaian alur koordinasi internal perusahaan, bersama ini kami sampaikan ketentuan yang mulai berlaku efektif sebagai berikut:\n\n1. Setiap pengajuan administrasi kepegawaian disampaikan melalui alur koordinasi resmi kepada HRGA.\n2. Rekap laporan berkala wajib dikirimkan sesuai batas waktu yang telah disepakati.\n3. Apabila terdapat kendala teknis di lapangan, silakan segera berkoordinasi dengan HRGA Department.',
                })
              }
              className="rounded-md border border-border-base bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-border-strong hover:text-brand transition-colors cursor-pointer"
            >
              Koordinasi Internal
            </button>
            <button
              type="button"
              onClick={() =>
                applyMemoTemplate({
                  subject: 'Undangan Briefing & Evaluasi Internal',
                  recipient: 'Seluruh Tim Terkait',
                  body: 'Bersama ini kami mengundang seluruh perwakilan unit terkait untuk hadir pada agenda briefing dan evaluasi internal perusahaan:\n\n- Hari / Tanggal: [Isi hari dan tanggal]\n- Waktu: [Isi jam pelaksanaan] WIB\n- Tempat: [Isi ruang rapat / tautan meeting]\n- Agenda: Evaluasi operasional dan koordinasi tindak lanjut\n\nDimohon hadir tepat waktu dan menyiapkan catatan progres unit masing-masing.',
                })
              }
              className="rounded-md border border-border-base bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-border-strong hover:text-brand transition-colors cursor-pointer"
            >
              Briefing / Rapat
            </button>
          </div>
        </div>

        <FormField
          id="doc-letter-title"
          label="Judul Memo"
          optionalText="Opsional"
          helperText="Kosongkan untuk judul bawaan 'INTERNAL MEMO'."
          error={errors.letterTitle}
        >
          <TextInput
            id="doc-letter-title"
            value={values.letterTitle}
            onChange={(event) => onFieldChange('letterTitle', event.target.value)}
            hasError={Boolean(errors.letterTitle)}
            placeholder="INTERNAL MEMO"
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-recipient-name"
            label="Kepada (Penerima Internal)"
            required
            helperText={
              values.broadcastTargetScope === 'specific-employee' && values.fullName ? (
                <button
                  type="button"
                  onClick={() => onFieldChange('recipientName', values.fullName)}
                  className="text-brand font-medium hover:underline cursor-pointer text-left"
                >
                  Gunakan nama karyawan terpilih ({values.fullName})
                </button>
              ) : (
                'Contoh: Seluruh Karyawan PT PMPI / Kepala Departemen & Cabang.'
              )
            }
            error={errors.recipientName}
          >
            <TextInput
              id="doc-recipient-name"
              value={values.recipientName}
              onChange={(event) => onFieldChange('recipientName', event.target.value)}
              hasError={Boolean(errors.recipientName)}
              placeholder="Contoh: Seluruh Karyawan PT PMPI"
              required
            />
          </FormField>

          <FormField
            id="doc-sender-unit"
            label="Dari (Pengirim / Unit)"
            optionalText="Opsional"
            helperText="Bawaan: HRGA Department"
            error={errors.senderUnit}
          >
            <TextInput
              id="doc-sender-unit"
              value={values.senderUnit}
              onChange={(event) => onFieldChange('senderUnit', event.target.value)}
              hasError={Boolean(errors.senderUnit)}
              placeholder="HRGA Department"
            />
          </FormField>
        </div>

        <FormField
          id="doc-letter-subject"
          label="Perihal"
          required
          error={errors.letterSubject}
        >
          <TextInput
            id="doc-letter-subject"
            value={values.letterSubject}
            onChange={(event) => onFieldChange('letterSubject', event.target.value)}
            hasError={Boolean(errors.letterSubject)}
            placeholder="Contoh: Pengingat Kedisiplinan Absensi & Briefing Mingguan"
            required
          />
        </FormField>

        <FormField
          id="doc-body-content"
          label="Isi Memo"
          required
          helperText="Gunakan baris kosong antar paragraf, atau awali baris dengan '1. ' / '- ' untuk poin."
          error={errors.bodyContent}
        >
          <TextArea
            id="doc-body-content"
            rows={7}
            value={values.bodyContent}
            onChange={(event) => onFieldChange('bodyContent', event.target.value)}
            hasError={Boolean(errors.bodyContent)}
            required
          />
        </FormField>

        <FormField
          id="doc-closing-content"
          label="Kalimat Penutup"
          optionalText="Opsional"
          helperText="Kosongkan untuk kalimat penutup standar Internal Memo."
          error={errors.closingContent}
        >
          <TextArea
            id="doc-closing-content"
            rows={2}
            value={values.closingContent}
            onChange={(event) => onFieldChange('closingContent', event.target.value)}
            hasError={Boolean(errors.closingContent)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'surat-pemberitahuan') {
    const applyNoticeTemplate = (template: {
      typeCode: string;
      subject: string;
      recipient: string;
      location: string;
      body: string;
    }) => {
      onFieldChange('typeCode', template.typeCode);
      onFieldChange('letterSubject', template.subject);
      if (
        values.broadcastTargetScope !== 'specific-employee' ||
        !values.fullName.trim()
      ) {
        onFieldChange('recipientName', template.recipient);
      }
      onFieldChange('recipientAddress', template.location);
      onFieldChange('bodyContent', template.body);
    };

    return (
      <>
        <LetterNumberSegmentedInput
          idPrefix="doc-letter-number"
          label="Nomor Surat"
          issueCity={values.issueCity}
          issueCityError={errors.issueCity}
          onIssueCityChange={(nextCity) => onFieldChange('issueCity', nextCity)}
          seq={values.letterNoSeq}
          code={values.letterNoCode}
          day={values.letterNoDay}
          includeDate={values.letterNoIncludeDate}
          dateFormat={values.letterNoDateFormat}
          separator={values.letterNoSeparator || undefined}
          seqSeparator={values.letterNoSeqSeparator || undefined}
          codeSeparator={values.letterNoCodeSeparator || undefined}
          dateSeparator={values.letterNoDateSeparator || undefined}
          monthSeparator={values.letterNoMonthSeparator || undefined}
          month={values.letterNoMonth}
          year={values.letterNoYear}
          autoParts={effectiveAutoParts}
          error={errors.letterNumber}
          formatCustomized={letterFormatCustomized}
          onOpenFormatSettings={onOpenLetterFormatSettings}
          onSegmentChange={handleSegmentChange}
          onSeparatorChange={handleSeparatorChange}
        />

        <div className="rounded-lg border border-border-base bg-surface-subtle/50 p-3.5 space-y-2">
          <p className="text-xs font-medium text-ink-secondary">
            Template Cepat Pemberitahuan Internal
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                applyNoticeTemplate({
                  typeCode: 'PEMBERITAHUAN_HARI_LIBUR',
                  subject: 'Pemberitahuan Hari Libur Nasional & Cuti Bersama',
                  recipient: 'Seluruh Karyawan PT PMPI',
                  location: 'Seluruh Kantor & Cabang',
                  body: 'Sehubungan dengan datangnya hari libur nasional dan/atau cuti bersama, dengan ini kami memberitahukan jadwal operasional perusahaan sebagai berikut:\n\n1. Hari / Tanggal Libur: [Isi tanggal mulai sampai selesai].\n2. Operasional kantor dan cabang diliburkan sementara selama periode tersebut.\n3. Seluruh karyawan kembali aktif bekerja seperti biasa pada: [Isi hari dan tanggal masuk kerja].\n\nBagi unit operasional atau petugas piket yang tetap dijadwalkan masuk kerja, pengaturan jadwal akan dikoordinasikan langsung oleh atasan masing-masing.',
                })
              }
              className="rounded-md border border-border-base bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-border-strong hover:text-brand transition-colors cursor-pointer"
            >
              Hari Libur / Cuti Bersama
            </button>
            <button
              type="button"
              onClick={() =>
                applyNoticeTemplate({
                  typeCode: 'PEMBERITAHUAN_KEBIJAKAN',
                  subject: 'Pemberitahuan Penyesuaian Jam Kerja Operasional',
                  recipient: 'Seluruh Karyawan PT PMPI',
                  location: 'Seluruh Kantor & Cabang',
                  body: 'Dengan ini kami memberitahukan adanya penyesuaian jam kerja operasional internal perusahaan yang berlaku mulai [Isi tanggal berlaku]:\n\n1. Jam Masuk Kerja: [Isi jam masuk] WIB.\n2. Jam Istirahat: [Isi jam istirahat] WIB.\n3. Jam Pulang Kerja: [Isi jam pulang] WIB.\n\nDimohon seluruh karyawan menyesuaikan jadwal kehadiran dan memastikan serah terima pekerjaan berjalan lancar.',
                })
              }
              className="rounded-md border border-border-base bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-border-strong hover:text-brand transition-colors cursor-pointer"
            >
              Perubahan Jam Kerja
            </button>
            <button
              type="button"
              onClick={() =>
                applyNoticeTemplate({
                  typeCode: 'PEMBERITAHUAN_UMUM_INTERNAL',
                  subject: 'Pemberitahuan Kegiatan Internal Perusahaan',
                  recipient: 'Seluruh Karyawan PT PMPI',
                  location: 'Di Tempat',
                  body: 'Dengan ini kami memberitahukan pelaksanaan kegiatan internal perusahaan dengan rincian sebagai berikut:\n\n1. Nama Kegiatan: [Isi nama kegiatan].\n2. Hari / Tanggal: [Isi hari dan tanggal].\n3. Waktu & Tempat: [Isi waktu dan lokasi pelaksanaan].\n\nDimohon partisipasi aktif dari seluruh karyawan sesuai ketentuan yang telah ditetapkan.',
                })
              }
              className="rounded-md border border-border-base bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-border-strong hover:text-brand transition-colors cursor-pointer"
            >
              Kegiatan Internal
            </button>
          </div>
        </div>

        <FormField
          id="doc-letter-title"
          label="Judul Surat"
          optionalText="Opsional"
          helperText="Kosongkan untuk judul bawaan 'SURAT PEMBERITAHUAN'."
          error={errors.letterTitle}
        >
          <TextInput
            id="doc-letter-title"
            value={values.letterTitle}
            onChange={(event) => onFieldChange('letterTitle', event.target.value)}
            hasError={Boolean(errors.letterTitle)}
            placeholder="SURAT PEMBERITAHUAN"
          />
        </FormField>

        <FormField
          id="doc-letter-subject"
          label="Perihal"
          required
          error={errors.letterSubject}
        >
          <TextInput
            id="doc-letter-subject"
            value={values.letterSubject}
            onChange={(event) => onFieldChange('letterSubject', event.target.value)}
            hasError={Boolean(errors.letterSubject)}
            placeholder="Contoh: Pemberitahuan Hari Libur Nasional & Cuti Bersama"
            required
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="doc-recipient-name"
            label="Kepada Yth. (Penerima Internal)"
            required
            helperText={
              values.broadcastTargetScope === 'specific-employee' && values.fullName ? (
                <button
                  type="button"
                  onClick={() => onFieldChange('recipientName', values.fullName)}
                  className="text-brand font-medium hover:underline cursor-pointer text-left"
                >
                  Gunakan nama karyawan terpilih ({values.fullName})
                </button>
              ) : (
                'Contoh: Seluruh Karyawan PT PMPI / Seluruh Departemen & Cabang.'
              )
            }
            error={errors.recipientName}
          >
            <TextInput
              id="doc-recipient-name"
              value={values.recipientName}
              onChange={(event) => onFieldChange('recipientName', event.target.value)}
              hasError={Boolean(errors.recipientName)}
              placeholder="Contoh: Seluruh Karyawan PT PMPI"
              required
            />
          </FormField>

          <FormField
            id="doc-salutation"
            label="Salam Pembuka"
            optionalText="Opsional"
            helperText="Bawaan: Dengan hormat,"
            error={errors.salutation}
          >
            <TextInput
              id="doc-salutation"
              value={values.salutation}
              onChange={(event) => onFieldChange('salutation', event.target.value)}
              hasError={Boolean(errors.salutation)}
              placeholder="Dengan hormat,"
            />
          </FormField>
        </div>

        <FormField
          id="doc-recipient-address"
          label="Unit / Lokasi Sebaran Internal"
          optionalText="Opsional"
          helperText="Kosongkan untuk mencantumkan 'Di Tempat', misalnya 'Seluruh Kantor & Cabang'."
          error={errors.recipientAddress}
        >
          <TextArea
            id="doc-recipient-address"
            rows={2}
            value={values.recipientAddress}
            onChange={(event) => onFieldChange('recipientAddress', event.target.value)}
            hasError={Boolean(errors.recipientAddress)}
            placeholder="Seluruh Kantor & Cabang"
          />
        </FormField>

        <FormField
          id="doc-body-content"
          label="Isi Surat Pemberitahuan"
          required
          helperText="Gunakan baris kosong antar paragraf, atau awali baris dengan '1. ' / '- ' untuk poin."
          error={errors.bodyContent}
        >
          <TextArea
            id="doc-body-content"
            rows={7}
            value={values.bodyContent}
            onChange={(event) => onFieldChange('bodyContent', event.target.value)}
            hasError={Boolean(errors.bodyContent)}
            required
          />
        </FormField>

        <FormField
          id="doc-closing-content"
          label="Kalimat Penutup"
          optionalText="Opsional"
          helperText="Kosongkan untuk kalimat penutup standar resmi perusahaan."
          error={errors.closingContent}
        >
          <TextArea
            id="doc-closing-content"
            rows={2}
            value={values.closingContent}
            onChange={(event) => onFieldChange('closingContent', event.target.value)}
            hasError={Boolean(errors.closingContent)}
          />
        </FormField>
      </>
    );
  }

  if (category === 'form-checklist') {
    const items = mergeFormChecklistItems(values.checklistItems);
    const { checkedCount, totalCount } = countCheckedFormChecklistItems(items);

    return (
      <>
        <div className="max-w-sm">
          <FormField
            id="doc-join-date"
            label="Bergabung Pada"
            required
            helperText="Otomatis mengikuti tanggal bergabung karyawan dari Database Karyawan, dapat disesuaikan bila perlu."
            error={errors.joinDate}
          >
            <TextInput
              id="doc-join-date"
              name="joinDate"
              type="date"
              value={values.joinDate}
              onChange={(event) => onFieldChange('joinDate', event.target.value)}
              hasError={Boolean(errors.joinDate)}
              className="min-h-[44px] tabular-nums"
              required
            />
          </FormField>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium text-ink">
                Daftar Kelengkapan Dokumen
              </h3>
              <p className="text-xs text-ink-secondary tabular-nums">
                Tercentang {checkedCount} dari {totalCount} dokumen
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleAllChecklist?.(true)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-border-base bg-surface text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer"
              >
                Centang Semua
              </button>
              <button
                type="button"
                onClick={() => onToggleAllChecklist?.(false)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-border-base bg-surface text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer"
              >
                Kosongkan
              </button>
            </div>
          </div>

          <div className="overflow-x-auto overflow-y-hidden rounded-lg border border-border-base bg-surface">
            <table
              className="w-full border-collapse text-sm"
              aria-label="Tabel Form Checklist kelengkapan dokumen karyawan"
            >
              <thead>
                <tr className="border-b border-[#1d4ed8] bg-[#1d4ed8] text-xs font-semibold text-white">
                  <th scope="col" className="w-7 sm:w-10 px-1.5 sm:px-2.5 py-2.5 text-center">
                    No
                  </th>
                  <th scope="col" className="px-2 sm:px-3 py-2.5 text-left">
                    Dokumen
                  </th>
                  <th scope="col" className="w-14 sm:w-20 px-1 sm:px-2 py-2.5 text-center">
                    Checklist
                  </th>
                  <th scope="col" className="w-[44%] sm:w-[50%] px-2 sm:px-3 py-2.5 text-left">
                    Keterangan
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-base">
                {items.map((item, idx) => {
                  const checkboxId = `checklist-check-${item.code}`;
                  const noteId = `checklist-note-${item.code}`;
                  return (
                    <tr
                      key={item.code}
                      className="hover:bg-surface-subtle/50 transition-colors duration-150"
                    >
                      <td className="px-1.5 sm:px-2.5 py-2 text-center text-xs text-ink-muted tabular-nums align-middle">
                        {idx + 1}
                      </td>
                      <td className="px-2 sm:px-3 py-2 align-middle">
                        <label
                          htmlFor={checkboxId}
                          className="text-xs sm:text-sm text-ink font-medium cursor-pointer block leading-snug"
                        >
                          {item.label}
                        </label>
                      </td>
                      <td className="px-1 sm:px-2 py-1 text-center align-middle">
                        <label
                          htmlFor={checkboxId}
                          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] cursor-pointer"
                        >
                          <input
                            id={checkboxId}
                            type="checkbox"
                            checked={item.checked}
                            aria-label={`Checklist ${item.label}`}
                            onChange={(event) =>
                              onChecklistItemChange?.(item.code, {
                                checked: event.target.checked,
                              })
                            }
                            className="w-4 h-4 rounded border-border-strong accent-brand cursor-pointer"
                          />
                        </label>
                      </td>
                      <td className="px-1.5 sm:px-2.5 py-1.5 align-middle">
                        <TextInput
                          id={noteId}
                          value={item.note ?? ''}
                          aria-label={`Keterangan ${item.label}`}
                          placeholder="Catatan..."
                          onChange={(event) =>
                            onChecklistItemChange?.(item.code, {
                              note: event.target.value,
                            })
                          }
                          className="min-h-[38px] !px-2 sm:!px-3 text-xs sm:text-sm"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-border-base bg-surface-subtle px-4 py-3 text-xs text-ink-secondary leading-relaxed">
          Format PDF Form Checklist dicetak dalam tata letak kotak-kotak 4 formulir per 1 lembar
          kertas A4 agar siap digunting atau diarsipkan per karyawan.
        </div>
      </>
    );
  }

  if (category === 'checklist-interview') {
    return (
      <InterviewChecklistContextFields
        values={values}
        errors={errors}
        onFieldChange={onFieldChange}
      />
    );
  }

  if (category === 'checklist-daily') {
    return (
      <DailyChecklistFields
        values={values}
        errors={errors}
        workWeek={workWeek}
        holidays={holidays}
        onFieldChange={onFieldChange}
      />
    );
  }

  if (category === 'notulensi') {
    return (
      <NotulensiFields
        values={values}
        errors={errors}
        employees={employees}
        onFieldChange={onFieldChange}
      />
    );
  }

  if (category === 'daily-report') {
    return (
      <DailyReportFields
        values={values}
        errors={errors}
        workWeek={workWeek}
        holidays={holidays}
        existingDocuments={existingDocuments}
        onFieldChange={onFieldChange}
        onPatchFields={onPatchFields}
      />
    );
  }

  return null;
}
