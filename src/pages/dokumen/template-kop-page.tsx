import { Check, Eye, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, LinkButton } from '../../components/button';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import {
  updateDocumentPrintSettings,
  useDocumentPrintSettings,
  type DocumentHeaderLineStyle,
} from '../../features/settings/document-print-settings';
import {
  LETTERHEAD_TEMPLATES,
  PMPI_LETTERHEAD_IDENTITY,
  getLetterheadTemplateMeta,
  type LetterheadTemplateDefinition,
  type LetterheadTemplateId,
} from '../../features/settings/letterhead-templates';

const HEADER_LINE_OPTIONS: ReadonlyArray<{
  value: DocumentHeaderLineStyle | 'none';
  label: string;
}> = [
  { value: 'double', label: 'Garis Ganda' },
  { value: 'single', label: 'Garis Tunggal' },
  { value: 'none', label: 'Tanpa Garis' },
];

function LetterheadRulePreview({
  showLine,
  lineStyle,
}: {
  showLine: boolean;
  lineStyle: DocumentHeaderLineStyle;
}) {
  if (!showLine) {
    return <div className="h-[5px] w-full" aria-hidden="true" />;
  }
  return (
    <div className="w-full flex flex-col justify-center gap-[2px] pt-0.5" aria-hidden="true">
      <span className="block w-full h-[1.5px] bg-ink" />
      {lineStyle === 'double' ? (
        <span className="block w-full h-[0.75px] bg-ink/85" />
      ) : null}
    </div>
  );
}

function LetterheadPaperPreview({
  template,
  showHeaderLine,
  headerLineStyle,
}: {
  template: LetterheadTemplateDefinition;
  showHeaderLine: boolean;
  headerLineStyle: DocumentHeaderLineStyle;
}) {
  const kind = template.previewKind;

  return (
    <div className="w-full rounded-md border border-border-base bg-white px-4 pt-3.5 pb-4 text-ink shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
      <div className="min-h-[82px] flex flex-col justify-center">
        {kind === 'default' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <img
                src="/gambar/logo-pmpi-pkwt.png"
                alt=""
                aria-hidden="true"
                className="h-5 w-auto object-contain object-left"
              />
              <span className="text-[10px] text-ink-muted text-right leading-tight">
                Otomatis per jenis dokumen
              </span>
            </div>
            <div className="border-t border-dashed border-border-strong/60 pt-2 flex flex-col items-center">
              <img
                src="/gambar/kop-logo-pmpi.png"
                alt=""
                aria-hidden="true"
                className="h-7 w-auto object-contain max-w-full"
              />
            </div>
          </div>
        ) : null}

        {kind === 'kop-surat' ? (
          <div className="flex flex-col items-center text-center">
            <img
              src="/gambar/kop-logo-pmpi.png"
              alt="Logo Kop Surat PT PMPI"
              className="w-full max-w-[260px] h-auto object-contain"
            />
            <p className="text-[8px] leading-[1.3] text-ink mt-0.5">
              {PMPI_LETTERHEAD_IDENTITY.addressLine1}
            </p>
            <p className="text-[8px] leading-[1.3] text-ink">
              {PMPI_LETTERHEAD_IDENTITY.addressLine2}
            </p>
            <p className="text-[7.5px] leading-[1.3] text-ink-secondary">
              {PMPI_LETTERHEAD_IDENTITY.contactLine}
            </p>
          </div>
        ) : null}

        {kind === 'logo-kiri' ? (
          <div className="flex items-center justify-start py-2">
            <img
              src="/gambar/logo-pmpi-pkwt.png"
              alt="Logo PT PMPI Kiri"
              className="h-9 w-auto object-contain object-left"
            />
          </div>
        ) : null}

        {kind === 'logo-tengah' ? (
          <div className="flex items-center justify-center py-2">
            <img
              src="/gambar/logo-pmpi-pkwt.png"
              alt="Logo PT PMPI Tengah"
              className="h-9 w-auto object-contain object-center"
            />
          </div>
        ) : null}

        {kind === 'logo-kiri-alamat' ? (
          <div className="flex items-center justify-between gap-2.5 py-1">
            <img
              src="/gambar/logo-pmpi-pkwt.png"
              alt="Logo PT PMPI"
              className="h-6 w-auto object-contain object-left shrink-0"
            />
            <div className="text-right min-w-0">
              <p className="text-[8.5px] font-bold text-ink leading-[1.25]">
                {PMPI_LETTERHEAD_IDENTITY.companyName}
              </p>
              <p className="text-[6.8px] text-ink-secondary leading-[1.3] mt-0.5">
                {PMPI_LETTERHEAD_IDENTITY.compactAddress}
              </p>
              <p className="text-[6.5px] text-ink-muted leading-[1.3]">
                {PMPI_LETTERHEAD_IDENTITY.compactContact}
              </p>
            </div>
          </div>
        ) : null}

        {kind === 'minimalis-teks' ? (
          <div className="py-1 text-left">
            <p className="text-[11px] font-bold tracking-tight text-ink uppercase leading-tight">
              {PMPI_LETTERHEAD_IDENTITY.companyName}
            </p>
            <p className="text-[8px] text-ink-secondary leading-[1.35] mt-1">
              {PMPI_LETTERHEAD_IDENTITY.addressLine1},{' '}
              {PMPI_LETTERHEAD_IDENTITY.addressLine2}
            </p>
            <p className="text-[7.5px] text-ink-muted leading-[1.35]">
              {PMPI_LETTERHEAD_IDENTITY.contactLine}
            </p>
          </div>
        ) : null}
      </div>

      <div className="mt-2.5">
        <LetterheadRulePreview
          showLine={showHeaderLine}
          lineStyle={headerLineStyle}
        />
      </div>

      {/* Subtle mock letter lines for paper context */}
      <div className="mt-3 space-y-1.5 opacity-45" aria-hidden="true">
        <div className="h-1.5 w-24 rounded-full bg-border-strong/50 mx-auto" />
        <div className="pt-1 space-y-1">
          <div className="h-1 w-full rounded-full bg-border-base" />
          <div className="h-1 w-[92%] rounded-full bg-border-base" />
          <div className="h-1 w-[76%] rounded-full bg-border-base" />
        </div>
      </div>
    </div>
  );
}

export function LetterheadTemplatesPage() {
  const settings = useDocumentPrintSettings();
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const activeMeta = getLetterheadTemplateMeta(settings.headerKopTemplate);

  const headerConfig = useMemo(
    () => ({
      title: 'Template Kop',
      mobileDescription: 'Desain kop surat & dokumen',
      actions: (
        <LinkButton
          to="/dokumen/offering-letter?preview=pdf"
          variant="secondary"
          size="sm"
          data-testid="template-kop-preview-doc-btn"
        >
          <Eye className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Pratinjau Dokumen</span>
        </LinkButton>
      ),
    }),
    [],
  );

  usePageHeader(headerConfig);

  const activeLineOption: DocumentHeaderLineStyle | 'none' = settings.showHeaderLine
    ? settings.headerLineStyle
    : 'none';

  function handleSelectTemplate(id: LetterheadTemplateId) {
    updateDocumentPrintSettings({
      showHeaderKop: true,
      headerKopTemplate: id,
    });
    const meta = getLetterheadTemplateMeta(id);
    setFeedbackMessage(
      `Template "${meta.label}" dipilih dan langsung terhubung ke sidebar pengaturan pratinjau dokumen.`,
    );
  }

  function handleSelectLineOption(option: DocumentHeaderLineStyle | 'none') {
    if (option === 'none') {
      updateDocumentPrintSettings({ showHeaderLine: false });
      return;
    }
    updateDocumentPrintSettings({
      showHeaderLine: true,
      headerLineStyle: option,
    });
  }

  function handleResetDefault() {
    updateDocumentPrintSettings({
      showHeaderKop: true,
      headerKopTemplate: 'default',
      showHeaderLine: true,
      headerLineStyle: 'double',
    });
    setFeedbackMessage('Template kop dikembalikan ke bawaan dokumen (garis ganda).');
  }

  return (
    <PageContainer className="space-y-6">
      {feedbackMessage ? (
        <div
          role="status"
          data-testid="template-kop-feedback"
          className="rounded-lg border border-border-base bg-surface px-4 py-3 text-sm text-ink flex items-center justify-between gap-3"
        >
          <span>{feedbackMessage}</span>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      ) : null}

      {/* Active selection & line style toolbar */}
      <section
        aria-label="Ringkasan template kop aktif"
        className="rounded-xl border border-border-base bg-surface px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Kop Aktif Saat Ini
          </p>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2
              data-testid="active-kop-template-label"
              className="text-base font-semibold text-ink"
            >
              {settings.showHeaderKop ? activeMeta.label : 'Kop Disembunyikan'}
            </h2>
            {!settings.showHeaderKop ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => updateDocumentPrintSettings({ showHeaderKop: true })}
              >
                Tampilkan Kop
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed max-w-2xl">
            Pilihan di bawah otomatis disinkronkan dengan menu{' '}
            <span className="font-medium text-ink">Pengaturan Dokumen</span> pada
            sidebar pratinjau PDF, cetak, dan unduh.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
          <div
            role="radiogroup"
            aria-label="Gaya garis bawah kop"
            className="inline-flex rounded-lg border border-border-base bg-surface-subtle p-0.5"
          >
            {HEADER_LINE_OPTIONS.map((option) => {
              const selected = activeLineOption === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`template-kop-line-${option.value}`}
                  onClick={() => handleSelectLineOption(option.value)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    selected
                      ? 'bg-surface text-brand shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <Button
            variant="tertiary"
            size="sm"
            data-testid="template-kop-reset-btn"
            onClick={handleResetDefault}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </Button>
        </div>
      </section>

      {/* Template Grid */}
      <section aria-label="Daftar template kop dokumen">
        <div
          role="radiogroup"
          aria-label="Pilih template kop dokumen"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {LETTERHEAD_TEMPLATES.map((template) => {
            const isSelected =
              settings.showHeaderKop && settings.headerKopTemplate === template.id;

            return (
              <button
                key={template.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`kop-template-card-${template.id}`}
                onClick={() => handleSelectTemplate(template.id)}
                className={`group text-left rounded-xl border p-4 transition-colors duration-150 flex flex-col gap-3.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
                  isSelected
                    ? 'border-brand bg-brand-soft/35'
                    : 'border-border-base bg-surface hover:border-border-strong hover:bg-surface-subtle/40'
                }`}
              >
                <LetterheadPaperPreview
                  template={template}
                  showHeaderLine={settings.showHeaderLine}
                  headerLineStyle={settings.headerLineStyle}
                />

                <div className="flex items-start justify-between gap-3 w-full">
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-semibold text-ink leading-snug">
                      {template.label}
                    </h3>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      {template.description}
                    </p>
                    <p className="text-[11px] text-ink-muted pt-0.5">
                      Cocok untuk: {template.usageHint}
                    </p>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-5 h-5 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-brand border-brand text-white'
                        : 'border-border-strong bg-surface group-hover:border-brand/50'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="w-3 h-3" strokeWidth={2.5} />
                    ) : null}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </PageContainer>
  );
}
