import {
  LOCAL_DB_STORES,
  resolveBrowserIndexedDb,
  type LocalDatabaseDriver,
} from '../../lib/indexed-db';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import type {
  EnqueueSyncMutationInput,
  SyncEntityType,
  SyncOutboxEntry,
  SyncOutboxStatus,
} from './offline-sync-types';

export const SYNC_OUTBOX_STORAGE_KEY = 'my-pmpi:v1:sync-outbox';

const VALID_ENTITY_TYPES = new Set<SyncEntityType>([
  'employees',
  'submissions',
  'kpiRecords',
  'kpiGeneral',
  'leaveRequests',
  'letterNumberRegisters',
]);

export function buildSyncOutboxEntryId(
  entityType: SyncEntityType,
  entityId: string,
): string {
  return `${entityType}:${entityId}`;
}

function isValidStatus(value: unknown): value is SyncOutboxStatus {
  return value === 'pending' || value === 'syncing' || value === 'failed';
}

function normalizeOutboxEntry(raw: unknown): SyncOutboxEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const entityType = obj.entityType as SyncEntityType;
  if (!VALID_ENTITY_TYPES.has(entityType)) return null;
  if (typeof obj.entityId !== 'string' || !obj.entityId.trim()) return null;
  if (
    obj.operation !== 'upsert' &&
    obj.operation !== 'delete' &&
    obj.operation !== 'replace-all'
  ) {
    return null;
  }

  const id =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id
      : buildSyncOutboxEntryId(entityType, obj.entityId);

  return {
    id,
    entityType,
    entityId: obj.entityId,
    operation: obj.operation,
    payload: obj.operation === 'delete' ? null : (obj.payload ?? null),
    localUpdatedAt:
      typeof obj.localUpdatedAt === 'string'
        ? obj.localUpdatedAt
        : new Date(0).toISOString(),
    queuedAt:
      typeof obj.queuedAt === 'string' ? obj.queuedAt : new Date(0).toISOString(),
    attempts:
      typeof obj.attempts === 'number' && Number.isFinite(obj.attempts)
        ? Math.max(0, Math.floor(obj.attempts))
        : 0,
    status: isValidStatus(obj.status) ? obj.status : 'pending',
    lastError: typeof obj.lastError === 'string' ? obj.lastError : null,
    sequence:
      typeof obj.sequence === 'number' && Number.isFinite(obj.sequence)
        ? Math.max(0, Math.floor(obj.sequence))
        : 0,
  };
}

function sortEntriesChronologically(entries: SyncOutboxEntry[]): SyncOutboxEntry[] {
  return [...entries].sort((a, b) => {
    if (a.sequence !== b.sequence) return a.sequence - b.sequence;
    return a.queuedAt.localeCompare(b.queuedAt);
  });
}

export interface OfflineSyncQueueOptions {
  db?: LocalDatabaseDriver | null;
  storage?: StorageLike | null;
  now?: () => Date;
}

export class OfflineSyncQueue {
  private readonly db: LocalDatabaseDriver | null;
  private readonly storage: StorageLike | null;
  private readonly now: () => Date;
  private nextSequenceHint = 0;

  constructor(options: OfflineSyncQueueOptions = {}) {
    this.db = options.db === undefined ? resolveBrowserIndexedDb() : options.db;
    this.storage =
      options.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
    this.now = options.now ?? (() => new Date());
  }

  private readStorageEntries(): SyncOutboxEntry[] {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(SYNC_OUTBOX_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const normalized = parsed
        .map(normalizeOutboxEntry)
        .filter((item): item is SyncOutboxEntry => item !== null);
      return sortEntriesChronologically(normalized);
    } catch {
      return [];
    }
  }

  private writeStorageEntries(entries: readonly SyncOutboxEntry[]): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(SYNC_OUTBOX_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage quota errors
    }
  }

  async list(): Promise<SyncOutboxEntry[]> {
    if (this.db) {
      try {
        const raw = await this.db.getAll<unknown>(LOCAL_DB_STORES.syncOutbox);
        const normalized = raw
          .map(normalizeOutboxEntry)
          .filter((item): item is SyncOutboxEntry => item !== null);
        // Reset stale 'syncing' entries left over from an unexpected tab close/reload
        return sortEntriesChronologically(normalized);
      } catch {
        // Fallback to localStorage if IndexedDB read fails
      }
    }
    return this.readStorageEntries();
  }

  private computeNextSequence(existing: readonly SyncOutboxEntry[]): number {
    const maxSeq = existing.reduce((max, item) => Math.max(max, item.sequence), 0);
    this.nextSequenceHint = Math.max(this.nextSequenceHint, maxSeq) + 1;
    return this.nextSequenceHint;
  }

  async enqueue(input: EnqueueSyncMutationInput): Promise<SyncOutboxEntry> {
    const results = await this.enqueueMany([input]);
    return results[0];
  }

  async enqueueMany(
    inputs: readonly EnqueueSyncMutationInput[],
  ): Promise<SyncOutboxEntry[]> {
    if (inputs.length === 0) return [];

    const existing = await this.list();
    const map = new Map<string, SyncOutboxEntry>(existing.map((e) => [e.id, e]));
    const timestamp = this.now().toISOString();
    const created: SyncOutboxEntry[] = [];

    for (const input of inputs) {
      if (input.operation === 'replace-all') {
        for (const [id, entry] of map.entries()) {
          if (entry.entityType === input.entityType) {
            map.delete(id);
          }
        }
      }

      const id = buildSyncOutboxEntryId(input.entityType, input.entityId);
      const sequence = this.computeNextSequence([...map.values()]);
      const nextEntry: SyncOutboxEntry = {
        id,
        entityType: input.entityType,
        entityId: input.entityId,
        operation: input.operation,
        payload:
          input.operation === 'delete' ? null : structuredClone(input.payload ?? null),
        localUpdatedAt: input.localUpdatedAt ?? timestamp,
        queuedAt: timestamp,
        attempts: 0,
        status: 'pending',
        lastError: null,
        sequence,
      };
      map.set(id, nextEntry);
      created.push(nextEntry);
    }

    const nextAll = sortEntriesChronologically([...map.values()]);
    if (this.db) {
      try {
        // Replace entries cleanly so coalesced/superseded items are removed atomically
        await this.db.clear(LOCAL_DB_STORES.syncOutbox);
        for (const entry of nextAll) {
          await this.db.put(LOCAL_DB_STORES.syncOutbox, entry);
        }
        return structuredClone(created);
      } catch {
        // Fallback to localStorage if IndexedDB write fails
      }
    }

    this.writeStorageEntries(nextAll);
    return structuredClone(created);
  }

  async markSyncing(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const existing = await this.list();
    const next = existing.map((entry) =>
      idSet.has(entry.id)
        ? {
            ...entry,
            status: 'syncing' as const,
          }
        : entry,
    );
    await this.persistEntries(next);
  }

  async markFailed(
    failures: readonly { id: string; error: string }[],
  ): Promise<void> {
    if (failures.length === 0) return;
    const failureMap = new Map(failures.map((item) => [item.id, item.error]));
    const existing = await this.list();
    const next = existing.map((entry) => {
      const error = failureMap.get(entry.id);
      if (error === undefined) return entry;
      return {
        ...entry,
        status: 'failed' as const,
        attempts: entry.attempts + 1,
        lastError: error,
      };
    });
    await this.persistEntries(next);
  }

  async resetStaleSyncingToPending(): Promise<void> {
    const existing = await this.list();
    if (!existing.some((entry) => entry.status === 'syncing')) {
      return;
    }
    const next = existing.map((entry) =>
      entry.status === 'syncing' ? { ...entry, status: 'pending' as const } : entry,
    );
    await this.persistEntries(next);
  }

  async removeAcked(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const existing = await this.list();
    const remaining = existing.filter((entry) => !idSet.has(entry.id));

    if (this.db) {
      try {
        for (const id of ids) {
          await this.db.delete(LOCAL_DB_STORES.syncOutbox, id);
        }
        return;
      } catch {
        // Fallback to storage
      }
    }

    this.writeStorageEntries(remaining);
  }

  async clearAll(): Promise<void> {
    if (this.db) {
      try {
        await this.db.clear(LOCAL_DB_STORES.syncOutbox);
      } catch {
        // Continue clearing storage fallback too
      }
    }
    if (this.storage) {
      this.storage.removeItem(SYNC_OUTBOX_STORAGE_KEY);
    }
  }

  private async persistEntries(entries: readonly SyncOutboxEntry[]): Promise<void> {
    if (this.db) {
      try {
        for (const entry of entries) {
          await this.db.put(LOCAL_DB_STORES.syncOutbox, entry);
        }
        return;
      } catch {
        // Fallback to localStorage
      }
    }
    this.writeStorageEntries(entries);
  }
}
