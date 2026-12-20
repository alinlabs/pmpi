import { Trash2 } from 'lucide-react';
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import type { OfficialLetterNumberParts } from '../../features/documents/hrga-letter-number';
import {
  SURAT_TEGURAN_CONFIRMATION_DEADLINE_PRESETS,
  SURAT_TEGURAN_PRIOR_SP_OPTIONS,
  SURAT_TEGURAN_VALIDITY_PRESETS,
  type SuratTeguranPriorSpLevel,
} from '../../features/documents/hrga-summon-helpers';
import {
  buildSuratTeguranTemplateSummary,
  calculateLateMinutesFromTimes,
  createEmptyTeguranIncidentRow,
  getSuratTeguranTemplateMeta,
  resolveSuratTeguranPrimaryIncidentDate,
  sanitizeSuratTeguranIncidentEntries,
  summarizeSuratTeguranEntries,
  SURAT_TEGURAN_TEMPLATES,
  type SuratTeguranIncidentDraftRow,
  type SuratTeguranTemplateCode,
} from '../../features/documents/surat-teguran-helpers';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';
import {
  LetterNumberSegmentedInput,
  type LetterNumberSegmentKey,
} from './letter-number-input';

export interface SuratTeguranCoreFieldsProps {
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  autoParts: OfficialLetterNumberParts;
  letterFormatCustomized?: boolean;
  onOpenFormatSettings?: () => void;
  onSegmentChange: (segment: LetterNumberSegmentKey, value: string) => void;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
}

export interface SuratTeguranAdditionalCardsProps {
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
}

function isAutoSummaryText(text: string): boolean {
  const clean = text.trim();
  if (!clean) return true;
  return /^Tercatat\s+(melakukan\s+keterlambatan|tidak\s+masuk\s+kerja|ketidaksesuaian\s+(pelaksanaan\s+Standar|kedisiplinan\s+kerja))/.test(
    clean,
  );
}

function resolveTeguranDraftRows(values: DocumentFormValues): SuratTeguranIncidentDraftRow[] {
  const scheduleTime = values.teguranScheduleTime || '08:00';
  return values.teguranIncidentEntries.length > 0
    ? values.teguranIncidentEntries
    : [
        createEmptyTeguranIncidentRow(
          'stg-1',
          scheduleTime,
          values.incidentDate || '',
        ),
      ];
}

export function SuratTeguranCoreFields({
  values,
  errors,
  autoParts,
  letterFormatCustomized = false,
  onOpenFormatSettings,
  onSegmentChange,
  onFieldChange,
}: SuratTeguranCoreFieldsProps) {
  const activeTemplate = values.teguranTemplate ?? 'UMUM';
  const activeTemplateMeta = getSuratTeguranTemplateMeta(activeTemplate);
  const scheduleTime = values.teguranScheduleTime || '08:00';
  const incidentRows = resolveTeguranDraftRows(values);
  const sanitizedEntries = sanitizeSuratTeguranIncidentEntries(
    incidentRows,
    activeTemplate,
  );
  const entryStats = summarizeSuratTeguranEntries(sanitizedEntries);

  const handleSelectTemplate = (nextCode: SuratTeguranTemplateCode) => {
    const nextMeta = getSuratTeguranTemplateMeta(nextCode);
    const currentMeta = getSuratTeguranTemplateMeta(activeTemplate);
    onFieldChange('teguranTemplate', nextCode);
    onFieldChange('teguranIncludeAttachment', nextMeta.defaultIncludeAttachment);

    const normalizedRows =
      nextCode === 'KETERLAMBATAN'
        ? incidentRows.map((row) => {
            const effSched = row.scheduledTime || scheduleTime;
            const computed = calculateLateMinutesFromTimes(effSched, row.actualTime);
            return {
              ...row,
              scheduledTime: effSched,
              lateMinutes: computed !== null ? String(computed) : '',
            };
          })
        : incidentRows;
    if (nextCode === 'KETERLAMBATAN') {
      onFieldChange('teguranIncidentEntries', normalizedRows);
    }

    if (
      !values.ruleReference.trim() ||
      values.ruleReference.trim() === currentMeta.ruleReference
    ) {
      onFieldChange('ruleReference', nextMeta.ruleReference);
    }
    if (
      !values.correctiveExpectation.trim() ||
      values.correctiveExpectation.trim() === currentMeta.correctiveExpectation
    ) {
      onFieldChange('correctiveExpectation', nextMeta.correctiveExpectation);
    }

    const nextStats = summarizeSuratTeguranEntries(
      sanitizeSuratTeguranIncidentEntries(normalizedRows, nextCode),
    );
    const nextAutoSummary = buildSuratTeguranTemplateSummary(
      nextCode,
      nextStats.count,
      nextStats.totalLateMinutes,
    );
    if (isAutoSummaryText(values.violationSummary)) {
      onFieldChange('violationSummary', nextAutoSummary);
    }
  };

  const handleApplyAutoSummary = () => {
    const nextText = buildSuratTeguranTemplateSummary(
      activeTemplate,
      entryStats.count,
      entryStats.totalLateMinutes,
    );
    if (nextText) {
      onFieldChange('violationSummary', nextText);
    }
  };

  return (
    <>
      <LetterNumberSegmentedInput
        idPrefix="doc-letter-number"
        label="Nomor Surat Teguran"
        seq={values.letterNoSeq}
        code={values.letterNoCode}
        day={values.letterNoDay}
        includeDate={values.letterNoIncludeDate}
        dateFormat={values.letterNoDateFormat}
        separator={values.letterNoSeparator || undefined}
        month={values.letterNoMonth}
        year={values.letterNoYear}
        autoParts={autoParts}
        error={errors.letterNumber}
        formatCustomized={letterFormatCustomized}
        onOpenFormatSettings={onOpenFormatSettings}
        onSegmentChange={onSegmentChange}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          id="doc-request-date"
          label="Tanggal Terbit Surat Teguran"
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
            className="tabular-nums"
            required
          />
        </FormField>

        <FormField
          id="doc-prior-sp-level"
          label="Riwayat SP & Eskalasi Periode Berikutnya"
          optionalText="Opsional"
          helperText="Surat teguran bersifat bertempo sebelum SP. Jika tidak ada perubahan pada periode berikutnya, dijatuhkan SP sesuai riwayat SP sebelumnya."
          error={errors.priorSpLevel}
        >
          <SelectInput
            id="doc-prior-sp-level"
            value={values.priorSpLevel}
            onChange={(event) =>
              onFieldChange(
                'priorSpLevel',
                event.target.value as '' | SuratTeguranPriorSpLevel,
              )
            }
            hasError={Boolean(errors.priorSpLevel)}
            placeholder="Sesuai riwayat SP karyawan (Otomatis)"
            searchPlaceholder=""
          >
            <option value="">
              Umum (Belum SP → SP 1; Sudah SP 1 → SP 2)
            </option>
            {SURAT_TEGURAN_PRIOR_SP_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectInput>
        </FormField>
      </div>

      <FormField
        id="doc-teguran-template"
        label="Template Jenis Teguran"
        helperText={activeTemplateMeta.shortDescription}
      >
        <SelectInput
          id="doc-teguran-template"
          name="teguranTemplate"
          value={activeTemplate}
          onValueChange={(next) =>
            handleSelectTemplate(next as SuratTeguranTemplateCode)
          }
          options={SURAT_TEGURAN_TEMPLATES.map((tpl) => ({
            value: tpl.code,
            label: tpl.label,
            keywords: tpl.shortDescription,
          }))}
          placeholder="Pilih template jenis teguran"
          searchPlaceholder="Cari template jenis teguran..."
        />
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          id="doc-validity-period"
          label="Masa Evaluasi / Tempo Surat"
          optionalText="Opsional"
          helperText="Pilih periode evaluasi atau ketik durasi khusus (bawaan: periode evaluasi selanjutnya)."
          error={errors.validityPeriod}
        >
          <SelectInput
            id="doc-validity-period"
            name="validityPeriod"
            value={values.validityPeriod}
            allowCustomValue
            onValueChange={(next) => onFieldChange('validityPeriod', next)}
            hasError={Boolean(errors.validityPeriod)}
            placeholder="Periode evaluasi selanjutnya (mulai cutoff bulan depan)"
            searchPlaceholder="Pilih masa evaluasi atau ketik durasi khusus..."
          >
            <option value="">
              Bawaan (Periode evaluasi selanjutnya / cutoff bulan depan)
            </option>
            {SURAT_TEGURAN_VALIDITY_PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {preset}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField
          id="doc-rule-reference"
          label="Dasar Ketentuan / SOP"
          optionalText="Opsional"
          helperText="Misalnya Peraturan Perusahaan atau SOP terkait."
          error={errors.ruleReference}
        >
          <TextInput
            id="doc-rule-reference"
            value={values.ruleReference}
            onChange={(event) => onFieldChange('ruleReference', event.target.value)}
            hasError={Boolean(errors.ruleReference)}
            placeholder="Contoh: Tata Tertib Kerja Pasal 4"
          />
        </FormField>
      </div>

      <FormField
        id="doc-violation-summary"
        label="Ringkasan Pelanggaran / Pokok Surat (Halaman 1)"
        required
        helperText={
          values.teguranIncludeAttachment
            ? 'Cukup ringkasan pelanggaran untuk Halaman 1; rincian tanggal lengkap otomatis dicetak pada Lampiran.'
            : 'Jelaskan fakta kejadian atau ketidaksesuaian disiplin secara objektif.'
        }
        labelAction={
          activeTemplate !== 'UMUM' ? (
            <button
              type="button"
              onClick={handleApplyAutoSummary}
              className="text-xs font-medium text-brand hover:underline cursor-pointer text-right"
            >
              Perbarui ringkasan otomatis dari daftar tanggal
            </button>
          ) : undefined
        }
        error={errors.violationSummary}
      >
        <TextArea
          id="doc-violation-summary"
          rows={3}
          value={values.violationSummary}
          onChange={(event) => onFieldChange('violationSummary', event.target.value)}
          hasError={Boolean(errors.violationSummary)}
          required
        />
      </FormField>

      <FormField
        id="doc-corrective-expectation"
        label="Arahan Perbaikan & Tindak Lanjut"
        optionalText="Opsional"
        helperText="Kosongkan untuk memakai arahan pembinaan standar perusahaan."
        error={errors.correctiveExpectation}
      >
        <TextArea
          id="doc-corrective-expectation"
          rows={2}
          value={values.correctiveExpectation}
          onChange={(event) => onFieldChange('correctiveExpectation', event.target.value)}
          hasError={Boolean(errors.correctiveExpectation)}
        />
      </FormField>

      <FormField
        id="doc-confirmation-deadline"
        label="Tenggat Waktu Konfirmasi (Atasan Langsung & HRGA)"
        required
        helperText="Karyawan wajib konfirmasi ke Atasan Langsung & HRGA sesuai tenggat ini (pilih atau ketik khusus)."
        error={errors.confirmationDeadline}
      >
        <SelectInput
          id="doc-confirmation-deadline"
          name="confirmationDeadline"
          value={values.confirmationDeadline}
          allowCustomValue
          required
          onValueChange={(next) => onFieldChange('confirmationDeadline', next)}
          hasError={Boolean(errors.confirmationDeadline)}
          placeholder="Pilih tenggat waktu konfirmasi"
          searchPlaceholder="Pilih tenggat waktu atau ketik khusus..."
          options={SURAT_TEGURAN_CONFIRMATION_DEADLINE_PRESETS.map((preset) => ({
            value: preset.value,
            label: preset.value,
            keywords: `${preset.label} ${preset.value}`,
          }))}
        />
      </FormField>
    </>
  );
}

export function SuratTeguranAdditionalCards({
  values,
  errors,
  onFieldChange,
}: SuratTeguranAdditionalCardsProps) {
  const activeTemplate = values.teguranTemplate ?? 'UMUM';
  const isLateTemplate = activeTemplate === 'KETERLAMBATAN';
  const scheduleTime = values.teguranScheduleTime || '08:00';
  const incidentRows = resolveTeguranDraftRows(values);
  const sanitizedEntries = sanitizeSuratTeguranIncidentEntries(
    incidentRows,
    activeTemplate,
  );
  const entryStats = summarizeSuratTeguranEntries(sanitizedEntries);

  const syncRows = (nextRows: SuratTeguranIncidentDraftRow[]) => {
    const nextSanitized = sanitizeSuratTeguranIncidentEntries(
      nextRows,
      activeTemplate,
    );
    const nextStats = summarizeSuratTeguranEntries(nextSanitized);
    const nextPrimaryDate = resolveSuratTeguranPrimaryIncidentDate(
      nextSanitized,
      nextRows.find((r) => r.date.trim())?.date.trim() || '',
    );
    onFieldChange('teguranIncidentEntries', nextRows);
    onFieldChange('incidentDate', nextPrimaryDate);
    if (isAutoSummaryText(values.violationSummary)) {
      const autoText = buildSuratTeguranTemplateSummary(
        activeTemplate,
        nextStats.count,
        nextStats.totalLateMinutes,
      );
      if (autoText) {
        onFieldChange('violationSummary', autoText);
      }
    }
  };

  const handleScheduleTimeChange = (nextSched: string) => {
    const prevSched = scheduleTime;
    onFieldChange('teguranScheduleTime', nextSched);
    const updatedRows = incidentRows.map((row) => {
      const effectiveSched =
        !row.scheduledTime || row.scheduledTime === prevSched
          ? nextSched
          : row.scheduledTime;
      const computedLate =
        row.actualTime && effectiveSched
          ? calculateLateMinutesFromTimes(effectiveSched, row.actualTime)
          : null;
      return {
        ...row,
        scheduledTime: effectiveSched,
        lateMinutes: computedLate !== null ? String(computedLate) : '',
      };
    });
    syncRows(updatedRows);
  };

  const handleRowChange = (
    rowId: string,
    patch: Partial<SuratTeguranIncidentDraftRow>,
  ) => {
    const updatedRows = incidentRows.map((row) => {
      if (row.id !== rowId) return row;
      const merged: SuratTeguranIncidentDraftRow = {
        ...row,
        ...patch,
        scheduledTime: row.scheduledTime || scheduleTime,
      };
      if (isLateTemplate) {
        const computed = calculateLateMinutesFromTimes(
          merged.scheduledTime || scheduleTime,
          merged.actualTime,
        );
        merged.lateMinutes = computed !== null ? String(computed) : '';
      }
      return merged;
    });
    syncRows(updatedRows);
  };

  const handleAddRow = () => {
    const nextId = `stg-${Date.now()}-${incidentRows.length + 1}`;
    syncRows([
      ...incidentRows,
      createEmptyTeguranIncidentRow(nextId, scheduleTime),
    ]);
  };

  const handleRemoveRow = (rowId: string) => {
    if (incidentRows.length <= 1) return;
    syncRows(incidentRows.filter((row) => row.id !== rowId));
  };

  return (
    <>
      <FormSectionCard
        as="fieldset"
        title="Isi & Lampiran Kejadian Teguran"
        headerExtra={
          <>
            {entryStats.count > 0 ? (
              <span
                data-testid="teguran-incident-counter"
                className="text-xs font-medium text-ink-secondary tabular-nums"
              >
                {entryStats.count} tanggal
                {isLateTemplate && entryStats.totalLateMinutes > 0
                  ? ` · Total ${entryStats.totalLateMinutes} menit`
                  : ''}
              </span>
            ) : null}
            {isLateTemplate ? (
              <div
                data-testid="teguran-schedule-time-group"
                className="flex items-center gap-2"
              >
                <label
                  htmlFor="doc-teguran-schedule-time"
                  className="text-xs font-medium text-ink-secondary whitespace-nowrap shrink-0"
                >
                  Jadwal Masuk
                </label>
                <div className="w-[128px] shrink-0">
                  <TextInput
                    id="doc-teguran-schedule-time"
                    type="time"
                    value={scheduleTime}
                    onChange={(event) => handleScheduleTimeChange(event.target.value)}
                    className="!min-h-[38px] !py-1.5 text-xs tabular-nums"
                  />
                </div>
              </div>
            ) : null}
            <button
              type="button"
              data-testid="teguran-add-date"
              onClick={handleAddRow}
              className="min-h-[38px] px-3 py-1.5 rounded-md border border-brand bg-surface text-xs font-medium text-brand hover:bg-brand/5 transition-colors cursor-pointer shrink-0"
            >
              + Tambah Tanggal
            </button>
          </>
        }
      >

        <div
          data-testid="teguran-incident-list"
          className={
            isLateTemplate
              ? 'grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-3.5'
              : 'divide-y divide-border-base/70'
          }
        >
          {incidentRows.map((row, index) => {
            const isPrimaryRow = index === 0;
            const hasMultipleRows = incidentRows.length > 1;
            const isTrailingOddLateRow =
              isLateTemplate &&
              incidentRows.length % 2 === 1 &&
              index === incidentRows.length - 1;

            if (isLateTemplate) {
              return (
                <div
                  key={row.id}
                  data-testid={`teguran-incident-row-${index}`}
                  className={[
                    isTrailingOddLateRow ? 'lg:col-span-2' : '',
                    'grid items-end',
                    hasMultipleRows
                      ? isTrailingOddLateRow
                        ? 'grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2'
                        : 'grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1.5fr)_minmax(0,0.85fr)_auto] gap-2'
                      : 'grid-cols-1 sm:grid-cols-2 gap-3',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div
                    className={
                      hasMultipleRows ? 'col-span-2 sm:col-span-1 min-w-0' : 'min-w-0'
                    }
                  >
                    <label
                      htmlFor={
                        isPrimaryRow ? 'doc-incident-date' : `doc-incident-date-${index}`
                      }
                      className="mb-1 block text-xs font-medium text-ink-secondary"
                    >
                      {isPrimaryRow ? 'Tanggal 1 (Utama)' : `Tanggal ${index + 1}`}
                      {isPrimaryRow ? <span className="text-danger"> *</span> : null}
                    </label>
                    <TextInput
                      id={
                        isPrimaryRow ? 'doc-incident-date' : `doc-incident-date-${index}`
                      }
                      type="date"
                      value={row.date}
                      onChange={(event) =>
                        handleRowChange(row.id, { date: event.target.value })
                      }
                      hasError={isPrimaryRow && Boolean(errors.incidentDate)}
                      className="tabular-nums"
                      required={isPrimaryRow}
                    />
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor={`doc-incident-time-${index}`}
                      className="mb-1 block text-xs font-medium text-ink-secondary"
                    >
                      Jam Hadir
                    </label>
                    <TextInput
                      id={`doc-incident-time-${index}`}
                      type="time"
                      value={row.actualTime}
                      onChange={(event) =>
                        handleRowChange(row.id, { actualTime: event.target.value })
                      }
                      className="tabular-nums"
                    />
                  </div>

                  {hasMultipleRows ? (
                    <button
                      type="button"
                      data-testid={`teguran-remove-date-${index}`}
                      aria-label={`Hapus tanggal baris ${index + 1}`}
                      title={`Hapus tanggal ${index + 1}`}
                      onClick={() => handleRemoveRow(row.id)}
                      className="inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-lg border border-border-base bg-surface text-danger hover:bg-danger-soft hover:border-danger/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              );
            }

            return (
              <div
                key={row.id}
                data-testid={`teguran-incident-row-${index}`}
                className="py-3 first:pt-1 last:pb-1 grid grid-cols-1 gap-3 items-end md:grid-cols-[1.15fr_0.75fr_1.9fr_auto]"
              >
                <div>
                  <label
                    htmlFor={isPrimaryRow ? 'doc-incident-date' : `doc-incident-date-${index}`}
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    {isPrimaryRow ? 'Tanggal 1 (Utama)' : `Tanggal ${index + 1}`}
                    {isPrimaryRow ? <span className="text-danger"> *</span> : null}
                  </label>
                  <TextInput
                    id={isPrimaryRow ? 'doc-incident-date' : `doc-incident-date-${index}`}
                    type="date"
                    value={row.date}
                    onChange={(event) =>
                      handleRowChange(row.id, { date: event.target.value })
                    }
                    hasError={isPrimaryRow && Boolean(errors.incidentDate)}
                    className="tabular-nums"
                    required={isPrimaryRow}
                  />
                </div>

                <div>
                  <label
                    htmlFor={`doc-incident-time-${index}`}
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Waktu (Opsional)
                  </label>
                  <TextInput
                    id={`doc-incident-time-${index}`}
                    type="time"
                    value={row.actualTime}
                    onChange={(event) =>
                      handleRowChange(row.id, { actualTime: event.target.value })
                    }
                    className="tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`doc-incident-note-${index}`}
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Keterangan
                  </label>
                  <TextInput
                    id={`doc-incident-note-${index}`}
                    value={row.note}
                    placeholder="Catatan singkat kejadian"
                    onChange={(event) =>
                      handleRowChange(row.id, { note: event.target.value })
                    }
                  />
                </div>

                {hasMultipleRows ? (
                  <button
                    type="button"
                    data-testid={`teguran-remove-date-${index}`}
                    aria-label={`Hapus tanggal baris ${index + 1}`}
                    title={`Hapus tanggal ${index + 1}`}
                    onClick={() => handleRemoveRow(row.id)}
                    className="inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-lg border border-border-base bg-surface text-danger hover:bg-danger-soft hover:border-danger/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <div className="hidden md:block" />
                )}
              </div>
            );
          })}
        </div>

        {errors.incidentDate ? (
          <p role="alert" className="text-xs font-medium text-danger-text">
            {errors.incidentDate}
          </p>
        ) : null}

        <label
          htmlFor="doc-teguran-include-attachment"
          className="flex items-start gap-2.5 pt-3 border-t border-border-base/70 cursor-pointer"
        >
          <input
            id="doc-teguran-include-attachment"
            type="checkbox"
            checked={values.teguranIncludeAttachment}
            onChange={(event) =>
              onFieldChange('teguranIncludeAttachment', event.target.checked)
            }
            className="mt-0.5 h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
          />
          <span className="text-xs text-ink-secondary leading-relaxed">
            <strong className="font-semibold text-ink">
              Sertakan Lampiran Rincian Kejadian (Halaman 2 PDF)
            </strong>{' '}
            — Halaman 1 menampilkan ringkasan pokok teguran, sedangkan seluruh{' '}
            {isLateTemplate
              ? 'tabel tanggal & rincian jam keterlambatan'
              : 'tabel tanggal & keterangan'}{' '}
            dicetak resmi pada Halaman Lampiran.
          </span>
        </label>
      </FormSectionCard>
    </>
  );
}
