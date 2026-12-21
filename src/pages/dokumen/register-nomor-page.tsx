import { ClipboardPaste, Download, Plus, Settings } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import {
  usePageHeader,
  type HeaderSearchFilterGroup,
  type HeaderSearchFilterOption,
} from '../../components/page-header-context';
import { Tabs, type TabItem } from '../../components/tabs';
import { StorageRepositoryError } from '../../data/repositories/repository-contracts';
import type {
  CreateLetterNumberRegisterInput,
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import { documentService } from '../../features/documents/document-service';
import {
  getLetterBookDefinition,
  LETTER_NUMBER_BOOKS,
  resolveRegisterEntryBook,
} from '../../features/documents/hrga-letter-number';
import {
  buildLetterBookFormatPattern,
  resolveEffectiveBookFormat,
  useLetterNumberFormatSettings,
} from '../../features/documents/letter-number-format-settings';
import {
  buildCombinedLetterNumberLog,
  countItemsByBook,
  filterCombinedLogByCriteria,
  filterRegisterEntriesByCriteria,
  letterNumberRegisterService,
} from '../../features/documents/letter-number-register-service';
import { formatDateOnlyId, getTodayDateOnly } from '../../lib/date-only';
import { downloadTextFile } from '../../lib/download-file';
import { HeaderRegisterMenus } from './header-register-menus';
import { RegisterFormatModal } from './register-format-modal';
import { RegisterNomorBulkModal } from './register-nomor-bulk-modal';
import { RegisterNomorFormModal } from './register-nomor-form-modal';
import { RegisterRowActionMenu } from './register-row-action-menu';

const DEFAULT_VISIBLE_LIMIT = 150;

export function LetterNumberRegisterPage() {
  const navigate = useNavigate();
  const formatSettings = useLetterNumberFormatSettings();
  const [entries, setEntries] = useState<LetterNumberRegisterEntry[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRequest[]>([]);
  const [categories, setCategories] = useState<SubmissionCategoryCatalogItem[]>([]);
  const [companyName, setCompanyName] = useState<string>(
    'PT Putra Mandiri Perkasa Indonesia',
  );
  const [timeZone, setTimeZone] = useState<string>('Asia/Jakarta');

  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    message: string;
    recoverable: boolean;
    rawSnapshot: string | null;
  } | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [activeBookTab, setActiveBookTab] = useState<LetterBookId>('pkwt');
  const [query, setQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('');
  const [showAllRows, setShowAllRows] = useState(false);
  const [openActionKey, setOpenActionKey] = useState<string | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formDefaultBook, setFormDefaultBook] = useState<LetterBookId>('pkwt');
  const [editingEntry, setEditingEntry] = useState<LetterNumberRegisterEntry | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [formSaveError, setFormSaveError] = useState<string | null>(null);

  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [importingBulk, setImportingBulk] = useState(false);
  const [bulkImportError, setBulkImportError] = useState<string | null>(null);
  const [formatModalOpen, setFormatModalOpen] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<LetterNumberRegisterEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    try {
      const [config, loadedEntries, loadedSubmissions] = await Promise.all([
        documentService.loadConfig(),
        letterNumberRegisterService.list(),
        documentService.list().catch(() => [] as SubmissionRequest[]),
      ]);
      if (!isMountedRef.current) return;
      setCategories(config.categories);
      setCompanyName(
        config.settings.company.name || 'PT Putra Mandiri Perkasa Indonesia',
      );
      setTimeZone(config.settings.timeZone);
      setEntries(loadedEntries);
      setSubmissions(loadedSubmissions);
    } catch (error) {
      if (!isMountedRef.current) return;
      if (error instanceof StorageRepositoryError) {
        const isRecoverable =
          error.code === 'MALFORMED_DATA' || error.code === 'VERSION_MISMATCH';
        setErrorState({
          message: error.message,
          recoverable: isRecoverable,
          rawSnapshot:
            error.rawSnapshot ?? letterNumberRegisterService.inspectRawSnapshot(),
        });
      } else {
        setErrorState({
          message: 'Register nomor surat tidak dapat dimuat saat ini.',
          recoverable: false,
          rawSnapshot: null,
        });
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categoryLabelMap = useMemo(
    () => new Map(categories.map((cat) => [cat.category, cat.label])),
    [categories],
  );

  const referenceDateIso = useMemo(() => getTodayDateOnly(timeZone), [timeZone]);

  const combinedLog = useMemo(
    () =>
      buildCombinedLetterNumberLog({
        registerEntries: entries,
        submissions,
        categoryLabelMap,
      }),
    [entries, submissions, categoryLabelMap],
  );

  const searchFilterGroups = useMemo<HeaderSearchFilterGroup[]>(() => {
    const yearCounts = new Map<number, number>();
    for (const item of combinedLog) {
      yearCounts.set(item.year, (yearCounts.get(item.year) ?? 0) + 1);
    }

    const years = Array.from(yearCounts.keys()).sort((a, b) => b - a);
    if (yearFilter && !years.includes(Number(yearFilter))) {
      years.push(Number(yearFilter));
      years.sort((a, b) => b - a);
    }

    if (years.length === 0) {
      return [];
    }

    const yearOptions: HeaderSearchFilterOption[] = [
      { value: '', label: 'Semua tahun', count: combinedLog.length },
      ...years.map((yr) => ({
        value: String(yr),
        label: String(yr),
        count: yearCounts.get(yr) ?? 0,
      })),
    ];

    return [
      {
        id: 'year',
        label: 'Tahun Nomor',
        value: yearFilter,
        defaultValue: '',
        onChange: (next) => {
          setYearFilter(next);
          setShowAllRows(false);
          setOpenActionKey(null);
        },
        options: yearOptions,
      },
    ];
  }, [combinedLog, yearFilter]);

  const openCreateModal = useCallback(
    (presetBook?: LetterBookId) => {
      setOpenActionKey(null);
      setEditingEntry(null);
      setFormDefaultBook(presetBook ?? activeBookTab);
      setFormSaveError(null);
      setFormModalOpen(true);
    },
    [activeBookTab],
  );

  const openBulkModal = useCallback(() => {
    setOpenActionKey(null);
    setBulkImportError(null);
    setBulkModalOpen(true);
  }, []);

  const filteredEntriesAllBooks = useMemo(
    () =>
      filterRegisterEntriesByCriteria({
        entries,
        categoryLabelMap,
        yearFilter,
        query,
      }),
    [entries, categoryLabelMap, yearFilter, query],
  );

  const filteredAllItems = useMemo(
    () =>
      filterCombinedLogByCriteria({
        items: combinedLog,
        yearFilter,
        query,
      }),
    [combinedLog, yearFilter, query],
  );

  const tabCounts = useMemo(
    () => countItemsByBook(filteredAllItems, (item) => item.letterBook),
    [filteredAllItems],
  );

  const filteredBookItems = useMemo(
    () => filteredAllItems.filter((item) => item.letterBook === activeBookTab),
    [filteredAllItems, activeBookTab],
  );

  const bookTotalCount = useMemo(
    () => combinedLog.filter((item) => item.letterBook === activeBookTab).length,
    [combinedLog, activeBookTab],
  );

  const activeBookDef = useMemo(
    () => getLetterBookDefinition(activeBookTab),
    [activeBookTab],
  );

  const activeBookFormat = useMemo(
    () => resolveEffectiveBookFormat(activeBookTab, formatSettings),
    [activeBookTab, formatSettings],
  );

  const activeBookPattern = useMemo(
    () => buildLetterBookFormatPattern(activeBookFormat),
    [activeBookFormat],
  );

  const activeFilterLabel = useMemo(() => {
    const parts: string[] = [];
    if (yearFilter) parts.push(yearFilter);
    if (query.trim()) parts.push(`"${query.trim()}"`);
    return parts.join(' · ');
  }, [yearFilter, query]);

  const handleHeaderTransferCompleted = useCallback(
    async (message: string, switchToBook?: LetterBookId) => {
      setFeedbackMessage(message);
      if (switchToBook) {
        setActiveBookTab(switchToBook);
      }
      await loadData();
    },
    [loadData],
  );

  const headerConfig = useMemo(
    () => ({
      title: 'Register Nomor Surat',
      actions: !errorState ? (
        <>
          <HeaderRegisterMenus
            activeBook={activeBookTab}
            entries={entries}
            filteredAllEntries={filteredEntriesAllBooks}
            filteredBookItems={filteredBookItems}
            filteredAllItems={filteredAllItems}
            categoryLabelMap={categoryLabelMap}
            formatSettings={formatSettings}
            companyName={companyName}
            activeFilterLabel={activeFilterLabel || undefined}
            printedDateIso={referenceDateIso}
            onDownloadTextFile={downloadTextFile}
            onOpenBulkPaste={openBulkModal}
            onCompleted={handleHeaderTransferCompleted}
          />
          <Button
            variant="primary"
            size="sm"
            data-testid="header-add-number-btn"
            onClick={() => openCreateModal()}
            aria-label="Tambah Nomor"
            className="px-2.5 sm:px-3"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Tambah Nomor</span>
            <span className="sm:hidden">Tambah</span>
          </Button>
        </>
      ) : undefined,
      search:
        !loading && !errorState
          ? {
              value: query,
              onChange: setQuery,
              placeholder: 'Cari nomor surat, nama, jabatan, atau kode buku...',
              ariaLabel: 'Cari register nomor surat',
              openAriaLabel: 'Cari register nomor surat',
              filterLabel: 'Filter Register Nomor',
              filterGroups: searchFilterGroups,
            }
          : undefined,
    }),
    [
      activeBookTab,
      activeFilterLabel,
      categoryLabelMap,
      companyName,
      entries,
      errorState,
      filteredAllItems,
      filteredBookItems,
      filteredEntriesAllBooks,
      formatSettings,
      handleHeaderTransferCompleted,
      loading,
      openBulkModal,
      openCreateModal,
      query,
      referenceDateIso,
      searchFilterGroups,
    ],
  );

  usePageHeader(headerConfig);

  const isFilteringActive = Boolean(yearFilter || query.trim());
  const visibleItems =
    isFilteringActive || showAllRows
      ? filteredBookItems
      : filteredBookItems.slice(0, DEFAULT_VISIBLE_LIMIT);

  function selectBookTab(bookId: LetterBookId) {
    setActiveBookTab(bookId);
    setShowAllRows(false);
    setOpenActionKey(null);
    if (typeof document !== 'undefined') {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  function openEditModal(entry: LetterNumberRegisterEntry) {
    setEditingEntry(entry);
    setFormDefaultBook(resolveRegisterEntryBook(entry));
    setFormSaveError(null);
    setFormModalOpen(true);
  }

  async function handleSubmitForm(input: CreateLetterNumberRegisterInput) {
    setSavingForm(true);
    setFormSaveError(null);
    try {
      if (editingEntry) {
        const updated = await letterNumberRegisterService.update(editingEntry.id, input);
        setFeedbackMessage(`Nomor surat ${updated.letterNumber} berhasil diperbarui.`);
      } else {
        const created = await letterNumberRegisterService.create(input);
        setFeedbackMessage(`Nomor surat ${created.letterNumber} ditambahkan ke register.`);
      }
      setFormModalOpen(false);
      setEditingEntry(null);
      await loadData();
    } catch (error) {
      setFormSaveError(
        error instanceof Error
          ? error.message
          : 'Gagal menyimpan entri register nomor surat.',
      );
    } finally {
      setSavingForm(false);
    }
  }

  async function handleBulkImport(inputs: readonly CreateLetterNumberRegisterInput[]) {
    setImportingBulk(true);
    setBulkImportError(null);
    try {
      const result = await letterNumberRegisterService.bulkCreate(inputs);
      setBulkModalOpen(false);
      const parts: string[] = [
        `${result.created.length} nomor berhasil ditambahkan ke register`,
      ];
      if (result.skippedDuplicates > 0) {
        parts.push(`${result.skippedDuplicates} duplikat yang sudah ada dilewati`);
      }
      setFeedbackMessage(`${parts.join(' · ')}.`);
      if (result.created.length > 0) {
        setActiveBookTab(resolveRegisterEntryBook(result.created[0]));
      }
      await loadData();
    } catch (error) {
      setBulkImportError(
        error instanceof Error
          ? error.message
          : 'Gagal mengimpor daftar nomor surat.',
      );
    } finally {
      setImportingBulk(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const deletedNo = pendingDelete.letterNumber;
      await letterNumberRegisterService.delete(pendingDelete.id);
      setPendingDelete(null);
      setFeedbackMessage(`Nomor surat ${deletedNo} dihapus dari register.`);
      await loadData();
    } catch (error) {
      setPendingDelete(null);
      setFeedbackMessage(
        error instanceof Error ? error.message : 'Gagal menghapus nomor surat.',
      );
    } finally {
      setDeleting(false);
    }
  }

  function handleDownloadRawRecovery() {
    if (!errorState?.rawSnapshot) return;
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `my-pmpi-register-nomor-pemulihan-${dateTag}.txt`,
      errorState.rawSnapshot,
      'text/plain;charset=utf-8',
    );
  }

  async function handleConfirmResetStorage() {
    setResetting(true);
    try {
      await letterNumberRegisterService.clearCorruptedStorage();
      if (!isMountedRef.current) return;
      setConfirmResetOpen(false);
      setFeedbackMessage('Penyimpanan register nomor telah diatur ulang.');
      await loadData();
    } catch (error) {
      if (!isMountedRef.current) return;
      setConfirmResetOpen(false);
      setFeedbackMessage(
        error instanceof Error
          ? error.message
          : 'Gagal mengatur ulang penyimpanan register nomor.',
      );
    } finally {
      if (isMountedRef.current) {
        setResetting(false);
      }
    }
  }

  function resetFilters() {
    setQuery('');
    setYearFilter('');
    setShowAllRows(false);
    setOpenActionKey(null);
  }

  const bookTableContent =
    bookTotalCount === 0 ? (
      <EmptyState
        title={`Belum ada arsip pada buku ${activeBookDef.label}`}
        description={`Catat nomor surat ${activeBookFormat.code} atau tempel daftar dari Excel agar penomoran otomatis pada formulir langsung melanjutkan urutannya.`}
        action={
          <>
            <Button variant="primary" onClick={openBulkModal}>
              <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
              <span>Tempel Daftar Nomor</span>
            </Button>
            <Button variant="secondary" onClick={() => openCreateModal(activeBookTab)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Nomor {activeBookDef.shortLabel}</span>
            </Button>
          </>
        }
      />
    ) : filteredBookItems.length === 0 ? (
      <EmptyState
        title="Nomor surat tidak ditemukan"
        description="Tidak ada entri di Register Nomor yang cocok dengan pencarian atau filter buku aktif."
        action={
          <Button variant="secondary" onClick={resetFilters}>
            Tampilkan Semua Register
          </Button>
        }
      />
    ) : (
      <div className="space-y-3">
        <div className="hidden md:block bg-surface border border-border-base rounded-lg overflow-x-auto">
          <table
            data-testid="register-entries-table"
            className="w-full text-left text-sm border-collapse"
          >
            <thead>
              <tr className="border-b border-border-base bg-surface-subtle text-xs font-semibold text-ink-secondary">
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  No. Urut
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  Tanggal
                </th>
                <th scope="col" className="px-4 py-3">
                  Penerima
                </th>
                <th scope="col" className="px-4 py-3">
                  Keterangan
                </th>
                <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-base">
              {visibleItems.map((item) => {
                const bookDef = getLetterBookDefinition(item.letterBook);
                const sequenceDisplay =
                  item.sequenceNumber !== undefined
                    ? String(item.sequenceNumber).padStart(activeBookFormat.seqPadding, '0')
                    : '—';
                const dateDisplay = item.letterDate
                  ? formatDateOnlyId(item.letterDate)
                  : `Tahun ${item.year}`;
                const metaLabel = [
                  bookDef.categories.length > 1 ? item.categoryLabel : null,
                  item.source === 'document' ? 'Dokumen Aplikasi' : null,
                ]
                  .filter(Boolean)
                  .join(' · ');
                const desktopActionKey = `desktop:${item.key}`;
                return (
                  <tr
                    key={item.key}
                    className="hover:bg-surface-subtle transition-colors duration-150"
                  >
                    <td className="px-4 py-3.5 align-top font-semibold text-ink tabular-nums whitespace-nowrap">
                      {sequenceDisplay}
                    </td>
                    <td className="px-4 py-3.5 align-top text-ink-secondary tabular-nums whitespace-nowrap">
                      {dateDisplay}
                    </td>
                    <td className="px-4 py-3.5 align-top text-ink [overflow-wrap:anywhere]">
                      {item.recipientName || '—'}
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-ink-secondary [overflow-wrap:anywhere]">
                      <p>{item.notes || '—'}</p>
                      {metaLabel ? (
                        <p className="text-ink-muted mt-0.5">{metaLabel}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 align-top text-right whitespace-nowrap">
                      {item.detailPath ? (
                        <RegisterRowActionMenu
                          itemLabel={item.letterNumber}
                          isOpen={openActionKey === desktopActionKey}
                          onToggle={() =>
                            setOpenActionKey((curr) =>
                              curr === desktopActionKey ? null : desktopActionKey,
                            )
                          }
                          onClose={() => setOpenActionKey(null)}
                          editLabel="Buka / Edit Dokumen"
                          onEdit={() => navigate(item.detailPath!)}
                        />
                      ) : item.registerEntry ? (
                        <RegisterRowActionMenu
                          itemLabel={item.letterNumber}
                          isOpen={openActionKey === desktopActionKey}
                          onToggle={() =>
                            setOpenActionKey((curr) =>
                              curr === desktopActionKey ? null : desktopActionKey,
                            )
                          }
                          onClose={() => setOpenActionKey(null)}
                          onEdit={() => openEditModal(item.registerEntry!)}
                          onDelete={() => setPendingDelete(item.registerEntry!)}
                        />
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="md:hidden bg-surface border border-border-base rounded-lg divide-y divide-border-base">
          {visibleItems.map((item) => {
            const bookDef = getLetterBookDefinition(item.letterBook);
            const sequenceDisplay =
              item.sequenceNumber !== undefined
                ? String(item.sequenceNumber).padStart(activeBookFormat.seqPadding, '0')
                : '—';
            const dateDisplay = item.letterDate
              ? formatDateOnlyId(item.letterDate)
              : `Tahun ${item.year}`;
            const mobileActionKey = `mobile:${item.key}`;
            return (
              <article key={item.key} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-ink tabular-nums">
                      No. {sequenceDisplay}
                    </p>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      {dateDisplay}
                    </p>
                  </div>
                  {item.detailPath ? (
                    <RegisterRowActionMenu
                      itemLabel={item.letterNumber}
                      isOpen={openActionKey === mobileActionKey}
                      onToggle={() =>
                        setOpenActionKey((curr) =>
                          curr === mobileActionKey ? null : mobileActionKey,
                        )
                      }
                      onClose={() => setOpenActionKey(null)}
                      editLabel="Buka / Edit Dokumen"
                      onEdit={() => navigate(item.detailPath!)}
                    />
                  ) : item.registerEntry ? (
                    <RegisterRowActionMenu
                      itemLabel={item.letterNumber}
                      isOpen={openActionKey === mobileActionKey}
                      onToggle={() =>
                        setOpenActionKey((curr) =>
                          curr === mobileActionKey ? null : mobileActionKey,
                        )
                      }
                      onClose={() => setOpenActionKey(null)}
                      onEdit={() => openEditModal(item.registerEntry!)}
                      onDelete={() => setPendingDelete(item.registerEntry!)}
                    />
                  ) : null}
                </div>

                {item.recipientName || bookDef.categories.length > 1 || item.source === 'document' ? (
                  <p className="text-xs text-ink [overflow-wrap:anywhere]">
                    {[
                      item.recipientName,
                      bookDef.categories.length > 1 ? item.categoryLabel : null,
                      item.source === 'document' ? 'Dokumen Aplikasi' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                ) : null}

                {item.notes ? (
                  <p className="text-xs text-ink-muted [overflow-wrap:anywhere]">
                    {item.notes}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>

        {visibleItems.length < filteredBookItems.length ? (
          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="text-xs text-ink-muted tabular-nums">
              Menampilkan {visibleItems.length} dari {filteredBookItems.length} entri register
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowAllRows(true)}
            >
              Tampilkan Semua ({filteredBookItems.length})
            </Button>
          </div>
        ) : null}
      </div>
    );

  const activePanelContent = (
    <div className="space-y-4">
      {feedbackMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm text-ink flex items-center justify-between gap-3"
        >
          <span>{feedbackMessage}</span>
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => setFeedbackMessage(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

      <div
        data-testid="register-book-info-card"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-surface border border-border-base rounded-lg px-4 py-3"
      >
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-sm font-semibold text-ink">{activeBookDef.label}</h2>
          <p className="text-xs text-ink-secondary">{activeBookDef.shortDescription}</p>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-2 border-t border-border-base sm:border-t-0 sm:pt-0 shrink-0">
          <span
            data-testid="book-format-pattern-label"
            className="text-xs font-mono text-ink-secondary tabular-nums"
          >
            {activeBookPattern}
          </span>
          <span aria-hidden="true" className="hidden sm:block h-4 w-px bg-border-base shrink-0" />
          <button
            type="button"
            data-testid="open-format-settings-modal-btn"
            onClick={() => setFormatModalOpen(true)}
            aria-label={`Atur format penomoran ${activeBookDef.label}`}
            title="Atur format penomoran surat"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
          >
            <Settings className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {isFilteringActive ? (
        <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary px-1">
          <span>Filter aktif: {activeFilterLabel}</span>
          <button
            type="button"
            onClick={resetFilters}
            className="font-medium text-brand hover:underline cursor-pointer shrink-0"
          >
            Reset filter
          </button>
        </div>
      ) : null}

      {bookTableContent}
    </div>
  );

  const tabItems: TabItem<LetterBookId>[] = LETTER_NUMBER_BOOKS.map((book) => {
    const isActive = book.id === activeBookTab;
    return {
      id: book.id,
      label: book.shortLabel,
      badge: (
        <span
          data-testid={`register-tab-badge-${book.id}`}
          className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-semibold tabular-nums leading-none transition-colors duration-150 ${
            isActive
              ? 'bg-brand text-white'
              : 'bg-border-base/85 text-ink-muted/80'
          }`}
        >
          {tabCounts[book.id] ?? 0}
        </span>
      ),
      content: isActive ? activePanelContent : null,
    };
  });

  return (
    <>
      {loading ? (
        <PageContainer>
          <LoadingState label="Memuat register nomor surat..." rows={5} />
        </PageContainer>
      ) : errorState ? (
        <PageContainer>
          <ErrorState
            title="Data register nomor surat perlu perhatian"
            description={errorState.message}
            action={
              <>
                {errorState.rawSnapshot ? (
                  <Button variant="secondary" onClick={handleDownloadRawRecovery}>
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Unduh Data Mentah</span>
                  </Button>
                ) : null}
                {errorState.recoverable ? (
                  <Button variant="danger" onClick={() => setConfirmResetOpen(true)}>
                    Atur Ulang Penyimpanan
                  </Button>
                ) : (
                  <Button variant="primary" onClick={() => void loadData()}>
                    Coba Lagi
                  </Button>
                )}
              </>
            }
          />
        </PageContainer>
      ) : (
        <Tabs
          sticky
          ariaLabel="7 Tab Buku Register Nomor Surat"
          items={tabItems}
          activeId={activeBookTab}
          onChange={selectBookTab}
        />
      )}

      <RegisterNomorFormModal
        open={formModalOpen}
        categories={categories}
        existingDocuments={submissions}
        registerEntries={entries}
        editingEntry={editingEntry}
        defaultBook={formDefaultBook}
        referenceDateIso={referenceDateIso}
        saving={savingForm}
        saveError={formSaveError}
        onClose={() => {
          setFormModalOpen(false);
          setEditingEntry(null);
        }}
        onSubmit={handleSubmitForm}
      />

      <RegisterNomorBulkModal
        open={bulkModalOpen}
        categories={categories}
        defaultBook={activeBookTab}
        importing={importingBulk}
        importError={bulkImportError}
        onClose={() => setBulkModalOpen(false)}
        onImport={handleBulkImport}
      />

      <RegisterFormatModal
        open={formatModalOpen}
        bookId={activeBookTab}
        existingDocuments={submissions}
        registerEntries={entries}
        formatSettings={formatSettings}
        referenceDateIso={referenceDateIso}
        onClose={() => setFormatModalOpen(false)}
        onSaved={(message) => {
          setFormatModalOpen(false);
          setFeedbackMessage(message);
        }}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus nomor dari register?"
        description={
          pendingDelete
            ? `Nomor ${pendingDelete.letterNumber} akan dihapus dari arsip register di browser ini. Dokumen resmi yang sudah dibuat tidak ikut terhapus.`
            : ''
        }
        confirmLabel="Hapus Nomor"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Atur ulang penyimpanan register?"
        description="Tindakan ini akan menghapus data register nomor yang rusak pada browser ini. Pastikan Anda sudah mengunduh data mentah jika diperlukan."
        confirmLabel="Atur Ulang"
        destructive
        loading={resetting}
        onConfirm={() => void handleConfirmResetStorage()}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
}
