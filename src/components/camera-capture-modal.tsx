import { Camera, RefreshCw, RotateCcw, Check, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button } from './button';
import { Modal, ModalHeader } from './modal';

export interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  title?: string;
  subtitle?: string;
  filePrefix?: string;
}

export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  title = 'Ambil Gambar dari Kamera',
  subtitle = 'Arahkan dokumen atau gambar ke dalam bingkai lalu tekan Ambil Foto.',
  filePrefix = 'kamera',
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);

  const isOpenRef = useRef(open);
  const requestSeqRef = useRef(0);
  isOpenRef.current = open;

  const stopStream = useCallback(() => {
    requestSeqRef.current += 1;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearCaptured = useCallback(() => {
    setCapturedBlob(null);
    setCapturedUrl((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      if (!isOpenRef.current) return;
      const requestSeq = ++requestSeqRef.current;
      setCameraError(null);
      setStarting(true);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setStarting(false);
        setCameraError(
          'Browser ini tidak mendukung akses kamera langsung. Gunakan tombol di bawah untuk membuka kamera perangkat atau memilih gambar.',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (!isOpenRef.current || requestSeq !== requestSeqRef.current) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        if (!isOpenRef.current || requestSeq !== requestSeqRef.current) {
          return;
        }
        const errName =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: unknown }).name ?? '')
            : '';
        const message =
          errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
            ? 'Izin akses kamera ditolak. Izinkan akses kamera pada pengaturan browser/perangkat, atau gunakan tombol di bawah untuk membuka kamera perangkat atau memilih gambar.'
            : errName === 'SecurityError'
              ? 'Akses kamera diblokir oleh kebijakan keamanan frame atau koneksi non-HTTPS. Gunakan tombol di bawah untuk mengambil foto atau memilih file gambar.'
              : errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
                ? 'Kamera tidak terdeteksi pada perangkat ini. Silakan pilih file gambar dari perangkat.'
                : errName === 'NotReadableError' || errName === 'TrackStartError'
                  ? 'Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi tersebut lalu coba lagi, atau pilih file gambar.'
                  : 'Kamera tidak dapat dibuka saat ini. Anda tetap dapat membuka kamera perangkat atau memilih gambar.';
        setCameraError(message);
      } finally {
        if (requestSeq === requestSeqRef.current) {
          setStarting(false);
        }
      }
    },
    [stopStream],
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      clearCaptured();
      setCameraError(null);
      return;
    }
    if (!capturedUrl) {
      void startCamera(facingMode);
    }
    return () => {
      stopStream();
    };
  }, [open, facingMode, capturedUrl, startCamera, stopStream, clearCaptured]);

  const handleClose = () => {
    stopStream();
    clearCaptured();
    setCameraError(null);
    onClose();
  };

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopStream();
        const url = URL.createObjectURL(blob);
        setCapturedBlob(blob);
        setCapturedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      },
      'image/jpeg',
      0.9,
    );
  };

  const handleConfirm = () => {
    if (!capturedBlob) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const file = new File([capturedBlob], `${filePrefix}-${stamp}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
    handleClose();
    onCapture(file);
  };

  const handleFallbackSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    handleClose();
    onCapture(file);
  };

  const handleSwitchCamera = () => {
    clearCaptured();
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="lg"
      header={
        <ModalHeader
          title={title}
          subtitle={subtitle}
          leading={
            <span className="w-9 h-9 rounded-lg bg-brand-soft text-brand inline-flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" aria-hidden="true" />
            </span>
          }
          onClose={handleClose}
        />
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2">
            {!capturedUrl ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="camera-switch-btn"
                disabled={starting || Boolean(cameraError)}
                onClick={handleSwitchCamera}
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ganti Kamera</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="camera-retake-btn"
                onClick={clearCaptured}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ulangi</span>
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="tertiary" size="sm" onClick={handleClose}>
              Batal
            </Button>
            {capturedUrl ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                data-testid="camera-use-photo-btn"
                onClick={handleConfirm}
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Gunakan Gambar</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="sm"
                data-testid="camera-snap-btn"
                disabled={starting || Boolean(cameraError)}
                onClick={handleSnap}
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ambil Foto</span>
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <input
          ref={fallbackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          data-testid="camera-fallback-input"
          onChange={handleFallbackSelect}
          className="sr-only"
          aria-label="Buka kamera perangkat untuk mengambil gambar"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          data-testid="camera-gallery-input"
          onChange={handleFallbackSelect}
          className="sr-only"
          aria-label="Pilih file gambar dari galeri atau penyimpanan perangkat"
        />

        {capturedUrl ? (
          <div className="rounded-lg overflow-hidden border border-border-base bg-surface-subtle flex items-center justify-center">
            <img
              src={capturedUrl}
              alt="Hasil tangkapan kamera"
              data-testid="camera-captured-preview"
              className="max-h-[60vh] w-auto object-contain"
            />
          </div>
        ) : cameraError ? (
          <div
            data-testid="camera-error-state"
            className="rounded-lg border border-border-base bg-surface-subtle px-5 py-8 text-center space-y-3"
          >
            <Camera className="w-8 h-8 text-ink-muted mx-auto" aria-hidden="true" />
            <p className="text-sm text-ink leading-relaxed max-w-md mx-auto">
              {cameraError}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button
                type="button"
                variant="primary"
                size="sm"
                data-testid="camera-native-fallback-btn"
                onClick={() => fallbackInputRef.current?.click()}
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Buka Kamera Perangkat</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="camera-gallery-fallback-btn"
                onClick={() => galleryInputRef.current?.click()}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pilih Gambar</span>
              </Button>
              <Button
                type="button"
                variant="tertiary"
                size="sm"
                onClick={() => void startCamera(facingMode)}
              >
                Coba Lagi
              </Button>
            </div>
          </div>
        ) : (
          <div className="relative rounded-lg overflow-hidden border border-border-base bg-neutral-950 aspect-[4/3] sm:aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              data-testid="camera-video-preview"
              className="w-full h-full object-contain"
            />
            {starting ? (
              <div className="absolute inset-0 flex items-center justify-center bg-neutral-950/70 text-white text-sm">
                Membuka kamera...
              </div>
            ) : null}
          </div>
        )}
      </div>
    </Modal>
  );
}
