import type { ArchiveItem, ArchiveItemKind } from '../../data/schemas/archive-schema';

export const GOOGLE_APPS_SCRIPT_HOSTNAMES = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
}

export function validateGoogleAppsScriptUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'URL Web App Google Apps Script wajib diisi.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Format URL tidak valid. Pastikan menyalin URL lengkap mulai dari https://.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'URL Google Apps Script harus menggunakan protokol https://.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!GOOGLE_APPS_SCRIPT_HOSTNAMES.has(host)) {
    return {
      valid: false,
      normalizedUrl: '',
      error:
        'Domain harus berasal dari script.google.com atau script.googleusercontent.com.',
    };
  }

  if (
    host === 'script.google.com' &&
    !parsed.pathname.includes('/macros/') &&
    !parsed.pathname.endsWith('/exec')
  ) {
    return {
      valid: false,
      normalizedUrl: '',
      error:
        'Gunakan URL Web App hasil deploy (berpola https://script.google.com/macros/s/.../exec).',
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
  };
}

export function normalizeGoogleDriveFolderId(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';

  const folderPathMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/i);
  if (folderPathMatch?.[1]) {
    return folderPathMatch[1];
  }

  try {
    const parsed = new URL(trimmed);
    const idParam = parsed.searchParams.get('id')?.trim();
    if (idParam) {
      return idParam;
    }
  } catch {
    // Plain folder ID string; return as-is
  }

  return trimmed;
}

export function sanitizeExternalDriveUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function classifyArchiveItemKind(
  mimeType: string,
  isFolder: boolean,
  fileName = '',
): ArchiveItemKind {
  const normalizedMime = mimeType.toLowerCase();
  const normalizedName = fileName.toLowerCase();

  if (isFolder || normalizedMime === 'application/vnd.google-apps.folder') {
    return 'folder';
  }
  if (normalizedMime === 'application/pdf' || normalizedName.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    normalizedMime === 'application/vnd.google-apps.spreadsheet' ||
    normalizedMime.includes('spreadsheet') ||
    normalizedMime.includes('excel') ||
    normalizedMime === 'text/csv' ||
    /\.(xlsx|xls|csv|ods)$/i.test(normalizedName)
  ) {
    return 'spreadsheet';
  }
  if (
    normalizedMime === 'application/vnd.google-apps.presentation' ||
    normalizedMime.includes('presentation') ||
    normalizedMime.includes('powerpoint') ||
    /\.(pptx|ppt|odp)$/i.test(normalizedName)
  ) {
    return 'presentation';
  }
  if (
    normalizedMime === 'application/vnd.google-apps.document' ||
    normalizedMime.includes('wordprocessing') ||
    normalizedMime === 'application/msword' ||
    normalizedMime === 'text/plain' ||
    /\.(docx|doc|rtf|txt|odt)$/i.test(normalizedName)
  ) {
    return 'document';
  }
  if (
    normalizedMime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(normalizedName)
  ) {
    return 'image';
  }
  if (
    normalizedMime.includes('zip') ||
    normalizedMime.includes('rar') ||
    normalizedMime.includes('7z') ||
    normalizedMime.includes('tar') ||
    /\.(zip|rar|7z|tar|gz)$/i.test(normalizedName)
  ) {
    return 'archive';
  }
  return 'other';
}

export function getArchiveKindLabel(kind: ArchiveItemKind): string {
  switch (kind) {
    case 'folder':
      return 'Folder';
    case 'pdf':
      return 'PDF';
    case 'document':
      return 'Dokumen';
    case 'spreadsheet':
      return 'Spreadsheet';
    case 'presentation':
      return 'Presentasi';
    case 'image':
      return 'Gambar';
    case 'archive':
      return 'Arsip ZIP';
    case 'other':
      return 'Berkas Lainnya';
  }
}

export function formatArchiveFileSize(
  bytes: number | null | undefined,
  isFolder = false,
): string {
  if (isFolder) return '—';
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  const units = ['KB', 'MB', 'GB', 'TB'] as const;
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: value < 10 ? 1 : 0,
    maximumFractionDigits: value < 10 ? 1 : 0,
  }).format(value);
  return `${formatted} ${units[unitIdx]}`;
}

export interface NormalizedGasSyncPayload {
  rootFolderId: string | null;
  rootFolderName: string;
  syncedAt: string;
  items: ArchiveItem[];
}

function coerceArchiveItem(raw: unknown): ArchiveItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!id || !name) return null;

  const mimeType =
    typeof obj.mimeType === 'string' && obj.mimeType.trim()
      ? obj.mimeType.trim()
      : 'application/octet-stream';
  const isFolder =
    typeof obj.isFolder === 'boolean'
      ? obj.isFolder
      : mimeType.toLowerCase() === 'application/vnd.google-apps.folder';

  const rawSize = obj.sizeBytes ?? obj.size;
  let sizeBytes: number | null = null;
  if (!isFolder) {
    if (typeof rawSize === 'number' && Number.isFinite(rawSize) && rawSize >= 0) {
      sizeBytes = rawSize;
    } else if (typeof rawSize === 'string' && rawSize.trim()) {
      const parsed = Number(rawSize);
      if (Number.isFinite(parsed) && parsed >= 0) {
        sizeBytes = parsed;
      }
    }
  }

  const rawModified = obj.modifiedTime ?? obj.updatedAt ?? obj.lastUpdated;
  const modifiedTime =
    typeof rawModified === 'string' && rawModified.trim() ? rawModified.trim() : null;

  const parentId =
    typeof obj.parentId === 'string' && obj.parentId.trim()
      ? obj.parentId.trim()
      : null;

  const webViewLink = sanitizeExternalDriveUrl(
    obj.webViewLink ?? obj.url ?? obj.alternateLink,
  );
  const downloadUrl = sanitizeExternalDriveUrl(
    obj.downloadUrl ?? obj.webContentLink,
  );
  const path = typeof obj.path === 'string' ? obj.path.trim() : '';

  return {
    id,
    name,
    mimeType,
    isFolder,
    kind: classifyArchiveItemKind(mimeType, isFolder, name),
    parentId,
    sizeBytes,
    modifiedTime,
    webViewLink,
    downloadUrl,
    path,
  };
}

export function normalizeGasPayload(rawPayload: unknown): NormalizedGasSyncPayload {
  if (Array.isArray(rawPayload)) {
    const items = rawPayload
      .map((entry) => coerceArchiveItem(entry))
      .filter((entry): entry is ArchiveItem => entry !== null);
    return {
      rootFolderId: null,
      rootFolderName: 'Google Drive',
      syncedAt: new Date().toISOString(),
      items,
    };
  }

  if (!rawPayload || typeof rawPayload !== 'object') {
    throw new Error(
      'Respons Google Apps Script tidak berupa JSON yang valid.',
    );
  }

  const payload = rawPayload as Record<string, unknown>;
  if (payload.ok === false) {
    const serverMessage =
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Google Apps Script mengembalikan status gagal.';
    throw new Error(serverMessage);
  }

  const rawList = Array.isArray(payload.items)
    ? payload.items
    : Array.isArray(payload.files)
      ? payload.files
      : Array.isArray(payload.data)
        ? payload.data
        : null;

  if (!rawList) {
    throw new Error(
      'Format respons Google Apps Script tidak memiliki daftar "items" atau "files".',
    );
  }

  const seenIds = new Set<string>();
  const items: ArchiveItem[] = [];
  for (const rawEntry of rawList) {
    const normalized = coerceArchiveItem(rawEntry);
    if (!normalized || seenIds.has(normalized.id)) continue;
    seenIds.add(normalized.id);
    items.push(normalized);
  }

  const rootFolderId =
    typeof payload.rootFolderId === 'string' && payload.rootFolderId.trim()
      ? payload.rootFolderId.trim()
      : null;
  const rootFolderName =
    typeof payload.rootFolderName === 'string' && payload.rootFolderName.trim()
      ? payload.rootFolderName.trim()
      : 'Google Drive';
  const syncedAt =
    typeof payload.syncedAt === 'string' && payload.syncedAt.trim()
      ? payload.syncedAt.trim()
      : new Date().toISOString();

  return {
    rootFolderId,
    rootFolderName,
    syncedAt,
    items,
  };
}

export interface BreadcrumbNode {
  id: string | null;
  name: string;
}

export function buildFolderBreadcrumbs(
  items: readonly ArchiveItem[],
  currentFolderId: string | null,
  rootFolderName = 'Google Drive',
): BreadcrumbNode[] {
  const rootNode: BreadcrumbNode = {
    id: null,
    name: rootFolderName || 'Google Drive',
  };
  if (!currentFolderId) {
    return [rootNode];
  }

  const itemMap = new Map<string, ArchiveItem>();
  for (const item of items) {
    itemMap.set(item.id, item);
  }

  const trail: BreadcrumbNode[] = [];
  const visited = new Set<string>();
  let cursor: string | null = currentFolderId;

  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const folder = itemMap.get(cursor);
    if (!folder) break;
    trail.unshift({ id: folder.id, name: folder.name });
    cursor = folder.parentId;
  }

  return [rootNode, ...trail];
}

export type ArchiveSortBy = 'name-asc' | 'modified-desc' | 'size-desc';

export interface ArchiveFilterOptions {
  currentFolderId: string | null;
  rootFolderId?: string | null;
  query: string;
  kindFilter: ArchiveItemKind | '';
  sortBy: ArchiveSortBy;
}

export function filterAndSortArchiveItems(
  items: readonly ArchiveItem[],
  options: ArchiveFilterOptions,
): ArchiveItem[] {
  const normalizedQuery = options.query.trim().toLowerCase();
  const isSearchingOrFiltering =
    normalizedQuery.length > 0 || options.kindFilter.length > 0;

  const itemIds = new Set(items.map((item) => item.id));

  const filtered = items.filter((item) => {
    if (options.kindFilter && item.kind !== options.kindFilter) {
      return false;
    }

    if (normalizedQuery) {
      const haystack = `${item.name} ${item.path} ${getArchiveKindLabel(item.kind)}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }

    // When searching or filtering by type, search across the entire synced archive
    // unless user specifically stays inside a subfolder? Searching across whole archive is more helpful,
    // except if currentFolderId is set, keep global search when query/filter is active OR scope to folder when browsing.
    if (!isSearchingOrFiltering) {
      if (options.currentFolderId === null) {
        const effectiveRootId = options.rootFolderId ?? null;
        return (
          item.parentId === null ||
          (effectiveRootId !== null && item.parentId === effectiveRootId) ||
          !itemIds.has(item.parentId)
        );
      }
      return item.parentId === options.currentFolderId;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    // Always keep folders ahead of files for clear navigation
    if (a.isFolder !== b.isFolder) {
      return a.isFolder ? -1 : 1;
    }

    if (options.sortBy === 'modified-desc') {
      const timeA = a.modifiedTime ? Date.parse(a.modifiedTime) : 0;
      const timeB = b.modifiedTime ? Date.parse(b.modifiedTime) : 0;
      if (timeA !== timeB) {
        return timeB - timeA;
      }
    } else if (options.sortBy === 'size-desc') {
      const sizeA = a.sizeBytes ?? -1;
      const sizeB = b.sizeBytes ?? -1;
      if (sizeA !== sizeB) {
        return sizeB - sizeA;
      }
    }

    return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
  });
}

export interface ArchiveSummaryStats {
  totalItems: number;
  folderCount: number;
  fileCount: number;
  totalSizeBytes: number;
  byKind: Record<ArchiveItemKind, number>;
}

export function summarizeArchiveStats(
  items: readonly ArchiveItem[],
): ArchiveSummaryStats {
  const byKind: Record<ArchiveItemKind, number> = {
    folder: 0,
    pdf: 0,
    document: 0,
    spreadsheet: 0,
    presentation: 0,
    image: 0,
    archive: 0,
    other: 0,
  };

  let folderCount = 0;
  let fileCount = 0;
  let totalSizeBytes = 0;

  for (const item of items) {
    byKind[item.kind] += 1;
    if (item.isFolder) {
      folderCount += 1;
    } else {
      fileCount += 1;
      if (typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes)) {
        totalSizeBytes += item.sizeBytes;
      }
    }
  }

  return {
    totalItems: items.length,
    folderCount,
    fileCount,
    totalSizeBytes,
    byKind,
  };
}

export interface ArchiveViewerUrls {
  previewUrl: string | null;
  editUrl: string | null;
  downloadUrl: string | null;
  isGoogleWorkspaceNative: boolean;
  supportsInlinePreview: boolean;
}

export function buildArchiveViewerUrls(item: ArchiveItem): ArchiveViewerUrls {
  const safeId = encodeURIComponent(item.id.trim());
  const safeWebView = sanitizeExternalDriveUrl(item.webViewLink);
  const safeDownload = sanitizeExternalDriveUrl(item.downloadUrl);

  if (item.isFolder) {
    return {
      previewUrl: null,
      editUrl: safeWebView ?? `https://drive.google.com/drive/folders/${safeId}`,
      downloadUrl: null,
      isGoogleWorkspaceNative: true,
      supportsInlinePreview: false,
    };
  }

  const mime = item.mimeType.toLowerCase();
  if (mime === 'application/vnd.google-apps.document') {
    return {
      previewUrl: `https://docs.google.com/document/d/${safeId}/preview`,
      editUrl: `https://docs.google.com/document/d/${safeId}/edit`,
      downloadUrl: safeDownload,
      isGoogleWorkspaceNative: true,
      supportsInlinePreview: true,
    };
  }

  if (mime === 'application/vnd.google-apps.spreadsheet') {
    return {
      previewUrl: `https://docs.google.com/spreadsheets/d/${safeId}/preview`,
      editUrl: `https://docs.google.com/spreadsheets/d/${safeId}/edit`,
      downloadUrl: safeDownload,
      isGoogleWorkspaceNative: true,
      supportsInlinePreview: true,
    };
  }

  if (mime === 'application/vnd.google-apps.presentation') {
    return {
      previewUrl: `https://docs.google.com/presentation/d/${safeId}/preview`,
      editUrl: `https://docs.google.com/presentation/d/${safeId}/edit`,
      downloadUrl: safeDownload,
      isGoogleWorkspaceNative: true,
      supportsInlinePreview: true,
    };
  }

  return {
    previewUrl: `https://drive.google.com/file/d/${safeId}/preview`,
    editUrl: safeWebView ?? `https://drive.google.com/file/d/${safeId}/view`,
    downloadUrl: safeDownload ?? `https://drive.google.com/uc?export=download&id=${safeId}`,
    isGoogleWorkspaceNative: false,
    supportsInlinePreview: true,
  };
}

export function collectDescendantIds(
  items: readonly ArchiveItem[],
  folderId: string,
): Set<string> {
  const descendants = new Set<string>();
  const queue: string[] = [folderId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const item of items) {
      if (item.parentId === currentId && !descendants.has(item.id)) {
        descendants.add(item.id);
        if (item.isFolder) {
          queue.push(item.id);
        }
      }
    }
  }

  return descendants;
}

export function recomputeArchivePaths(
  items: readonly ArchiveItem[],
  rootFolderId: string | null = null,
): ArchiveItem[] {
  const itemMap = new Map<string, ArchiveItem>();
  for (const item of items) {
    itemMap.set(item.id, item);
  }

  const resolvePath = (item: ArchiveItem): string => {
    const segments: string[] = [];
    const visited = new Set<string>();
    let cursor: ArchiveItem | undefined = item;
    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      segments.unshift(cursor.name);
      if (!cursor.parentId || cursor.parentId === rootFolderId) {
        break;
      }
      cursor = itemMap.get(cursor.parentId);
    }
    return segments.join('/');
  };

  return items.map((item) => ({
    ...item,
    path: resolvePath(item),
  }));
}

export function applyArchiveItemUpdateToList(
  items: readonly ArchiveItem[],
  updatedItem: ArchiveItem,
  rootFolderId: string | null = null,
): ArchiveItem[] {
  const exists = items.some((entry) => entry.id === updatedItem.id);
  const next = exists
    ? items.map((entry) => (entry.id === updatedItem.id ? updatedItem : entry))
    : [updatedItem, ...items];
  return recomputeArchivePaths(next, rootFolderId);
}

export function removeArchiveItemFromList(
  items: readonly ArchiveItem[],
  itemId: string,
): ArchiveItem[] {
  const target = items.find((entry) => entry.id === itemId);
  if (!target) return [...items];

  const toRemove = target.isFolder
    ? collectDescendantIds(items, itemId)
    : new Set<string>();
  toRemove.add(itemId);

  return items.filter((entry) => !toRemove.has(entry.id));
}

export interface MoveFolderOption {
  id: string;
  label: string;
}

export function listMoveTargetFolders(
  items: readonly ArchiveItem[],
  excludedFolderId: string | null,
  rootFolderId: string | null,
  rootFolderName = 'Google Drive',
): MoveFolderOption[] {
  const blocked = new Set<string>();
  if (excludedFolderId) {
    blocked.add(excludedFolderId);
    for (const childId of collectDescendantIds(items, excludedFolderId)) {
      blocked.add(childId);
    }
  }

  const options: MoveFolderOption[] = [];
  if (rootFolderId) {
    options.push({
      id: rootFolderId,
      label: `${rootFolderName || 'Google Drive'} (Folder Utama)`,
    });
  }

  const folderOptions = items
    .filter((item) => item.isFolder && !blocked.has(item.id))
    .sort((a, b) =>
      (a.path || a.name).localeCompare(b.path || b.name, 'id', {
        sensitivity: 'base',
      }),
    )
    .map((folder) => ({
      id: folder.id,
      label: folder.path || folder.name,
    }));

  return [...options, ...folderOptions];
}

