import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from '../../components/form-field';
import type { SubmissionSubtype } from '../../data/schemas/submission-type-schema';
import type { OfficialLetterNumberParts } from '../../features/documents/hrga-letter-number';
import {
  DEFAULT_SP_HRGA_GUIDANCE_TEXT,
  DEFAULT_SP_HRGA_VALIDITY_PERIOD,
  resolveSpHrgaLevelMeta,
  resolveSpHrgaRulePreset,
  SP_HRGA_RULE_PRESETS,
  SP_HRGA_VALIDITY_PRESETS,
  type SpHrgaRulePresetCode,
} from '../../features/documents/surat-peringatan-hrga-helpers';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';
import {
  LetterNumberSegmentedInput,
  type LetterNumberSegmentKey,
} from './letter-number-input';

export interface SuratPeringatanHrgaCoreFieldsProps {
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  subtypes: readonly SubmissionSubtype[];
  autoParts: OfficialLetterNumberParts;
  letterFormatCustomized?: boolean;
  onOpenFormatSettings?: () => void;
  onSegmentChange: (segment: LetterNumberSegmentKey, value: string) => void;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
}

export function SuratPeringatanHrgaCoreFields({
  values,
  errors,
  subtypes,
  autoParts,
  letterFormatCustomized = false,
  onOpenFormatSettings,
  onSegmentChange,
  onFieldChange,
}: SuratPeringatanHrgaCoreFieldsProps) {
  const spLevelMeta = resolveSpHrgaLevelMeta(values.typeCode);
  const activePresetCode = values.rulePreset || 'PP_26_1U';

  function handleRulePresetChange(nextCode: string) {
    const presetCode = (nextCode || 'CUSTOM') as SpHrgaRulePresetCode;
    const prevPreset = resolveSpHrgaRulePreset(values.rulePreset);
    onFieldChange('rulePreset', presetCode);

    if (presetCode === 'CUSTOM') {
      return;
    }

    const nextPreset = resolveSpHrgaRulePreset(presetCode);
    if (!nextPreset) return;

    const shouldReplaceRef =
      !values.ruleReference.trim() ||
      values.ruleReference.trim() === (prevPreset?.reference ?? '');
    const shouldReplaceQuote =
      !values.ruleQuote.trim() ||
      values.ruleQuote.trim() === (prevPreset?.quote ?? '');

    if (shouldReplaceRef || prevPreset?.code !== presetCode) {
      onFieldChange('ruleReference', nextPreset.reference);
    }
    if (shouldReplaceQuote || prevPreset?.code !== presetCode) {
      onFieldChange('ruleQuote', nextPreset.quote);
    }
  }

  return (
    <div className="space-y-4">
      <LetterNumberSegmentedInput
        idPrefix="doc-letter-number"
        label="Nomor Surat Peringatan"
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
        autoParts={autoParts}
        error={errors.letterNumber}
        formatCustomized={letterFormatCustomized}
        onOpenFormatSettings={onOpenFormatSettings}
        onSegmentChange={onSegmentChange}
        onSeparatorChange={(key, nextValue) => {
          const map = {
            seqSeparator: 'letterNoSeqSeparator',
            codeSeparator: 'letterNoCodeSeparator',
            dateSeparator: 'letterNoDateSeparator',
            monthSeparator: 'letterNoMonthSeparator',
          } as const;
          onFieldChange(map[key], nextValue);
        }}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          id="doc-type"
          label="Tingkat Surat Peringatan (SP)"
          required
          error={errors.typeCode}
        >
          <SelectInput
            id="doc-type"
            name="typeCode"
            value={values.typeCode}
            onChange={(event) => onFieldChange('typeCode', event.target.value)}
            hasError={Boolean(errors.typeCode)}
            placeholder=""
            searchPlaceholder="Cari tingkat SP..."
            required
          >
            <option value="" disabled />
            {subtypes.map((subtype) => (
              <option key={subtype.code} value={subtype.code}>
                {subtype.label}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField
          id="doc-request-date"
          label="Tanggal Surat Peringatan"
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
      </div>

      <div className="rounded-lg border border-border-base bg-surface-subtle/50 p-4 space-y-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-ink uppercase tracking-wide">
            Identitas Tertuju pada Surat (Dapat Disesuaikan)
          </p>
          <p className="text-xs text-ink-secondary">
            Terisi otomatis saat memilih karyawan, dan tetap dapat diubah sesuai format cetak surat.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FormField
            id="doc-sp-recipient-name"
            label="Saudara/Saudari"
            optionalText="Opsional"
            error={errors.recipientNameOverride}
          >
            <TextInput
              id="doc-sp-recipient-name"
              value={values.recipientNameOverride}
              onChange={(event) =>
                onFieldChange('recipientNameOverride', event.target.value)
              }
              hasError={Boolean(errors.recipientNameOverride)}
              placeholder={
                values.fullName ? values.fullName.toUpperCase() : 'NAMA KARYAWAN'
              }
            />
          </FormField>

          <FormField
            id="doc-sp-recipient-nik"
            label="NIK"
            optionalText="Opsional"
            error={errors.recipientNik}
          >
            <TextInput
              id="doc-sp-recipient-nik"
              value={values.recipientNik}
              onChange={(event) => onFieldChange('recipientNik', event.target.value)}
              hasError={Boolean(errors.recipientNik)}
              placeholder={values.employeeNumber || '151230003'}
              className="tabular-nums"
            />
          </FormField>

          <FormField
            id="doc-sp-recipient-section"
            label="Bagian"
            optionalText="Opsional"
            error={errors.recipientSection}
          >
            <TextInput
              id="doc-sp-recipient-section"
              value={values.recipientSection}
              onChange={(event) =>
                onFieldChange('recipientSection', event.target.value)
              }
              hasError={Boolean(errors.recipientSection)}
              placeholder={
                values.department ? values.department.toUpperCase() : 'BAGIAN / DIVISI'
              }
            />
          </FormField>
        </div>
      </div>

      <FormField
        id="doc-sp-chronology"
        label="Kronologi Kesalahan"
        required
        helperText="Paragraf menjorok ke dalam otomatis. Pisahkan beberapa paragraf dengan baris kosong, dan apit kata dengan *tanda bintang* untuk cetak miring (contoh: *customer*)."
        error={errors.chronology}
      >
        <TextArea
          id="doc-sp-chronology"
          rows={4}
          value={values.chronology}
          onChange={(event) => onFieldChange('chronology', event.target.value)}
          hasError={Boolean(errors.chronology)}
          placeholder="Contoh: Ybs tidak melakukan target kunjungan toko yang ditentukan oleh perusahaan, yaitu kunjungan 15 toko setiap harinya."
          required
        />
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          id="doc-sp-violation-basis"
          label="Dasar Pelanggaran (atas ...)"
          required
          helperText="Melengkapi kalimat: “...menerbitkan Surat Peringatan ... kepada Saudara/i atas [isi di sini], sebagaimana mengacu pada...”"
          error={errors.violationBasis}
        >
          <TextInput
            id="doc-sp-violation-basis"
            value={values.violationBasis}
            onChange={(event) => onFieldChange('violationBasis', event.target.value)}
            hasError={Boolean(errors.violationBasis)}
            placeholder="Contoh: ketidakcapaian target kunjungan toko per harinya"
            required
          />
        </FormField>

        <FormField
          id="doc-sp-label-override"
          label="Sebutan SP dalam Kalimat"
          optionalText="Opsional"
          helperText={`Kosongkan untuk memakai otomatis: ${spLevelMeta.proseLabel}`}
          error={errors.spLabelOverride}
        >
          <TextInput
            id="doc-sp-label-override"
            value={values.spLabelOverride}
            onChange={(event) => onFieldChange('spLabelOverride', event.target.value)}
            hasError={Boolean(errors.spLabelOverride)}
            placeholder={spLevelMeta.proseLabel}
          />
        </FormField>
      </div>

      <div className="rounded-lg border border-border-base bg-surface-subtle/50 p-4 space-y-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-ink uppercase tracking-wide">
            Acuan Peraturan Perusahaan
          </p>
          <p className="text-xs text-ink-secondary">
            Pilih template pasal Peraturan Perusahaan atau ubah pasal dan kutipannya secara manual.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            id="doc-sp-rule-preset"
            label="Template Pasal Peraturan Perusahaan"
            optionalText="Opsional"
          >
            <SelectInput
              id="doc-sp-rule-preset"
              name="rulePreset"
              value={activePresetCode}
              onChange={(event) => handleRulePresetChange(event.target.value)}
              placeholder=""
              searchPlaceholder="Pilih template pasal..."
            >
              {SP_HRGA_RULE_PRESETS.map((preset) => (
                <option key={preset.code} value={preset.code}>
                  {preset.label}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id="doc-sp-rule-reference"
            label="Pasal Peraturan Perusahaan"
            required
            error={errors.ruleReference}
          >
            <TextInput
              id="doc-sp-rule-reference"
              value={values.ruleReference}
              onChange={(event) => onFieldChange('ruleReference', event.target.value)}
              hasError={Boolean(errors.ruleReference)}
              placeholder="Contoh: Pasal 26 ayat 1U"
              required
            />
          </FormField>
        </div>

        <FormField
          id="doc-sp-rule-quote"
          label="Kutipan Isi Pasal Peraturan Perusahaan"
          optionalText="Opsional"
          helperText="Dicetak miring di dalam tanda kutip (*“...”*). Kosongkan bila tidak perlu menyertakan kutipan."
          error={errors.ruleQuote}
        >
          <TextArea
            id="doc-sp-rule-quote"
            rows={2}
            value={values.ruleQuote}
            onChange={(event) => onFieldChange('ruleQuote', event.target.value)}
            hasError={Boolean(errors.ruleQuote)}
            placeholder="Isi kutipan pasal Peraturan Perusahaan..."
          />
        </FormField>
      </div>

      <FormField
        id="doc-sp-guidance-text"
        label="Paragraf Harapan & Ketentuan Tindak Lanjut"
        optionalText="Opsional"
        helperText="Dapat disesuaikan manual; bila dikosongkan akan memakai redaksi standar perusahaan."
        error={errors.guidanceText}
      >
        <TextArea
          id="doc-sp-guidance-text"
          rows={3}
          value={values.guidanceText}
          onChange={(event) => onFieldChange('guidanceText', event.target.value)}
          hasError={Boolean(errors.guidanceText)}
          placeholder={DEFAULT_SP_HRGA_GUIDANCE_TEXT}
        />
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField
          id="doc-sp-validity-period"
          label="Masa Berlaku Surat Peringatan"
          optionalText="Opsional"
          helperText={`Bawaan: ${DEFAULT_SP_HRGA_VALIDITY_PERIOD}`}
          error={errors.validityPeriod}
        >
          <SelectInput
            id="doc-sp-validity-period"
            name="validityPeriod"
            value={values.validityPeriod}
            allowCustomValue
            onValueChange={(next) => onFieldChange('validityPeriod', next)}
            hasError={Boolean(errors.validityPeriod)}
            placeholder={DEFAULT_SP_HRGA_VALIDITY_PERIOD}
            searchPlaceholder="Pilih atau ketik durasi khusus..."
          >
            {SP_HRGA_VALIDITY_PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {preset}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField
          id="doc-sp-issuer-name"
          label="Nama Pembuat SP (Dibuat oleh,)"
          optionalText="Opsional"
          helperText="Terisi otomatis dari pejabat yang dipilih atau atasan langsung, dapat diedit manual."
          error={errors.issuerName}
        >
          <TextInput
            id="doc-sp-issuer-name"
            value={values.issuerName}
            onChange={(event) => onFieldChange('issuerName', event.target.value)}
            hasError={Boolean(errors.issuerName)}
            placeholder="Contoh: Sakiya Tiratana"
          />
        </FormField>

        <FormField
          id="doc-sp-issuer-title"
          label="Jabatan Pembuat SP"
          optionalText="Opsional"
          helperText="Dicetak tepat di bawah nama pada kolom Dibuat oleh."
          error={errors.issuerTitle}
        >
          <TextInput
            id="doc-sp-issuer-title"
            value={values.issuerTitle}
            onChange={(event) => onFieldChange('issuerTitle', event.target.value)}
            hasError={Boolean(errors.issuerTitle)}
            placeholder="Contoh: Sales Manager"
          />
        </FormField>
      </div>
    </div>
  );
}
