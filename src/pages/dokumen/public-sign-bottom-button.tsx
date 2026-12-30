import {
  Camera,
  ChevronUp,
  Feather,
  PenTool,
  Upload,
} from 'lucide-react';
import { useRef, useState, type MutableRefObject } from 'react';
import { Button } from '../../components/button';
import { FloatingPopover } from '../../components/floating-popover';

export interface DispensasiEmployeeSignActions {
  openManualDraw: () => void;
  openUploadFile: () => void;
  openCamera: () => void;
}

export interface PublicSignBottomButtonProps {
  actionsRef: MutableRefObject<DispensasiEmployeeSignActions | null>;
  busy?: boolean;
  disabled?: boolean;
}

export function PublicSignBottomButton({
  actionsRef,
  busy = false,
  disabled = false,
}: PublicSignBottomButtonProps) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);

  const isDisabled = disabled || busy;

  const triggerAction = (key: keyof DispensasiEmployeeSignActions) => {
    setOpen(false);
    const handler = actionsRef.current?.[key];
    handler?.();
  };

  return (
    <div ref={anchorRef} className="w-full">
      <Button
        type="button"
        variant="primary"
        loading={busy}
        disabled={isDisabled}
        data-testid="public-dispensasi-sign-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Tanda tangani formulir"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[44px] px-4"
      >
        <PenTool className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{busy ? 'Memproses...' : 'Tanda Tangani'}</span>
        <ChevronUp
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </Button>

      <FloatingPopover
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        align="start"
        preferredPlacement="top"
        matchAnchorWidth
        minWidth={0}
        estimatedHeight={200}
        className="overflow-hidden"
      >
        <div
          role="menu"
          aria-label="Pilihan tanda tangan pemohon"
          data-testid="public-dispensasi-sign-menu"
          className="p-1.5 space-y-0.5"
        >
          <p className="px-3 pt-1 pb-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            Opsi Tanda Tangan Pemohon
          </p>

          <button
            type="button"
            role="menuitem"
            data-testid="public-sign-option-manual"
            onClick={() => triggerAction('openManualDraw')}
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

          <button
            type="button"
            role="menuitem"
            data-testid="public-sign-option-upload-file"
            onClick={() => triggerAction('openUploadFile')}
            className="w-full flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:bg-surface-subtle cursor-pointer"
          >
            <Upload className="w-4 h-4 text-ink-secondary mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-ink leading-tight">Pilih File</div>
              <div className="text-xs text-ink-muted leading-snug">
                Unggah PNG, JPG, atau WebP
              </div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="public-sign-option-camera"
            onClick={() => triggerAction('openCamera')}
            className="w-full flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:bg-surface-subtle cursor-pointer"
          >
            <Camera className="w-4 h-4 text-brand mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-ink leading-tight">Ambil Gambar</div>
              <div className="text-xs text-ink-muted leading-snug">
                Buka kamera secara langsung
              </div>
            </div>
          </button>
        </div>
      </FloatingPopover>
    </div>
  );
}
