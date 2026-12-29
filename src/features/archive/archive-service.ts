import {
  archiveConfigSchema,
  archiveItemSchema,
  archiveSyncSnapshotSchema,
  type ArchiveConfig,
  type ArchiveItem,
  type ArchiveSyncSnapshot,
} from '../../data/schemas/archive-schema';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  normalizeGasPayload,
  normalizeGoogleDriveFolderId,
  validateGoogleAppsScriptUrl,
} from './archive-utils';

export const ARCHIVE_CONFIG_STORAGE_KEY = 'my-pmpi:v1:archive-config';
export const ARCHIVE_SNAPSHOT_STORAGE_KEY = 'my-pmpi:v1:archive-snapshot';
export const ARCHIVE_SERVER_CONNECTED_HINT_KEY = 'my-pmpi:v1:archive-server-connected';

export interface ArchiveServerStatus {
  reachable: boolean;
  serverConfigured: boolean;
  hasScriptUrl: boolean;
  hasFolderId: boolean;
  scriptUrlValid: boolean;
  configError: string | null;
}

export function loadArchiveServerConnectedHint(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(ARCHIVE_SERVER_CONNECTED_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export interface GasEndpointCallOptions {
  useServerSecret?: boolean;
}

export function getDefaultArchiveConfig(): ArchiveConfig {
  return {
    schemaVersion: 1,
    scriptUrl: '',
    rootFolderId: '',
    syncToken: '',
    autoSyncOnOpen: true,
    updatedAt: '',
  };
}

export function loadArchiveConfig(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): ArchiveConfig {
  if (!storage) return getDefaultArchiveConfig();
  try {
    const raw = storage.getItem(ARCHIVE_CONFIG_STORAGE_KEY);
    if (!raw) return getDefaultArchiveConfig();
    const parsed = archiveConfigSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : getDefaultArchiveConfig();
  } catch {
    return getDefaultArchiveConfig();
  }
}

export function saveArchiveConfig(
  config: Omit<ArchiveConfig, 'schemaVersion' | 'updatedAt'>,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): ArchiveConfig {
  const next: ArchiveConfig = archiveConfigSchema.parse({
    schemaVersion: 1,
    scriptUrl: config.scriptUrl.trim(),
    rootFolderId: normalizeGoogleDriveFolderId(config.rootFolderId),
    syncToken: config.syncToken.trim(),
    autoSyncOnOpen: config.autoSyncOnOpen,
    updatedAt: new Date().toISOString(),
  });

  if (storage) {
    storage.setItem(ARCHIVE_CONFIG_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function clearArchiveStorage(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): void {
  if (!storage) return;
  storage.removeItem(ARCHIVE_CONFIG_STORAGE_KEY);
  storage.removeItem(ARCHIVE_SNAPSHOT_STORAGE_KEY);
}

export function loadArchiveSnapshot(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): ArchiveSyncSnapshot | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ARCHIVE_SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = archiveSyncSnapshotSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveArchiveSnapshot(
  snapshot: ArchiveSyncSnapshot,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): ArchiveSyncSnapshot {
  const validated = archiveSyncSnapshotSchema.parse(snapshot);
  if (storage) {
    storage.setItem(ARCHIVE_SNAPSHOT_STORAGE_KEY, JSON.stringify(validated));
  }
  return validated;
}

export function clearArchiveSnapshot(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): void {
  if (!storage) return;
  storage.removeItem(ARCHIVE_SNAPSHOT_STORAGE_KEY);
}

export async function fetchArchiveServerStatus(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): Promise<ArchiveServerStatus> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const hinted = loadArchiveServerConnectedHint(storage);
    return {
      reachable: false,
      serverConfigured: hinted,
      hasScriptUrl: hinted,
      hasFolderId: hinted,
      scriptUrlValid: hinted,
      configError: null,
    };
  }

  try {
    const response = await fetch('/api/archive/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const contentType = response.headers.get('content-type') ?? '';
    if (!response.ok || !contentType.includes('application/json')) {
      return {
        reachable: false,
        serverConfigured: false,
        hasScriptUrl: false,
        hasFolderId: false,
        scriptUrlValid: false,
        configError: null,
      };
    }
    const data = (await response.json()) as Partial<ArchiveServerStatus>;
    const serverConfigured = Boolean(data.serverConfigured);
    if (storage) {
      try {
        storage.setItem(ARCHIVE_SERVER_CONNECTED_HINT_KEY, serverConfigured ? '1' : '0');
      } catch {
        // Ignore storage write errors
      }
    }
    return {
      reachable: true,
      serverConfigured,
      hasScriptUrl: Boolean(data.hasScriptUrl),
      hasFolderId: Boolean(data.hasFolderId),
      scriptUrlValid: Boolean(data.scriptUrlValid),
      configError: typeof data.configError === 'string' ? data.configError : null,
    };
  } catch {
    const hinted = loadArchiveServerConnectedHint(storage);
    return {
      reachable: false,
      serverConfigured: hinted,
      hasScriptUrl: hinted,
      hasFolderId: hinted,
      scriptUrlValid: hinted,
      configError: null,
    };
  }
}

async function callGasEndpoint(
  config: ArchiveConfig,
  request: {
    method: 'GET' | 'POST';
    query?: Record<string, string>;
    body?: Record<string, unknown>;
  },
  options?: GasEndpointCallOptions,
): Promise<unknown> {
  const rawScriptUrl = config.scriptUrl.trim();
  let normalizedLocalUrl: string | undefined;

  if (rawScriptUrl) {
    const urlCheck = validateGoogleAppsScriptUrl(rawScriptUrl);
    if (!urlCheck.valid) {
      throw new Error(urlCheck.error ?? 'URL Google Apps Script tidak valid.');
    }
    normalizedLocalUrl = urlCheck.normalizedUrl;
  } else if (!options?.useServerSecret) {
    throw new Error(
      'URL Google Apps Script belum diisi atau dikonfigurasi di Secret server (GOOGLE_APPS_SCRIPT_URL).',
    );
  }

  // Primary path: Express backend proxy avoids GAS 302 CORS preflight issues
  // and resolves server-side GOOGLE_APPS_SCRIPT_URL / GOOGLE_DRIVE_FOLDER_ID secrets.
  const proxyResponse = await fetch('/api/archive/gas-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      scriptUrl: normalizedLocalUrl,
      method: request.method,
      query: request.query ?? {},
      payload: request.body ?? undefined,
    }),
  });

  const contentType = proxyResponse.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (proxyResponse.status === 404 && request.method === 'GET' && normalizedLocalUrl) {
      // Fallback for static-only preview without Express proxy
      const directUrl = new URL(normalizedLocalUrl);
      for (const [key, value] of Object.entries(request.query ?? {})) {
        if (value) directUrl.searchParams.set(key, value);
      }
      const directRes = await fetch(directUrl.toString(), { redirect: 'follow' });
      if (!directRes.ok) {
        throw new Error(`Google Apps Script gagal merespons (${directRes.status}).`);
      }
      return directRes.json();
    }
    throw new Error('Server proxy sinkronisasi mengembalikan respons non-JSON.');
  }

  const json = (await proxyResponse.json()) as Record<string, unknown>;
  if (!proxyResponse.ok) {
    const errMsg =
      typeof json.error === 'string' && json.error.trim()
        ? json.error
        : `Gagal terhubung ke Google Apps Script (${proxyResponse.status}).`;
    throw new Error(errMsg);
  }

  return json.data;
}

export async function syncArchiveFromGoogleDrive(
  config: ArchiveConfig,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
  options?: GasEndpointCallOptions,
): Promise<ArchiveSyncSnapshot> {
  const query: Record<string, string> = {
    action: 'list',
  };
  const normalizedFolderId = normalizeGoogleDriveFolderId(config.rootFolderId);
  if (normalizedFolderId) {
    query.folderId = normalizedFolderId;
  }
  if (config.syncToken.trim()) {
    query.token = config.syncToken.trim();
  }

  const rawData = await callGasEndpoint(
    config,
    {
      method: 'GET',
      query,
    },
    options,
  );

  const normalized = normalizeGasPayload(rawData);
  const snapshot: ArchiveSyncSnapshot = {
    schemaVersion: 1,
    lastSyncedAt: normalized.syncedAt,
    rootFolderId: normalized.rootFolderId,
    rootFolderName: normalized.rootFolderName,
    items: normalized.items,
  };

  return saveArchiveSnapshot(snapshot, storage);
}

export async function createDriveFolderViaGas(
  config: ArchiveConfig,
  params: {
    parentId: string | null;
    name: string;
  },
  options?: GasEndpointCallOptions,
): Promise<ArchiveItem> {
  const trimmedName = params.name.trim();
  if (!trimmedName) {
    throw new Error('Nama folder baru wajib diisi.');
  }

  const normalizedLocalFolderId = normalizeGoogleDriveFolderId(config.rootFolderId);
  const rawData = await callGasEndpoint(
    config,
    {
      method: 'POST',
      body: {
        action: 'createFolder',
        parentId: params.parentId || normalizedLocalFolderId || '',
        name: trimmedName,
        token: config.syncToken.trim() || undefined,
      },
    },
    options,
  );

  if (!rawData || typeof rawData !== 'object') {
    throw new Error('Respons pembuatan folder dari Apps Script tidak valid.');
  }
  const obj = rawData as Record<string, unknown>;
  if (obj.ok === false) {
    throw new Error(
      typeof obj.error === 'string' ? obj.error : 'Gagal membuat folder di Google Drive.',
    );
  }
  const normalized = normalizeGasPayload({
    ok: true,
    items: obj.item ? [obj.item] : [],
  });
  if (normalized.items.length === 0) {
    throw new Error('Folder dibuat, namun metadata folder tidak dikembalikan.');
  }
  return archiveItemSchema.parse(normalized.items[0]);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

export const MAX_ARCHIVE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB safe Apps Script limit

export async function uploadFileToDriveViaGas(
  config: ArchiveConfig,
  params: {
    parentId: string | null;
    file: File;
  },
  options?: GasEndpointCallOptions,
): Promise<ArchiveItem> {
  if (params.file.size > MAX_ARCHIVE_UPLOAD_BYTES) {
    throw new Error(
      'Ukuran berkas melebihi batas unggah 10 MB melalui Google Apps Script.',
    );
  }

  const normalizedLocalFolderId = normalizeGoogleDriveFolderId(config.rootFolderId);
  const base64Data = await readFileAsBase64(params.file);
  const rawData = await callGasEndpoint(
    config,
    {
      method: 'POST',
      body: {
        action: 'uploadFile',
        parentId: params.parentId || normalizedLocalFolderId || '',
        name: params.file.name,
        mimeType: params.file.type || 'application/octet-stream',
        base64Data,
        token: config.syncToken.trim() || undefined,
      },
    },
    options,
  );

  if (!rawData || typeof rawData !== 'object') {
    throw new Error('Respons unggah berkas dari Apps Script tidak valid.');
  }
  const obj = rawData as Record<string, unknown>;
  if (obj.ok === false) {
    throw new Error(
      typeof obj.error === 'string' ? obj.error : 'Gagal mengunggah berkas ke Google Drive.',
    );
  }
  const normalized = normalizeGasPayload({
    ok: true,
    items: obj.item ? [obj.item] : [],
  });
  if (normalized.items.length === 0) {
    throw new Error('Berkas terunggah, namun metadata berkas tidak dikembalikan.');
  }
  return archiveItemSchema.parse(normalized.items[0]);
}

export async function updateArchiveItemViaGas(
  config: ArchiveConfig,
  params: {
    itemId: string;
    isFolder: boolean;
    name: string;
    targetParentId?: string | null;
  },
  options?: GasEndpointCallOptions,
): Promise<ArchiveItem> {
  const trimmedName = params.name.trim();
  if (!trimmedName) {
    throw new Error('Nama berkas atau folder wajib diisi.');
  }

  const rawData = await callGasEndpoint(
    config,
    {
      method: 'POST',
      body: {
        action: 'editItem',
        itemId: params.itemId,
        isFolder: params.isFolder,
        name: trimmedName,
        targetParentId: params.targetParentId?.trim() || undefined,
        token: config.syncToken.trim() || undefined,
      },
    },
    options,
  );

  if (!rawData || typeof rawData !== 'object') {
    throw new Error('Respons pembaruan item dari Apps Script tidak valid.');
  }
  const obj = rawData as Record<string, unknown>;
  if (obj.ok === false) {
    throw new Error(
      typeof obj.error === 'string'
        ? obj.error
        : 'Gagal memperbarui item di Google Drive.',
    );
  }
  const normalized = normalizeGasPayload({
    ok: true,
    items: obj.item ? [obj.item] : [],
  });
  if (normalized.items.length === 0) {
    throw new Error('Perubahan tersimpan, namun metadata terbaru tidak dikembalikan.');
  }
  return archiveItemSchema.parse(normalized.items[0]);
}

export async function deleteArchiveItemViaGas(
  config: ArchiveConfig,
  params: {
    itemId: string;
    isFolder: boolean;
    rootFolderId?: string | null;
  },
  options?: GasEndpointCallOptions,
): Promise<{ deletedId: string }> {
  const rawData = await callGasEndpoint(
    config,
    {
      method: 'POST',
      body: {
        action: 'deleteItem',
        itemId: params.itemId,
        isFolder: params.isFolder,
        rootFolderId: params.rootFolderId || undefined,
        token: config.syncToken.trim() || undefined,
      },
    },
    options,
  );

  if (!rawData || typeof rawData !== 'object') {
    throw new Error('Respons penghapusan item dari Apps Script tidak valid.');
  }
  const obj = rawData as Record<string, unknown>;
  if (obj.ok === false) {
    throw new Error(
      typeof obj.error === 'string'
        ? obj.error
        : 'Gagal menghapus item di Google Drive.',
    );
  }
  const deletedId =
    typeof obj.deletedId === 'string' && obj.deletedId.trim()
      ? obj.deletedId.trim()
      : params.itemId;
  return { deletedId };
}

