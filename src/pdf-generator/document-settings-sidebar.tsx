import { ArrowUpRight, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { getButtonClasses } from '../components/button';
import { Combobox, type ComboboxOption } from '../components/form-field';
import {
  DOCUMENT_FONT_OPTIONS,
  type DocumentFontFamily,
} from '../data/schemas/document-detail-schemas';
import {
  DOCUMENT_MARGIN_PRESETS,
  DOCUMENT_PAPER_SIZE_OPTIONS,
  MAX_DOCUMENT_MARGIN_MM,
  MIN_DOCUMENT_MARGIN_MM,
  clampDocumentMarginMm,
  resetDocumentPrintSettings,
  updateDocumentPrintSettings,
  useDocumentPrintSettings,
  type DocumentHeaderLineStyle,
  type DocumentMarginsMm,
  type DocumentPaperSize,
} from '../features/settings/document-print-settings';
import {
  LETTERHEAD_TEMPLATES,
  getLetterheadTemplateMeta,
  type LetterheadTemplateId,
} from '../features/settings/letterhead-templates';

export interface DocumentSettingsSidebarProps {
  open: boolean;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
}

const MARGIN_FIELDS: ReadonlyArray<{
  key: keyof DocumentMarginsMm;
  label: string;
  idSuffix: string;
}> = [
  { key: 'top', label: 'Atas', idSuffix: 'top' },
  { key: 'bottom', label: 'Bawah', idSuffix: 'bottom' },
  { key: 'left', label: 'Kiri', idSuffix: 'left' },
  { key: 'right', label: 'Kanan', idSuffix: 'right' },
];

const HEADER_LINE_STYLE_OPTIONS: ReadonlyArray<{
  value: DocumentHeaderLineStyle;
  label: string;
}> = [
  { value: 'single', label: 'Single' },
  { value: 'double', label: 'Double' },
];

interface ChromeToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  testId: string;
  onToggle: (next: boolean) => void;
}

function ChromeToggleRow({
  id,
  label,
  description,
  checked,
  testId,
  onToggle,
}: ChromeToggleRowProps) {
  const descriptionId = `${id}-desc`;

  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block text-sm font-medium text-ink leading-snug cursor-pointer"
        >
          {label}
        </label>
        <p id={descriptionId} className="text-[11px] text-ink-muted leading-snug mt-0.5">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={descriptionId}
        data-testid={testId}
        onClick={() => onToggle(!checked)}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
          checked
            ? 'bg-brand border-brand'
            : 'bg-surface-subtle border-border-strong'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
            checked ? 'translate-x-[18px]' : 'translate-x-[2px]'
          }`}
        />
      </button>
    </div>
  );
}

export function DocumentSettingsSidebar({
  open,
  onClose,
  returnFocusRef,
}: DocumentSettingsSidebarProps) {
  const settings = useDocumentPrintSettings();
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const fontComboboxOptions = useMemo<ComboboxOption[]>(
    () =>
      DOCUMENT_FONT_OPTIONS.map((option) => ({
        value: option.value,
        label: option.label,
        eyebrow: option.description,
        keywords: `${option.label} ${option.description} ${option.value}`,
      })),
    [],
  );

  const paperComboboxOptions = useMemo<ComboboxOption[]>(
    () =>
      DOCUMENT_PAPER_SIZE_OPTIONS.map((option) => ({
        value: option.value,
        label: option.label,
        trailingText: option.dimensionsLabel,
        keywords: `${option.label} ${option.dimensionsLabel} ${option.value}`,
      })),
    [],
  );

  const kopTemplateOptions = useMemo<ComboboxOption[]>(
    () =>
      LETTERHEAD_TEMPLATES.map((template) => ({
        value: template.id,
        label: template.label,
        eyebrow: template.usageHint,
        keywords: `${template.label} ${template.shortLabel} ${template.description} ${template.id}`,
      })),
    [],
  );

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus({ preventScroll: true });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (document.querySelector('[data-testid="custom-combobox-popover"]')) {
          return;
        }
        event.preventDefault();
        onClose();
        requestAnimationFrame(() => {
          returnFocusRef?.current?.focus();
        });
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, returnFocusRef]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  function handleSelectFont(fontFamily: string) {
    if (!fontFamily) return;
    updateDocumentPrintSettings({ fontFamily: fontFamily as DocumentFontFamily });
  }

  function handleSelectPaper(paperSize: string) {
    if (!paperSize) return;
    updateDocumentPrintSettings({ paperSize: paperSize as DocumentPaperSize });
  }

  function handleSelectPreset(preset: (typeof DOCUMENT_MARGIN_PRESETS)[number]) {
    updateDocumentPrintSettings({
      marginMode: preset.marginMode,
      marginsMm: { ...preset.marginsMm },
    });
  }

  function handleMarginChange(key: keyof DocumentMarginsMm, rawValue: string) {
    const parsed = Number.parseFloat(rawValue);
    if (!Number.isFinite(parsed)) return;
    updateDocumentPrintSettings({
      marginMode: 'custom',
      marginsMm: { [key]: clampDocumentMarginMm(parsed) },
    });
  }

  function handleReset() {
    resetDocumentPrintSettings();
  }

  function isPresetActive(preset: (typeof DOCUMENT_MARGIN_PRESETS)[number]): boolean {
    if (preset.marginMode === 'default') {
      return settings.marginMode === 'default';
    }
    return (
      settings.marginMode === 'custom' &&
      settings.marginsMm.top === preset.marginsMm.top &&
      settings.marginsMm.bottom === preset.marginsMm.bottom &&
      settings.marginsMm.left === preset.marginsMm.left &&
      settings.marginsMm.right === preset.marginsMm.right
    );
  }

  const activeFontMeta = DOCUMENT_FONT_OPTIONS.find(
    (option) => option.value === settings.fontFamily,
  );
  const activePaperMeta = DOCUMENT_PAPER_SIZE_OPTIONS.find(
    (option) => option.value === settings.paperSize,
  );
  const activeKopMeta = getLetterheadTemplateMeta(settings.headerKopTemplate);

  return createPortal(
    <div
      className="screen-only fixed inset-0 z-50 flex justify-end"
      data-testid="pdf-settings-sidebar-root"
    >
      <div
        aria-hidden="true"
        onClick={() => {
          onClose();
          requestAnimationFrame(() => {
            returnFocusRef?.current?.focus();
          });
        }}
        className="fixed inset-0 bg-ink/25 backdrop-blur-[1px] transition-opacity"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="pdf-settings-sidebar"
        className="relative z-10 flex h-full w-full max-w-[320px] flex-col bg-surface border-l border-border-base shadow-2xl"
      >
        {/* Header matching AppSidebar height and border */}
        <div className="h-[var(--header-height)] flex items-center justify-between gap-3 px-5 border-b border-border-base shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal
              className="w-[18px] h-[18px] text-brand shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2
              id={titleId}
              className="text-sm font-bold tracking-tight text-ink truncate"
            >
              Pengaturan Dokumen
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => {
              onClose();
              requestAnimationFrame(() => {
                returnFocusRef?.current?.focus();
              });
            }}
            data-testid="pdf-settings-close"
            aria-label="Tutup pengaturan dokumen"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-subtle cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-4 py-5 space-y-6">
          {/* Font Family Combobox */}
          <section aria-label="Jenis teks dokumen" className="space-y-2">
            <div>
              <label
                htmlFor="pdf-font-combobox"
                className="block text-xs font-semibold uppercase tracking-wider text-ink-muted"
              >
                Jenis Teks (Font)
              </label>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Berlaku langsung untuk pratinjau, cetak, dan unduh semua dokumen.
              </p>
            </div>
            <Combobox
              id="pdf-font-combobox"
              value={settings.fontFamily}
              options={fontComboboxOptions}
              placeholder="Pilih jenis font"
              searchPlaceholder="Cari font..."
              aria-label="Jenis Teks (Font)"
              onValueChange={handleSelectFont}
            />
            {activeFontMeta ? (
              <p className="text-[11px] text-ink-muted leading-snug">
                {activeFontMeta.description}
              </p>
            ) : null}
          </section>

          <div className="border-t border-border-base" role="separator" />

          {/* Paper Size Combobox */}
          <section aria-label="Ukuran kertas" className="space-y-2">
            <div>
              <label
                htmlFor="pdf-paper-combobox"
                className="block text-xs font-semibold uppercase tracking-wider text-ink-muted"
              >
                Ukuran Kertas
              </label>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Otomatis mengikuti orientasi potret atau lanskap dokumen.
              </p>
            </div>
            <Combobox
              id="pdf-paper-combobox"
              value={settings.paperSize}
              options={paperComboboxOptions}
              placeholder="Pilih ukuran kertas"
              searchPlaceholder="Cari ukuran kertas..."
              aria-label="Ukuran Kertas"
              onValueChange={handleSelectPaper}
            />
            {activePaperMeta ? (
              <p className="text-[11px] text-ink-muted tabular-nums">
                Dimensi standar: {activePaperMeta.dimensionsLabel}
              </p>
            ) : null}
          </section>

          <div className="border-t border-border-base" role="separator" />

          {/* Document Chrome: Kop, Header Line, Footer, Footer Line */}
          <section aria-label="Kop, header, dan footer" className="space-y-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Kop, Header &amp; Footer
              </h3>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Atur tampilan kop surat, garis pemisah, dan footer di semua dokumen.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="space-y-2">
                <ChromeToggleRow
                  id="pdf-toggle-kop"
                  testId="pdf-toggle-kop"
                  label="Kop Surat"
                  description="Tampilkan logo dan identitas perusahaan di bagian atas."
                  checked={settings.showHeaderKop}
                  onToggle={(next) => updateDocumentPrintSettings({ showHeaderKop: next })}
                />

                {settings.showHeaderKop ? (
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="pdf-kop-template-combobox"
                        className="text-xs font-medium text-ink-secondary"
                      >
                        Template Kop
                      </label>
                      <Link
                        to="/dokumen/template-kop"
                        onClick={onClose}
                        data-testid="pdf-settings-open-kop-page"
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-brand hover:underline"
                      >
                        <span>Kelola template</span>
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </Link>
                    </div>
                    <Combobox
                      id="pdf-kop-template-combobox"
                      value={settings.headerKopTemplate}
                      options={kopTemplateOptions}
                      placeholder="Pilih template kop"
                      searchPlaceholder="Cari template kop..."
                      aria-label="Template Kop"
                      onValueChange={(next) => {
                        if (!next) return;
                        updateDocumentPrintSettings({
                          headerKopTemplate: next as LetterheadTemplateId,
                        });
                      }}
                    />
                    <p className="text-[11px] text-ink-muted leading-snug">
                      {activeKopMeta.description}
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="space-y-2 pt-1.5 border-t border-border-base/70">
                <ChromeToggleRow
                  id="pdf-toggle-header-line"
                  testId="pdf-toggle-header-line"
                  label="Garis Header"
                  description="Tampilkan garis pemisah di bawah area header."
                  checked={settings.showHeaderLine}
                  onToggle={(next) => updateDocumentPrintSettings({ showHeaderLine: next })}
                />

                {settings.showHeaderLine ? (
                  <div
                    role="radiogroup"
                    aria-label="Jenis garis header"
                    className="grid grid-cols-2 gap-1.5 pt-0.5"
                  >
                    {HEADER_LINE_STYLE_OPTIONS.map((opt) => {
                      const active = settings.headerLineStyle === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`pdf-header-line-${opt.value}`}
                          onClick={() =>
                            updateDocumentPrintSettings({ headerLineStyle: opt.value })
                          }
                          className={`h-9 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'border-brand bg-brand-tint text-brand'
                              : 'border-border-base bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="inline-flex flex-col justify-center gap-[2px] w-5 shrink-0"
                          >
                            <span
                              className={`block h-[1.5px] w-full rounded-full ${
                                active ? 'bg-brand' : 'bg-ink-secondary'
                              }`}
                            />
                            {opt.value === 'double' ? (
                              <span
                                className={`block h-[1px] w-full rounded-full ${
                                  active ? 'bg-brand' : 'bg-ink-secondary'
                                }`}
                              />
                            ) : null}
                          </span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <div className="pt-1.5 border-t border-border-base/70">
                <ChromeToggleRow
                  id="pdf-toggle-footer"
                  testId="pdf-toggle-footer"
                  label="Footer"
                  description="Tampilkan teks footer dan nomor halaman dokumen."
                  checked={settings.showFooter}
                  onToggle={(next) => updateDocumentPrintSettings({ showFooter: next })}
                />
              </div>

              <div className="pt-1.5 border-t border-border-base/70">
                <ChromeToggleRow
                  id="pdf-toggle-footer-line"
                  testId="pdf-toggle-footer-line"
                  label="Garis Footer"
                  description="Tampilkan garis tipis pemisah di atas area footer."
                  checked={settings.showFooterLine}
                  onToggle={(next) => updateDocumentPrintSettings({ showFooterLine: next })}
                />
              </div>
            </div>
          </section>

          <div className="border-t border-border-base" role="separator" />

          {/* Margin Layout */}
          <section aria-label="Margin dokumen" className="space-y-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Margin Dokumen (mm)
              </h3>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Pilih preset atau sesuaikan batas atas, bawah, kiri, dan kanan.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preset margin">
              {DOCUMENT_MARGIN_PRESETS.map((preset) => {
                const active = isPresetActive(preset);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`pdf-margin-preset-${preset.id}`}
                    onClick={() => handleSelectPreset(preset)}
                    title={preset.description}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? 'border-brand bg-brand-tint text-brand'
                        : 'border-border-base bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {MARGIN_FIELDS.map((field) => {
                const inputId = `pdf-margin-${field.idSuffix}`;
                return (
                  <div key={field.key} className="space-y-1">
                    <label
                      htmlFor={inputId}
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      {field.label} (mm)
                    </label>
                    <input
                      id={inputId}
                      data-testid={inputId}
                      type="number"
                      inputMode="decimal"
                      min={MIN_DOCUMENT_MARGIN_MM}
                      max={MAX_DOCUMENT_MARGIN_MM}
                      step={1}
                      value={settings.marginsMm[field.key]}
                      onChange={(event) =>
                        handleMarginChange(field.key, event.target.value)
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-border-strong bg-surface text-sm text-ink tabular-nums focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand transition-colors"
                    />
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-ink-muted tabular-nums">
              {settings.marginMode === 'default'
                ? 'Saat ini memakai margin bawaan asli template. Ubah angka untuk menerapkan margin kustom.'
                : `Margin kustom aktif · Rentang ${MIN_DOCUMENT_MARGIN_MM}–${MAX_DOCUMENT_MARGIN_MM} mm.`}
            </p>
          </section>
        </div>

        {/* Sticky Footer matching AppSidebar */}
        <footer className="sticky bottom-0 mt-auto min-h-[var(--sidebar-footer-height)] px-4 py-3 border-t border-border-base shrink-0 bg-surface flex items-center justify-between gap-3">
          <p className="text-[11px] text-ink-muted leading-snug">
            Tersimpan otomatis di perangkat ini.
          </p>
          <button
            type="button"
            onClick={handleReset}
            data-testid="pdf-settings-reset"
            className={`${getButtonClasses('secondary', 'sm')} shrink-0`}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
