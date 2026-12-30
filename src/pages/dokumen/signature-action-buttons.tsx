import {
  Camera,
  Feather,
  PenTool,
  QrCode,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../components/button';
import { FloatingPopover } from '../../components/floating-popover';

export interface SignatureActionButtonsProps {
  size?: 'sm' | 'md';
  busy?: boolean;
  disabled?: boolean;
  compactLabels?: boolean;
  testIdPrefix?: string;
  unifiedCreateMenu?: boolean;
  createLabel?: string;
  onUploadClick: () => void;
  onCameraClick?: () => void;
  onCreateManual: () => void;
  onCreateQrId: () => void;
  onCreateQrVerify: () => void;
}

/**
 * Standardized two-button signature action controls:
 * 1. "Unggah" — opens image picker, or a menu with "Pilih File" & "Ambil Gambar" when camera is enabled
 * 2. "Buat" — opens a custom popover menu with 3 options: Manual, QR ID, QR Verify
 */
export function SignatureActionButtons({
  size = 'md',
  busy = false,
  disabled = false,
  compactLabels = false,
  testIdPrefix = 'sig',
  unifiedCreateMenu = false,
  createLabel = 'Buat',
  onUploadClick,
  onCameraClick,
  onCreateManual,
  onCreateQrId,
  onCreateQrVerify,
}: SignatureActionButtonsProps) {
  const uploadAnchorRef = useRef<HTMLDivElement | null>(null);
  const menuAnchorRef = useRef<HTMLDivElement | null>(null);
  const [uploadMenuOpen, setUploadMenuOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const isDisabled = disabled || busy;
  const iconClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <div
      className={
        unifiedCreateMenu
          ? 'flex w-full sm:w-auto sm:inline-flex items-center gap-2 shrink-0 min-w-0'
          : 'inline-flex items-center gap-2 shrink-0'
      }
    >
      {!unifiedCreateMenu ? (
        <div ref={uploadAnchorRef} className="shrink-0">
          <Button
            type="button"
            variant="secondary"
            size={size}
          disabled={isDisabled}
          data-testid={`${testIdPrefix}-upload-btn`}
          aria-label="Unggah atau ambil gambar tanda tangan"
          aria-haspopup={onCameraClick ? 'menu' : undefined}
          aria-expanded={onCameraClick ? uploadMenuOpen : undefined}
          onClick={() => {
            if (onCameraClick) {
              setMenuOpen(false);
              setUploadMenuOpen((prev) => !prev);
            } else {
              onUploadClick();
            }
          }}
          className={`${compactLabels ? '!px-2.5 sm:!px-4' : ''} ${
            uploadMenuOpen ? '!border-brand ring-2 ring-brand/15' : ''
          }`.trim()}
        >
          <Upload className={iconClass} aria-hidden="true" />
          <span className={compactLabels ? 'hidden sm:inline' : ''}>Unggah</span>
        </Button>

        {onCameraClick ? (
          <FloatingPopover
            open={uploadMenuOpen}
            anchorRef={uploadAnchorRef}
            onClose={() => setUploadMenuOpen(false)}
            align="end"
            minWidth={210}
            maxWidth={250}
            estimatedHeight={116}
            className="overflow-hidden"
          >
            <div
              role="menu"
              aria-label="Opsi unggah gambar tanda tangan"
              data-testid={`${testIdPrefix}-upload-menu`}
              className="p-1.5 space-y-0.5"
            >
              <button
                type="button"
                role="menuitem"
                data-testid={`${testIdPrefix}-option-upload-file`}
                onClick={() => {
                  setUploadMenuOpen(false);
                  onUploadClick();
                }}
                className="w-full flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-subtle cursor-pointer"
              >
                <Upload className="w-4 h-4 text-ink-secondary mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink leading-tight">
                    Pilih File
                  </div>
                  <div className="text-xs text-ink-muted leading-snug">
                    Unggah PNG, JPG, atau WebP
                  </div>
                </div>
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid={`${testIdPrefix}-option-camera`}
                onClick={() => {
                  setUploadMenuOpen(false);
                  onCameraClick();
                }}
                className="w-full flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-subtle cursor-pointer"
              >
                <Camera className="w-4 h-4 text-brand mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink leading-tight">
                    Ambil Gambar
                  </div>
                  <div className="text-xs text-ink-muted leading-snug">
                    Buka kamera secara langsung
                  </div>
                </div>
              </button>
            </div>
          </FloatingPopover>
        ) : null}
      </div>
      ) : null}

      <div
        ref={menuAnchorRef}
        className={unifiedCreateMenu ? 'w-full sm:w-auto shrink-0' : 'shrink-0'}
      >
        <Button
          type="button"
          variant="secondary"
          size={size}
          loading={busy}
          disabled={isDisabled}
          data-testid={`${testIdPrefix}-create-btn`}
          aria-label="Pilih cara membuat tanda tangan"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
          className={`${unifiedCreateMenu ? 'w-full sm:w-auto' : ''} ${
            compactLabels ? '!px-2.5 sm:!px-4' : ''
          } ${menuOpen ? '!border-brand ring-2 ring-brand/15' : ''}`.trim()}
        >
          <PenTool className={iconClass} aria-hidden="true" />
          {unifiedCreateMenu && !compactLabels ? (
            <>
              <span className="sm:hidden">
                {busy ? 'Membuat...' : 'Buat Tanda Tangan'}
              </span>
              <span className="hidden sm:inline">
                {busy ? 'Membuat...' : createLabel}
              </span>
            </>
          ) : (
            <span className={compactLabels ? 'hidden sm:inline' : ''}>
              {busy ? 'Membuat...' : createLabel}
            </span>
          )}
        </Button>

        <FloatingPopover
          open={menuOpen}
          anchorRef={menuAnchorRef}
          onClose={() => setMenuOpen(false)}
          align="end"
          minWidth={240}
          maxWidth={272}
          estimatedHeight={unifiedCreateMenu ? 286 : 176}
          className="overflow-hidden"
        >
          <div
            role="menu"
            aria-label="Opsi buat tanda tangan"
            data-testid={`${testIdPrefix}-create-menu`}
            className="p-1.5 space-y-0.5"
          >
            <button
              type="button"
              role="menuitem"
              data-testid={`${testIdPrefix}-option-manual`}
              onClick={() => {
                setMenuOpen(false);
                onCreateManual();
              }}
              className="w-full flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:bg-surface-subtle cursor-pointer"
            >
              <Feather className="w-4 h-4 text-brand mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-medium text-ink leading-tight">Manual</div>
                <div className="text-xs text-ink-muted leading-snug">
                  Gambar langsung di kanvas modal
                </div>
              </div>
            </button>

            {unifiedCreateMenu ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`${testIdPrefix}-option-upload-file`}
                  onClick={() => {
                    setMenuOpen(false);
                    onUploadClick();
                  }}
                  className="w-full flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:bg-surface-subtle cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-ink-secondary mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink leading-tight">
                      Pilih File
                    </div>
                    <div className="text-xs text-ink-muted leading-snug">
                      Unggah PNG, JPG, atau WebP
                    </div>
                  </div>
                </button>
                {onCameraClick ? (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={`${testIdPrefix}-option-camera`}
                    onClick={() => {
                      setMenuOpen(false);
                      onCameraClick();
                    }}
                    className="w-full flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:bg-surface-subtle cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-brand mt-0.5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink leading-tight">
                        Ambil Gambar
                      </div>
                      <div className="text-xs text-ink-muted leading-snug">
                        Buka kamera secara langsung
                      </div>
                    </div>
                  </button>
                ) : null}
              </>
            ) : null}

            <button
              type="button"
              role="menuitem"
              data-testid={`${testIdPrefix}-option-qr-id`}
              onClick={() => {
                setMenuOpen(false);
                onCreateQrId();
              }}
              className="w-full flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:bg-surface-subtle cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-ink-secondary mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-medium text-ink leading-tight">QR ID</div>
                <div className="text-xs text-ink-muted leading-snug">
                  QR berlogo berisi ID &amp; nama karyawan
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid={`${testIdPrefix}-option-qr-verify`}
              onClick={() => {
                setMenuOpen(false);
                onCreateQrVerify();
              }}
              className="w-full flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:bg-surface-subtle cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-medium text-ink leading-tight">QR Verify</div>
                <div className="text-xs text-ink-muted leading-snug">
                  QR berlogo tautan verifikasi dokumen
                </div>
              </div>
            </button>
          </div>
        </FloatingPopover>
      </div>
    </div>
  );
}
