import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type PointerEvent,
} from 'react';
import { Check, ClipboardPaste, Eraser, PenTool, Trash2, Upload, X } from 'lucide-react';
import { Button } from '../../components/button';
import {
  isSafeSignatureDataUrl,
  loadSavedEmployeeSignature,
  normalizeEmployeeSignatureKey,
  processSignatureCanvasToPng,
  processSignatureImageBlobToPng,
  removeSavedEmployeeSignature,
  saveEmployeeSignature,
  type SavedEmployeeSignatureEntry,
} from '../../features/documents/employee-signature-store';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';

export interface EmployeeSignatureBoxProps {
  employeeName: string;
  employeeCode?: string;
  signatureDataUrl: string;
  signatureWidth?: number;
  signatureHeight?: number;
  error?: string;
  onChange: (next: { dataUrl: string; width: number; height: number }) => void;
}

type InputMode = 'idle' | 'draw';

export function EmployeeSignatureBox({
  employeeName,
  employeeCode,
  signatureDataUrl,
  error,
  onChange,
}: EmployeeSignatureBoxProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [mode, setMode] = useState<InputMode>('idle');
  const [hasStroke, setHasStroke] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [removeBg, setRemoveBg] = useState(true);
  const [saveForReuse, setSaveForReuse] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedEntry, setSavedEntry] = useState<SavedEmployeeSignatureEntry | null>(null);

  const cleanDisplayName = employeeName.trim()
    ? formatContractPersonName(employeeName)
    : '';
  const storageKey = normalizeEmployeeSignatureKey({
    employeeCode,
    fullName: employeeName,
  });

  // Check if there is a saved signature for the selected/typed employee
  useEffect(() => {
    const entry = loadSavedEmployeeSignature({
      employeeCode,
      fullName: employeeName,
    });
    setSavedEntry(entry);
  }, [employeeCode, employeeName, signatureDataUrl]);

  // Auto-dismiss transient feedback notice
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(id);
  }, [notice]);

  const applyProcessedSignature = useCallback(
    (
      processed: { dataUrl: string; width: number; height: number },
      sourceLabel: string,
    ) => {
      if (!isSafeSignatureDataUrl(processed.dataUrl)) {
        setLocalError('Ukuran gambar terlalu besar. Gunakan gambar tanda tangan yang lebih kecil.');
        return;
      }
      setLocalError(null);
      onChange(processed);
      setMode('idle');
      if (saveForReuse && storageKey) {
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
          setNotice(`${sourceLabel} & disimpan untuk ${cleanDisplayName || 'karyawan ini'}.`);
          return;
        }
      }
      setNotice(sourceLabel);
    },
    [cleanDisplayName, employeeCode, employeeName, onChange, saveForReuse, storageKey],
  );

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
      setLocalError('Browser tidak mendukung baca clipboard otomatis. Klik area ini lalu tekan Ctrl+V.');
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
      setLocalError('Tidak ada gambar di clipboard. Salin gambar tanda tangan dulu, lalu tempel.');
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
        void handleImageBlob(file, 'TTD diunggah');
      }
    },
    [handleImageBlob],
  );

  // Initialize signature drawing canvas with DPR scaling
  useEffect(() => {
    if (mode !== 'draw') return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width));
    const h = Math.max(140, Math.round(rect.height));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#111827';
    }
    setHasStroke(false);
  }, [mode]);

  function getCanvasCoords(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.preventDefault();
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    const pt = getCanvasCoords(event);
    isDrawingRef.current = true;
    lastPointRef.current = pt;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.1, 0, Math.PI * 2);
      ctx.fillStyle = '#111827';
      ctx.fill();
      setHasStroke(true);
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    const canvas = drawCanvasRef.current;
    const last = lastPointRef.current;
    if (!canvas || !last) return;
    const pt = getCanvasCoords(event);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    lastPointRef.current = pt;
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    try {
      drawCanvasRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // ignore if already released
    }
  }

  function handleClearDrawCanvas() {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
  }

  function handleConfirmDrawing() {
    const canvas = drawCanvasRef.current;
    if (!canvas || !hasStroke) return;
    const processed = processSignatureCanvasToPng(canvas, {
      removeLightBackground: false,
    });
    applyProcessedSignature(processed, 'TTD berhasil dipasang');
  }

  function handleUseSaved() {
    if (!savedEntry) return;
    onChange({
      dataUrl: savedEntry.dataUrl,
      width: savedEntry.width,
      height: savedEntry.height,
    });
    setLocalError(null);
    setNotice('TTD tersimpan dipasang.');
  }

  function handleRemoveCurrent() {
    onChange({ dataUrl: '', width: 0, height: 0 });
    setLocalError(null);
  }

  function handleDeleteSaved() {
    removeSavedEmployeeSignature({ employeeCode, fullName: employeeName });
    setSavedEntry(null);
    if (signatureDataUrl && savedEntry && signatureDataUrl === savedEntry.dataUrl) {
      onChange({ dataUrl: '', width: 0, height: 0 });
    }
    setNotice('TTD tersimpan dihapus.');
  }

  const displayError = localError || error;
  const hasDifferentSaved =
    Boolean(savedEntry) && (!signatureDataUrl || signatureDataUrl !== savedEntry?.dataUrl);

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

          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="sig-upload-btn"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            Unggah
          </Button>

          <Button
            type="button"
            variant={mode === 'draw' ? 'primary' : 'secondary'}
            size="sm"
            data-testid="sig-draw-toggle-btn"
            disabled={isProcessing}
            onClick={() => setMode((prev) => (prev === 'draw' ? 'idle' : 'draw'))}
          >
            <PenTool className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            {mode === 'draw' ? 'Tutup Pad' : 'Gambar'}
          </Button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) {
            void handleImageBlob(file, 'TTD diunggah');
          }
        }}
      />

      {mode === 'draw' ? (
        <div className="space-y-2.5">
          <div className="relative rounded-lg border border-border-strong bg-white overflow-hidden">
            <canvas
              ref={drawCanvasRef}
              data-testid="sig-draw-canvas"
              className="w-full h-40 touch-none cursor-crosshair block"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />
            {!hasStroke ? (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-ink-muted">
                Tanda tangan di sini menggunakan mouse atau sentuhan
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="tertiary"
              size="sm"
              onClick={handleClearDrawCanvas}
              disabled={!hasStroke}
            >
              <Eraser className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
              Bersihkan
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="tertiary" size="sm" onClick={() => setMode('idle')}>
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                data-testid="sig-draw-apply-btn"
                disabled={!hasStroke}
                onClick={handleConfirmDrawing}
              >
                <Check className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                Pasang TTD
              </Button>
            </div>
          </div>
        </div>
      ) : signatureDataUrl ? (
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
              ? 'Memproses gambar tanda tangan...'
              : 'Klik untuk unggah, seret gambar ke sini, atau tekan Ctrl+V'}
          </p>
        </div>
      )}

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
    </div>
  );
}
