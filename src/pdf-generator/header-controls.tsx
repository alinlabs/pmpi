import {
  ChevronUp,
  Download,
  FileImage,
  FileText,
  Printer,
  Settings,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BottomAction } from '../components/bottom-action';
import { Button, getButtonClasses } from '../components/button';
import { FloatingPopover } from '../components/floating-popover';
import { shouldClosePopoverOnScroll } from '../components/floating-popover-utils';
import { OptionCheckCircle } from '../components/option-check-circle';
import { DocumentSettingsSidebar } from './document-settings-sidebar';
import type { PdfZoomPreset } from './view';
import {
  MAX_PDF_ZOOM_PERCENT,
  MIN_PDF_ZOOM_PERCENT,
  PDF_ZOOM_PRESET_PERCENTS,
  parsePdfZoomInput,
  stepPdfZoomPercent,
  zoomPercentToRatio,
  zoomRatioToPercent,
} from './zoom-utils';

export interface PdfHeaderExtraMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  testId?: string;
  onSelect: () => void | Promise<void>;
}

export interface PdfHeaderControlsProps {
  zoom: PdfZoomPreset;
  onZoomChange: (nextZoom: PdfZoomPreset) => void;
  ready: boolean;
  printing?: boolean;
  exportingDocx?: boolean;
  exportingJpg?: boolean;
  onPrint: () => void;
  onDownload: () => void;
  onDownloadDocx?: () => Promise<void> | void;
  onDownloadJpg?: () => Promise<void> | void;
  extraMenuItems?: readonly PdfHeaderExtraMenuItem[];
}

export function PdfHeaderControls({
  zoom,
  onZoomChange,
  ready,
  printing = false,
  exportingDocx = false,
  exportingJpg = false,
  onPrint,
  onDownload,
  onDownloadDocx,
  onDownloadJpg,
  extraMenuItems,
}: PdfHeaderControlsProps) {
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [mobileDownloadMenuOpen, setMobileDownloadMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [zoomEditing, setZoomEditing] = useState(false);
  const [zoomInputText, setZoomInputText] = useState('100');

  const zoomContainerRef = useRef<HTMLDivElement | null>(null);
  const zoomInputRef = useRef<HTMLInputElement | null>(null);
  const zoomButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileAnchorRef = useRef<HTMLDivElement | null>(null);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);

  const zoomPercent = zoomRatioToPercent(zoom);
  const canZoomOut = zoomPercent > MIN_PDF_ZOOM_PERCENT;
  const canZoomIn = zoomPercent < MAX_PDF_ZOOM_PERCENT;

  const commitZoomInput = useCallback(() => {
    const parsed = parsePdfZoomInput(zoomInputText);
    if (parsed !== null) {
      onZoomChange(zoomPercentToRatio(parsed));
    }
    setZoomEditing(false);
  }, [zoomInputText, onZoomChange]);

  const cancelZoomEditing = useCallback(() => {
    setZoomEditing(false);
    setZoomInputText(String(zoomPercent));
  }, [zoomPercent]);

  function openZoomEditor() {
    if (!ready) return;
    setDownloadMenuOpen(false);
    setMobileDownloadMenuOpen(false);
    setZoomInputText(String(zoomPercent));
    setZoomEditing(true);
  }

  function stepZoom(direction: -1 | 1) {
    setZoomEditing(false);
    const nextPercent = stepPdfZoomPercent(zoomPercent, direction);
    onZoomChange(zoomPercentToRatio(nextPercent));
  }

  function selectPresetPercent(preset: number) {
    onZoomChange(zoomPercentToRatio(preset));
    setZoomEditing(false);
    setZoomInputText(String(preset));
    requestAnimationFrame(() => {
      zoomButtonRef.current?.focus();
    });
  }

  useEffect(() => {
    if (!zoomEditing) return;
    const input = zoomInputRef.current;
    if (input) {
      input.focus({ preventScroll: true });
      input.select();
    }
  }, [zoomEditing]);

  useEffect(() => {
    if (!zoomEditing) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        zoomContainerRef.current &&
        !zoomContainerRef.current.contains(event.target as Node)
      ) {
        commitZoomInput();
      }
    }

    function handleScroll(event: Event) {
      if (shouldClosePopoverOnScroll(event.target, zoomContainerRef.current)) {
        commitZoomInput();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [zoomEditing, commitZoomInput]);

  useEffect(() => {
    if (!downloadMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setDownloadMenuOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleScroll(event: Event) {
      if (shouldClosePopoverOnScroll(event.target, menuContainerRef.current)) {
        setDownloadMenuOpen(false);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [downloadMenuOpen]);

  return (
    <div className="inline-flex items-center gap-2">
      <div ref={zoomContainerRef} className="relative">
        <div
          role="group"
          aria-label="Kontrol skala dokumen"
          className="inline-flex items-center rounded-lg border border-border-strong bg-surface divide-x divide-border-base overflow-hidden"
        >
          <button
            type="button"
            onClick={() => stepZoom(-1)}
            disabled={!canZoomOut || !ready}
            aria-label="Perkecil tampilan dokumen"
            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-subtle disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ZoomOut className="w-4 h-4" aria-hidden="true" />
          </button>

          {zoomEditing ? (
            <div className="min-h-[34px] min-w-[64px] px-1.5 inline-flex items-center justify-center bg-surface-subtle">
              <label htmlFor="pdf-zoom-input" className="sr-only">
                Persentase skala dokumen (50 hingga 150)
              </label>
              <input
                ref={zoomInputRef}
                id="pdf-zoom-input"
                type="text"
                inputMode="numeric"
                aria-label="Persentase skala dokumen"
                aria-valuemin={MIN_PDF_ZOOM_PERCENT}
                aria-valuemax={MAX_PDF_ZOOM_PERCENT}
                value={zoomInputText}
                onChange={(event) => {
                  const cleaned = event.target.value.replace(/[^\d]/g, '').slice(0, 3);
                  setZoomInputText(cleaned);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    commitZoomInput();
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    cancelZoomEditing();
                    requestAnimationFrame(() => {
                      zoomButtonRef.current?.focus();
                    });
                  }
                }}
                className="w-9 bg-transparent text-center text-xs font-semibold text-ink tabular-nums focus:outline-none"
              />
              <span className="text-xs text-ink-muted select-none" aria-hidden="true">
                %
              </span>
            </div>
          ) : (
            <button
              ref={zoomButtonRef}
              type="button"
              disabled={!ready}
              data-testid="pdf-zoom-percent"
              aria-label={`Ubah skala tampilan dokumen (${zoomPercent}%)`}
              aria-haspopup="listbox"
              aria-expanded={zoomEditing}
              onClick={openZoomEditor}
              className="min-h-[34px] min-w-[54px] px-2 text-center text-xs font-medium text-ink tabular-nums hover:bg-surface-subtle disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              {zoomPercent}%
            </button>
          )}

          <button
            type="button"
            onClick={() => stepZoom(1)}
            disabled={!canZoomIn || !ready}
            aria-label="Perbesar tampilan dokumen"
            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-subtle disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ZoomIn className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {zoomEditing ? (
          <div
            role="listbox"
            aria-label="Pilihan skala tampilan"
            className="absolute left-1/2 -translate-x-1/2 mt-1.5 w-36 rounded-lg bg-surface border border-border-base shadow-lg py-1 z-50"
          >
            {PDF_ZOOM_PRESET_PERCENTS.map((preset) => {
              const selected = zoomPercent === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    selectPresetPercent(preset);
                  }}
                  className={`w-full px-3 py-1.5 text-left text-sm flex items-center justify-between cursor-pointer transition-colors ${
                    selected
                      ? 'bg-brand-tint text-brand font-medium'
                      : 'text-ink hover:bg-surface-subtle'
                  }`}
                >
                  <span className="tabular-nums">{preset}%</span>
                  <OptionCheckCircle selected={selected} size="sm" />
                </button>
              );
            })}
            <p className="mt-1 border-t border-border-base px-3 pt-1.5 pb-1 text-[11px] text-ink-muted tabular-nums">
              Min {MIN_PDF_ZOOM_PERCENT}% · Maks {MAX_PDF_ZOOM_PERCENT}%
            </p>
          </div>
        ) : null}
      </div>

      <div ref={menuContainerRef} className="relative hidden lg:block">
        <button
          ref={triggerRef}
          type="button"
          disabled={!ready || printing || exportingDocx || exportingJpg}
          aria-haspopup="menu"
          aria-expanded={downloadMenuOpen}
          aria-busy={printing || exportingDocx || exportingJpg || undefined}
          onClick={() => {
            setZoomEditing(false);
            setDownloadMenuOpen((prev) => !prev);
          }}
          className={getButtonClasses('primary', 'sm')}
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>{exportingDocx ? 'Menyiapkan...' : 'Unduh'}</span>
        </button>

        {downloadMenuOpen ? (
          <div
            role="menu"
            aria-label="Menu cetak dan unduh dokumen"
            className="absolute right-0 mt-1.5 w-52 rounded-lg bg-surface border border-border-base shadow-lg py-1 z-50"
          >
            <button
              type="button"
              role="menuitem"
              data-testid="pdf-menu-print"
              onClick={() => {
                setDownloadMenuOpen(false);
                onPrint();
              }}
              className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
            >
              <Printer className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
              <span>Print</span>
            </button>
            <button
              type="button"
              role="menuitem"
              data-testid="pdf-menu-download-pdf"
              onClick={() => {
                setDownloadMenuOpen(false);
                onDownload();
              }}
              className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
              <span>Unduh PDF</span>
            </button>
            {onDownloadDocx ? (
              <button
                type="button"
                role="menuitem"
                data-testid="pdf-menu-download-docx"
                onClick={() => {
                  setDownloadMenuOpen(false);
                  void onDownloadDocx();
                }}
                className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <FileText className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                <span>Unduh Docs (.docx)</span>
              </button>
            ) : null}
            {onDownloadJpg ? (
              <button
                type="button"
                role="menuitem"
                data-testid="pdf-menu-download-jpg"
                onClick={() => {
                  setDownloadMenuOpen(false);
                  void onDownloadJpg();
                }}
                className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <FileImage className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                <span>Unduh JPG</span>
              </button>
            ) : null}
            {extraMenuItems && extraMenuItems.length > 0 ? (
              <>
                <div className="my-1 border-t border-border-base" role="separator" />
                {extraMenuItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    data-testid={item.testId}
                    onClick={() => {
                      setDownloadMenuOpen(false);
                      void item.onSelect();
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      <button
        ref={settingsButtonRef}
        type="button"
        data-testid="pdf-settings-toggle"
        aria-label="Pengaturan dokumen"
        aria-haspopup="dialog"
        aria-expanded={settingsOpen}
        title="Pengaturan dokumen (font, ukuran kertas, margin)"
        onClick={() => {
          setZoomEditing(false);
          setDownloadMenuOpen(false);
          setMobileDownloadMenuOpen(false);
          setSettingsOpen((prev) => !prev);
        }}
        className={`min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors shrink-0 ${
          settingsOpen
            ? 'border-brand bg-brand-tint text-brand'
            : 'border-border-strong bg-surface text-ink-secondary hover:text-ink hover:bg-surface-subtle'
        }`}
      >
        <Settings className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      <DocumentSettingsSidebar
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        returnFocusRef={settingsButtonRef}
      />

      <BottomAction mobileOnly>
        <div ref={mobileAnchorRef} className="w-full">
          <Button
            type="button"
            variant="primary"
            disabled={!ready || printing || exportingDocx || exportingJpg}
            data-testid="pdf-mobile-download-trigger"
            aria-haspopup="menu"
            aria-expanded={mobileDownloadMenuOpen}
            aria-busy={printing || exportingDocx || exportingJpg || undefined}
            onClick={() => {
              setZoomEditing(false);
              setSettingsOpen(false);
              setMobileDownloadMenuOpen((prev) => !prev);
            }}
            className="w-full min-h-[44px] px-4"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{exportingDocx ? 'Menyiapkan...' : 'Unduh'}</span>
            <ChevronUp
              className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                mobileDownloadMenuOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </Button>

          <FloatingPopover
            open={mobileDownloadMenuOpen}
            anchorRef={mobileAnchorRef}
            onClose={() => setMobileDownloadMenuOpen(false)}
            align="start"
            preferredPlacement="top"
            matchAnchorWidth
            minWidth={0}
            estimatedHeight={224 + (extraMenuItems?.length ?? 0) * 40}
            className="overflow-hidden"
          >
            <div
              role="menu"
              aria-label="Menu cetak dan unduh dokumen"
              data-testid="pdf-mobile-download-menu"
              className="py-1"
            >
              <button
                type="button"
                role="menuitem"
                data-testid="pdf-mobile-menu-print"
                onClick={() => {
                  setMobileDownloadMenuOpen(false);
                  onPrint();
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <Printer className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                <span>Print</span>
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="pdf-mobile-menu-download-pdf"
                onClick={() => {
                  setMobileDownloadMenuOpen(false);
                  onDownload();
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                <span>Unduh PDF</span>
              </button>
              {onDownloadDocx ? (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="pdf-mobile-menu-download-docx"
                  onClick={() => {
                    setMobileDownloadMenuOpen(false);
                    void onDownloadDocx();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <FileText className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                  <span>Unduh Docs (.docx)</span>
                </button>
              ) : null}
              {onDownloadJpg ? (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="pdf-mobile-menu-download-jpg"
                  onClick={() => {
                    setMobileDownloadMenuOpen(false);
                    void onDownloadJpg();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <FileImage className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                  <span>Unduh JPG</span>
                </button>
              ) : null}
              {extraMenuItems && extraMenuItems.length > 0 ? (
                <>
                  <div className="my-1 border-t border-border-base" role="separator" />
                  {extraMenuItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      data-testid={item.testId}
                      onClick={() => {
                        setMobileDownloadMenuOpen(false);
                        void item.onSelect();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-sm text-ink hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </>
              ) : null}
            </div>
          </FloatingPopover>
        </div>
      </BottomAction>
    </div>
  );
}
