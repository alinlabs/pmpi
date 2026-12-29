import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type MutableRefObject,
} from 'react';
import { X } from 'lucide-react';
import { CameraCaptureModal } from '../../components/camera-capture-modal';
import { Combobox, TextInput } from '../../components/form-field';
import { readImageFileToNormalizedDataUrl } from '../../features/documents/auto-sign-extractor';
import type { EmployeeSelectOption } from '../../features/documents/document-employee-resolver';
import { buildOfficialComboboxOptions } from '../../features/documents/document-party-config';
import {
  isSafeSignatureDataUrl,
  saveEmployeeSignature,
  type ProcessedSignatureImage,
} from '../../features/documents/employee-signature-store';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import { generateBrandedQrSignaturePng } from '../../features/esign/esign-qr-generator';
import { esignService } from '../../features/esign/esign-service';
import {
  addYearsToDateOnly,
  buildEsignAutoDescription,
  buildEsignQrIdPayload,
  buildEsignVerifyUrl,
  resolveEsignDocumentTypeLabel,
} from '../../features/esign/esign-verify-helpers';
import { getTodayDateOnly } from '../../lib/date-only';
import type { DocumentFormValues } from './document-form-helpers';
import type { DispensasiEmployeeSignActions } from './public-sign-bottom-button';
import { SignatureActionButtons } from './signature-action-buttons';
import { SignatureDrawModal } from './signature-draw-modal';

type SignerSlot = 'employee' | 'approver';

export interface DispensasiSignatureRowsProps {
  category?: 'dispensasi-karyawan' | 'izin-tidak-masuk-kerja' | 'permohonan-cuti';
  documentLabel?: string;
  values: DocumentFormValues;
  employeeOptions: readonly EmployeeSelectOption[];
  resolvedSupervisorName?: string;
  resolvedSupervisorPosition?: string;
  employeeSignatureError?: string;
  publicMode?: boolean;
  employeeActionsRef?: MutableRefObject<DispensasiEmployeeSignActions | null>;
  onEmployeeBusyChange?: (busy: boolean) => void;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
}

export function DispensasiSignatureRows({
  category = 'dispensasi-karyawan',
  documentLabel = 'Formulir Dispensasi Absensi',
  values,
  employeeOptions,
  resolvedSupervisorName,
  resolvedSupervisorPosition,
  employeeSignatureError,
  publicMode = false,
  employeeActionsRef,
  onEmployeeBusyChange,
  onFieldChange,
}: DispensasiSignatureRowsProps) {
  const employeeFileRef = useRef<HTMLInputElement | null>(null);
  const approverFileRef = useRef<HTMLInputElement | null>(null);

  const [activeSlot, setActiveSlot] = useState<SignerSlot | null>(null);
  const [drawModalOpen, setDrawModalOpen] = useState(false);
  const [drawInitialImage, setDrawInitialImage] =
    useState<ProcessedSignatureImage | null>(null);
  const [cameraSlot, setCameraSlot] = useState<SignerSlot | null>(null);
  const [busySlot, setBusySlot] = useState<SignerSlot | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [approverSearchState, setApproverSearchState] = useState({
    isOpen: false,
    query: '',
    matchedCount: 0,
  });

  const approverFallbackName = useMemo(() => {
    if (values.supervisorName.trim()) {
      return formatContractPersonName(values.supervisorName);
    }
    if (resolvedSupervisorName?.trim()) {
      return formatContractPersonName(resolvedSupervisorName);
    }
    return '';
  }, [resolvedSupervisorName, values.supervisorName]);

  const baseApproverOptions = useMemo(
    () => buildOfficialComboboxOptions(employeeOptions),
    [employeeOptions],
  );

  const matchedApproverOption = useMemo(() => {
    const clean = values.sigApproverName.trim().toLowerCase();
    if (!clean) return null;
    return (
      employeeOptions.find((opt) => {
        const formatted = formatContractPersonName(opt.employee.fullName).toLowerCase();
        const raw = opt.employee.fullName.trim().toLowerCase();
        return formatted === clean || raw === clean;
      }) ?? null
    );
  }, [employeeOptions, values.sigApproverName]);

  const approverComboboxValue = matchedApproverOption
    ? matchedApproverOption.id
    : values.sigApproverName.trim();

  const approverComboboxOptions = useMemo(() => {
    const rawCustom = values.sigApproverName.trim();
    if (!rawCustom || matchedApproverOption) {
      return baseApproverOptions;
    }
    const displayCustom = formatContractPersonName(rawCustom) || rawCustom;
    return [
      {
        value: rawCustom,
        eyebrow: values.sigApproverTitle.trim() || 'Penyetuju kustom',
        label: displayCustom,
        keywords: `${displayCustom} ${values.sigApproverTitle}`.trim(),
      },
      ...baseApproverOptions,
    ];
  }, [
    baseApproverOptions,
    matchedApproverOption,
    values.sigApproverName,
    values.sigApproverTitle,
  ]);

  const showApproverPositionInput =
    (Boolean(values.sigApproverName.trim()) && !matchedApproverOption) ||
    (approverSearchState.isOpen &&
      approverSearchState.query.trim().length > 0 &&
      approverSearchState.matchedCount === 0);

  const applySlotSignature = useCallback(
    (slot: SignerSlot, processed: ProcessedSignatureImage) => {
      if (!isSafeSignatureDataUrl(processed.dataUrl)) {
        setLocalError(
          'Ukuran gambar terlalu besar. Gunakan gambar tanda tangan yang lebih kecil.',
        );
        return;
      }
      setLocalError(null);
      if (slot === 'employee') {
        onFieldChange('employeeSignatureDataUrl', processed.dataUrl);
        onFieldChange('employeeSignatureWidth', processed.width);
        onFieldChange('employeeSignatureHeight', processed.height);
        if (values.employeeNumber.trim() || values.fullName.trim()) {
          saveEmployeeSignature({
            employeeCode: values.employeeNumber,
            fullName: values.fullName,
            dataUrl: processed.dataUrl,
            width: processed.width,
            height: processed.height,
          });
        }
      } else {
        onFieldChange('sigIncludeApprover', true);
        onFieldChange('sigApproverSignatureDataUrl', processed.dataUrl);
        onFieldChange('sigApproverSignatureWidth', processed.width);
        onFieldChange('sigApproverSignatureHeight', processed.height);
      }
    },
    [onFieldChange, values.employeeNumber, values.fullName],
  );

  const clearSlotSignature = (slot: SignerSlot) => {
    setLocalError(null);
    if (slot === 'employee') {
      onFieldChange('employeeSignatureDataUrl', '');
      onFieldChange('employeeSignatureWidth', 0);
      onFieldChange('employeeSignatureHeight', 0);
    } else {
      onFieldChange('sigApproverSignatureDataUrl', '');
      onFieldChange('sigApproverSignatureWidth', 0);
      onFieldChange('sigApproverSignatureHeight', 0);
    }
  };

  const openFileInDrawModal = useCallback(async (slot: SignerSlot, file: File) => {
    if (!file.type.startsWith('image/')) {
      setLocalError('Format file harus berupa gambar PNG, JPG, atau WebP.');
      return;
    }
    setBusySlot(slot);
    setLocalError(null);
    try {
      const normalized = await readImageFileToNormalizedDataUrl(file, 1400);
      setActiveSlot(slot);
      setDrawInitialImage(normalized);
      setDrawModalOpen(true);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Gagal memproses gambar tanda tangan.',
      );
    } finally {
      setBusySlot(null);
    }
  }, []);

  const handleFileChange = (slot: SignerSlot, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void openFileInDrawModal(slot, file);
  };

  const openManualDraw = (slot: SignerSlot) => {
    setLocalError(null);
    setActiveSlot(slot);
    setDrawInitialImage(null);
    setDrawModalOpen(true);
  };

  const openExistingInDraw = (slot: SignerSlot) => {
    const dataUrl =
      slot === 'employee'
        ? values.employeeSignatureDataUrl
        : values.sigApproverSignatureDataUrl;
    const width =
      slot === 'employee'
        ? values.employeeSignatureWidth
        : values.sigApproverSignatureWidth;
    const height =
      slot === 'employee'
        ? values.employeeSignatureHeight
        : values.sigApproverSignatureHeight;
    if (!dataUrl) {
      openManualDraw(slot);
      return;
    }
    setLocalError(null);
    setActiveSlot(slot);
    setDrawInitialImage({ dataUrl, width: width || 320, height: height || 140 });
    setDrawModalOpen(true);
  };

  const handleCreateQrId = async (slot: SignerSlot) => {
    const rawName =
      slot === 'employee'
        ? values.fullName.trim()
        : values.sigApproverName.trim() || approverFallbackName;
    if (!rawName) {
      setLocalError(
        slot === 'employee'
          ? 'Isi nama pengaju terlebih dahulu sebelum membuat QR ID.'
          : 'Isi nama penyetuju terlebih dahulu sebelum membuat QR ID.',
      );
      return;
    }
    const matchedOpt = employeeOptions.find(
      (opt) =>
        formatContractPersonName(opt.employee.fullName).toLowerCase() ===
        formatContractPersonName(rawName).toLowerCase(),
    );
    const signerCode =
      slot === 'employee'
        ? values.employeeNumber.trim()
        : matchedOpt?.employee.employeeCode.trim() ?? '';

    setBusySlot(slot);
    setLocalError(null);
    try {
      const payload = buildEsignQrIdPayload({
        employeeCode: signerCode,
        fullName: formatContractPersonName(rawName),
      });
      const png = await generateBrandedQrSignaturePng(payload);
      applySlotSignature(slot, png);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Gagal membuat QR ID tanda tangan.',
      );
    } finally {
      setBusySlot(null);
    }
  };

  const handleCreateQrVerify = async (slot: SignerSlot) => {
    const rawName =
      slot === 'employee'
        ? values.fullName.trim()
        : values.sigApproverName.trim() || approverFallbackName;
    if (!rawName) {
      setLocalError(
        slot === 'employee'
          ? 'Isi nama pengaju terlebih dahulu sebelum membuat QR Verify.'
          : 'Isi nama penyetuju terlebih dahulu sebelum membuat QR Verify.',
      );
      return;
    }
    const matchedOpt = employeeOptions.find(
      (opt) =>
        formatContractPersonName(opt.employee.fullName).toLowerCase() ===
        formatContractPersonName(rawName).toLowerCase(),
    );
    const signerCode =
      slot === 'employee'
        ? values.employeeNumber.trim()
        : matchedOpt?.employee.employeeCode.trim() ?? '';

    setBusySlot(slot);
    setLocalError(null);
    try {
      const todayIso = getTodayDateOnly('Asia/Jakarta');
      const createdAt = values.requestDate?.trim() || todayIso;
      const expiresAt = addYearsToDateOnly(createdAt, 1);
      const docTypeLabel = resolveEsignDocumentTypeLabel({
        category,
        documentLabel,
      });
      const created = await esignService.createRecord({
        employee_id: signerCode || formatContractPersonName(rawName),
        document_type: docTypeLabel,
        created_at: createdAt,
        expires_at: expiresAt,
        description: buildEsignAutoDescription({
          category,
          documentLabel,
          documentNumber: values.letterNumber || '',
          employeeName: formatContractPersonName(rawName),
        }),
      });
      const verifyUrl = buildEsignVerifyUrl(created.token, {
        currentOrigin:
          typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      const png = await generateBrandedQrSignaturePng(verifyUrl);
      applySlotSignature(slot, png);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Gagal membuat QR Verify tanda tangan.',
      );
    } finally {
      setBusySlot(null);
    }
  };

  useEffect(() => {
    onEmployeeBusyChange?.(busySlot === 'employee');
  }, [busySlot, onEmployeeBusyChange]);

  useEffect(() => {
    if (!employeeActionsRef) return;
    employeeActionsRef.current = {
      openManualDraw: () => openManualDraw('employee'),
      openUploadFile: () => employeeFileRef.current?.click(),
      openCamera: () => setCameraSlot('employee'),
    };
    return () => {
      employeeActionsRef.current = null;
    };
  });

  const handleApproverSelect = (nextValue: string) => {
    const cleanVal = nextValue.trim();
    if (!cleanVal) {
      onFieldChange('sigIncludeApprover', true);
      onFieldChange('sigApproverName', '');
      onFieldChange('sigApproverTitle', '');
      return;
    }
    const matched = employeeOptions.find((opt) => opt.id === cleanVal);
    if (matched) {
      onFieldChange('sigIncludeApprover', true);
      onFieldChange('sigApproverName', formatContractPersonName(matched.employee.fullName));
      onFieldChange('sigApproverTitle', matched.employee.position.trim());
      return;
    }
    onFieldChange('sigIncludeApprover', true);
    onFieldChange('sigApproverName', formatContractPersonName(cleanVal) || cleanVal);
    onFieldChange('sigApproverTitle', '');
  };

  const activeModalSignerName =
    activeSlot === 'approver'
      ? values.sigApproverName.trim() || approverFallbackName
      : values.fullName.trim();

  const renderRowPreview = (slot: SignerSlot, dataUrl: string, altLabel: string) => {
    if (!dataUrl) return null;
    return (
      <div className="relative h-9 w-16 shrink-0 rounded-md border border-border-base bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => openExistingInDraw(slot)}
          title={`Klik untuk mengedit tanda tangan ${altLabel}`}
          aria-label={`Edit tanda tangan ${altLabel}`}
          className="block w-full h-full cursor-pointer"
        >
          <img
            src={dataUrl}
            alt={`Pratinjau tanda tangan ${altLabel}`}
            className="w-full h-full object-contain p-0.5"
          />
        </button>
        <button
          type="button"
          data-testid={`dispen-sig-${slot}-clear`}
          onClick={() => clearSlotSignature(slot)}
          aria-label={`Hapus tanda tangan ${altLabel}`}
          title="Hapus tanda tangan"
          className="absolute top-0.5 right-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-surface/95 border border-border-base text-ink-secondary hover:text-danger hover:border-danger/40 hover:bg-danger-soft cursor-pointer"
        >
          <X className="w-2.5 h-2.5" aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <div data-testid="dispensasi-signature-rows" className="divide-y divide-border-base">
      <input
        ref={employeeFileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        className="hidden"
        data-testid="dispen-sig-employee-upload-input"
        onChange={(event) => handleFileChange('employee', event)}
      />
      {!publicMode ? (
        <input
          ref={approverFileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/bmp"
          className="hidden"
          data-testid="dispen-sig-approver-upload-input"
          onChange={(event) => handleFileChange('approver', event)}
        />
      ) : null}
      {/* Row 1: Pemohon */}
      <div
        data-testid="dispen-sig-row-employee"
        className={`pb-3.5 grid grid-cols-1 ${
          publicMode && !values.employeeSignatureDataUrl
            ? 'sm:grid-cols-[120px_minmax(0,1fr)]'
            : 'sm:grid-cols-[120px_minmax(0,1fr)_auto]'
        } items-center gap-2.5 sm:gap-3`}
      >
        <label
          htmlFor="dispen-sig-employee-name"
          className="text-sm font-medium text-ink whitespace-nowrap"
        >
          Pemohon
        </label>
        <TextInput
          id="dispen-sig-employee-name"
          data-testid="dispen-sig-employee-name"
          value={values.fullName ? formatContractPersonName(values.fullName) : ''}
          readOnly
          disabled
          aria-readonly="true"
          placeholder="Otomatis dari Karyawan Pemohon di atas"
          title="Otomatis terisi dari Karyawan Pemohon di bagian atas formulir"
          className="min-h-[42px] disabled:bg-surface-subtle disabled:text-ink-secondary"
        />
        {!publicMode || values.employeeSignatureDataUrl ? (
          <div className="flex items-center sm:justify-end gap-2 w-full sm:w-auto shrink-0">
            {renderRowPreview(
              'employee',
              values.employeeSignatureDataUrl,
              'Pemohon',
            )}
            {!publicMode ? (
              <div className="flex-1 sm:flex-none min-w-0">
                <SignatureActionButtons
                  size="sm"
                  unifiedCreateMenu
                  busy={busySlot === 'employee'}
                  testIdPrefix="dispen-sig-employee"
                  onUploadClick={() => employeeFileRef.current?.click()}
                  onCameraClick={() => setCameraSlot('employee')}
                  onCreateManual={() => openManualDraw('employee')}
                  onCreateQrId={() => void handleCreateQrId('employee')}
                  onCreateQrVerify={() => void handleCreateQrVerify('employee')}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Row 2: Menyetujui */}
      <div
        data-testid="dispen-sig-row-approver"
        className={`pt-3.5 grid grid-cols-1 ${
          publicMode
            ? 'sm:grid-cols-[120px_minmax(0,1fr)]'
            : 'sm:grid-cols-[120px_minmax(0,1fr)_auto]'
        } items-center gap-2.5 sm:gap-3`}
      >
        <label
          htmlFor="dispen-sig-approver-name"
          className="text-sm font-medium text-ink whitespace-nowrap"
        >
          Menyetujui
        </label>
        <div
          className={`min-w-0 ${
            showApproverPositionInput
              ? 'grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] gap-2.5 items-center'
              : ''
          }`.trim()}
          data-testid="dispen-sig-approver-combobox"
        >
          <Combobox
            id="dispen-sig-approver-name"
            name="sigApproverName"
            aria-label="Menyetujui"
            value={approverComboboxValue}
            options={approverComboboxOptions}
            allowCustomValue
            clearable
            placeholder={
              approverFallbackName || 'Pilih atau ketik nama penyetuju...'
            }
            searchPlaceholder="Cari nama, ID, atau jabatan..."
            emptyText="Tidak ada data karyawan yang cocok."
            onValueChange={handleApproverSelect}
            onSearchStateChange={setApproverSearchState}
            className="min-h-[42px]"
          />
          {showApproverPositionInput ? (
            <TextInput
              id="dispen-sig-approver-title"
              name="sigApproverTitle"
              data-testid="dispen-sig-approver-title"
              aria-label="Posisi Menyetujui"
              value={
                approverSearchState.isOpen && matchedApproverOption
                  ? ''
                  : values.sigApproverTitle
              }
              placeholder="Posisi"
              onChange={(event) => {
                onFieldChange('sigIncludeApprover', true);
                onFieldChange('sigApproverTitle', event.target.value);
              }}
              className="min-h-[42px]"
            />
          ) : null}
        </div>
        {!publicMode ? (
          <div className="flex items-center sm:justify-end gap-2 w-full sm:w-auto shrink-0">
            {renderRowPreview(
              'approver',
              values.sigApproverSignatureDataUrl,
              'Menyetujui',
            )}
            <div className="flex-1 sm:flex-none min-w-0">
              <SignatureActionButtons
                size="sm"
                unifiedCreateMenu
                busy={busySlot === 'approver'}
                testIdPrefix="dispen-sig-approver"
                onUploadClick={() => approverFileRef.current?.click()}
                onCameraClick={() => setCameraSlot('approver')}
                onCreateManual={() => openManualDraw('approver')}
                onCreateQrId={() => void handleCreateQrId('approver')}
                onCreateQrVerify={() => void handleCreateQrVerify('approver')}
              />
            </div>
          </div>
        ) : null}
      </div>

      {localError || employeeSignatureError ? (
        <p role="alert" className="pt-2.5 text-xs text-danger">
          {localError || employeeSignatureError}
        </p>
      ) : null}

      <SignatureDrawModal
        open={drawModalOpen}
        onClose={() => {
          setDrawModalOpen(false);
          setDrawInitialImage(null);
        }}
        signerName={activeModalSignerName}
        initialImage={drawInitialImage}
        onSave={(processed) => {
          if (activeSlot) {
            applySlotSignature(activeSlot, processed);
          }
          setDrawModalOpen(false);
          setDrawInitialImage(null);
        }}
      />

      <CameraCaptureModal
        open={cameraSlot !== null}
        onClose={() => setCameraSlot(null)}
        onCapture={(file) => {
          const target = cameraSlot;
          setCameraSlot(null);
          if (target) {
            void openFileInDrawModal(target, file);
          }
        }}
        title={
          cameraSlot === 'approver'
            ? 'Ambil Foto Tanda Tangan Menyetujui'
            : 'Ambil Foto Tanda Tangan Pengaju'
        }
        subtitle="Foto tanda tangan di atas kertas putih dengan pencahayaan terang."
        filePrefix={cameraSlot === 'approver' ? 'ttd-menyetujui' : 'ttd-pengaju'}
      />
    </div>
  );
}
