import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Pencil,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { ArchiveItem, ArchiveSyncSnapshot } from '../../data/schemas/archive-schema';
import {
  deleteArchiveItemViaGas,
  fetchArchiveServerStatus,
  loadArchiveConfig,
  loadArchiveServerConnectedHint,
  loadArchiveSnapshot,
  saveArchiveSnapshot,
  syncArchiveFromGoogleDrive,
  updateArchiveItemViaGas,
} from '../../features/archive/archive-service';
import {
  applyArchiveItemUpdateToList,
  buildArchiveViewerUrls,
  formatArchiveFileSize,
  getArchiveKindLabel,
  listMoveTargetFolders,
  removeArchiveItemFromList,
} from '../../features/archive/archive-utils';
import { useOnlineStatus } from '../../features/pwa/use-online-status';
import { formatIsoTimestampId } from '../../lib/formatters';
import { EditArchiveItemModal } from './archive-action-modals';

export function ArchiveDocumentViewerPage() {
  const { itemId } = useParams<{ itemId: string }>();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();

  const [config] = useState(() => loadArchiveConfig());
  const [snapshot, setSnapshot] = useState<ArchiveSyncSnapshot | null>(() =>
    loadArchiveSnapshot(),
  );
  const [loadingMissing, setLoadingMissing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [useServerSecret, setUseServerSecret] = useState(() =>
    loadArchiveServerConnectedHint(),
  );
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [iframeRevision, setIframeRevision] = useState(0);

  const syncedAttemptRef = useRef(false);

  const item = useMemo(
    () => snapshot?.items.find((entry) => entry.id === itemId) ?? null,
    [snapshot, itemId],
  );

  useEffect(() => {
    if (!isOnline || syncedAttemptRef.current || item) return;

    let active = true;
    setLoadingMissing(true);
    void fetchArchiveServerStatus()
      .then(async (status) => {
        if (!active) return;
        const allowServer = Boolean(
          status.reachable ? status.serverConfigured : loadArchiveServerConnectedHint(),
        );
        setUseServerSecret(allowServer);
        if (!config.scriptUrl.trim() && !allowServer) {
          syncedAttemptRef.current = true;
          return;
        }
        const nextSnapshot = await syncArchiveFromGoogleDrive(config, undefined, {
          useServerSecret: allowServer,
        });
        if (active) {
          syncedAttemptRef.current = true;
          setSnapshot(nextSnapshot);
        }
      })
      .catch((error) => {
        if (active) {
          syncedAttemptRef.current = true;
          setSyncError(
            error instanceof Error
              ? error.message
              : 'Gagal memuat dokumen dari Google Drive.',
          );
        }
      })
      .finally(() => {
        if (active) setLoadingMissing(false);
      });

    return () => {
      active = false;
    };
  }, [config, isOnline, item]);

  const viewerUrls = useMemo(
    () => (item ? buildArchiveViewerUrls(item) : null),
    [item],
  );

  const backHref = useMemo(() => {
    if (
      item?.parentId &&
      snapshot?.rootFolderId &&
      item.parentId !== snapshot.rootFolderId
    ) {
      return `/arsip?folder=${encodeURIComponent(item.parentId)}`;
    }
    return '/arsip';
  }, [item, snapshot?.rootFolderId]);

  const moveTargetOptions = useMemo(
    () =>
      listMoveTargetFolders(
        snapshot?.items ?? [],
        item?.isFolder ? item.id : null,
        snapshot?.rootFolderId ?? (config.rootFolderId || null),
        snapshot?.rootFolderName ?? 'Google Drive',
      ),
    [snapshot, item, config.rootFolderId],
  );

  const headerConfig = useMemo(
    () => ({
      title: item?.name ?? 'Penampil Dokumen Arsip',
      mobileDescription: item
        ? `${getArchiveKindLabel(item.kind)} · Google Drive`
        : 'Arsip · Google Drive',
      backTo: backHref,
      backLabel: 'Kembali ke Arsip',
      actions:
        item && viewerUrls?.editUrl ? (
          <a
            href={viewerUrls.editUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="archive-viewer-edit-tab-btn"
            className="inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap shrink-0 min-h-9 px-3 py-1.5 text-sm bg-brand text-white hover:bg-brand-hover transition-colors duration-150"
          >
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
            <span>Edit di Tab Baru</span>
          </a>
        ) : undefined,
    }),
    [item, viewerUrls?.editUrl, backHref],
  );

  usePageHeader(headerConfig);

  async function handleCopyLink() {
    const url = viewerUrls?.editUrl ?? viewerUrls?.previewUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  }

  async function handleSaveEdit(params: {
    item: ArchiveItem;
    name: string;
    targetParentId: string | null;
  }) {
    setMutating(true);
    setSyncError(null);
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
        const nextSnapshot = saveArchiveSnapshot({
          ...snapshot,
          lastSyncedAt: new Date().toISOString(),
          items: nextItems,
        });
        setSnapshot(nextSnapshot);
      }
      setEditModalOpen(false);
      setFeedbackMessage(`"${updated.name}" berhasil diperbarui.`);
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!item) return;
    setMutating(true);
    setSyncError(null);
    try {
      await deleteArchiveItemViaGas(
        config,
        {
          itemId: item.id,
          isFolder: item.isFolder,
          rootFolderId: snapshot?.rootFolderId,
        },
        { useServerSecret },
      );
      if (snapshot) {
        const nextSnapshot = saveArchiveSnapshot({
          ...snapshot,
          lastSyncedAt: new Date().toISOString(),
          items: removeArchiveItemFromList(snapshot.items, item.id),
        });
        setSnapshot(nextSnapshot);
      }
      setConfirmDeleteOpen(false);
      navigate(backHref, {
        replace: true,
        state: {
          feedbackMessage: `"${item.name}" berhasil dipindahkan ke Sampah Google Drive.`,
        },
      });
    } catch (error) {
      setConfirmDeleteOpen(false);
      setSyncError(
        error instanceof Error
          ? error.message
          : 'Gagal menghapus item di Google Drive.',
      );
    } finally {
      setMutating(false);
    }
  }

  return (
    <PageContainer className="space-y-4">
      {feedbackMessage ? (
        <div
          role="status"
          data-testid="archive-viewer-feedback"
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
          data-testid="archive-viewer-error"
          className="rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {syncError}
        </div>
      ) : null}

      {loadingMissing ? (
        <LoadingState label="Memuat dokumen arsip dari Google Drive..." rows={4} />
      ) : !item ? (
        <EmptyState
          title="Dokumen tidak ditemukan di arsip lokal"
          description="Pastikan berkas masih tersedia di Google Drive dan lakukan sinkronisasi ulang dari halaman Arsip."
          action={
            <Button variant="primary" onClick={() => navigate('/arsip')}>
              Kembali ke Arsip
            </Button>
          }
        />
      ) : item.isFolder ? (
        <EmptyState
          title={item.name}
          description="Item ini adalah folder Google Drive. Buka melalui daftar folder arsip untuk melihat isinya."
          action={
            <Button
              variant="primary"
              onClick={() =>
                navigate(`/arsip?folder=${encodeURIComponent(item.id)}`)
              }
            >
              Buka Folder di Arsip
            </Button>
          }
        />
      ) : (
        <>
          {/* Metadata & Document Action Toolbar */}
          <div className="rounded-lg border border-border-base bg-surface px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-secondary tabular-nums">
                <span className="font-semibold text-ink">
                  {getArchiveKindLabel(item.kind)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatArchiveFileSize(item.sizeBytes, false)}</span>
                {item.modifiedTime ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Diubah {formatIsoTimestampId(item.modifiedTime)}</span>
                  </>
                ) : null}
              </div>
              <p className="text-xs text-ink-muted truncate">
                Lokasi: {item.path || item.name}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!isOnline}
                onClick={() => setEditModalOpen(true)}
                data-testid="archive-viewer-rename-btn"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
                <span>Edit Info</span>
              </Button>

              {viewerUrls?.downloadUrl ? (
                <a
                  href={viewerUrls.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="archive-viewer-download-link"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 min-h-9 px-3 py-1.5 text-sm bg-surface text-ink border border-border-strong hover:bg-surface-subtle transition-colors duration-150"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Unduh</span>
                </a>
              ) : null}

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleCopyLink()}
                data-testid="archive-viewer-copy-link-btn"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-success" aria-hidden="true" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Salin Tautan</span>
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={!isOnline}
                onClick={() => setConfirmDeleteOpen(true)}
                data-testid="archive-viewer-delete-btn"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Hapus</span>
              </Button>
            </div>
          </div>

          {/* Inline Document Viewport */}
          <section
            aria-label={`Pratinjau dokumen ${item.name}`}
            data-testid="archive-viewer-frame-container"
            className="rounded-lg border border-border-base bg-surface overflow-hidden flex flex-col"
          >
            {!isOnline ? (
              <div
                data-testid="archive-viewer-offline"
                className="px-6 py-16 text-center flex flex-col items-center justify-center min-h-[380px]"
              >
                <div className="w-11 h-11 rounded-lg bg-surface-subtle border border-border-base text-ink-muted flex items-center justify-center mb-3">
                  <WifiOff className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-semibold text-ink">
                  Pratinjau Dokumen Memerlukan Internet
                </h2>
                <p className="mt-1.5 text-sm text-ink-secondary max-w-md leading-relaxed">
                  Perangkat sedang offline. Sambungkan kembali ke internet untuk memuat tampilan Spreadsheet, Google Docs, Presentasi, atau PDF dari Google Drive.
                </p>
              </div>
            ) : viewerUrls?.previewUrl ? (
              <>
                <div className="w-full h-[calc(100dvh-18.5rem)] min-h-[460px] bg-surface-subtle">
                  <iframe
                    key={`${item.id}-${iframeRevision}`}
                    src={viewerUrls.previewUrl}
                    title={`Pratinjau ${item.name}`}
                    data-testid="archive-viewer-iframe"
                    className="w-full h-full border-0 bg-white"
                    allow="autoplay; fullscreen"
                  />
                </div>
                <div className="border-t border-border-base bg-surface-subtle px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                  <span>
                    Tampilan pratinjau langsung dari Google Drive. Untuk mengedit isi dokumen secara penuh dan optimal, gunakan tombol Edit di Tab Baru.
                  </span>
                  <button
                    type="button"
                    onClick={() => setIframeRevision((prev) => prev + 1)}
                    className="inline-flex items-center gap-1.5 font-medium text-brand hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Muat Ulang Pratinjau</span>
                  </button>
                </div>
              </>
            ) : null}
          </section>
        </>
      )}

      <EditArchiveItemModal
        item={editModalOpen ? item : null}
        moveTargetOptions={moveTargetOptions}
        defaultParentId={snapshot?.rootFolderId ?? (config.rootFolderId || '')}
        submitting={mutating}
        onClose={() => setEditModalOpen(false)}
        onSave={handleSaveEdit}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Hapus dari Google Drive?"
        description={`"${item?.name ?? 'Item'}" akan dipindahkan ke Sampah Google Drive dan dihapus dari daftar arsip.`}
        confirmLabel="Ya, Pindahkan ke Sampah"
        destructive
        loading={mutating}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </PageContainer>
  );
}
