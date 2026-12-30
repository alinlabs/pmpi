import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
} from 'react';
import { Check, ClipboardPaste, ExternalLink, Trash2, X } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../../components/button';
import { CameraCaptureModal } from '../../components/camera-capture-modal';
import { readImageFileToNormalizedDataUrl } from '../../features/documents/auto-sign-extractor';
import {
  isSafeSignatureDataUrl,
  loadSavedEmployeeSignature,
  normalizeEmployeeSignatureKey,
  processSignatureImageBlobToPng,
  removeSavedEmployeeSignature,
  saveEmployeeSignature,
  type ProcessedSignatureImage,
  type SavedEmployeeSignatureEntry,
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

export interface EmployeeSignatureDocumentContext {
  category?: string;
  documentLabel?: string;
  documentNumber?: string;
  createdAt?: string;
  expiresAt?: string;
}

export interface EmployeeSignatureBoxProps {
  employeeName: string;
  employeeCode?: string;
  signatureDataUrl: string;
  signatureWidth?: number;
  signatureHeight?: number;
  error?: string;
  documentContext?: EmployeeSignatureDocumentContext;
  onChange: (next: { dataUrl: string; width: number; height: number }) => void;
}

export function EmployeeSignatureBox({
  employeeName,
  employeeCode,
  signatureDataUrl,
  error,
  documentContext,
  onChange,
}: EmployeeSignatureBoxProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [drawModalOpen, setDrawModalOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [drawInitialImage, setDrawInitialImage] =
    useState<ProcessedSignatureImage | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [removeBg, setRemoveBg] = useState(true);
  const [saveForReuse, setSaveForReuse] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verifyToken, setVerifyToken] = useState<string | null>(null);
  const [savedEntry, setSavedEntry] = useState<SavedEmployeeSignatureEntry | null>(null);

  const cleanDisplayName = employeeName.trim()
    ? formatContractPersonName(employeeName)
    : '';
  const storageKey = normalizeEmployeeSignatureKey({
    employeeCode,
    fullName: employeeName,
  });

  useEffect(() => {
    const entry = loadSavedEmployeeSignature({
      employeeCode,
      fullName: employeeName,
    });
    setSavedEntry(entry);
  }, [employeeCode, employeeName, signatureDataUrl]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(id);
  }, [notice]);

  const applyProcessedSignature = useCallback(
    (
      processed: ProcessedSignatureImage,
      sourceLabel: string,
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
      const shouldPersist = options?.persistAsReusable ?? saveForReuse;
      if (shouldPersist && storageKey) {
        const stored = saveEmployeeSignature({
          employeeCode,
          fullName: employeeName,
          dataUrl: processed.dataUrl,
          width: processed.width,
          height: processed.height,
        });
        if (stored) {
          setSavedEntry({
            dataUrl: processed.dataUrl,
            width: processed.width,
            height: processed.height,
            employeeName: employeeName.trim(),
            employeeCode: employeeCode?.trim() || undefined,
            updatedAt: new Date().toISOString(),
          });
          setNotice(
            `${sourceLabel} & disimpan untuk ${cleanDisplayName || 'karyawan ini'}.`,
          );
          return;
        }
      }
      setNotice(sourceLabel);
    },
    [cleanDisplayName, employeeCode, employeeName, onChange, saveForReuse, storageKey],
  );

  const openFileInModal = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setLocalError('Format file harus berupa gambar PNG, JPG, atau WebP.');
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

  const handleImageBlob = useCallback(
    async (blob: Blob, sourceLabel: string) => {
      if (!blob.type.startsWith('image/')) {
        setLocalError('Format file harus berupa gambar PNG, JPG, atau WebP.');
        return;
      }
      setIsProcessing(true);
      setLocalError(null);
      try {
        const processed = await processSignatureImageBlobToPng(blob, {
          removeLightBackground: removeBg,
        });
        applyProcessedSignature(processed, sourceLabel);
      } catch (err) {
        setLocalError(
          err instanceof Error ? err.message : 'Gagal memproses gambar tanda tangan.',
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [applyProcessedSignature, removeBg],
  );

  const handleCreateQrId = useCallback(async () => {
    const cleanCode = (employeeCode ?? '').trim();
    if (!cleanCode && !cleanDisplayName) {
      setLocalError('Isi nama atau ID karyawan terlebih dahulu untuk membuat QR ID.');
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
      applyProcessedSignature(processed, 'QR ID berhasil dibuat', {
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
  }, [applyProcessedSignature, cleanDisplayName, employeeCode]);

  const handleCreateQrVerify = useCallback(async () => {
    const cleanCode = (employeeCode ?? '').trim();
    if (!cleanCode) {
      setLocalError('ID karyawan wajib terisi untuk membuat QR Verify.');
      return;
    }
    const todayIso = getTodayDateOnly('Asia/Jakarta');
    const createdAt = documentContext?.createdAt?.trim() || todayIso;
    const expiresAt =
      documentContext?.expiresAt?.trim() &&
      documentContext.expiresAt.trim() >= createdAt
        ? documentContext.expiresAt.trim()
        : addYearsToDateOnly(createdAt, 1);
    const documentType = resolveEsignDocumentTypeLabel({
      category: documentContext?.category,
      documentLabel: documentContext?.documentLabel,
    });
    const description = buildEsignAutoDescription({
      category: documentContext?.category,
      documentLabel: documentContext?.documentLabel,
      documentNumber: documentContext?.documentNumber,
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
      const verifyUrl = buildEsignVerifyUrl(created.token, {
        currentOrigin:
          typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      const processed = await generateBrandedQrSignaturePng(verifyUrl);
      applyProcessedSignature(processed, 'QR Verify berhasil dibuat', {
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
  }, [applyProcessedSignature, cleanDisplayName, documentContext, employeeCode]);

  const handlePasteEvent = useCallback(
    (event: ClipboardEvent<HTMLDivElement>) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            event.preventDefault();
            void handleImageBlob(blob, 'TTD ditempel dari clipboard');
            return;
          }
        }
      }
    },
    [handleImageBlob],
  );

  const handlePasteButtonClick = useCallback(async () => {
    setLocalError(null);
    if (!navigator.clipboard?.read) {
      setLocalError(
        'Browser tidak mendukung baca clipboard otomatis. Klik area ini lalu tekan Ctrl+V.',
      );
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          await handleImageBlob(blob, 'TTD ditempel dari clipboard');
          return;
        }
      }
      setLocalError(
        'Tidak ada gambar di clipboard. Salin gambar tanda tangan dulu, lalu tempel.',
      );
    } catch {
      setLocalError('Izin clipboard ditolak. Klik area TTD ini lalu tekan Ctrl+V.');
    }
  }, [handleImageBlob]);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setIsDragging(false);
      const file = event.dataTransfer?.files?.[0];
      if (file) {
        void openFileInModal(file);
      }
    },
    [openFileInModal],
  );

  function handleUseSaved() {
    if (!savedEntry) return;
    setVerifyToken(null);
    onChange({
      dataUrl: savedEntry.dataUrl,
      width: savedEntry.width,
      height: savedEntry.height,
    });
    setLocalError(null);
    setNotice('TTD tersimpan dipasang.');
  }

  function handleRemoveCurrent() {
    setVerifyToken(null);
    onChange({ dataUrl: '', width: 0, height: 0 });
    setLocalError(null);
  }

  function handleDeleteSaved() {
    removeSavedEmployeeSignature({ employeeCode, fullName: employeeName });
    setSavedEntry(null);
    if (signatureDataUrl && savedEntry && signatureDataUrl === savedEntry.dataUrl) {
      setVerifyToken(null);
      onChange({ dataUrl: '', width: 0, height: 0 });
    }
    setNotice('TTD tersimpan dihapus.');
  }

  const displayError = localError || error;
  const hasDifferentSaved =
    Boolean(savedEntry) && (!signatureDataUrl || signatureDataUrl !== savedEntry?.dataUrl);
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : undefined;

  return (
    <div
      data-testid="employee-signature-box"
      tabIndex={0}
      onPaste={handlePasteEvent}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-lg border p-4 space-y-3 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
        isDragging
          ? 'border-brand bg-brand-soft/30 border-dashed'
          : 'border-border-base bg-surface-subtle/50'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">
            Tanda Tangan Karyawan (Diajukan oleh)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasDifferentSaved ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="sig-use-saved-btn"
              onClick={handleUseSaved}
            >
              <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" aria-hidden="true" />
              Pakai TTD Tersimpan
            </Button>
          ) : null}

          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="sig-paste-btn"
            disabled={isProcessing}
            onClick={() => void handlePasteButtonClick()}
          >
            <ClipboardPaste className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            Tempel TTD
          </Button>

          <SignatureActionButtons
            size="sm"
            busy={isProcessing}
            testIdPrefix="sig"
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
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        className="hidden"
        data-testid="sig-upload-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) {
            void openFileInModal(file);
          }
        }}
      />

      {signatureDataUrl ? (
        <div className="rounded-lg border border-border-base bg-white px-4 py-3 flex flex-col items-center justify-center gap-2 relative">
          <button
            type="button"
            data-testid="sig-clear-current-btn"
            onClick={handleRemoveCurrent}
            aria-label="Lepas tanda tangan dari formulir"
            title="Lepas tanda tangan"
            className="absolute top-2 right-2 h-7 w-7 rounded-md inline-flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
          <p className="text-xs text-ink-secondary">Diajukan oleh,</p>
          <img
            src={signatureDataUrl}
            alt={`Tanda tangan ${cleanDisplayName || 'karyawan'}`}
            data-testid="employee-signature-preview-img"
            className="max-h-20 max-w-[220px] object-contain select-none"
          />
          <p className="text-xs font-medium text-ink">
            {cleanDisplayName || 'Nama Karyawan'}
          </p>
        </div>
      ) : (
        <div
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={-1}
          className="rounded-lg border border-dashed border-border-strong bg-white px-4 py-6 text-center cursor-pointer hover:border-brand transition-colors"
        >
          <p className="text-sm font-medium text-ink-secondary">
            {isProcessing
              ? 'Memproses tanda tangan...'
              : 'Klik untuk unggah, seret gambar ke sini, atau tekan Ctrl+V'}
          </p>
        </div>
      )}

      {verifyToken ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-emerald-700">
          <span>
            Token QR Verify:{' '}
            <code className="font-mono font-semibold">{verifyToken}</code>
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

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary">
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={removeBg}
              onChange={(event) => setRemoveBg(event.target.checked)}
              className="w-3.5 h-3.5 accent-brand cursor-pointer"
            />
            <span>Hapus latar putih otomatis</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={saveForReuse}
              onChange={(event) => setSaveForReuse(event.target.checked)}
              className="w-3.5 h-3.5 accent-brand cursor-pointer"
            />
            <span>Simpan TTD untuk karyawan ini</span>
          </label>
        </div>

        {savedEntry ? (
          <button
            type="button"
            data-testid="sig-delete-saved-btn"
            onClick={handleDeleteSaved}
            className="inline-flex items-center gap-1 text-danger hover:underline cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hapus TTD tersimpan</span>
          </button>
        ) : null}
      </div>

      {notice ? (
        <p className="text-xs font-medium text-emerald-700" role="status">
          {notice}
        </p>
      ) : null}

      {displayError ? (
        <p className="text-xs font-medium text-danger" role="alert">
          {displayError}
        </p>
      ) : null}

      <SignatureDrawModal
        open={drawModalOpen}
        signerName={cleanDisplayName}
        initialImage={drawInitialImage}
        onClose={() => {
          setDrawModalOpen(false);
          setDrawInitialImage(null);
        }}
        onSave={(processed) => {
          applyProcessedSignature(processed, 'TTD berhasil dipasang');
          setDrawInitialImage(null);
        }}
      />
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void openFileInModal(file)}
        title="Ambil Foto Tanda Tangan"
        subtitle="Foto tanda tangan di atas kertas putih dengan pencahayaan terang agar mudah dibersihkan otomatis."
        filePrefix="ttd-karyawan"
      />
    </div>
  );
}
