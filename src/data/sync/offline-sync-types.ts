export type SyncEntityType =
  | 'employees'
  | 'submissions'
  | 'kpiRecords'
  | 'kpiGeneral'
  | 'leaveRequests'
  | 'letterNumberRegisters';

export type SyncOperationType = 'upsert' | 'delete' | 'replace-all';

export type SyncOutboxStatus = 'pending' | 'syncing' | 'failed';

export interface SyncOutboxEntry {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncOperationType;
  payload: unknown | null;
  localUpdatedAt: string;
  queuedAt: string;
  attempts: number;
  status: SyncOutboxStatus;
  lastError: string | null;
  sequence: number;
}

export interface EnqueueSyncMutationInput {
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncOperationType;
  payload: unknown | null;
  localUpdatedAt?: string;
}

export interface SqlSyncPushRequest {
  clientId: string;
  sentAt: string;
  operations: SyncOutboxEntry[];
}

export interface SqlSyncPushFailure {
  id: string;
  error: string;
}

export interface SqlSyncPushResponse {
  ackIds: string[];
  failed?: SqlSyncPushFailure[];
}

export interface RemoteSqlSyncTransport {
  readonly name: string;
  isConfigured(): boolean;
  pushBatch(request: SqlSyncPushRequest): Promise<SqlSyncPushResponse>;
}

export interface OfflineSyncSnapshot {
  isOnline: boolean;
  remoteConfigured: boolean;
  transportName: string | null;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  entries: SyncOutboxEntry[];
}
