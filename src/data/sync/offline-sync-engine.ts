import { useSyncExternalStore } from 'react';
import { isBrowserOnline } from '../../features/pwa/use-online-status';
import { generateId } from '../../lib/id';
import type { LocalDatabaseDriver } from '../../lib/indexed-db';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import { OfflineSyncQueue } from './offline-sync-queue';
import type {
  EnqueueSyncMutationInput,
  OfflineSyncSnapshot,
  RemoteSqlSyncTransport,
  SyncOutboxEntry,
} from './offline-sync-types';

export const SYNC_CLIENT_ID_STORAGE_KEY = 'my-pmpi:v1:sync-client-id';
export const SYNC_LAST_AT_STORAGE_KEY = 'my-pmpi:v1:sync-last-at';

const DEFAULT_SNAPSHOT: OfflineSyncSnapshot = {
  isOnline: true,
  remoteConfigured: false,
  transportName: null,
  isSyncing: false,
  pendingCount: 0,
  failedCount: 0,
  lastSyncedAt: null,
  lastError: null,
  entries: [],
};

export function createHttpSqlSyncTransport(endpointUrl: string): RemoteSqlSyncTransport {
  const trimmedUrl = endpointUrl.trim();
  return {
    name: 'http-sql-sync',
    isConfigured() {
      return trimmedUrl.length > 0;
    },
    async pushBatch(request) {
      if (!trimmedUrl) {
        throw new Error('Endpoint SQL sync belum dikonfigurasi.');
      }
      const response = await fetch(trimmedUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
      });

      const contentType = response.headers.get('content-type') ?? '';
      if (!response.ok) {
        let message = `Sinkronisasi SQL gagal (HTTP ${response.status}).`;
        if (contentType.includes('application/json')) {
          try {
            const payload = (await response.json()) as { error?: string };
            if (typeof payload.error === 'string' && payload.error.trim()) {
              message = payload.error.trim();
            }
          } catch {
            // Keep HTTP status fallback
          }
        }
        throw new Error(message);
      }

      if (!contentType.includes('application/json')) {
        throw new Error('Server SQL sync mengembalikan respons non-JSON.');
      }

      const data = (await response.json()) as {
        ackIds?: unknown;
        failed?: Array<{ id?: unknown; error?: unknown }>;
      };
      const ackIds = Array.isArray(data.ackIds)
        ? data.ackIds.filter((id): id is string => typeof id === 'string')
        : [];
      const failed = Array.isArray(data.failed)
        ? data.failed
            .filter(
              (item): item is { id: string; error: string } =>
                typeof item?.id === 'string' && typeof item?.error === 'string',
            )
        : undefined;
      return { ackIds, failed };
    },
  };
}

function resolveOrCreateClientId(storage: StorageLike | null): string {
  if (!storage) return 'client-memory';
  try {
    const existing = storage.getItem(SYNC_CLIENT_ID_STORAGE_KEY);
    if (existing && existing.trim()) {
      return existing.trim();
    }
    const created = `client-${generateId()}`;
    storage.setItem(SYNC_CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return 'client-memory';
  }
}

function readLastSyncedAt(storage: StorageLike | null): string | null {
  if (!storage) return null;
  try {
    const val = storage.getItem(SYNC_LAST_AT_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function writeLastSyncedAt(storage: StorageLike | null, timestamp: string): void {
  if (!storage) return;
  try {
    storage.setItem(SYNC_LAST_AT_STORAGE_KEY, timestamp);
  } catch {
    // Ignore storage write error
  }
}

export interface OfflineSyncCoordinatorOptions {
  db?: LocalDatabaseDriver | null;
  storage?: StorageLike | null;
  queue?: OfflineSyncQueue;
  transport?: RemoteSqlSyncTransport | null;
  isOnline?: () => boolean;
  now?: () => Date;
  batchSize?: number;
}

export interface FlushResult {
  status: 'idle' | 'offline' | 'no-remote-transport' | 'synced' | 'partial-error';
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
}

export function createOfflineSyncCoordinator(
  options: OfflineSyncCoordinatorOptions = {},
) {
  const storage =
    options.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const now = options.now ?? (() => new Date());
  const checkOnline = options.isOnline ?? isBrowserOnline;
  const batchSize = Math.max(1, options.batchSize ?? 50);
  const queue =
    options.queue ??
    new OfflineSyncQueue({
      db: options.db,
      storage,
      now,
    });

  let activeTransport: RemoteSqlSyncTransport | null = options.transport ?? null;
  const clientId = resolveOrCreateClientId(storage);
  let snapshot: OfflineSyncSnapshot = {
    isOnline: checkOnline(),
    remoteConfigured: Boolean(activeTransport?.isConfigured()),
    transportName: activeTransport?.isConfigured() ? activeTransport.name : null,
    isSyncing: false,
    pendingCount: 0,
    failedCount: 0,
    lastSyncedAt: readLastSyncedAt(storage),
    lastError: null,
    entries: [],
  };

  const listeners = new Set<() => void>();
  let flushInFlight: Promise<FlushResult> | null = null;
  let initialized = false;
  let listenersAttached = false;
  let onlineHandler: (() => void) | null = null;
  let offlineHandler: (() => void) | null = null;
  let visibilityHandler: (() => void) | null = null;

  function emitSnapshot() {
    for (const listener of listeners) {
      listener();
    }
  }

  function updateSnapshot(patch: Partial<OfflineSyncSnapshot>) {
    snapshot = {
      ...snapshot,
      ...patch,
    };
    emitSnapshot();
  }

  async function refreshFromQueue(extraPatch: Partial<OfflineSyncSnapshot> = {}) {
    const entries = await queue.list();
    const failedCount = entries.filter((item) => item.status === 'failed').length;
    updateSnapshot({
      isOnline: checkOnline(),
      remoteConfigured: Boolean(activeTransport?.isConfigured()),
      transportName: activeTransport?.isConfigured() ? activeTransport.name : null,
      pendingCount: entries.length,
      failedCount,
      entries,
      ...extraPatch,
    });
  }

  async function initialize(): Promise<void> {
    if (!initialized) {
      initialized = true;
      await queue.resetStaleSyncingToPending();
    }
    await refreshFromQueue();
  }

  async function enqueueMutation(
    input: EnqueueSyncMutationInput,
  ): Promise<SyncOutboxEntry> {
    const entry = await queue.enqueue(input);
    await refreshFromQueue();
    if (checkOnline() && activeTransport?.isConfigured()) {
      void flushPending();
    }
    return entry;
  }

  async function enqueueMutations(
    inputs: readonly EnqueueSyncMutationInput[],
  ): Promise<SyncOutboxEntry[]> {
    if (inputs.length === 0) return [];
    const entries = await queue.enqueueMany(inputs);
    await refreshFromQueue();
    if (checkOnline() && activeTransport?.isConfigured()) {
      void flushPending();
    }
    return entries;
  }

  async function flushPending(): Promise<FlushResult> {
    if (flushInFlight) {
      return flushInFlight;
    }

    const run = async (): Promise<FlushResult> => {
      await initialize();
      const entries = await queue.list();

      if (entries.length === 0) {
        updateSnapshot({
          isOnline: checkOnline(),
          isSyncing: false,
          pendingCount: 0,
          failedCount: 0,
          lastError: null,
          entries: [],
        });
        return {
          status: 'idle',
          syncedCount: 0,
          failedCount: 0,
          remainingCount: 0,
        };
      }

      if (!checkOnline()) {
        await refreshFromQueue({ isSyncing: false });
        return {
          status: 'offline',
          syncedCount: 0,
          failedCount: entries.filter((item) => item.status === 'failed').length,
          remainingCount: entries.length,
        };
      }

      if (!activeTransport || !activeTransport.isConfigured()) {
        await refreshFromQueue({ isSyncing: false });
        return {
          status: 'no-remote-transport',
          syncedCount: 0,
          failedCount: entries.filter((item) => item.status === 'failed').length,
          remainingCount: entries.length,
        };
      }

      updateSnapshot({ isSyncing: true, lastError: null });
      let syncedTotal = 0;
      let failedTotal = 0;
      let latestError: string | null = null;

      try {
        while (checkOnline()) {
          const current = await queue.list();
          if (current.length === 0) break;

          const batch = current.slice(0, batchSize);
          const batchIds = batch.map((item) => item.id);
          await queue.markSyncing(batchIds);
          await refreshFromQueue({ isSyncing: true });

          try {
            const response = await activeTransport.pushBatch({
              clientId,
              sentAt: now().toISOString(),
              operations: batch,
            });

            const ackSet = new Set(response.ackIds);
            const explicitFailures = new Map(
              (response.failed ?? []).map((f) => [f.id, f.error]),
            );

            const ackIds = batchIds.filter((id) => ackSet.has(id));
            if (ackIds.length > 0) {
              await queue.removeAcked(ackIds);
              syncedTotal += ackIds.length;
              const syncedAt = now().toISOString();
              writeLastSyncedAt(storage, syncedAt);
              updateSnapshot({ lastSyncedAt: syncedAt });
            }

            const unackedFailures: Array<{ id: string; error: string }> = [];
            for (const id of batchIds) {
              if (ackSet.has(id)) continue;
              const reason =
                explicitFailures.get(id) ??
                'Server SQL belum mengonfirmasi penyimpanan data ini.';
              unackedFailures.push({ id, error: reason });
            }

            if (unackedFailures.length > 0) {
              await queue.markFailed(unackedFailures);
              failedTotal += unackedFailures.length;
              latestError = unackedFailures[0].error;
              break;
            }
          } catch (error) {
            latestError =
              error instanceof Error
                ? error.message
                : 'Gagal mengunggah perubahan lokal ke server SQL.';
            await queue.markFailed(
              batchIds.map((id) => ({ id, error: latestError! })),
            );
            failedTotal += batchIds.length;
            break;
          }
        }
      } finally {
        await refreshFromQueue({
          isSyncing: false,
          lastError: latestError,
        });
      }

      const remaining = (await queue.list()).length;
      if (failedTotal > 0 || latestError) {
        return {
          status: 'partial-error',
          syncedCount: syncedTotal,
          failedCount: failedTotal,
          remainingCount: remaining,
        };
      }
      return {
        status: syncedTotal > 0 ? 'synced' : 'idle',
        syncedCount: syncedTotal,
        failedCount: 0,
        remainingCount: remaining,
      };
    };

    flushInFlight = run().finally(() => {
      flushInFlight = null;
    });
    return flushInFlight;
  }

  function setTransport(transport: RemoteSqlSyncTransport | null) {
    activeTransport = transport;
    updateSnapshot({
      remoteConfigured: Boolean(activeTransport?.isConfigured()),
      transportName: activeTransport?.isConfigured() ? activeTransport.name : null,
    });
    if (checkOnline() && activeTransport?.isConfigured()) {
      void flushPending();
    }
  }

  function startAutoSync(): () => void {
    void initialize().then(() => {
      if (checkOnline() && activeTransport?.isConfigured()) {
        void flushPending();
      }
    });

    if (typeof window !== 'undefined' && !listenersAttached) {
      listenersAttached = true;
      onlineHandler = () => {
        updateSnapshot({ isOnline: true });
        void flushPending();
      };
      offlineHandler = () => {
        updateSnapshot({ isOnline: false, isSyncing: false });
      };
      visibilityHandler = () => {
        if (document.visibilityState === 'visible' && checkOnline()) {
          void flushPending();
        }
      };
      window.addEventListener('online', onlineHandler);
      window.addEventListener('offline', offlineHandler);
      document.addEventListener('visibilitychange', visibilityHandler);
    }

    return () => {
      if (typeof window !== 'undefined' && listenersAttached) {
        if (onlineHandler) window.removeEventListener('online', onlineHandler);
        if (offlineHandler) window.removeEventListener('offline', offlineHandler);
        if (visibilityHandler) {
          document.removeEventListener('visibilitychange', visibilityHandler);
        }
        listenersAttached = false;
        onlineHandler = null;
        offlineHandler = null;
        visibilityHandler = null;
      }
    };
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function getSnapshot(): OfflineSyncSnapshot {
    return snapshot;
  }

  return {
    queue,
    initialize,
    refresh: () => refreshFromQueue(),
    enqueueMutation,
    enqueueMutations,
    flushPending,
    setTransport,
    startAutoSync,
    subscribe,
    getSnapshot,
  };
}

function resolveDefaultSqlTransport(): RemoteSqlSyncTransport | null {
  try {
    const rawEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
    const configuredUrl = rawEnv?.VITE_SQL_SYNC_URL?.trim();
    if (configuredUrl) {
      return createHttpSqlSyncTransport(configuredUrl);
    }
  } catch {
    // Ignore when running outside Vite env
  }
  return null;
}

export const offlineSyncCoordinator = createOfflineSyncCoordinator({
  transport: resolveDefaultSqlTransport(),
});

export function useOfflineSyncStatus(): OfflineSyncSnapshot {
  return useSyncExternalStore(
    offlineSyncCoordinator.subscribe,
    offlineSyncCoordinator.getSnapshot,
    () => DEFAULT_SNAPSHOT,
  );
}
