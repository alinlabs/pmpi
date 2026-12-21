import { useMemo } from 'react';
import { FormField, SelectInput, TextInput } from '../../components/form-field';
import { ToggleSwitch } from '../../components/toggle-switch';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import type { EmployeeSelectOption } from '../../features/documents/document-employee-resolver';
import {
  countPlannedSigners,
  getDocumentSignatureDefaults,
} from '../../features/documents/document-signature-config';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import type { DocumentFormValues } from './document-form-helpers';
import { EmployeeSignatureBox } from './employee-signature-box';

export interface SignatureApprovalSeekbarProps {
  category: SubmissionCategory;
  values: DocumentFormValues;
  employeeOptions: readonly EmployeeSelectOption[];
  isIzinSakitHrOnly?: boolean;
  resolvedSupervisorPosition?: string;
  resolvedSupervisorName?: string;
  employeeSignatureError?: string;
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
  onFieldChange,
}: SignatureApprovalSeekbarProps) {
  const defaults = useMemo(() => getDocumentSignatureDefaults(category), [category]);

  const plannedSummary = useMemo(
    () =>
      countPlannedSigners(
        category,
        {
          includeApproverSignature: values.sigIncludeApprover,
          includeAckSignature: values.sigIncludeAck,
        },
        isIzinSakitHrOnly,
      ),
    [category, isIzinSakitHrOnly, values.sigIncludeAck, values.sigIncludeApprover],
  );

  const comboboxOptions = useMemo(
    () =>
      employeeOptions.map((opt) => ({
        value: opt.id,
        label: formatContractPersonName(opt.employee.fullName) || opt.label,
        trailingText: opt.employee.position.trim() || undefined,
        keywords: `${opt.label} ${opt.employee.employeeCode} ${opt.employee.position} ${opt.employee.department}`,
      })),
    [employeeOptions],
  );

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

  if (!defaults.supportsSignatureSeekbar || isIzinSakitHrOnly) {
    return null;
  }

  function handlePickEmployeeForSlot(slot: 'approver' | 'ack', employeeId: string) {
    if (!employeeId) {
      if (slot === 'approver') {
        onFieldChange('sigApproverName', '');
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

  const alignmentText =
    category === 'dispensasi-karyawan'
      ? `${plannedSummary.count} Penandatangan${plannedSummary.count === 1 ? ' (Tunggal)' : ' — Tanpa baris kota & tanggal'}`
      : plannedSummary.alignment === 'left'
        ? `${plannedSummary.count} Penandatangan (Tunggal) — Kota & tanggal di kiri`
        : plannedSummary.alignment === 'center'
          ? `${plannedSummary.count} Penandatangan — Kota & tanggal rata tengah`
          : `${plannedSummary.count} Penandatangan — Kota & tanggal rata kanan`;

  const fallbackApproverName = values.supervisorName.trim()
    ? formatContractPersonName(values.supervisorName)
    : resolvedSupervisorName?.trim()
      ? formatContractPersonName(resolvedSupervisorName)
      : '';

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
            Aktifkan atau nonaktifkan seekbar tanda tangan serta sesuaikan siapa yang menandatangani.
          </p>
        </div>
        <span
          data-testid="signature-alignment-indicator"
          className="text-xs font-medium text-brand bg-brand-soft/50 border border-brand/25 rounded-md px-2.5 py-1 shrink-0 tabular-nums"
        >
          {alignmentText}
        </span>
      </div>

      {category === 'dispensasi-karyawan' ? (
        <EmployeeSignatureBox
          employeeName={values.fullName}
          employeeCode={values.employeeNumber}
          signatureDataUrl={values.employeeSignatureDataUrl}
          signatureWidth={values.employeeSignatureWidth}
          signatureHeight={values.employeeSignatureHeight}
          error={employeeSignatureError}
          onChange={({ dataUrl, width, height }) => {
            onFieldChange('employeeSignatureDataUrl', dataUrl);
            onFieldChange('employeeSignatureWidth', width);
            onFieldChange('employeeSignatureHeight', height);
          }}
        />
      ) : null}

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
            <p className="text-xs text-ink-secondary leading-relaxed">
              {defaults.approverDescription}
            </p>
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
                placeholder="Isi manual / bawaan..."
                searchPlaceholder="Cari nama atau jabatan..."
                options={[
                  { value: '', label: 'Isi manual / pakai bawaan' },
                  ...comboboxOptions,
                ]}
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
                placeholder="Isi manual / bawaan..."
                searchPlaceholder="Cari nama atau jabatan..."
                options={[
                  { value: '', label: 'Isi manual / pakai bawaan' },
                  ...comboboxOptions,
                ]}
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
