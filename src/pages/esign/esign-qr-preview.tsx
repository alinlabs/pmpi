import { Check, Copy, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Modal, ModalHeader } from '../../components/modal';
import { generateBrandedQrSignaturePng } from '../../features/esign/esign-qr-generator';
import {
  buildEsignVerifyUrl,
  type EsignVerifyRecord,
} from '../../features/esign/esign-verify-helpers';

const qrDataUrlCache = new Map<string, string>();

export function useBrandedQrDataUrl(
  data: string,
  sizePx = 512,
  quietZoneModules = 2,
): {
  dataUrl: string | null;
  error: boolean;
} {
  const cacheKey = `${sizePx}:${quietZoneModules}:${data}`;
  const [dataUrl, setDataUrl] = useState<string | null>(
    () => (data ? qrDataUrlCache.get(cacheKey) ?? null : null),
  );
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    if (!data) {
      setDataUrl(null);
      setError(false);
      return () => {
        active = false;
      };
    }

    const cached = qrDataUrlCache.get(cacheKey);
    if (cached) {
      setDataUrl(cached);
      setError(false);
      return () => {
        active = false;
      };
    }

    setError(false);
    generateBrandedQrSignaturePng(data, { sizePx, quietZoneModules })
      .then((res) => {
        qrDataUrlCache.set(cacheKey, res.dataUrl);
        if (active) setDataUrl(res.dataUrl);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
    };
  }, [cacheKey, data, sizePx, quietZoneModules]);

  return { dataUrl, error };
}

export function downloadQrDataUrl(dataUrl: string, token: string): void {
  const safeToken = token.replace(/[^A-Za-z0-9_-]/g, '') || 'esign';
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `qr-verify-${safeToken}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export interface EsignQrImageProps {
  value: string;
  alt: string;
  sizePx?: number;
  className?: string;
}

export function EsignQrImage({
  value,
  alt,
  sizePx = 512,
  className = 'w-14 h-14',
}: EsignQrImageProps) {
  const { dataUrl, error } = useBrandedQrDataUrl(value, sizePx);

  if (error) {
    return (
      <div
        className={`${className} rounded-lg border border-border-base bg-surface-subtle flex items-center justify-center text-[10px] text-ink-muted text-center p-1`}
      >
        QR gagal
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        aria-hidden="true"
        className={`${className} rounded-lg border border-border-base bg-surface-subtle animate-pulse`}
      />
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      className={`${className} object-contain bg-white rounded-lg border border-border-base p-1`}
    />
  );
}

export interface EsignQrModalProps {
  open: boolean;
  record: EsignVerifyRecord | null;
  employeeName?: string;
  onClose: () => void;
}

export function EsignQrModal({
  open,
  record,
  employeeName,
  onClose,
}: EsignQrModalProps) {
  const [copied, setCopied] = useState(false);

  const verifyUrl = record
    ? buildEsignVerifyUrl(record.token, {
        currentOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
      })
    : '';

  const { dataUrl } = useBrandedQrDataUrl(open ? verifyUrl : '', 640);

  async function handleCopy() {
    if (!verifyUrl) return;
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      size="sm"
      header={
        <ModalHeader
          title="QR Code Verifikasi"
          subtitle={employeeName || (record ? `ID: ${record.employee_id}` : undefined)}
          onClose={onClose}
        />
      }
      bodyClassName="px-6 py-5"
    >
      {record ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="p-3 bg-white rounded-xl border border-border-base shadow-xs">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={`QR Verify untuk token ${record.token}`}
                data-testid="esign-qr-modal-image"
                className="w-60 h-60 object-contain"
              />
            ) : (
              <div className="w-60 h-60 rounded-lg bg-surface-subtle animate-pulse" />
            )}
          </div>

          <div className="space-y-1 w-full">
            <div className="flex items-center justify-center gap-2">
              <span className="text-xs text-ink-muted">Token:</span>
              <code className="font-mono text-xs font-semibold text-ink bg-surface-subtle border border-border-base px-2 py-0.5 rounded">
                {record.token}
              </code>
            </div>
            <p className="text-xs text-ink-muted break-all leading-relaxed">{verifyUrl}</p>
          </div>

          <div className="w-full grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-base bg-surface hover:bg-surface-subtle px-3 py-2 text-xs sm:text-sm font-medium text-ink transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span className="text-emerald-700">Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Salin Tautan</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!dataUrl}
              onClick={() => dataUrl && downloadQrDataUrl(dataUrl, record.token)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 px-3 py-2 text-xs sm:text-sm font-medium text-white transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Unduh QR</span>
            </button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
