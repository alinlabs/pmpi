import { Download, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BottomAction } from '../../components/bottom-action';
import { Button, LinkButton } from '../../components/button';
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
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../../data/schemas/submission-type-schema';
import {
  filterDocumentCategoriesByGroup,
  filterDocumentsByGroup,
  filterDocumentsByStatusTab,
  resolveDocumentHistoryTab,
  type DocumentHistoryTab,
} from '../../features/documents/document-group-routing';
import {
  buildDocumentLookupMaps,
  documentService,
  filterDocuments,
} from '../../features/documents/document-service';
import { downloadTextFile } from '../../lib/download-file';
import { DocumentList } from './document-list';

export function DocumentHrgaHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveDocumentHistoryTab(searchParams.get('tab'));

  const [groupItems, setGroupItems] = useState<SubmissionRequest[]>([]);
  const [hrgaCategories, setHrgaCategories] = useState<SubmissionCategoryCatalogItem[]>([]);
  const [timeZone, setTimeZone] = useState<string>('Asia/Jakarta');
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    message: string;
    recoverable: boolean;
    rawSnapshot: string | null;
  } | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<SubmissionCategory | ''>('');
  const [pendingDelete, setPendingDelete] = useState<SubmissionRequest | null>(null);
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
      const [config, loadedItems] = await Promise.all([
        documentService.loadConfig(),
        documentService.list(),
      ]);
      if (!isMountedRef.current) return;
      setHrgaCategories(filterDocumentCategoriesByGroup(config.categories, 'hrga'));
      setTimeZone(config.settings.timeZone);
      setGroupItems(filterDocumentsByGroup(loadedItems, 'hrga'));
    } catch (error) {
      if (!isMountedRef.current) return;
      if (error instanceof StorageRepositoryError) {
        const isRecoverable =
          error.code === 'MALFORMED_DATA' || error.code === 'VERSION_MISMATCH';
        setErrorState({
          message: error.message,
          recoverable: isRecoverable,
          rawSnapshot: error.rawSnapshot ?? documentService.inspectRawSnapshot(),
        });
      } else {
        setErrorState({
          message: 'Riwayat dokumen HRGA tidak dapat dimuat saat ini.',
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

  const historyItems = useMemo(
    () => filterDocumentsByStatusTab(groupItems, 'dibuat'),
    [groupItems],
  );

  const draftItems = useMemo(
    () => filterDocumentsByStatusTab(groupItems, 'draft'),
    [groupItems],
  );

  const activeItems = activeTab === 'draft' ? draftItems : historyItems;

  const handleTabChange = useCallback(
    (nextTab: DocumentHistoryTab) => {
      setCategoryFilter('');
      if (nextTab === 'draft') {
        setSearchParams({ tab: 'draft' }, { replace: true });
      } else {
        setSearchParams({}, { replace: true });
      }
    },
    [setSearchParams],
  );

  const handleExportBackup = useCallback(async () => {
    try {
      const bundle = await documentService.exportBackup();
      const hrgaOnly = filterDocumentsByGroup(bundle.items, 'hrga');
      const dateTag = bundle.exportedAt.slice(0, 10);
      downloadTextFile(
        `my-pmpi-riwayat-dokumen-hrga-${dateTag}.json`,
        JSON.stringify({ ...bundle, items: hrgaOnly }, null, 2),
        'application/json;charset=utf-8',
      );
      setFeedbackMessage(
        `Cadangan ${hrgaOnly.length} dokumen HRGA lokal berhasil diunduh.`,
      );
    } catch {
      setFeedbackMessage('Gagal mengunduh cadangan dokumen HRGA.');
    }
  }, []);

  const searchFilterGroups = useMemo<HeaderSearchFilterGroup[]>(() => {
    const categoryCounts = new Map<SubmissionCategory, number>();
    for (const item of activeItems) {
      categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
    }

    const categoryOptions: HeaderSearchFilterOption[] = [
      { value: '', label: 'Semua jenis dokumen HRGA', count: activeItems.length },
      ...hrgaCategories
        .filter(
          (cat) =>
            (categoryCounts.get(cat.category) ?? 0) > 0 || cat.category === categoryFilter,
        )
        .map((cat) => ({
          value: cat.category,
          label: cat.label,
          count: categoryCounts.get(cat.category) ?? 0,
        })),
    ];

    return [
      {
        id: 'category',
        label: 'Jenis Dokumen HRGA',
        value: categoryFilter,
        onChange: (nextCategory) =>
          setCategoryFilter(nextCategory as SubmissionCategory | ''),
        options: categoryOptions,
      },
    ];
  }, [activeItems, hrgaCategories, categoryFilter]);

  const headerConfig = useMemo(
    () => ({
      title: 'Riwayat Dokumen HRGA',
      backTo: '/dokumen/hrga',
      backLabel: 'Kembali ke Dokumen HRGA',
      actions:
        !errorState && groupItems.length > 0 ? (
          <div className="hidden lg:block">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleExportBackup()}
              className="px-3 gap-1.5 text-sm"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Unduh Cadangan</span>
            </Button>
          </div>
        ) : undefined,
      search:
        !loading && !errorState && activeItems.length > 0
          ? {
              value: query,
              onChange: setQuery,
              placeholder:
                activeTab === 'draft'
                  ? 'Cari nama karyawan, nomor draft, jenis HRGA, atau jabatan...'
                  : 'Cari nama karyawan, nomor dokumen, jenis HRGA, atau jabatan...',
              ariaLabel:
                activeTab === 'draft'
                  ? 'Cari draft dokumen HRGA'
                  : 'Cari riwayat dokumen HRGA',
              openAriaLabel:
                activeTab === 'draft'
                  ? 'Cari draft dokumen HRGA'
                  : 'Cari riwayat dokumen HRGA',
              filterLabel:
                activeTab === 'draft'
                  ? 'Filter Draft Dokumen HRGA'
                  : 'Filter Riwayat Dokumen HRGA',
              filterGroups: searchFilterGroups,
            }
          : undefined,
    }),
    [
      loading,
      activeTab,
      activeItems.length,
      groupItems.length,
      errorState,
      handleExportBackup,
      query,
      searchFilterGroups,
    ],
  );

  usePageHeader(headerConfig);

  const { categoryLabelMap, subtypeLabelMap } = useMemo(
    () => buildDocumentLookupMaps(hrgaCategories, activeItems),
    [hrgaCategories, activeItems],
  );

  const filteredItems = useMemo(
    () =>
      filterDocuments(
        activeItems,
        { query, category: categoryFilter },
        subtypeLabelMap,
        categoryLabelMap,
      ),
    [activeItems, query, categoryFilter, subtypeLabelMap, categoryLabelMap],
  );

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const docNo = pendingDelete.documentNumber;
      await documentService.deleteDraft(pendingDelete.id);
      setPendingDelete(null);
      setFeedbackMessage(`Draf ${docNo} berhasil dihapus dari perangkat ini.`);
      await loadData();
    } catch (error) {
      setPendingDelete(null);
      setFeedbackMessage(
        error instanceof Error ? error.message : 'Gagal menghapus draf dokumen.',
      );
    } finally {
      setDeleting(false);
    }
  }

  function handleDownloadRawRecovery() {
    if (!errorState?.rawSnapshot) return;
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `my-pmpi-pemulihan-mentah-${dateTag}.txt`,
      errorState.rawSnapshot,
      'text/plain;charset=utf-8',
    );
  }

  async function handleConfirmResetStorage() {
    setResetting(true);
    try {
      await documentService.clearCorruptedStorage();
      if (!isMountedRef.current) return;
      setConfirmResetOpen(false);
      setFeedbackMessage('Penyimpanan lokal telah diatur ulang.');
      await loadData();
    } catch (error) {
      if (!isMountedRef.current) return;
      setConfirmResetOpen(false);
      setFeedbackMessage(
        error instanceof Error
          ? error.message
          : 'Gagal mengatur ulang penyimpanan lokal dokumen.',
      );
    } finally {
      if (isMountedRef.current) {
        setResetting(false);
      }
    }
  }

  function resetFilters() {
    setQuery('');
    setCategoryFilter('');
  }

  const feedbackBanner = feedbackMessage ? (
    <div
      role="status"
      aria-live="polite"
      className="mb-5 rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm text-ink flex items-center justify-between gap-3"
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
  ) : null;

  const dibuatPanel = (
    <div className="space-y-4">
      {feedbackBanner}
      {historyItems.length === 0 ? (
        <EmptyState
          title="Belum ada riwayat dokumen HRGA dibuat"
          description="Dokumen HRGA yang disimpan melalui tombol Simpan Dan Cetak akan tampil berurutan di sini."
          action={
            <>
              <LinkButton to="/dokumen/hrga" variant="primary">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Dokumen HRGA</span>
              </LinkButton>
              <Button variant="secondary" onClick={() => handleTabChange('draft')}>
                {draftItems.length > 0 ? `Lihat Draft (${draftItems.length})` : 'Buka Tab Draft'}
              </Button>
            </>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="Riwayat dokumen HRGA tidak ditemukan"
          description="Tidak ada dokumen HRGA berstatus Dibuat yang sesuai dengan pencarian atau filter yang dipilih."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              Tampilkan Semua Riwayat HRGA
            </Button>
          }
        />
      ) : (
        <DocumentList
          items={filteredItems}
          subtypeLabelMap={subtypeLabelMap}
          categoryLabelMap={categoryLabelMap}
          linkFrom="riwayat"
          timeZone={timeZone}
          onRequestDelete={() => {}}
        />
      )}
    </div>
  );

  const draftPanel = (
    <div className="space-y-4">
      {feedbackBanner}
      {draftItems.length === 0 ? (
        <EmptyState
          title="Belum ada draft dokumen HRGA"
          description="Dokumen HRGA yang dibuat melalui tombol Buat Draft akan tampil di sini tanpa mengubah atau memperbarui data karyawan sebelumnya."
          action={
            <>
              <LinkButton to="/dokumen/hrga" variant="primary">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Dokumen HRGA</span>
              </LinkButton>
              <Button variant="secondary" onClick={() => handleTabChange('dibuat')}>
                {historyItems.length > 0
                  ? `Lihat Dibuat (${historyItems.length})`
                  : 'Buka Tab Dibuat'}
              </Button>
            </>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="Draft dokumen HRGA tidak ditemukan"
          description="Tidak ada draft dokumen HRGA yang sesuai dengan pencarian atau filter yang dipilih."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              Tampilkan Semua Draft HRGA
            </Button>
          }
        />
      ) : (
        <>
          <p
            data-testid="hrga-draft-mode-notice"
            className="rounded-lg border border-border-base bg-surface-subtle px-4 py-3 text-xs sm:text-sm text-ink-secondary leading-relaxed"
          >
            Status <span className="font-medium text-ink">Draft</span> menyimpan dokumen secara
            lokal tanpa mengubah atau memperbarui data karyawan maupun riwayat sebelumnya. Pilih{' '}
            <span className="font-medium text-ink">Ubah</span> untuk menyesuaikan isi dokumen, lalu
            tekan <span className="font-medium text-ink">Simpan Dan Cetak</span>.
          </p>

          <DocumentList
            items={filteredItems}
            subtypeLabelMap={subtypeLabelMap}
            categoryLabelMap={categoryLabelMap}
            linkFrom="draft"
            timeZone={timeZone}
            onRequestDelete={(req) => setPendingDelete(req)}
          />
        </>
      )}
    </div>
  );

  const tabItems: TabItem<DocumentHistoryTab>[] = [
    {
      id: 'dibuat',
      label: 'Dibuat',
      badge: (
        <span
          className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-semibold tabular-nums leading-none ${
            activeTab === 'dibuat'
              ? 'bg-brand text-white'
              : 'bg-surface-subtle text-ink-secondary border border-border-base'
          }`}
        >
          {historyItems.length}
        </span>
      ),
      content: dibuatPanel,
    },
    {
      id: 'draft',
      label: 'Draft',
      badge: (
        <span
          className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-semibold tabular-nums leading-none ${
            activeTab === 'draft'
              ? 'bg-brand text-white'
              : 'bg-surface-subtle text-ink-secondary border border-border-base'
          }`}
        >
          {draftItems.length}
        </span>
      ),
      content: draftPanel,
    },
  ];

  return (
    <>
      {loading ? (
        <PageContainer>
          <LoadingState label="Memuat riwayat dokumen HRGA..." rows={4} />
        </PageContainer>
      ) : errorState ? (
        <PageContainer>
          <ErrorState
            title="Data penyimpanan lokal perlu perhatian"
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
          ariaLabel="Status Riwayat Dokumen HRGA"
          items={tabItems}
          activeId={activeTab}
          onChange={handleTabChange}
        />
      )}

      {!errorState && groupItems.length > 0 ? (
        <BottomAction mobileOnly>
          <Button
            type="button"
            variant="primary"
            data-testid="hrga-history-mobile-download-btn"
            onClick={() => void handleExportBackup()}
            className="w-full min-h-[44px]"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Unduh Cadangan</span>
          </Button>
        </BottomAction>
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus draf dokumen?"
        description={
          pendingDelete
            ? `Draf ${pendingDelete.documentNumber} ${
                pendingDelete.employee.fullName.trim()
                  ? `atas nama ${pendingDelete.employee.fullName}`
                  : pendingDelete.category === 'internal-memo' ||
                      pendingDelete.category === 'surat-pemberitahuan'
                    ? `untuk ${pendingDelete.details.recipientName?.trim() || 'Seluruh Karyawan'}`
                    : '(Sebaran Umum)'
              } akan dihapus dari browser ini dan tidak dapat dikembalikan.`
            : ''
        }
        confirmLabel="Hapus Draf"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Atur ulang penyimpanan lokal?"
        description="Tindakan ini akan menghapus data dokumen yang rusak dari browser ini. Pastikan Anda sudah mengunduh data mentah terlebih dahulu jika ingin menyimpannya."
        confirmLabel="Atur Ulang"
        destructive
        loading={resetting}
        onConfirm={() => void handleConfirmResetStorage()}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
}
