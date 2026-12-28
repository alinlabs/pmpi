import {
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Folder,
  Image as ImageIcon,
  Info,
  Pencil,
  Plus,
  Presentation,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import {
  useHeaderSearchOpen,
  usePageHeader,
  type HeaderSearchFilterGroup,
} from '../../components/page-header-context';
import type {
  ArchiveConfig,
  ArchiveItem,
  ArchiveItemKind,
  ArchiveSyncSnapshot,
} from '../../data/schemas/archive-schema';
import {
  createDriveFolderViaGas,
  deleteArchiveItemViaGas,
  fetchArchiveServerStatus,
  loadArchiveConfig,
  loadArchiveServerConnectedHint,
  loadArchiveSnapshot,
  saveArchiveSnapshot,
  syncArchiveFromGoogleDrive,
  updateArchiveItemViaGas,
  uploadFileToDriveViaGas,
  type ArchiveServerStatus,
} from '../../features/archive/archive-service';
import {
  applyArchiveItemUpdateToList,
  buildArchiveViewerUrls,
  buildFolderBreadcrumbs,
  filterAndSortArchiveItems,
  formatArchiveFileSize,
  getArchiveKindLabel,
  listMoveTargetFolders,
  removeArchiveItemFromList,
  summarizeArchiveStats,
  type ArchiveSortBy,
} from '../../features/archive/archive-utils';
import { useOnlineStatus } from '../../features/pwa/use-online-status';
import { formatIsoTimestampId } from '../../lib/formatters';
import {
  ArchiveItemDetailModal,
  CreateArchiveFolderModal,
  EditArchiveItemModal,
  UploadArchiveFileModal,
} from './archive-action-modals';

function ArchiveKindIcon({ kind }: { kind: ArchiveItemKind }) {
  switch (kind) {
    case 'folder':
      return (
        <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 inline-flex items-center justify-center shrink-0">
          <Folder className="w-4 h-4 fill-amber-500/20" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
    case 'pdf':
      return (
        <span className="w-8 h-8 rounded-lg bg-red-50 text-red-600 inline-flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
    case 'spreadsheet':
      return (
        <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 inline-flex items-center justify-center shrink-0">
          <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
    case 'presentation':
      return (
        <span className="w-8 h-8 rounded-lg bg-orange-50 text-orange-600 inline-flex items-center justify-center shrink-0">
          <Presentation className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
    case 'image':
      return (
        <span className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 inline-flex items-center justify-center shrink-0">
          <ImageIcon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
    case 'archive':
      return (
        <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 inline-flex items-center justify-center shrink-0">
          <FileArchive className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
    case 'document':
    case 'other':
      return (
        <span className="w-8 h-8 rounded-lg bg-brand-soft text-brand inline-flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
  }
}

interface ArchiveLocationState {
  feedbackMessage?: string;
}

export function ArchivePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialFeedback =
    (location.state as ArchiveLocationState | null)?.feedbackMessage ?? null;
  const folderParam = searchParams.get('folder')?.trim() || null;

  const [config] = useState<ArchiveConfig>(() => loadArchiveConfig());
  const [snapshot, setSnapshot] = useState<ArchiveSyncSnapshot | null>(() =>
    loadArchiveSnapshot(),
  );

  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(initialFeedback);

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(folderParam);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<ArchiveItemKind | ''>('');
  const [sortBy, setSortBy] = useState<ArchiveSortBy>('name-asc');

  const [createFolderModalOpen, setCreateFolderModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<ArchiveItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<ArchiveItem | null>(null);
  const [detailItem, setDetailItem] = useState<ArchiveItem | null>(null);
  const [mutatingDrive, setMutatingDrive] = useState(false);

  const [serverStatus, setServerStatus] = useState<ArchiveServerStatus | null>(null);
  const [serverStatusLoaded, setServerStatusLoaded] = useState(false);

  const isOnline = useOnlineStatus();
  const isSearchOpen = useHeaderSearchOpen();
  const persistedServerHint = useMemo(() => loadArchiveServerConnectedHint(), []);
  const useServerSecret = Boolean(
    serverStatus?.reachable ? serverStatus.serverConfigured : persistedServerHint,
  );
  const isConfigured = Boolean(
    config.scriptUrl.trim() || useServerSecret || snapshot !== null,
  );
  const autoSyncedOnMountRef = useRef(false);

  useEffect(() => {
    setCurrentFolderId(folderParam);
  }, [folderParam]);

  const navigateToFolder = useCallback(
    (nextFolderId: string | null) => {
      setCurrentFolderId(nextFolderId);
      setQuery('');
      setKindFilter('');
      if (nextFolderId) {
        setSearchParams({ folder: nextFolderId }, { replace: false });
      } else {
        setSearchParams({}, { replace: false });
      }
    },
    [setSearchParams],
  );

  const runSync = useCallback(
    async (
      targetConfig: ArchiveConfig,
      silent = false,
      allowServerSecret = useServerSecret,
    ) => {
      if (!targetConfig.scriptUrl.trim() && !allowServerSecret) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!silent) {
          setSyncError(
            'Perangkat sedang offline. Sambungkan ke internet untuk menyinkronkan Google Drive.',
          );
        }
        return;
      }
      setSyncing(true);
      setSyncError(null);
      try {
        const nextSnapshot = await syncArchiveFromGoogleDrive(
          targetConfig,
          undefined,
          { useServerSecret: allowServerSecret },
        );
        setSnapshot(nextSnapshot);
        if (!silent) {
          setFeedbackMessage(
            `Sinkronisasi selesai: ${nextSnapshot.items.length} item dimuat dari ${nextSnapshot.rootFolderName}.`,
          );
        }
      } catch (error) {
        setSyncError(
          error instanceof Error
            ? error.message
            : 'Sinkronisasi dari Google Apps Script gagal.',
        );
      } finally {
        setSyncing(false);
      }
    },
    [useServerSecret],
  );

  useEffect(() => {
    if (!isOnline) {
      setServerStatusLoaded(true);
      return;
    }
    let active = true;
    void fetchArchiveServerStatus().then((status) => {
      if (!active) return;
      setServerStatus(status);
      setServerStatusLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline) return;
    setSyncError(null);
  }, [isOnline]);

  useEffect(() => {
    if (!serverStatusLoaded || !isOnline || autoSyncedOnMountRef.current) return;
    autoSyncedOnMountRef.current = true;
    const canSync = Boolean(config.scriptUrl.trim() || serverStatus?.serverConfigured);
    if (canSync && config.autoSyncOnOpen) {
      void runSync(config, true, Boolean(serverStatus?.serverConfigured));
    }
  }, [config, isOnline, runSync, serverStatus, serverStatusLoaded]);

  const stats = useMemo(
    () => summarizeArchiveStats(snapshot?.items ?? []),
    [snapshot],
  );

  const quickFilterTabs = useMemo(() => {
    const candidates: Array<{ value: ArchiveItemKind | ''; label: string; count: number }> = [
      { value: '', label: 'Semua', count: stats.totalItems },
      { value: 'folder', label: 'Folder', count: stats.byKind.folder },
      { value: 'spreadsheet', label: 'Spreadsheet', count: stats.byKind.spreadsheet },
      { value: 'document', label: 'Dokumen', count: stats.byKind.document },
      { value: 'presentation', label: 'Presentasi', count: stats.byKind.presentation },
      { value: 'pdf', label: 'PDF', count: stats.byKind.pdf },
      { value: 'image', label: 'Gambar', count: stats.byKind.image },
    ];
    return candidates.filter(
      (tab) => tab.value === '' || tab.count > 0 || tab.value === kindFilter,
    );
  }, [stats, kindFilter]);

  const filterGroups = useMemo<HeaderSearchFilterGroup[]>(() => {
    const items = snapshot?.items ?? [];
    if (items.length === 0) return [];

    return [
      {
        id: 'kind',
        label: 'Jenis Berkas',
        value: kindFilter,
        defaultValue: '',
        onChange: (next) => setKindFilter(next as ArchiveItemKind | ''),
        options: [
          { value: '', label: 'Semua jenis', count: stats.totalItems },
          { value: 'folder', label: 'Folder', count: stats.byKind.folder },
          { value: 'pdf', label: 'PDF', count: stats.byKind.pdf },
          { value: 'document', label: 'Dokumen', count: stats.byKind.document },
          { value: 'spreadsheet', label: 'Spreadsheet', count: stats.byKind.spreadsheet },
          { value: 'presentation', label: 'Presentasi', count: stats.byKind.presentation },
          { value: 'image', label: 'Gambar', count: stats.byKind.image },
          { value: 'archive', label: 'Arsip ZIP', count: stats.byKind.archive },
          { value: 'other', label: 'Berkas Lainnya', count: stats.byKind.other },
        ].filter((opt) => opt.value === '' || opt.count > 0 || opt.value === kindFilter),
      },
      {
        id: 'sort',
        label: 'Urutkan',
        value: sortBy,
        defaultValue: 'name-asc',
        onChange: (next) => setSortBy((next as ArchiveSortBy) || 'name-asc'),
        options: [
          { value: 'name-asc', label: 'Nama (A–Z)' },
          { value: 'modified-desc', label: 'Terbaru diubah' },
          { value: 'size-desc', label: 'Ukuran terbesar' },
        ],
      },
    ];
  }, [snapshot, kindFilter, sortBy, stats]);

  const headerConfig = useMemo(
    () => ({
      title: 'Drive',
      mobileDescription: 'Drive · Google Drive',
      actions: isConfigured ? (
        <Button
          variant="primary"
          size="sm"
          loading={syncing}
          disabled={!isOnline}
          onClick={() => void runSync(config)}
          aria-label={syncing ? 'Menyinkronkan Google Drive' : 'Sinkronkan Google Drive'}
          title={
            isOnline
              ? 'Sinkronkan Google Drive'
              : 'Sinkronkan Google Drive tersedia saat perangkat online'
          }
          data-testid="archive-sync-btn"
        >
          <RefreshCw
            className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">
            {syncing ? 'Menyinkronkan...' : 'Sinkronkan'}
          </span>
        </Button>
      ) : undefined,
      search:
        (snapshot?.items.length ?? 0) > 0
          ? {
              value: query,
              onChange: setQuery,
              placeholder: 'Cari folder, nama berkas, atau jalur Drive...',
              ariaLabel: 'Cari di arsip',
              openAriaLabel: 'Cari di arsip',
              filterGroups,
            }
          : undefined,
    }),
    [isConfigured, isOnline, syncing, runSync, config, snapshot, query, filterGroups],
  );

  usePageHeader(headerConfig);

  const breadcrumbs = useMemo(
    () =>
      buildFolderBreadcrumbs(
        snapshot?.items ?? [],
        currentFolderId,
        snapshot?.rootFolderName ?? 'Google Drive',
      ),
    [snapshot, currentFolderId],
  );

  const currentFolderName =
    breadcrumbs[breadcrumbs.length - 1]?.name ?? 'Google Drive';

  const visibleItems = useMemo(
    () =>
      filterAndSortArchiveItems(snapshot?.items ?? [], {
        currentFolderId,
        rootFolderId: snapshot?.rootFolderId ?? null,
        query,
        kindFilter,
        sortBy,
      }),
    [snapshot, currentFolderId, query, kindFilter, sortBy],
  );

  const moveTargetOptions = useMemo(
    () =>
      listMoveTargetFolders(
        snapshot?.items ?? [],
        editingItem?.isFolder ? editingItem.id : null,
        snapshot?.rootFolderId ?? (config.rootFolderId || null),
        snapshot?.rootFolderName ?? 'Google Drive',
      ),
    [snapshot, editingItem, config.rootFolderId],
  );

  const isFilteringOrSearching =
    isSearchOpen || query.trim().length > 0 || kindFilter.length > 0;

  async function handleCreateFolder(folderName: string) {
    setMutatingDrive(true);
    try {
      const targetParentId =
        currentFolderId ?? snapshot?.rootFolderId ?? (config.rootFolderId || null);
      const created = await createDriveFolderViaGas(
        config,
        {
          parentId: targetParentId,
          name: folderName,
        },
        { useServerSecret },
      );
      if (snapshot) {
        const nextItems = applyArchiveItemUpdateToList(
          snapshot.items,
          created,
          snapshot.rootFolderId,
        );
        const updatedSnapshot = saveArchiveSnapshot({
          ...snapshot,
          lastSyncedAt: new Date().toISOString(),
          items: nextItems,
        });
        setSnapshot(updatedSnapshot);
      }
      setCreateFolderModalOpen(false);
      setFeedbackMessage(`Folder "${created.name}" berhasil dibuat di Google Drive.`);
    } finally {
      setMutatingDrive(false);
    }
  }

  async function handleUploadFiles(files: File[]) {
    setMutatingDrive(true);
    setUploadProgressText(null);
    const targetParentId =
      currentFolderId ?? snapshot?.rootFolderId ?? (config.rootFolderId || null);

    try {
      const uploadedItems: ArchiveItem[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setUploadProgressText(
          files.length > 1
            ? `Mengunggah ${i + 1}/${files.length}...`
            : 'Mengunggah...',
        );
        const uploaded = await uploadFileToDriveViaGas(
          config,
          {
            parentId: targetParentId,
            file,
          },
          { useServerSecret },
        );
        uploadedItems.push(uploaded);
      }

      if (snapshot && uploadedItems.length > 0) {
        let nextItems = snapshot.items;
        for (const item of uploadedItems) {
          nextItems = applyArchiveItemUpdateToList(
            nextItems,
            item,
            snapshot.rootFolderId,
          );
        }
        const updatedSnapshot = saveArchiveSnapshot({
          ...snapshot,
          lastSyncedAt: new Date().toISOString(),
          items: nextItems,
        });
        setSnapshot(updatedSnapshot);
      }

      setUploadModalOpen(false);
      setFeedbackMessage(
        uploadedItems.length === 1
          ? `Berkas "${uploadedItems[0].name}" berhasil diunggah ke Google Drive.`
          : `${uploadedItems.length} berkas berhasil diunggah ke Google Drive.`,
      );
    } finally {
      setUploadProgressText(null);
      setMutatingDrive(false);
    }
  }

  async function handleSaveEdit(params: {
    item: ArchiveItem;
    name: string;
    targetParentId: string | null;
  }) {
    setMutatingDrive(true);
    try {
      const updated = await updateArchiveItemViaGas(
        config,
        {
          itemId: params.item.id,
          isFolder: params.item.isFolder,
          name: params.name,
          targetParentId: params.targetParentId,
        },
        { useServerSecret },
      );

      if (snapshot) {
        const nextItems = applyArchiveItemUpdateToList(
          snapshot.items,
          updated,
          snapshot.rootFolderId,
        );
        const updatedSnapshot = saveArchiveSnapshot({
          ...snapshot,
          lastSyncedAt: new Date().toISOString(),
          items: nextItems,
        });
        setSnapshot(updatedSnapshot);
      }
      setEditingItem(null);
      setFeedbackMessage(`"${updated.name}" berhasil diperbarui di Google Drive.`);
    } finally {
      setMutatingDrive(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingItem) return;
    setMutatingDrive(true);
    setSyncError(null);
    const target = deletingItem;
    try {
      await deleteArchiveItemViaGas(
        config,
        {
          itemId: target.id,
          isFolder: target.isFolder,
          rootFolderId: snapshot?.rootFolderId,
        },
        { useServerSecret },
      );

      if (snapshot) {
        const nextItems = removeArchiveItemFromList(snapshot.items, target.id);
        const updatedSnapshot = saveArchiveSnapshot({
          ...snapshot,
          lastSyncedAt: new Date().toISOString(),
          items: nextItems,
        });
        setSnapshot(updatedSnapshot);
        if (currentFolderId === target.id) {
          navigateToFolder(target.parentId !== snapshot.rootFolderId ? target.parentId : null);
        }
      }
      setDeletingItem(null);
      setFeedbackMessage(`"${target.name}" berhasil dipindahkan ke Sampah Google Drive.`);
    } catch (error) {
      setDeletingItem(null);
      setSyncError(
        error instanceof Error
          ? error.message
          : 'Gagal menghapus item di Google Drive.',
      );
    } finally {
      setMutatingDrive(false);
    }
  }

  function handleResetFilters() {
    setQuery('');
    setKindFilter('');
  }

  return (
    <PageContainer className="space-y-5">
      {!isOnline && isConfigured && snapshot ? (
        <div
          role="status"
          data-testid="archive-offline-banner"
          className="rounded-lg border border-border-base bg-surface-subtle px-4 py-3 text-sm text-ink-secondary"
        >
          Mode offline: menampilkan daftar folder dan berkas arsip dari sinkronisasi terakhir di perangkat ini.
        </div>
      ) : null}

      {feedbackMessage ? (
        <div
          role="status"
          data-testid="archive-feedback-banner"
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

      {syncError ? (
        <div
          role="alert"
          data-testid="archive-sync-error"
          className="rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="leading-relaxed">{syncError}</p>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              loading={syncing}
              disabled={!isOnline}
              onClick={() => void runSync(config)}
            >
              Coba Lagi
            </Button>
          </div>
        </div>
      ) : null}

      {!serverStatusLoaded && !config.scriptUrl.trim() && !snapshot ? (
        <LoadingState label="Memeriksa konfigurasi arsip Google Drive..." rows={4} />
      ) : !isConfigured ? (
        <section
          aria-label="Status koneksi arsip Google Drive"
          data-testid="archive-not-connected"
          className="bg-surface border border-border-base rounded-lg px-6 py-16 sm:py-24 min-h-[calc(100dvh-14rem)] flex flex-col items-center justify-center text-center"
        >
          <div className="w-12 h-12 rounded-xl bg-surface-subtle border border-border-base text-ink-muted flex items-center justify-center mb-4">
            <Folder className="w-6 h-6" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-ink">
            Arsip Google Drive Belum Terhubung
          </h2>
          {serverStatus?.hasScriptUrl &&
          !serverStatus.scriptUrlValid &&
          serverStatus.configError ? (
            <p
              data-testid="archive-server-secret-error"
              className="mt-2 text-sm text-danger max-w-md mx-auto leading-relaxed"
            >
              {serverStatus.configError}
            </p>
          ) : (
            <p className="mt-2 text-sm text-ink-secondary max-w-md mx-auto leading-relaxed">
              Koneksi arsip Google Drive belum tersedia. Atur Secret{' '}
              <code className="text-xs font-mono bg-surface-subtle px-1.5 py-0.5 rounded border border-border-base">
                GOOGLE_APPS_SCRIPT_URL
              </code>{' '}
              dan{' '}
              <code className="text-xs font-mono bg-surface-subtle px-1.5 py-0.5 rounded border border-border-base">
                GOOGLE_DRIVE_FOLDER_ID
              </code>{' '}
              pada server untuk mengaktifkan arsip.
            </p>
          )}
        </section>
      ) : syncing && !snapshot ? (
        <LoadingState
          label="Menyinkronkan folder & berkas dari Google Drive..."
          rows={5}
        />
      ) : (
        <>
          {/* Summary KPI Strip */}
          <section
            aria-label="Ringkasan Penyimpanan Arsip"
            className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3"
          >
            <div className="rounded-lg border border-border-base bg-surface p-3.5 sm:p-4">
              <p className="text-xs font-medium text-ink-secondary">Total Folder</p>
              <p
                data-testid="archive-stat-folders"
                className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-bold text-ink tabular-nums"
              >
                {stats.folderCount}
              </p>
              <p className="mt-1 text-xs text-success font-medium">
                {config.scriptUrl.trim()
                  ? 'Terhubung Apps Script'
                  : 'Terhubung Secret Server'}
              </p>
            </div>

            <div className="rounded-lg border border-border-base bg-surface p-3.5 sm:p-4">
              <p className="text-xs font-medium text-ink-secondary">Total Berkas</p>
              <p
                data-testid="archive-stat-files"
                className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-bold text-ink tabular-nums"
              >
                {stats.fileCount}
              </p>
              <p className="mt-1 text-xs text-ink-muted tabular-nums">
                Total ukuran {formatArchiveFileSize(stats.totalSizeBytes, false)}
              </p>
            </div>

            <div className="col-span-2 sm:col-span-1 rounded-lg border border-border-base bg-surface p-3.5 sm:p-4">
              <p className="text-xs font-medium text-ink-secondary">
                Sinkronisasi Terakhir
              </p>
              <p className="mt-1 sm:mt-1.5 text-sm font-semibold text-ink tabular-nums truncate">
                {snapshot?.lastSyncedAt
                  ? formatIsoTimestampId(snapshot.lastSyncedAt)
                  : 'Belum pernah disinkronkan'}
              </p>
              <p className="mt-1 text-xs text-ink-muted truncate">
                Root: {snapshot?.rootFolderName ?? 'Google Drive'}
              </p>
            </div>
          </section>

          {/* Breadcrumb & Drive Action Bar */}
          <div className="rounded-lg border border-border-base bg-surface px-4 py-3 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <nav
                aria-label="Jalur folder arsip"
                data-testid="archive-breadcrumbs"
                className="flex items-center gap-1 flex-wrap min-w-0 text-sm"
              >
                {breadcrumbs.map((crumb, index) => {
                  const isLast = index === breadcrumbs.length - 1;
                  return (
                    <span
                      key={crumb.id ?? '__root__'}
                      className="inline-flex items-center gap-1 min-w-0"
                    >
                      {index > 0 ? (
                        <ChevronRight
                          className="w-3.5 h-3.5 text-ink-muted shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <Folder
                          className="w-4 h-4 text-brand shrink-0 mr-0.5"
                          aria-hidden="true"
                        />
                      )}
                      {isLast ? (
                        <span className="font-semibold text-ink truncate">
                          {crumb.name}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigateToFolder(crumb.id)}
                          className="text-ink-secondary hover:text-brand hover:underline cursor-pointer truncate"
                        >
                          {crumb.name}
                        </button>
                      )}
                    </span>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!isOnline}
                  onClick={() => setCreateFolderModalOpen(true)}
                  data-testid="archive-new-folder-btn"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Folder</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!isOnline}
                  onClick={() => setUploadModalOpen(true)}
                  data-testid="archive-upload-btn"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Unggah Berkas</span>
                </Button>
              </div>
            </div>

            {quickFilterTabs.length > 1 ? (
              <div
                role="tablist"
                aria-label="Filter cepat jenis berkas arsip"
                className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-border-base/70"
              >
                {quickFilterTabs.map((tab) => {
                  const active = kindFilter === tab.value;
                  return (
                    <button
                      key={tab.value || '__all__'}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setKindFilter(tab.value)}
                      data-testid={`archive-kind-tab-${tab.value || 'all'}`}
                      className={`min-h-9 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer tabular-nums ${
                        active
                          ? 'bg-brand text-white'
                          : 'bg-surface-subtle text-ink-secondary hover:text-ink hover:bg-surface-subtle/80'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Archive Browser Content */}
          {!snapshot ? (
            <EmptyState
              title="Belum ada data arsip tersinkronisasi"
              description="Klik Sinkronkan untuk memuat daftar folder dan berkas dari Google Drive melalui Google Apps Script."
              action={
                <Button
                  variant="primary"
                  loading={syncing}
                  disabled={!isOnline}
                  onClick={() => void runSync(config)}
                >
                  Sinkronkan Sekarang
                </Button>
              }
            />
          ) : visibleItems.length === 0 ? (
            isFilteringOrSearching ? (
              <EmptyState
                title="Berkas atau folder tidak ditemukan"
                description="Ubah kata kunci pencarian atau pilih jenis berkas lainnya."
                action={
                  <Button variant="secondary" onClick={handleResetFilters}>
                    Reset Pencarian &amp; Filter
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title={`Folder "${currentFolderName}" masih kosong`}
                description="Belum ada subfolder atau berkas di dalam folder ini. Anda dapat membuat folder baru atau mengunggah berkas sekarang."
                action={
                  <div className="flex items-center gap-2 flex-wrap justify-center">
                    <Button
                      variant="secondary"
                      disabled={!isOnline}
                      onClick={() => setCreateFolderModalOpen(true)}
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Folder</span>
                    </Button>
                    <Button
                      variant="primary"
                      disabled={!isOnline}
                      onClick={() => setUploadModalOpen(true)}
                    >
                      Unggah Berkas
                    </Button>
                  </div>
                }
              />
            )
          ) : (
            <>
              {/* Desktop Table */}
              <div
                data-testid="archive-table"
                className="hidden md:block bg-surface border border-border-base rounded-lg overflow-x-auto"
              >
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-border-base bg-surface-subtle text-xs font-semibold text-ink-secondary">
                      <th scope="col" className="px-4 py-3">
                        Nama &amp; Lokasi
                      </th>
                      <th scope="col" className="px-4 py-3 whitespace-nowrap">
                        Jenis
                      </th>
                      <th scope="col" className="px-4 py-3 whitespace-nowrap">
                        Ukuran
                      </th>
                      <th scope="col" className="px-4 py-3 whitespace-nowrap">
                        Terakhir Diubah
                      </th>
                      <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">
                        Tindakan
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-base">
                    {visibleItems.map((item) => {
                      const viewerUrls = buildArchiveViewerUrls(item);
                      const viewerPath = `/arsip/${encodeURIComponent(item.id)}`;

                      return (
                        <tr
                          key={item.id}
                          data-testid={`archive-row-${item.id}`}
                          className="hover:bg-surface-subtle/70 transition-colors duration-150"
                        >
                          <td className="px-4 py-3 align-middle">
                            <div className="flex items-center gap-3 min-w-0">
                              <ArchiveKindIcon kind={item.kind} />
                              <div className="min-w-0">
                                {item.isFolder ? (
                                  <button
                                    type="button"
                                    onClick={() => navigateToFolder(item.id)}
                                    className="text-left font-semibold text-ink hover:text-brand hover:underline cursor-pointer [overflow-wrap:anywhere]"
                                  >
                                    {item.name}
                                  </button>
                                ) : (
                                  <Link
                                    to={viewerPath}
                                    data-testid={`archive-view-link-${item.id}`}
                                    className="text-left font-semibold text-ink hover:text-brand hover:underline [overflow-wrap:anywhere]"
                                  >
                                    {item.name}
                                  </Link>
                                )}
                                {item.path ? (
                                  <p className="text-xs text-ink-muted truncate max-w-md">
                                    {item.path}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle text-ink-secondary whitespace-nowrap">
                            {getArchiveKindLabel(item.kind)}
                          </td>
                          <td className="px-4 py-3 align-middle text-ink-secondary tabular-nums whitespace-nowrap">
                            {formatArchiveFileSize(item.sizeBytes, item.isFolder)}
                          </td>
                          <td className="px-4 py-3 align-middle text-ink-secondary tabular-nums whitespace-nowrap">
                            {item.modifiedTime
                              ? formatIsoTimestampId(item.modifiedTime)
                              : '—'}
                          </td>
                          <td className="px-4 py-3 align-middle text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              {item.isFolder ? (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => navigateToFolder(item.id)}
                                >
                                  Buka Folder
                                </Button>
                              ) : (
                                <Link
                                  to={viewerPath}
                                  data-testid={`archive-row-view-btn-${item.id}`}
                                  aria-label={`Lihat ${item.name}`}
                                  title="Lihat dokumen di halaman ini"
                                  className="inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 min-h-9 px-2.5 py-1.5 text-xs bg-surface text-ink border border-border-strong hover:bg-surface-subtle transition-colors duration-150"
                                >
                                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Lihat</span>
                                </Link>
                              )}

                              {viewerUrls.editUrl && !item.isFolder ? (
                                <a
                                  href={viewerUrls.editUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  data-testid={`archive-row-edit-tab-${item.id}`}
                                  aria-label={`Edit ${item.name} di Tab Baru`}
                                  title="Buka & Edit di Tab Baru"
                                  className="inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 min-h-9 px-2.5 py-1.5 text-xs text-brand border border-brand/25 bg-brand-soft/60 hover:bg-brand-soft transition-colors duration-150"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Edit Tab Baru</span>
                                </a>
                              ) : null}

                              {viewerUrls.downloadUrl && !item.isFolder ? (
                                <a
                                  href={viewerUrls.downloadUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Unduh ${item.name}`}
                                  title="Unduh berkas"
                                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150"
                                >
                                  <Download className="w-4 h-4" aria-hidden="true" />
                                </a>
                              ) : null}

                              <button
                                type="button"
                                disabled={!isOnline}
                                aria-label={`Edit nama atau lokasi ${item.name}`}
                                title="Edit nama / pindahkan folder"
                                data-testid={`archive-row-edit-btn-${item.id}`}
                                onClick={() => setEditingItem(item)}
                                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Pencil className="w-4 h-4" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                aria-label={`Detail ${item.name}`}
                                title="Info & detail"
                                onClick={() => setDetailItem(item)}
                                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer"
                              >
                                <Info className="w-4 h-4" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                disabled={!isOnline}
                                aria-label={`Hapus ${item.name}`}
                                title="Pindahkan ke Sampah Google Drive"
                                data-testid={`archive-row-delete-btn-${item.id}`}
                                onClick={() => setDeletingItem(item)}
                                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-secondary hover:text-danger hover:bg-danger-soft transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile List */}
              <div
                data-testid="archive-mobile-list"
                className="md:hidden bg-surface border border-border-base rounded-lg divide-y divide-border-base"
              >
                {visibleItems.map((item) => {
                  const viewerUrls = buildArchiveViewerUrls(item);
                  const viewerPath = `/arsip/${encodeURIComponent(item.id)}`;

                  return (
                    <article key={item.id} className="p-4 space-y-2.5">
                      <div className="flex items-start gap-3">
                        <ArchiveKindIcon kind={item.kind} />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          {item.isFolder ? (
                            <button
                              type="button"
                              onClick={() => navigateToFolder(item.id)}
                              className="text-left text-sm font-semibold text-ink hover:text-brand [overflow-wrap:anywhere] cursor-pointer"
                            >
                              {item.name}
                            </button>
                          ) : (
                            <Link
                              to={viewerPath}
                              className="block text-left text-sm font-semibold text-ink hover:text-brand [overflow-wrap:anywhere]"
                            >
                              {item.name}
                            </Link>
                          )}
                          <p className="text-xs text-ink-muted tabular-nums">
                            {getArchiveKindLabel(item.kind)} ·{' '}
                            {formatArchiveFileSize(item.sizeBytes, item.isFolder)}
                            {item.modifiedTime
                              ? ` · ${formatIsoTimestampId(item.modifiedTime)}`
                              : ''}
                          </p>
                          {item.path ? (
                            <p className="text-xs text-ink-secondary truncate">
                              {item.path}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap pt-0.5">
                        {item.isFolder ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => navigateToFolder(item.id)}
                          >
                            Buka Folder
                          </Button>
                        ) : (
                          <Link
                            to={viewerPath}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg font-medium min-h-9 px-3 py-1.5 text-sm bg-surface text-ink border border-border-strong hover:bg-surface-subtle transition-colors duration-150"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Lihat</span>
                          </Link>
                        )}

                        {viewerUrls.editUrl && !item.isFolder ? (
                          <a
                            href={viewerUrls.editUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg font-medium min-h-9 px-3 py-1.5 text-sm text-brand bg-brand-soft/60 hover:bg-brand-soft transition-colors duration-150"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit Tab Baru</span>
                          </a>
                        ) : null}

                        {viewerUrls.downloadUrl && !item.isFolder ? (
                          <a
                            href={viewerUrls.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg font-medium min-h-9 px-3 py-1.5 text-sm bg-surface text-ink border border-border-strong hover:bg-surface-subtle transition-colors duration-150"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Unduh</span>
                          </a>
                        ) : null}

                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!isOnline}
                          onClick={() => setEditingItem(item)}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </Button>

                        <Button
                          variant="danger"
                          size="sm"
                          disabled={!isOnline}
                          onClick={() => setDeletingItem(item)}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Hapus</span>
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      <CreateArchiveFolderModal
        open={createFolderModalOpen}
        parentFolderName={currentFolderName}
        submitting={mutatingDrive}
        onClose={() => setCreateFolderModalOpen(false)}
        onCreate={handleCreateFolder}
      />

      <UploadArchiveFileModal
        open={uploadModalOpen}
        parentFolderName={currentFolderName}
        submitting={mutatingDrive}
        uploadProgressText={uploadProgressText}
        onClose={() => setUploadModalOpen(false)}
        onUpload={handleUploadFiles}
      />

      <EditArchiveItemModal
        item={editingItem}
        moveTargetOptions={moveTargetOptions}
        defaultParentId={snapshot?.rootFolderId ?? (config.rootFolderId || '')}
        submitting={mutatingDrive}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveEdit}
      />

      <ConfirmDialog
        open={deletingItem !== null}
        title={deletingItem?.isFolder ? 'Hapus Folder dari Drive?' : 'Hapus Berkas dari Drive?'}
        description={`"${deletingItem?.name ?? 'Item'}" akan dipindahkan ke Sampah Google Drive dan dihapus dari daftar arsip.`}
        confirmLabel="Ya, Hapus"
        destructive
        loading={mutatingDrive}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingItem(null)}
      />

      <ArchiveItemDetailModal
        item={detailItem}
        onClose={() => setDetailItem(null)}
      />
    </PageContainer>
  );
}
