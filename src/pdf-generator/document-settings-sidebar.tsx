import { ArrowUpRight, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { getButtonClasses } from '../components/button';
import { Combobox, FieldInfoButton, type ComboboxOption } from '../components/form-field';
import {
  DOCUMENT_FONT_OPTIONS,
  type DocumentFontFamily,
} from '../data/schemas/document-detail-schemas';
import {
  DOCUMENT_MARGIN_PRESETS,
  DOCUMENT_MARGIN_UNITS,
  DOCUMENT_PAPER_SIZE_OPTIONS,
  convertMarginUnitToMm,
  convertMmToMarginUnit,
  formatMarginPresetDescription,
  formatMarginUnitNumber,
  formatPaperDimensionsLabel,
  getMarginUnitMeta,
  resetDocumentPrintSettings,
  updateDocumentPrintSettings,
  useDocumentPrintSettings,
  type DocumentHeaderLineStyle,
  type DocumentMarginUnit,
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
  info: ReactNode;
  checked: boolean;
  testId: string;
  onToggle: (next: boolean) => void;
}

function ChromeToggleRow({
  id,
  label,
  info,
  checked,
  testId,
  onToggle,
}: ChromeToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="flex items-center gap-1 min-w-0">
        <label
          htmlFor={id}
          className="text-sm font-medium text-ink leading-snug cursor-pointer truncate"
        >
          {label}
        </label>
        <FieldInfoButton label={label}>{info}</FieldInfoButton>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        data-testid={testId}
        onClick={() => onToggle(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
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
  const unitMeta = getMarginUnitMeta(settings.marginUnit);

  const [focusedField, setFocusedField] = useState<keyof DocumentMarginsMm | null>(null);
  const [draftValues, setDraftValues] = useState<Record<keyof DocumentMarginsMm, string>>(() => ({
    top: String(convertMmToMarginUnit(settings.marginsMm.top, settings.marginUnit)),
    bottom: String(convertMmToMarginUnit(settings.marginsMm.bottom, settings.marginUnit)),
    left: String(convertMmToMarginUnit(settings.marginsMm.left, settings.marginUnit)),
    right: String(convertMmToMarginUnit(settings.marginsMm.right, settings.marginUnit)),
  }));

  useEffect(() => {
    setDraftValues((prev) => ({
      top:
        focusedField === 'top'
          ? prev.top
          : String(convertMmToMarginUnit(settings.marginsMm.top, settings.marginUnit)),
      bottom:
        focusedField === 'bottom'
          ? prev.bottom
          : String(convertMmToMarginUnit(settings.marginsMm.bottom, settings.marginUnit)),
      left:
        focusedField === 'left'
          ? prev.left
          : String(convertMmToMarginUnit(settings.marginsMm.left, settings.marginUnit)),
      right:
        focusedField === 'right'
          ? prev.right
          : String(convertMmToMarginUnit(settings.marginsMm.right, settings.marginUnit)),
    }));
  }, [
    focusedField,
    settings.marginUnit,
    settings.marginsMm.top,
    settings.marginsMm.bottom,
    settings.marginsMm.left,
    settings.marginsMm.right,
  ]);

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
      DOCUMENT_PAPER_SIZE_OPTIONS.map((option) => {
        const unitLabel = formatPaperDimensionsLabel(option, settings.marginUnit);
        return {
          value: option.value,
          label: option.label,
          trailingText: unitLabel,
          keywords: `${option.label} ${option.dimensionsLabel} ${unitLabel} ${option.value}`,
        };
      }),
    [settings.marginUnit],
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
        if (
          document.querySelector('[data-testid="custom-combobox-popover"]') ||
          document.querySelector('[role="tooltip"]')
        ) {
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

  function handleSelectMarginUnit(marginUnit: DocumentMarginUnit) {
    if (marginUnit === settings.marginUnit) return;
    setFocusedField(null);
    updateDocumentPrintSettings({ marginUnit });
  }

  function handleSelectPreset(preset: (typeof DOCUMENT_MARGIN_PRESETS)[number]) {
    setFocusedField(null);
    updateDocumentPrintSettings({
      marginMode: preset.marginMode,
      marginsMm: { ...preset.marginsMm },
    });
  }

  function handleMarginChange(key: keyof DocumentMarginsMm, rawValue: string) {
    const normalized = rawValue.replace(',', '.');
    setDraftValues((prev) => ({ ...prev, [key]: normalized }));
    if (normalized.trim() === '' || normalized.endsWith('.')) return;
    const parsed = Number.parseFloat(normalized);
    if (!Number.isFinite(parsed)) return;
    if (parsed < unitMeta.min || parsed > unitMeta.max) return;
    updateDocumentPrintSettings({
      marginMode: 'custom',
      marginsMm: { [key]: convertMarginUnitToMm(parsed, settings.marginUnit) },
    });
  }

  function handleMarginBlur(key: keyof DocumentMarginsMm) {
    setFocusedField((current) => (current === key ? null : current));
    const normalized = draftValues[key].replace(',', '.').trim();
    const parsed = Number.parseFloat(normalized);
    if (Number.isFinite(parsed)) {
      const nextMm = convertMarginUnitToMm(parsed, settings.marginUnit);
      updateDocumentPrintSettings({
        marginMode: 'custom',
        marginsMm: { [key]: nextMm },
      });
      setDraftValues((prev) => ({
        ...prev,
        [key]: String(convertMmToMarginUnit(nextMm, settings.marginUnit)),
      }));
    } else {
      setDraftValues((prev) => ({
        ...prev,
        [key]: String(convertMmToMarginUnit(settings.marginsMm[key], settings.marginUnit)),
      }));
    }
  }

  function handleReset() {
    setFocusedField(null);
    resetDocumentPrintSettings();
  }

  function isPresetActive(preset: (typeof DOCUMENT_MARGIN_PRESETS)[number]): boolean {
    if (preset.marginMode === 'default') {
      return settings.marginMode === 'default';
    }
    return (
      settings.marginMode === 'custom' &&
      Math.abs(settings.marginsMm.top - preset.marginsMm.top) < 0.05 &&
      Math.abs(settings.marginsMm.bottom - preset.marginsMm.bottom) < 0.05 &&
      Math.abs(settings.marginsMm.left - preset.marginsMm.left) < 0.05 &&
      Math.abs(settings.marginsMm.right - preset.marginsMm.right) < 0.05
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
          <div className="flex items-center gap-2 min-w-0">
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
            <FieldInfoButton label="Pengaturan Dokumen">
              <p className="font-semibold text-ink">Panduan Pengaturan Dokumen</p>
              <p>
                Seluruh perubahan font, ukuran kertas, kop surat, header/footer, dan margin
                langsung diterapkan ke pratinjau, cetak, unduh PDF, serta Docs (.docx).
              </p>
              <p>
                Pengaturan tersimpan otomatis di perangkat ini. Gunakan tombol{' '}
                <strong className="font-medium text-ink">Reset</strong> di bawah untuk kembali ke
                standar bawaan.
              </p>
            </FieldInfoButton>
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
        <div className="flex-1 overflow-y-auto custom-scrollbar px-4 py-5 space-y-5">
          {/* Font Family Combobox */}
          <section aria-label="Jenis teks dokumen" className="space-y-2">
            <div className="flex items-center gap-1">
              <label
                htmlFor="pdf-font-combobox"
                className="text-xs font-semibold uppercase tracking-wider text-ink-muted"
              >
                Jenis Teks (Font)
              </label>
              <FieldInfoButton label="Jenis Teks (Font)">
                <p>
                  Berlaku langsung untuk pratinjau, cetak, serta unduhan PDF dan Docs (.docx) di
                  semua dokumen.
                </p>
                {activeFontMeta ? (
                  <p className="text-ink">
                    <span className="font-semibold">{activeFontMeta.label}:</span>{' '}
                    <span className="text-ink-secondary">{activeFontMeta.description}</span>
                  </p>
                ) : null}
              </FieldInfoButton>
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
          </section>

          <div className="border-t border-border-base" role="separator" />

          {/* Paper Size Combobox */}
          <section aria-label="Ukuran kertas" className="space-y-2">
            <div className="flex items-center gap-1">
              <label
                htmlFor="pdf-paper-combobox"
                className="text-xs font-semibold uppercase tracking-wider text-ink-muted"
              >
                Ukuran Kertas
              </label>
              <FieldInfoButton label="Ukuran Kertas">
                <p>Otomatis mengikuti orientasi potret atau lanskap dokumen.</p>
                {activePaperMeta ? (
                  <p className="tabular-nums text-ink">
                    <span className="font-semibold">Dimensi standar:</span>{' '}
                    <span className="text-ink-secondary">
                      {formatPaperDimensionsLabel(activePaperMeta, settings.marginUnit)}
                    </span>
                  </p>
                ) : null}
              </FieldInfoButton>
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
          </section>

          <div className="border-t border-border-base" role="separator" />

          {/* Document Chrome: Kop, Header Line, Footer, Footer Line */}
          <section aria-label="Kop, header, dan footer" className="space-y-3">
            <div className="flex items-center gap-1">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Kop, Header &amp; Footer
              </h3>
              <FieldInfoButton label="Kop, Header & Footer">
                <p>
                  Atur tampilan kop surat, garis pemisah header, teks footer beserta nomor
                  halaman, dan garis footer di semua dokumen.
                </p>
              </FieldInfoButton>
            </div>

            <div className="space-y-2.5">
              <div className="space-y-2">
                <ChromeToggleRow
                  id="pdf-toggle-kop"
                  testId="pdf-toggle-kop"
                  label="Kop Surat"
                  info={
                    <p>Tampilkan logo dan identitas perusahaan di bagian atas halaman dokumen.</p>
                  }
                  checked={settings.showHeaderKop}
                  onToggle={(next) => updateDocumentPrintSettings({ showHeaderKop: next })}
                />

                {settings.showHeaderKop ? (
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 min-w-0">
                        <label
                          htmlFor="pdf-kop-template-combobox"
                          className="text-xs font-medium text-ink-secondary truncate"
                        >
                          Template Kop
                        </label>
                        <FieldInfoButton label="Template Kop">
                          <p className="font-semibold text-ink">{activeKopMeta.label}</p>
                          <p>{activeKopMeta.description}</p>
                        </FieldInfoButton>
                      </div>
                      <Link
                        to="/dokumen/template-kop"
                        onClick={onClose}
                        data-testid="pdf-settings-open-kop-page"
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-brand hover:underline shrink-0"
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
                  </div>
                ) : null}
              </div>

              <div className="space-y-2 pt-1.5 border-t border-border-base/70">
                <ChromeToggleRow
                  id="pdf-toggle-header-line"
                  testId="pdf-toggle-header-line"
                  label="Garis Header"
                  info={
                    <p>
                      Tampilkan garis pemisah di bawah area header dengan pilihan gaya Single atau
                      Double.
                    </p>
                  }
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
                  info={<p>Tampilkan teks footer dan nomor halaman dokumen di bagian bawah.</p>}
                  checked={settings.showFooter}
                  onToggle={(next) => updateDocumentPrintSettings({ showFooter: next })}
                />
              </div>

              <div className="pt-1.5 border-t border-border-base/70">
                <ChromeToggleRow
                  id="pdf-toggle-footer-line"
                  testId="pdf-toggle-footer-line"
                  label="Garis Footer"
                  info={<p>Tampilkan garis tipis pemisah di atas area footer dokumen.</p>}
                  checked={settings.showFooterLine}
                  onToggle={(next) => updateDocumentPrintSettings({ showFooterLine: next })}
                />
              </div>
            </div>
          </section>

          <div className="border-t border-border-base" role="separator" />

          {/* Margin Layout */}
          <section aria-label="Margin dokumen" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 min-w-0">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted truncate">
                  Margin ({unitMeta.label})
                </h3>
                <FieldInfoButton label={`Margin Dokumen (${unitMeta.label})`}>
                  <p>
                    Pilih satuan (mm, cm, atau inch), gunakan preset cepat, atau atur nilai batas
                    atas, bawah, kiri, dan kanan secara manual.
                  </p>
                  <p className="tabular-nums text-ink">
                    {settings.marginMode === 'default'
                      ? 'Status: memakai margin bawaan asli template. Ubah angka untuk menerapkan margin kustom.'
                      : `Status: margin kustom aktif · Rentang ${formatMarginUnitNumber(unitMeta.min, settings.marginUnit)}–${formatMarginUnitNumber(unitMeta.max, settings.marginUnit)} ${unitMeta.label}.`}
                  </p>
                </FieldInfoButton>
              </div>
              <div
                role="radiogroup"
                aria-label="Satuan margin"
                className="inline-flex items-center rounded-lg border border-border-base bg-surface-subtle p-0.5 shrink-0"
              >
                {DOCUMENT_MARGIN_UNITS.map((unit) => {
                  const active = settings.marginUnit === unit;
                  return (
                    <button
                      key={unit}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`pdf-margin-unit-${unit}`}
                      onClick={() => handleSelectMarginUnit(unit)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-surface text-brand shadow-xs'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {unit}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preset margin">
              {DOCUMENT_MARGIN_PRESETS.map((preset) => {
                const active = isPresetActive(preset);
                const presetDescription = formatMarginPresetDescription(
                  preset,
                  settings.marginUnit,
                );
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`pdf-margin-preset-${preset.id}`}
                    onClick={() => handleSelectPreset(preset)}
                    title={presetDescription}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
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
                      {field.label} ({unitMeta.label})
                    </label>
                    <input
                      id={inputId}
                      data-testid={inputId}
                      type="number"
                      inputMode="decimal"
                      min={unitMeta.min}
                      max={unitMeta.max}
                      step={unitMeta.step}
                      value={draftValues[field.key]}
                      onFocus={() => setFocusedField(field.key)}
                      onBlur={() => handleMarginBlur(field.key)}
                      onChange={(event) =>
                        handleMarginChange(field.key, event.target.value)
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-border-strong bg-surface text-sm text-ink tabular-nums focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand transition-colors"
                    />
                  </div>
                );
              })}
            </div>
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
