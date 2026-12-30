import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardPaste,
  Database,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
} from 'lucide-react';
import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { FloatingPopover } from '../../components/floating-popover';
import { OptionCheckCircle } from '../../components/option-check-circle';
import type {
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import type { DatabaseImportMode } from '../../features/database/database-transfer';
import { localDatabaseService } from '../../features/database/local-database-service';
import { getLetterBookDefinition } from '../../features/documents/hrga-letter-number';
import type { LetterNumberFormatSettings } from '../../features/documents/letter-number-format-settings';
import type { CombinedLetterNumberItem } from '../../features/documents/letter-number-register-service';
import {
  applyLetterRegisterImport,
  buildLetterRegisterJsonPayload,
  parseLetterRegisterImportFile,
  serializeLetterRegisterCsv,
  type ParsedLetterRegisterImport,
} from '../../features/documents/letter-register-transfer';
import { buildLetterRegisterPdf } from '../../pdf-generator/letter-register-pdf-builder';
import { downloadPdfBlob } from '../../pdf-generator/generator';
import { usePrintLoadingOverlay } from '../../pdf-generator/print-loading-context';

export interface HeaderRegisterMenusProps {
  activeBook: LetterBookId;
  entries: readonly LetterNumberRegisterEntry[];
  filteredAllEntries: readonly LetterNumberRegisterEntry[];
  filteredBookItems: readonly CombinedLetterNumberItem[];
  filteredAllItems: readonly CombinedLetterNumberItem[];
  categoryLabelMap: ReadonlyMap<SubmissionCategory, string>;
  formatSettings: LetterNumberFormatSettings;
  companyName: string;
  activeFilterLabel?: string;
  printedDateIso: string;
  onDownloadTextFile: (filename: string, content: string, mimeType: string) => void;
  onOpenBulkPaste: () => void;
  onCompleted: (feedbackMessage: string, switchToBook?: LetterBookId) => Promise<void> | void;
}

type ActiveMenu = 'export' | 'import' | null;

type ExportKind =
  | 'pdf-active'
  | 'pdf-all'
  | 'csv-active'
  | 'csv-all'
  | 'json-register'
  | 'json-full';

export function HeaderRegisterMenus({
  activeBook,
  entries,
  filteredAllEntries,
  filteredBookItems,
  filteredAllItems,
  categoryLabelMap,
  formatSettings,
  companyName,
  activeFilterLabel,
  printedDateIso,
  onDownloadTextFile,
  onOpenBulkPaste,
  onCompleted,
}: HeaderRegisterMenusProps) {
  const fileInputId = useId();
  const exportAnchorRef = useRef<HTMLButtonElement | null>(null);
  const importAnchorRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeMenu, setActiveMenu] = useState<ActiveMenu>(null);
  const [exportingKey, setExportingKey] = useState<ExportKind | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);

  const [importMode, setImportMode] = useState<DatabaseImportMode>('merge');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedImport, setParsedImport] = useState<ParsedLetterRegisterImport | null>(null);
  const [importing, setImporting] = useState(false);

  usePrintLoadingOverlay(
    exportingKey === 'pdf-active' || exportingKey === 'pdf-all',
    'Menyiapkan dokumen cetak register...',
  );

  const activeBookDef = getLetterBookDefinition(activeBook);
  const activeViewCount = filteredBookItems.length;
  const allViewCount = filteredAllItems.length;

  function clearImportDraft() {
    setSelectedFileName(null);
    setParsedImport(null);
    setMenuError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function closeMenus() {
    setActiveMenu(null);
    setMenuError(null);
  }

  function toggleMenu(target: Exclude<ActiveMenu, null>) {
    setMenuError(null);
    setActiveMenu((current) => (current === target ? null : target));
  }

  async function handleExport(kind: ExportKind) {
    setExportingKey(kind);
    setMenuError(null);
    try {
      if (kind === 'pdf-active' || kind === 'pdf-all') {
        const scope = kind === 'pdf-active' ? 'active' : 'all';
        const built = buildLetterRegisterPdf({
          kind: 'letter-register',
          companyName,
          scope,
          activeBook,
          viewMode: 'combined',
          registerEntries: filteredAllEntries,
          combinedItems: filteredAllItems,
          categoryLabelMap,
          formatSettings,
          activeFilterLabel,
          printedDateIso,
        });
        const blobBytes = new Uint8Array(built.bytes);
        const blob = new Blob([blobBytes], { type: 'application/pdf' });
        downloadPdfBlob(blob, built.filename);
        setActiveMenu(null);
        await onCompleted(
          `PDF ${scope === 'active' ? activeBookDef.shortLabel : 'Semua Buku'} (${built.pageCount} halaman) berhasil diunduh ke ${built.filename}.`,
        );
        return;
      }

      if (kind === 'csv-active' || kind === 'csv-all') {
        const scope = kind === 'csv-active' ? 'active' : 'all';
        const payload = serializeLetterRegisterCsv({
          entries: scope === 'active' && activeFilterLabel ? filteredAllEntries : entries,
          activeBook,
          scope,
          categoryLabelMap,
          formatSettings,
          dateTag: printedDateIso,
        });
        onDownloadTextFile(payload.filename, payload.content, payload.mimeType);
        setActiveMenu(null);
        await onCompleted(
          `Berhasil mengekspor ${payload.recordCount} entri ke ${payload.filename}.`,
        );
        return;
      }

      if (kind === 'json-register') {
        const payload = buildLetterRegisterJsonPayload({
          entries,
          activeBook,
          scope: 'all',
        });
        onDownloadTextFile(payload.filename, payload.content, payload.mimeType);
        setActiveMenu(null);
        await onCompleted(
          `Cadangan ${payload.recordCount} entri register berhasil diunduh ke ${payload.filename}.`,
        );
        return;
      }

      const fullPayload = await localDatabaseService.exportFullJson();
      onDownloadTextFile(
        fullPayload.filename,
        fullPayload.content,
        fullPayload.mimeType,
      );
      setActiveMenu(null);
      await onCompleted(
        `Berhasil mengekspor ${fullPayload.recordCount} total record database ke ${fullPayload.filename}.`,
      );
    } catch (error) {
      setMenuError(
        error instanceof Error
          ? error.message
          : 'Gagal mengekspor data register nomor surat.',
      );
    } finally {
      setExportingKey(null);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setMenuError(null);

    if (!file) {
      return;
    }

    try {
      const rawText = await file.text();
      const parsed = parseLetterRegisterImportFile(file.name, rawText, {
        activeBook,
        defaultYear: Number.parseInt(printedDateIso.slice(0, 4), 10) || undefined,
        categoryLabelMap,
      });
      setSelectedFileName(file.name);
      setParsedImport(parsed);
    } catch (error) {
      setSelectedFileName(file.name);
      setParsedImport(null);
      setMenuError(
        error instanceof Error
          ? error.message
          : 'File tidak valid. Gunakan file JSON, CSV, atau teks.',
      );
    }
  }

  async function handleApplyImport() {
    if (!parsedImport) return;
    setImporting(true);
    setMenuError(null);
    try {
      const result = await applyLetterRegisterImport(parsedImport, importMode);
      clearImportDraft();
      setActiveMenu(null);
      await onCompleted(result.message, result.detectedBook);
    } catch (error) {
      setMenuError(
        error instanceof Error
          ? error.message
          : 'Gagal menerapkan import ke register nomor surat.',
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <>
      <input
        ref={fileInputRef}
        id={fileInputId}
        type="file"
        accept=".json,.csv,.txt,application/json,text/csv,text/plain"
        onChange={(event) => void handleFileChange(event)}
        className="sr-only"
      />

      <button
        ref={importAnchorRef}
        type="button"
        data-testid="header-import-trigger"
        onClick={() => toggleMenu('import')}
        aria-label="Import register nomor surat (JSON / CSV / Tempel)"
        aria-expanded={activeMenu === 'import'}
        aria-haspopup="menu"
        title="Import data (JSON / CSV / Tempel)"
        className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors duration-150 cursor-pointer shrink-0 ${
          activeMenu === 'import'
            ? 'bg-brand-soft border-brand/25 text-brand'
            : 'bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong'
        }`}
      >
        <ArrowUpFromLine className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      <button
        ref={exportAnchorRef}
        type="button"
        data-testid="header-export-trigger"
        onClick={() => toggleMenu('export')}
        aria-label="Export register nomor surat (PDF / CSV / JSON)"
        aria-expanded={activeMenu === 'export'}
        aria-haspopup="menu"
        title="Export data (PDF / CSV / JSON)"
        className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors duration-150 cursor-pointer shrink-0 ${
          activeMenu === 'export'
            ? 'bg-brand-soft border-brand/25 text-brand'
            : 'bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong'
        }`}
      >
        <ArrowDownToLine className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      <FloatingPopover
        open={activeMenu === 'export'}
        anchorRef={exportAnchorRef}
        onClose={closeMenus}
        align="end"
        minWidth={268}
        maxWidth={316}
        estimatedHeight={360}
        className="py-1.5"
      >
        <div
          role="menu"
          aria-label="Menu export register nomor surat"
          data-testid="register-export-menu-popup"
        >
          <div className="px-3.5 py-2 border-b border-border-base">
            <p className="text-xs font-semibold text-ink">Export Register Nomor</p>
            <p className="text-[11px] text-ink-muted tabular-nums mt-0.5">
              {activeBookDef.shortLabel}: {activeViewCount} · Total Arsip: {entries.length}
            </p>
          </div>

          {menuError ? (
            <p className="mx-3 mt-2 rounded-md bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
              {menuError}
            </p>
          ) : null}

          <div className="py-1">
            <p className="px-3.5 py-1 text-[11px] font-medium text-ink-muted">
              Dokumen PDF (Siap Cetak)
            </p>
            <button
              type="button"
              role="menuitem"
              data-testid="export-pdf-active-btn"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('pdf-active')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink truncate">
                    PDF Buku {activeBookDef.shortLabel}
                  </span>
                  <span className="block text-[11px] text-ink-muted tabular-nums">
                    {activeViewCount} entri buku aktif
                  </span>
                </span>
              </span>
              {exportingKey === 'pdf-active' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
              ) : null}
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="export-pdf-all-btn"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('pdf-all')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">
                    PDF Semua Buku (7 Buku)
                  </span>
                  <span className="block text-[11px] text-ink-muted tabular-nums">
                    {allViewCount} entri dikelompokkan per buku
                  </span>
                </span>
              </span>
              {exportingKey === 'pdf-all' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
              ) : null}
            </button>
          </div>

          <div className="my-1 border-t border-border-base" />

          <div className="py-1">
            <p className="px-3.5 py-1 text-[11px] font-medium text-ink-muted">
              Spreadsheet &amp; Cadangan (CSV / JSON)
            </p>
            <button
              type="button"
              role="menuitem"
              data-testid="export-csv-active-btn"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('csv-active')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink truncate">
                    CSV Buku {activeBookDef.shortLabel}
                  </span>
                  <span className="block text-[11px] text-ink-muted">
                    Arsip buku aktif siap Excel
                  </span>
                </span>
              </span>
              {exportingKey === 'csv-active' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
              ) : null}
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="export-csv-all-btn"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('csv-all')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">
                    CSV Semua Register
                  </span>
                  <span className="block text-[11px] text-ink-muted tabular-nums">
                    {entries.length} entri dari 7 buku
                  </span>
                </span>
              </span>
              {exportingKey === 'csv-all' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
              ) : null}
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="export-json-register-btn"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('json-register')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Database className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">
                    JSON Register Nomor
                  </span>
                  <span className="block text-[11px] text-ink-muted">
                    Cadangan khusus register nomor
                  </span>
                </span>
              </span>
              {exportingKey === 'json-register' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
              ) : null}
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="export-json-full-btn"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('json-full')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Database className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">
                    JSON Database Menyeluruh
                  </span>
                  <span className="block text-[11px] text-ink-muted">
                    Semua tabel IndexedDB aplikasi
                  </span>
                </span>
              </span>
              {exportingKey === 'json-full' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
              ) : null}
            </button>
          </div>
        </div>
      </FloatingPopover>

      <FloatingPopover
        open={activeMenu === 'import'}
        anchorRef={importAnchorRef}
        onClose={closeMenus}
        align="end"
        minWidth={280}
        maxWidth={324}
        estimatedHeight={340}
        className="py-1.5"
      >
        <div
          role="menu"
          aria-label="Menu import register nomor surat"
          data-testid="register-import-menu-popup"
        >
          <div className="px-3.5 py-2 border-b border-border-base">
            <p className="text-xs font-semibold text-ink">Import Register Nomor</p>
            <p className="text-[11px] text-ink-muted mt-0.5">
              Dukung file CSV, JSON, atau tempel daftar Excel
            </p>
          </div>

          <div className="px-3.5 py-2.5 space-y-2 border-b border-border-base">
            <p className="text-[11px] font-medium text-ink-muted">Mode Penulisan</p>
            <div className="space-y-1">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={importMode === 'merge'}
                onClick={() => setImportMode('merge')}
                className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors duration-100 flex items-center justify-between gap-2 cursor-pointer ${
                  importMode === 'merge'
                    ? 'bg-brand-soft text-brand font-medium'
                    : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                <span>Gabungkan &amp; Perbarui</span>
                <OptionCheckCircle selected={importMode === 'merge'} size="sm" />
              </button>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={importMode === 'replace'}
                onClick={() => setImportMode('replace')}
                className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors duration-100 flex items-center justify-between gap-2 cursor-pointer ${
                  importMode === 'replace'
                    ? 'bg-brand-soft text-brand font-medium'
                    : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                <span>Ganti Semua Data Tabel</span>
                <OptionCheckCircle selected={importMode === 'replace'} size="sm" />
              </button>
            </div>
          </div>

          {menuError ? (
            <p
              role="alert"
              className="mx-3.5 mt-2.5 rounded-md bg-danger-soft px-2.5 py-2 text-xs text-danger"
            >
              {menuError}
            </p>
          ) : null}

          <div className="p-2.5 space-y-2">
            <button
              type="button"
              role="menuitem"
              data-testid="import-choose-file-btn"
              onClick={() => fileInputRef.current?.click()}
              className="w-full px-2.5 py-2 rounded-lg border border-dashed border-border-strong bg-surface-subtle hover:bg-surface-muted/60 text-left transition-colors duration-100 flex items-center gap-2.5 cursor-pointer"
            >
              <FileUp className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink truncate">
                  {selectedFileName ?? 'Pilih File JSON / CSV / TXT'}
                </span>
                <span className="block text-[11px] text-ink-muted">
                  {selectedFileName
                    ? 'Klik untuk ganti file'
                    : 'Klik untuk unggah dari perangkat'}
                </span>
              </span>
            </button>

            {parsedImport ? (
              <div
                data-testid="register-import-preview-summary"
                className="rounded-lg border border-border-base bg-surface px-2.5 py-2 space-y-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-ink truncate">
                    {parsedImport.formatLabel}
                  </span>
                  <span className="text-[11px] text-ink-muted tabular-nums shrink-0">
                    {parsedImport.summaryLabel}
                  </span>
                </div>
                {parsedImport.warnings.length > 0 ? (
                  <p className="text-[11px] text-warning tabular-nums">
                    {parsedImport.warnings.length} catatan dilewati saat validasi
                  </p>
                ) : null}
                <div className="flex items-center justify-end gap-1.5 pt-0.5">
                  <button
                    type="button"
                    disabled={importing}
                    onClick={clearImportDraft}
                    className="px-2.5 py-1 rounded-md text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    data-testid="register-import-apply-btn"
                    disabled={importing}
                    onClick={() => void handleApplyImport()}
                    className="px-3 py-1 rounded-md text-xs font-medium bg-brand text-white hover:bg-brand-hover disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {importing ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                    <span>Terapkan</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="my-0.5 border-t border-border-base" />

          <div className="px-2.5 py-1.5">
            <button
              type="button"
              role="menuitem"
              data-testid="import-bulk-paste-item"
              onClick={() => {
                setActiveMenu(null);
                onOpenBulkPaste();
              }}
              className="w-full px-2 py-2 rounded-lg text-left text-xs font-medium text-ink hover:bg-surface-subtle transition-colors duration-100 flex items-center gap-2.5 cursor-pointer"
            >
              <ClipboardPaste className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">Tempel Daftar</span>
                <span className="block text-[11px] text-ink-muted font-normal">
                  Salin-tempel langsung dari Excel
                </span>
              </span>
            </button>
          </div>
        </div>
      </FloatingPopover>
    </>
  );
}
