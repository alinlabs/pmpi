import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Database,
  FileSpreadsheet,
  FileUp,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { FloatingPopover } from '../../components/floating-popover';
import { OptionCheckCircle } from '../../components/option-check-circle';
import {
  parseDatabaseImportFile,
  type DatabaseImportMode,
  type ParsedDatabaseImport,
} from '../../features/database/database-transfer';
import {
  localDatabaseService,
  type DatabaseOverview,
  type ImportExecutionResult,
} from '../../features/database/local-database-service';

export interface HeaderDatabaseMenusProps {
  onCompleted: (feedbackMessage: string) => Promise<void> | void;
  onDownloadFile: (filename: string, content: string, mimeType: string) => void;
}

type ActiveMenu = 'export' | 'import' | null;

function formatImportResultMessage(result: ImportExecutionResult): string {
  const parts: string[] = [];
  if (result.employeesAdded > 0 || result.employeesUpdated > 0) {
    parts.push(
      `Karyawan: ${result.employeesAdded} ditambah, ${result.employeesUpdated} diperbarui`,
    );
  }
  if (result.submissionsAdded > 0 || result.submissionsUpdated > 0) {
    parts.push(
      `Dokumen: ${result.submissionsAdded} ditambah, ${result.submissionsUpdated} diperbarui`,
    );
  }
  if (result.kpiRecordsAdded > 0 || result.kpiRecordsUpdated > 0) {
    parts.push(
      `KPI: ${result.kpiRecordsAdded} ditambah, ${result.kpiRecordsUpdated} diperbarui`,
    );
  }
  if (result.leaveRequestsAdded > 0 || result.leaveRequestsUpdated > 0) {
    parts.push(
      `Cuti: ${result.leaveRequestsAdded} ditambah, ${result.leaveRequestsUpdated} diperbarui`,
    );
  }
  if (
    result.letterNumberRegistersAdded > 0 ||
    result.letterNumberRegistersUpdated > 0
  ) {
    parts.push(
      `Register Nomor: ${result.letterNumberRegistersAdded} ditambah, ${result.letterNumberRegistersUpdated} diperbarui`,
    );
  }
  if (result.kpiGeneralUpdated) {
    parts.push('Standar KPI Umum diperbarui');
  }

  if (parts.length === 0) {
    return `Import ${result.formatLabel} selesai diterapkan ke IndexedDB.`;
  }
  return `Import ${result.formatLabel} berhasil (${parts.join(' · ')}).`;
}

export function HeaderDatabaseMenus({
  onCompleted,
  onDownloadFile,
}: HeaderDatabaseMenusProps) {
  const fileInputId = useId();
  const exportAnchorRef = useRef<HTMLButtonElement | null>(null);
  const importAnchorRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeMenu, setActiveMenu] = useState<ActiveMenu>(null);
  const [overview, setOverview] = useState<DatabaseOverview | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);

  const [importMode, setImportMode] = useState<DatabaseImportMode>('merge');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedImport, setParsedImport] = useState<ParsedDatabaseImport | null>(null);
  const [importing, setImporting] = useState(false);

  const [confirmingSeedReset, setConfirmingSeedReset] = useState(false);
  const [resettingSeed, setResettingSeed] = useState(false);

  const refreshOverview = useCallback(async () => {
    try {
      const next = await localDatabaseService.getOverview();
      setOverview(next);
    } catch {
      setOverview(null);
    }
  }, []);

  useEffect(() => {
    if (activeMenu === null) return;
    void refreshOverview();
  }, [activeMenu, refreshOverview]);

  function clearImportDraft() {
    setSelectedFileName(null);
    setParsedImport(null);
    setConfirmingSeedReset(false);
    setMenuError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function closeMenus() {
    setActiveMenu(null);
    setMenuError(null);
    setConfirmingSeedReset(false);
  }

  function toggleMenu(target: Exclude<ActiveMenu, null>) {
    setMenuError(null);
    setConfirmingSeedReset(false);
    setActiveMenu((current) => (current === target ? null : target));
  }

  async function handleExport(
    kind: 'employees-csv' | 'employees-json' | 'full-csv' | 'full-json',
  ) {
    setExportingKey(kind);
    setMenuError(null);
    try {
      const payload =
        kind === 'employees-csv'
          ? await localDatabaseService.exportEmployeesCsv()
          : kind === 'employees-json'
            ? await localDatabaseService.exportEmployeesJson()
            : kind === 'full-csv'
              ? await localDatabaseService.exportFullCsv()
              : await localDatabaseService.exportFullJson();

      onDownloadFile(payload.filename, payload.content, payload.mimeType);
      setActiveMenu(null);
      await onCompleted(
        `Berhasil menarik ${payload.recordCount} record ke ${payload.filename}.`,
      );
    } catch (error) {
      setMenuError(
        error instanceof Error ? error.message : 'Gagal menarik data dari IndexedDB.',
      );
    } finally {
      setExportingKey(null);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setMenuError(null);
    setConfirmingSeedReset(false);

    if (!file) {
      return;
    }

    try {
      const rawText = await file.text();
      const parsed = parseDatabaseImportFile(file.name, rawText);
      setSelectedFileName(file.name);
      setParsedImport(parsed);
    } catch (error) {
      setSelectedFileName(file.name);
      setParsedImport(null);
      setMenuError(
        error instanceof Error
          ? error.message
          : 'File tidak valid. Gunakan file JSON atau CSV.',
      );
    }
  }

  async function handleApplyImport() {
    if (!parsedImport) return;
    setImporting(true);
    setMenuError(null);
    try {
      const result = await localDatabaseService.applyImport(parsedImport, importMode);
      const message = formatImportResultMessage(result);
      clearImportDraft();
      setActiveMenu(null);
      await onCompleted(message);
    } catch (error) {
      setMenuError(
        error instanceof Error ? error.message : 'Gagal menerapkan import ke IndexedDB.',
      );
    } finally {
      setImporting(false);
    }
  }

  async function handleSeedReset() {
    setResettingSeed(true);
    setMenuError(null);
    try {
      const restored = await localDatabaseService.resetEmployeesToDefaultCsv();
      clearImportDraft();
      setActiveMenu(null);
      await onCompleted(
        `Data karyawan berhasil dikembalikan ke ${restored.length} data awal.`,
      );
    } catch (error) {
      setMenuError(
        error instanceof Error ? error.message : 'Gagal memulihkan data awal CSV.',
      );
    } finally {
      setResettingSeed(false);
    }
  }

  const totalAllRecords = overview
    ? overview.employeesCount +
      overview.submissionsCount +
      overview.kpiRecordsCount +
      overview.leaveRequestsCount +
      overview.letterNumberRegistersCount +
      1
    : null;

  const importSummaryParts = parsedImport
    ? [
        parsedImport.hasEmployees
          ? `${parsedImport.stores.employees.length} karyawan`
          : null,
        parsedImport.hasSubmissions
          ? `${parsedImport.stores.submissions.length} dokumen`
          : null,
        parsedImport.hasKpiRecords
          ? `${parsedImport.stores.kpiRecords.length} KPI`
          : null,
        parsedImport.hasLeaveRequests
          ? `${parsedImport.stores.leaveRequests.length} cuti`
          : null,
        parsedImport.hasLetterNumberRegisters
          ? `${parsedImport.stores.letterNumberRegisters.length} register nomor`
          : null,
        parsedImport.hasKpiGeneral ? '1 KPI umum' : null,
      ].filter((part): part is string => part !== null)
    : [];

  return (
    <>
      <input
        ref={fileInputRef}
        id={fileInputId}
        type="file"
        accept=".json,.csv,application/json,text/csv"
        onChange={(event) => void handleFileChange(event)}
        className="sr-only"
      />

      <button
        ref={importAnchorRef}
        type="button"
        data-testid="header-import-trigger"
        onClick={() => toggleMenu('import')}
        aria-label="Import data (JSON / CSV)"
        aria-expanded={activeMenu === 'import'}
        aria-haspopup="menu"
        title="Import data (JSON / CSV)"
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
        aria-label="Tarik data / Ekspor (JSON / CSV)"
        aria-expanded={activeMenu === 'export'}
        aria-haspopup="menu"
        title="Tarik data / Ekspor (JSON / CSV)"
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
        minWidth={264}
        maxWidth={304}
        estimatedHeight={280}
        className="py-1.5"
      >
        <div role="menu" aria-label="Menu tarik data database" data-testid="export-menu-popup">
          <div className="px-3.5 py-2 border-b border-border-base">
            <p className="text-xs font-semibold text-ink">Tarik Data Database</p>
            <p className="text-[11px] text-ink-muted tabular-nums mt-0.5">
              {overview
                ? `${overview.employeesCount} karyawan · ${totalAllRecords} total record`
                : 'IndexedDB lokal'}
            </p>
          </div>

          {menuError ? (
            <p className="mx-3 mt-2 rounded-md bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
              {menuError}
            </p>
          ) : null}

          <div className="py-1">
            <p className="px-3.5 py-1 text-[11px] font-medium text-ink-muted">
              Menyeluruh (Semua Tabel)
            </p>
            <button
              type="button"
              role="menuitem"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('full-json')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Database className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">Tarik JSON Menyeluruh</span>
                  <span className="block text-[11px] text-ink-muted">Semua tabel IndexedDB</span>
                </span>
              </span>
              {exportingKey === 'full-json' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
              ) : null}
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('full-csv')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">Tarik CSV Menyeluruh</span>
                  <span className="block text-[11px] text-ink-muted">Arsip lengkap siap Excel</span>
                </span>
              </span>
              {exportingKey === 'full-csv' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
              ) : null}
            </button>
          </div>

          <div className="my-1 border-t border-border-base" />

          <div className="py-1">
            <p className="px-3.5 py-1 text-[11px] font-medium text-ink-muted">
              Data Karyawan Saja
            </p>
            <button
              type="button"
              role="menuitem"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('employees-csv')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">CSV Karyawan</span>
                  <span className="block text-[11px] text-ink-muted">50 kolom lengkap</span>
                </span>
              </span>
              {exportingKey === 'employees-csv' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand shrink-0" />
              ) : null}
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={Boolean(exportingKey)}
              onClick={() => void handleExport('employees-json')}
              className="w-full px-3.5 py-2 text-left hover:bg-surface-subtle transition-colors duration-100 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Database className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">JSON Karyawan</span>
                  <span className="block text-[11px] text-ink-muted">Format objek karyawan</span>
                </span>
              </span>
              {exportingKey === 'employees-json' ? (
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
        maxWidth={320}
        estimatedHeight={340}
        className="py-1.5"
      >
        <div role="menu" aria-label="Menu import database" data-testid="import-menu-popup">
          <div className="px-3.5 py-2 border-b border-border-base">
            <p className="text-xs font-semibold text-ink">Import Data ke IndexedDB</p>
            <p className="text-[11px] text-ink-muted mt-0.5">
              Dukung JSON menyeluruh, JSON karyawan, &amp; CSV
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
              onClick={() => fileInputRef.current?.click()}
              className="w-full px-2.5 py-2 rounded-lg border border-dashed border-border-strong bg-surface-subtle hover:bg-surface-muted/60 text-left transition-colors duration-100 flex items-center gap-2.5 cursor-pointer"
            >
              <FileUp className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink truncate">
                  {selectedFileName ?? 'Pilih File JSON / CSV'}
                </span>
                <span className="block text-[11px] text-ink-muted">
                  {selectedFileName ? 'Klik untuk ganti file' : 'Klik untuk unggah dari perangkat'}
                </span>
              </span>
            </button>

            {parsedImport ? (
              <div
                data-testid="import-preview-summary"
                className="rounded-lg border border-border-base bg-surface px-2.5 py-2 space-y-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-ink truncate">
                    {parsedImport.formatLabel}
                  </span>
                  <span className="text-[11px] text-ink-muted tabular-nums shrink-0">
                    {importSummaryParts.join(' · ') || '0 record'}
                  </span>
                </div>
                {parsedImport.warnings.length > 0 ? (
                  <p className="text-[11px] text-warning tabular-nums">
                    {parsedImport.warnings.length} baris dilewati saat validasi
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
            {confirmingSeedReset ? (
              <div className="rounded-lg bg-surface-subtle px-2.5 py-2 space-y-2">
                <p className="text-[11px] text-ink leading-snug">
                  Pulihkan ke 62 data awal dari database-karyawan.json? Perubahan tabel karyawan akan ditimpa.
                </p>
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={resettingSeed}
                    onClick={() => setConfirmingSeedReset(false)}
                    className="px-2 py-1 rounded text-[11px] font-medium text-ink-secondary hover:bg-surface cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={resettingSeed}
                    onClick={() => void handleSeedReset()}
                    className="px-2.5 py-1 rounded text-[11px] font-medium bg-danger text-white hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {resettingSeed ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                    <span>Ya, Pulihkan</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => setConfirmingSeedReset(true)}
                className="w-full px-2 py-1.5 rounded-lg text-left text-xs text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-100 flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Pulihkan Data Awal (62 data)</span>
              </button>
            )}
          </div>
        </div>
      </FloatingPopover>
    </>
  );
}
