import { ExternalLink, X } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router';
import { CameraCaptureModal } from '../../components/camera-capture-modal';
import { readImageFileToNormalizedDataUrl } from '../../features/documents/auto-sign-extractor';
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
  resolveEsignAppPaths,
  resolveEsignDocumentTypeLabel,
} from '../../features/esign/esign-verify-helpers';
import { getTodayDateOnly } from '../../lib/date-only';
import { SignatureActionButtons } from './signature-action-buttons';
import { SignatureDrawModal } from './signature-draw-modal';

export interface UsePaktaSignatureControlParams {
  enabled: boolean;
  employeeName: string;
  employeeCode: string;
  signatureDataUrl: string;
  error?: string;
  documentLabel: string;
  documentNumber: string;
  effectiveDate: string;
  onChange: (next: { dataUrl: string; width: number; height: number }) => void;
}

export function usePaktaSignatureControl({
  enabled,
  employeeName,
  employeeCode,
  signatureDataUrl,
  error,
  documentLabel,
  documentNumber,
  effectiveDate,
  onChange,
}: UsePaktaSignatureControlParams) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [drawModalOpen, setDrawModalOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [drawInitialImage, setDrawInitialImage] =
    useState<ProcessedSignatureImage | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [verifyToken, setVerifyToken] = useState<string | null>(null);

  const cleanDisplayName = employeeName.trim()
    ? formatContractPersonName(employeeName)
    : '';
  const cleanCode = employeeCode.trim();
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : undefined;

  const applySignature = useCallback(
    (
      processed: ProcessedSignatureImage,
      options?: { persistAsReusable?: boolean; nextVerifyToken?: string | null },
    ) => {
      if (!isSafeSignatureDataUrl(processed.dataUrl)) {
        setLocalError(
          'Ukuran gambar terlalu besar. Gunakan gambar tanda tangan yang lebih kecil.',
        );
        return;
      }
      setLocalError(null);
      setVerifyToken(options?.nextVerifyToken ?? null);
      onChange(processed);
      if ((options?.persistAsReusable ?? true) && (cleanCode || cleanDisplayName)) {
        saveEmployeeSignature({
          employeeCode: cleanCode,
          fullName: cleanDisplayName,
          dataUrl: processed.dataUrl,
          width: processed.width,
          height: processed.height,
        });
      }
    },
    [cleanCode, cleanDisplayName, onChange],
  );

  const openFileInModal = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setLocalError('Format file harus berupa gambar PNG, JPG, WebP, atau BMP.');
      return;
    }
    setIsProcessing(true);
    setLocalError(null);
    try {
      const normalized = await readImageFileToNormalizedDataUrl(file, 1400);
      setDrawInitialImage(normalized);
      setDrawModalOpen(true);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Gagal memproses gambar tanda tangan.',
      );
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const handleCreateQrId = useCallback(async () => {
    if (!cleanCode && !cleanDisplayName) {
      setLocalError('Pilih atau isi nama karyawan terlebih dahulu untuk membuat QR ID.');
      return;
    }
    setIsProcessing(true);
    setLocalError(null);
    try {
      const payload = buildEsignQrIdPayload({
        employeeCode: cleanCode,
        fullName: cleanDisplayName,
      });
      const processed = await generateBrandedQrSignaturePng(payload);
      applySignature(processed, {
        persistAsReusable: false,
        nextVerifyToken: null,
      });
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Gagal membuat QR ID tanda tangan.',
      );
    } finally {
      setIsProcessing(false);
    }
  }, [applySignature, cleanCode, cleanDisplayName]);

  const handleCreateQrVerify = useCallback(async () => {
    if (!cleanCode) {
      setLocalError('ID karyawan wajib terisi untuk membuat QR Verify.');
      return;
    }
    const createdAt = effectiveDate.trim() || getTodayDateOnly('Asia/Jakarta');
    const expiresAt = addYearsToDateOnly(createdAt, 1);
    const documentType = resolveEsignDocumentTypeLabel({
      category: 'pakta-integritas',
      documentLabel,
    });
    const description = buildEsignAutoDescription({
      category: 'pakta-integritas',
      documentLabel,
      documentNumber,
      employeeName: cleanDisplayName,
    });

    setIsProcessing(true);
    setLocalError(null);
    try {
      const created = await esignService.createRecord({
        employee_id: cleanCode,
        document_type: documentType,
        created_at: createdAt,
        expires_at: expiresAt,
        description,
      });
      const verifyUrl = buildEsignVerifyUrl(created.token, { currentOrigin });
      const processed = await generateBrandedQrSignaturePng(verifyUrl);
      applySignature(processed, {
        persistAsReusable: false,
        nextVerifyToken: created.token,
      });
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Gagal membuat QR Verify tanda tangan.',
      );
    } finally {
      setIsProcessing(false);
    }
  }, [
    applySignature,
    cleanCode,
    cleanDisplayName,
    currentOrigin,
    documentLabel,
    documentNumber,
    effectiveDate,
  ]);

  function handleClear() {
    setLocalError(null);
    setVerifyToken(null);
    onChange({ dataUrl: '', width: 0, height: 0 });
  }

  if (!enabled) {
    return {
      hasBody: false,
      actionButton: null,
      bodyContent: null,
      modals: null,
    };
  }

  const displayError = localError || error;
  const hasBody = Boolean(signatureDataUrl || verifyToken || displayError);

  const actionButton = (
    <div className="w-full sm:w-auto shrink-0">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        className="hidden"
        data-testid="pakta-sig-upload-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) {
            void openFileInModal(file);
          }
        }}
      />
      <SignatureActionButtons
        size="md"
        unifiedCreateMenu
        createLabel="Buat Tanda Tangan"
        busy={isProcessing}
        testIdPrefix="pakta-sig"
        onUploadClick={() => fileInputRef.current?.click()}
        onCameraClick={() => setCameraOpen(true)}
        onCreateManual={() => {
          setDrawInitialImage(null);
          setDrawModalOpen(true);
        }}
        onCreateQrId={() => void handleCreateQrId()}
        onCreateQrVerify={() => void handleCreateQrVerify()}
      />
    </div>
  );

  const bodyContent = hasBody ? (
    <div className="space-y-2.5">
      {signatureDataUrl ? (
        <div className="flex flex-wrap items-center gap-3">
          <div
            data-testid="pakta-signature-preview"
            title={`Tanda tangan ${cleanDisplayName || 'karyawan'}`}
            className="relative w-40 aspect-[4/3] shrink-0 rounded-lg border border-border-base bg-white overflow-hidden"
          >
            <img
              src={signatureDataUrl}
              alt={`Tanda tangan ${cleanDisplayName || 'karyawan'}`}
              data-testid="pakta-signature-preview-img"
              className="absolute inset-0 block w-full h-full object-contain p-1.5"
            />
            <button
              type="button"
              data-testid="pakta-signature-clear-btn"
              onClick={handleClear}
              aria-label="Hapus tanda tangan"
              title="Hapus tanda tangan"
              className="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-5 h-5 rounded-full bg-surface/95 border border-border-base text-ink-secondary hover:text-danger hover:border-danger/40 hover:bg-danger-soft shadow-xs transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {verifyToken ? (
        <div
          data-testid="pakta-sig-verify-link-row"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-emerald-700"
        >
          <span>
            QR Verify dibuat (token{' '}
            <code className="font-mono font-semibold">{verifyToken}</code>).
          </span>
          <Link
            to={resolveEsignAppPaths(verifyToken, currentOrigin).verifyPath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
          >
            <span>Buka Verifikasi</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </Link>
          <Link
            to={resolveEsignAppPaths(undefined, currentOrigin).historyPath}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink-secondary hover:text-ink hover:underline"
          >
            Riwayat
          </Link>
        </div>
      ) : null}

      {displayError ? (
        <p role="alert" className="text-xs font-medium text-danger leading-snug">
          {displayError}
        </p>
      ) : null}
    </div>
  ) : null;

  const modals = (
    <>
      <SignatureDrawModal
        open={drawModalOpen}
        signerName={cleanDisplayName || 'Karyawan'}
        initialImage={drawInitialImage}
        onClose={() => {
          setDrawModalOpen(false);
          setDrawInitialImage(null);
        }}
        onSave={(processed) => {
          applySignature(processed);
          setDrawInitialImage(null);
        }}
      />
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void openFileInModal(file)}
        title="Ambil Foto Tanda Tangan"
        subtitle="Foto tanda tangan di atas kertas putih dengan pencahayaan terang agar mudah dibersihkan otomatis."
        filePrefix="ttd-pakta-integritas"
      />
    </>
  );

  return {
    hasBody,
    actionButton,
    bodyContent,
    modals,
  };
}
