import { useMemo, useState, type MutableRefObject } from 'react';
import { AlignCenter, AlignLeft } from 'lucide-react';
import { FormField, SelectInput, TextInput } from '../../components/form-field';
import { ToggleSwitch } from '../../components/toggle-switch';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import type { EmployeeSelectOption } from '../../features/documents/document-employee-resolver';
import {
  buildOfficialComboboxOptions,
} from '../../features/documents/document-party-config';
import {
  countPlannedSigners,
  getDocumentSignatureDefaults,
  type SignatureCityDateAlignment,
} from '../../features/documents/document-signature-config';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import type { DocumentFormValues } from './document-form-helpers';
import { DispensasiSignatureRows } from './dispensasi-signature-rows';
import type { DispensasiEmployeeSignActions } from './public-sign-bottom-button';

const ALIGNMENT_OPTIONS: ReadonlyArray<{
  value: SignatureCityDateAlignment;
  label: string;
  Icon: typeof AlignLeft;
}> = [
  { value: 'left', label: 'Kiri', Icon: AlignLeft },
  { value: 'center', label: 'Tengah', Icon: AlignCenter },
];

export interface SignatureAlignmentTabsProps {
  value: SignatureCityDateAlignment;
  ariaLabel?: string;
  compact?: boolean;
  onChange: (next: SignatureCityDateAlignment) => void;
}

export function SignatureAlignmentTabs({
  value: selectedValue,
  ariaLabel = 'Posisi Kota, Tanggal & Tanda Tangan',
  compact = false,
  onChange,
}: SignatureAlignmentTabsProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center rounded-lg border border-border-base bg-surface ${
        compact ? 'p-0.5 sm:p-1 gap-0.5 sm:gap-1' : 'p-1 gap-1'
      } shrink-0`}
    >
      {ALIGNMENT_OPTIONS.map(({ value, label, Icon }) => {
        const isSelected = selectedValue === value;
        return (
          <button
            key={value}
            type="button"
            data-testid={`signature-alignment-option-${value}`}
            aria-pressed={isSelected}
            onClick={() => onChange(value)}
            className={`inline-flex items-center ${
              compact ? 'gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5' : 'gap-1.5 px-3 py-1.5'
            } rounded-md text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
              isSelected
                ? 'bg-brand text-white shadow-xs'
                : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface SignatureApprovalSeekbarProps {
  category: SubmissionCategory;
  values: DocumentFormValues;
  employeeOptions: readonly EmployeeSelectOption[];
  isIzinSakitHrOnly?: boolean;
  resolvedSupervisorPosition?: string;
  resolvedSupervisorName?: string;
  employeeSignatureError?: string;
  alignmentOnly?: boolean;
  publicMode?: boolean;
  employeeActionsRef?: MutableRefObject<DispensasiEmployeeSignActions | null>;
  onEmployeeBusyChange?: (busy: boolean) => void;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
}

export function SignatureApprovalSeekbar({
  category,
  values,
  employeeOptions,
  isIzinSakitHrOnly = false,
  resolvedSupervisorPosition,
  resolvedSupervisorName,
  employeeSignatureError,
  alignmentOnly = false,
  publicMode = false,
  employeeActionsRef,
  onEmployeeBusyChange,
  onFieldChange,
}: SignatureApprovalSeekbarProps) {
  const defaults = useMemo(() => getDocumentSignatureDefaults(category), [category]);

  const plannedSummary = useMemo(
    () =>
      countPlannedSigners(
        category,
        {
          ...(values.sigAlignment ? { signatureAlignment: values.sigAlignment } : {}),
          includeApproverSignature: values.sigIncludeApprover,
          includeAckSignature: values.sigIncludeAck,
        },
        isIzinSakitHrOnly,
      ),
    [
      category,
      isIzinSakitHrOnly,
      values.sigAlignment,
      values.sigIncludeAck,
      values.sigIncludeApprover,
    ],
  );

  const comboboxOptions = useMemo(
    () => buildOfficialComboboxOptions(employeeOptions),
    [employeeOptions],
  );

  const [customApproverMode, setCustomApproverMode] = useState(false);

  const matchedApproverId = useMemo(() => {
    const clean = values.sigApproverName.trim().toLowerCase();
    if (!clean) return '';
    return (
      employeeOptions.find(
        (opt) =>
          formatContractPersonName(opt.employee.fullName).toLowerCase() === clean,
      )?.id ?? ''
    );
  }, [employeeOptions, values.sigApproverName]);

  const matchedAckId = useMemo(() => {
    const clean = values.sigAckName.trim().toLowerCase();
    if (!clean) return '';
    return (
      employeeOptions.find(
        (opt) =>
          formatContractPersonName(opt.employee.fullName).toLowerCase() === clean,
      )?.id ?? ''
    );
  }, [employeeOptions, values.sigAckName]);

  const isDispensasi = category === 'dispensasi-karyawan';
  const showDispensasiCustomApprover =
    isDispensasi &&
    (customApproverMode ||
      (Boolean(values.sigApproverName.trim()) && !matchedApproverId));

  const dispensasiApproverOptions = useMemo(
    () => [
      {
        value: '__CUSTOM__',
        label: 'Input manual (di luar database)',
      },
      ...comboboxOptions,
    ],
    [comboboxOptions],
  );

  if (!defaults.supportsSignatureSeekbar || isIzinSakitHrOnly) {
    return null;
  }

  function handlePickEmployeeForSlot(slot: 'approver' | 'ack', employeeId: string) {
    if (slot === 'approver' && employeeId === '__CUSTOM__') {
      setCustomApproverMode(true);
      if (matchedApproverId) {
        onFieldChange('sigApproverName', '');
        onFieldChange('sigApproverTitle', '');
      }
      return;
    }
    if (!employeeId) {
      if (slot === 'approver') {
        setCustomApproverMode(false);
        onFieldChange('sigApproverName', '');
        if (isDispensasi) {
          onFieldChange('sigApproverTitle', '');
        }
      } else {
        onFieldChange('sigAckName', '');
      }
      return;
    }
    const picked = employeeOptions.find((opt) => opt.id === employeeId);
    if (!picked) return;
    const formattedName = formatContractPersonName(picked.employee.fullName);
    const pos = picked.employee.position.trim();
    if (slot === 'approver') {
      setCustomApproverMode(false);
      onFieldChange('sigApproverName', formattedName);
      if (pos) {
        onFieldChange('sigApproverTitle', pos);
      }
    } else {
      onFieldChange('sigAckName', formattedName);
      if (pos) {
        onFieldChange('sigAckTitle', pos);
      }
    }
  }

  const alignmentLabel =
    plannedSummary.alignment === 'left'
      ? 'Rata kiri'
      : plannedSummary.alignment === 'center'
        ? 'Rata tengah'
        : 'Rata kanan';

  const alignmentText =
    category === 'dispensasi-karyawan'
      ? `${plannedSummary.count} Penandatangan — TTD ${alignmentLabel.toLowerCase()}`
      : alignmentOnly
        ? `TTD ${alignmentLabel.toLowerCase()}`
        : `${plannedSummary.count} Penandatangan${plannedSummary.count === 1 ? ' (Tunggal)' : ''} — ${alignmentLabel}`;

  const alignmentDescription =
    category === 'dispensasi-karyawan'
      ? 'Berlaku seragam untuk seluruh blok tanda tangan pada dokumen ini.'
      : alignmentOnly
        ? 'Atur posisi blok tanda tangan pada dokumen ini.'
        : 'Berlaku sama mulai dari kota, tanggal, hingga tanda tangan pada dokumen PDF.';

  const alignmentTitle =
    category === 'dispensasi-karyawan' || alignmentOnly
      ? 'Posisi Tanda Tangan'
      : 'Posisi Kota, Tanggal & Tanda Tangan';

  const alignmentControl = (
    <div
      data-testid="signature-alignment-control-box"
      className="rounded-lg border border-border-base bg-surface-subtle/60 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-ink">
            {alignmentTitle}
          </span>
          {values.sigAlignment ? (
            <button
              type="button"
              onClick={() => onFieldChange('sigAlignment', '')}
              className="text-xs font-medium text-brand hover:underline cursor-pointer"
            >
              Ikuti otomatis
            </button>
          ) : null}
        </div>
        <p className="text-xs text-ink-secondary leading-relaxed">
          {alignmentDescription}
        </p>
      </div>

      <SignatureAlignmentTabs
        value={plannedSummary.alignment}
        ariaLabel={alignmentTitle}
        onChange={(next) => onFieldChange('sigAlignment', next)}
      />
    </div>
  );

  if (alignmentOnly || defaults.supportsAdditionalSigners === false) {
    return (
      <div data-testid="signature-approval-seekbar-card" className="space-y-3">
        {alignmentControl}
      </div>
    );
  }

  const fallbackApproverName = values.supervisorName.trim()
    ? formatContractPersonName(values.supervisorName)
    : resolvedSupervisorName?.trim()
      ? formatContractPersonName(resolvedSupervisorName)
      : '';

  if (
    category === 'dispensasi-karyawan' ||
    category === 'izin-tidak-masuk-kerja' ||
    category === 'permohonan-cuti'
  ) {
    return (
      <DispensasiSignatureRows
        category={category}
        documentLabel={
          category === 'permohonan-cuti'
            ? 'Formulir Permohonan Cuti'
            : category === 'izin-tidak-masuk-kerja'
              ? 'Formulir Izin Tidak Masuk Kerja'
              : 'Formulir Dispensasi Absensi'
        }
        values={values}
        employeeOptions={employeeOptions}
        resolvedSupervisorName={resolvedSupervisorName}
        resolvedSupervisorPosition={resolvedSupervisorPosition}
        employeeSignatureError={employeeSignatureError}
        publicMode={publicMode}
        employeeActionsRef={employeeActionsRef}
        onEmployeeBusyChange={onEmployeeBusyChange}
        onFieldChange={onFieldChange}
      />
    );
  }

  return (
    <div
      data-testid="signature-approval-seekbar-card"
      className="space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
        <div>
          <h3 className="text-sm font-medium text-ink">
            Pengaturan Tanda Tangan Atasan / Menyetujui &amp; Mengetahui
          </h3>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Atur posisi kota, tanggal, tanda tangan, serta siapa yang menandatangani dokumen.
          </p>
        </div>
        <span
          data-testid="signature-alignment-indicator"
          className="text-xs font-medium text-brand bg-brand-soft/50 border border-brand/25 rounded-md px-2.5 py-1 shrink-0 tabular-nums"
        >
          {alignmentText}
        </span>
      </div>

      {alignmentControl}

      {/* Block 1: Seekbar TTD Atasan / Menyetujui */}
      <div
        data-testid="sig-approver-seekbar-box"
        className={`rounded-lg border px-4 py-3.5 space-y-3 transition-colors duration-150 ${
          values.sigIncludeApprover
            ? 'border-brand/60 bg-brand-soft/25'
            : 'border-border-base bg-surface-subtle/60'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <label
              htmlFor="doc-sig-approver-toggle"
              className="block text-sm font-medium text-ink cursor-pointer"
            >
              {defaults.approverToggleTitle}
            </label>
            {!isDispensasi ? (
              <p className="text-xs text-ink-secondary leading-relaxed">
                {defaults.approverDescription}
              </p>
            ) : null}
          </div>

          <ToggleSwitch
            id="doc-sig-approver-toggle"
            testId="doc-sig-approver-switch"
            ariaLabel={defaults.approverToggleTitle}
            checked={values.sigIncludeApprover}
            onCheckedChange={(checked) => onFieldChange('sigIncludeApprover', checked)}
            onLabel="Aktif"
            offLabel="Nonaktif"
            showStatusText
            className="shrink-0"
          />
        </div>

        {values.sigIncludeApprover ? (
          isDispensasi ? (
            <div
              className={
                showDispensasiCustomApprover
                  ? 'pt-2 grid grid-cols-1 md:grid-cols-3 gap-3 items-start'
                  : 'pt-2'
              }
            >
              <FormField
                id="doc-sig-approver-picker"
                label="Pilih dari Karyawan"
                optionalText="opsional"
              >
                <SelectInput
                  id="doc-sig-approver-picker"
                  name="sigApproverPicker"
                  value={showDispensasiCustomApprover ? '__CUSTOM__' : matchedApproverId}
                  onChange={(event) =>
                    handlePickEmployeeForSlot('approver', event.target.value)
                  }
                  clearable
                  placeholder="Otomatis sesuai hierarki / pilih karyawan..."
                  searchPlaceholder="Cari nama, ID, atau jabatan..."
                  options={dispensasiApproverOptions}
                />
              </FormField>

              {showDispensasiCustomApprover ? (
                <>
                  <FormField
                    id="doc-sig-approver-name"
                    label="Nama Menyetujui"
                    optionalText="kustom"
                  >
                    <TextInput
                      id="doc-sig-approver-name"
                      name="sigApproverName"
                      value={values.sigApproverName}
                      onChange={(event) =>
                        onFieldChange('sigApproverName', event.target.value)
                      }
                      placeholder={
                        fallbackApproverName || 'Ketik nama penyetuju manual'
                      }
                    />
                  </FormField>

                  <FormField
                    id="doc-sig-approver-title"
                    label="Jabatan Menyetujui"
                    optionalText="opsional"
                  >
                    <TextInput
                      id="doc-sig-approver-title"
                      name="sigApproverTitle"
                      value={values.sigApproverTitle}
                      onChange={(event) =>
                        onFieldChange('sigApproverTitle', event.target.value)
                      }
                      placeholder={
                        resolvedSupervisorPosition?.trim() ||
                        defaults.defaultApproverTitle ||
                        'Jabatan penandatangan'
                      }
                    />
                  </FormField>
                </>
              ) : null}
            </div>
          ) : (
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
              <FormField
                id="doc-sig-approver-picker"
                label="Pilih dari Karyawan"
                optionalText="opsional"
              >
                <SelectInput
                  id="doc-sig-approver-picker"
                  name="sigApproverPicker"
                  value={matchedApproverId}
                  onChange={(event) =>
                    handlePickEmployeeForSlot('approver', event.target.value)
                  }
                  clearable
                  placeholder="Pilih karyawan..."
                  searchPlaceholder="Cari nama, ID, atau jabatan..."
                  options={comboboxOptions}
                />
              </FormField>

              <FormField
                id="doc-sig-approver-name"
                label="Nama Menyetujui"
                optionalText="kustom"
              >
                <TextInput
                  id="doc-sig-approver-name"
                  name="sigApproverName"
                  value={values.sigApproverName}
                  onChange={(event) =>
                    onFieldChange('sigApproverName', event.target.value)
                  }
                  placeholder={
                    fallbackApproverName || 'Ketik nama atau pilih di samping'
                  }
                />
              </FormField>

              <FormField
                id="doc-sig-approver-title"
                label="Jabatan Menyetujui"
                optionalText="opsional"
              >
                <TextInput
                  id="doc-sig-approver-title"
                  name="sigApproverTitle"
                  value={values.sigApproverTitle}
                  onChange={(event) =>
                    onFieldChange('sigApproverTitle', event.target.value)
                  }
                  placeholder={
                    resolvedSupervisorPosition?.trim() ||
                    defaults.defaultApproverTitle ||
                    'Jabatan penandatangan (otomatis/kustom)'
                  }
                />
              </FormField>

              <FormField
                id="doc-sig-approver-label"
                label="Keterangan / Header TTD"
                optionalText="opsional"
              >
                <TextInput
                  id="doc-sig-approver-label"
                  name="sigApproverLabel"
                  value={values.sigApproverLabel}
                  onChange={(event) =>
                    onFieldChange('sigApproverLabel', event.target.value)
                  }
                  placeholder={defaults.defaultApproverLabel}
                />
              </FormField>
            </div>
          )
        ) : null}
      </div>

      {/* Block 2: Seekbar TTD Mengetahui */}
      <div
        data-testid="sig-ack-seekbar-box"
        className={`rounded-lg border px-4 py-3.5 space-y-3 transition-colors duration-150 ${
          values.sigIncludeAck
            ? 'border-brand/60 bg-brand-soft/25'
            : 'border-border-base bg-surface-subtle/60'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <label
              htmlFor="doc-sig-ack-toggle"
              className="block text-sm font-medium text-ink cursor-pointer"
            >
              {defaults.ackToggleTitle}
            </label>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {defaults.ackDescription}
            </p>
          </div>

          <ToggleSwitch
            id="doc-sig-ack-toggle"
            testId="doc-sig-ack-switch"
            ariaLabel={defaults.ackToggleTitle}
            checked={values.sigIncludeAck}
            onCheckedChange={(checked) => onFieldChange('sigIncludeAck', checked)}
            onLabel="Aktif"
            offLabel="Nonaktif"
            showStatusText
            className="shrink-0"
          />
        </div>

        {values.sigIncludeAck ? (
          <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
            <FormField
              id="doc-sig-ack-picker"
              label="Pilih dari Karyawan"
              optionalText="opsional"
            >
              <SelectInput
                id="doc-sig-ack-picker"
                name="sigAckPicker"
                value={matchedAckId}
                onChange={(event) =>
                  handlePickEmployeeForSlot('ack', event.target.value)
                }
                clearable
                placeholder="Pilih karyawan..."
                searchPlaceholder="Cari nama, ID, atau jabatan..."
                options={comboboxOptions}
              />
            </FormField>

            <FormField
              id="doc-sig-ack-name"
              label="Nama Mengetahui"
              optionalText="kustom"
            >
              <TextInput
                id="doc-sig-ack-name"
                name="sigAckName"
                value={values.sigAckName}
                onChange={(event) => onFieldChange('sigAckName', event.target.value)}
                placeholder="Ketik nama atau pilih di samping"
              />
            </FormField>

            <FormField
              id="doc-sig-ack-title"
              label="Jabatan Mengetahui"
              optionalText="opsional"
            >
              <TextInput
                id="doc-sig-ack-title"
                name="sigAckTitle"
                value={values.sigAckTitle}
                onChange={(event) => onFieldChange('sigAckTitle', event.target.value)}
                placeholder={defaults.defaultAckTitle}
              />
            </FormField>

            <FormField
              id="doc-sig-ack-label"
              label="Keterangan / Header TTD"
              optionalText="opsional"
            >
              <TextInput
                id="doc-sig-ack-label"
                name="sigAckLabel"
                value={values.sigAckLabel}
                onChange={(event) => onFieldChange('sigAckLabel', event.target.value)}
                placeholder={defaults.defaultAckLabel}
              />
            </FormField>
          </div>
        ) : null}
      </div>
    </div>
  );
}
