import { indonesiaRegionService } from '../employees/indonesia-region-service';
import { localDatabaseService } from '../database/local-database-service';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';

export interface StoreUsageSummary {
  key:
    | 'employees'
    | 'submissions'
    | 'kpiRecords'
    | 'leaveRequests'
    | 'letterNumberRegisters'
    | 'kpiGeneral';
  labelId: string;
  labelEn: string;
  recordCount: number;
  estimatedBytes: number;
}

export interface CacheBucketSummary {
  name: string;
  entryCount: number;
}

export interface StorageDiagnosticsSnapshot {
  checkedAt: string;
  storageEngine: 'indexeddb' | 'localstorage';
  quota: {
    usageBytes: number | null;
    quotaBytes: number | null;
    usagePercent: number | null;
    persisted: boolean | null;
  };
  database: {
    totalRecords: number;
    totalEstimatedBytes: number;
    stores: StoreUsageSummary[];
  };
  caches: {
    cacheStorageSupported: boolean;
    totalEntries: number;
    buckets: CacheBucketSummary[];
    localStorageKeysCount: number;
    localStorageBytes: number;
    serviceWorkerActive: boolean;
  };
}

export interface ClearCacheResult {
  deletedCacheBuckets: number;
  clearedMemoryRegionCache: boolean;
}

const utf8Encoder = new TextEncoder();

export function measureJsonByteLength(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (Array.isArray(value) && value.length === 0) return 0;
  try {
    return utf8Encoder.encode(JSON.stringify(value)).length;
  } catch {
    return 0;
  }
}

export function computeUsagePercent(
  usageBytes: number | null,
  quotaBytes: number | null,
): number | null {
  if (
    usageBytes === null ||
    quotaBytes === null ||
    !Number.isFinite(usageBytes) ||
    !Number.isFinite(quotaBytes) ||
    quotaBytes <= 0
  ) {
    return null;
  }
  const pct = (usageBytes / quotaBytes) * 100;
  return Math.max(0, Math.min(100, Number(pct.toFixed(2))));
}

export function formatStorageBytes(
  bytes: number | null | undefined,
  locale: 'id' | 'en' = 'id',
): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }
  const numberLocale = locale === 'en' ? 'en-US' : 'id-ID';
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
  const formatted = new Intl.NumberFormat(numberLocale, {
    minimumFractionDigits: value < 10 ? 2 : 1,
    maximumFractionDigits: value < 10 ? 2 : 1,
  }).format(value);
  return `${formatted} ${units[unitIdx]}`;
}

export function inspectLocalStorageUsage(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): { keysCount: number; totalBytes: number } {
  if (
    !storage ||
    typeof storage.length !== 'number' ||
    typeof storage.key !== 'function'
  ) {
    return { keysCount: 0, totalBytes: 0 };
  }

  let keysCount = 0;
  let totalBytes = 0;
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key) continue;
    keysCount += 1;
    const val = storage.getItem(key) ?? '';
    totalBytes += utf8Encoder.encode(key).length + utf8Encoder.encode(val).length;
  }
  return { keysCount, totalBytes };
}

export async function collectStorageDiagnostics(): Promise<StorageDiagnosticsSnapshot> {
  const [overview, bundle] = await Promise.all([
    localDatabaseService.getOverview(),
    localDatabaseService.exportFullBundle(),
  ]);

  const stores: StoreUsageSummary[] = [
    {
      key: 'employees',
      labelId: 'Data Induk Karyawan',
      labelEn: 'Employee Directory',
      recordCount: bundle.stores.employees.length,
      estimatedBytes: measureJsonByteLength(bundle.stores.employees),
    },
    {
      key: 'submissions',
      labelId: 'Riwayat Dokumen HRGA & Umum',
      labelEn: 'HRGA & General Documents',
      recordCount: bundle.stores.submissions.length,
      estimatedBytes: measureJsonByteLength(bundle.stores.submissions),
    },
    {
      key: 'kpiRecords',
      labelId: 'Penilaian & Record KPI',
      labelEn: 'KPI Evaluations & Records',
      recordCount: bundle.stores.kpiRecords.length,
      estimatedBytes: measureJsonByteLength(bundle.stores.kpiRecords),
    },
    {
      key: 'leaveRequests',
      labelId: 'Pengajuan Cuti',
      labelEn: 'Leave Requests',
      recordCount: bundle.stores.leaveRequests.length,
      estimatedBytes: measureJsonByteLength(bundle.stores.leaveRequests),
    },
    {
      key: 'letterNumberRegisters',
      labelId: 'Register Nomor Surat',
      labelEn: 'Letter Number Register',
      recordCount: bundle.stores.letterNumberRegisters.length,
      estimatedBytes: measureJsonByteLength(bundle.stores.letterNumberRegisters),
    },
    {
      key: 'kpiGeneral',
      labelId: 'Konfigurasi KPI Umum',
      labelEn: 'General KPI Configuration',
      recordCount: bundle.stores.kpiGeneral ? 1 : 0,
      estimatedBytes: measureJsonByteLength(bundle.stores.kpiGeneral),
    },
  ];

  const totalRecords = stores.reduce((sum, item) => sum + item.recordCount, 0);
  const totalEstimatedBytes = stores.reduce((sum, item) => sum + item.estimatedBytes, 0);

  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  let persisted: boolean | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.estimate === 'function') {
        const estimate = await navigator.storage.estimate();
        if (typeof estimate.usage === 'number') usageBytes = estimate.usage;
        if (typeof estimate.quota === 'number') quotaBytes = estimate.quota;
      }
    } catch {
      // Ignore storage estimate failure
    }
    try {
      if (typeof navigator.storage.persisted === 'function') {
        persisted = await navigator.storage.persisted();
      }
    } catch {
      // Ignore persisted check failure
    }
  }

  const cacheStorageSupported =
    typeof globalThis.caches !== 'undefined' &&
    typeof globalThis.caches.keys === 'function';
  const buckets: CacheBucketSummary[] = [];

  if (cacheStorageSupported) {
    try {
      const cacheNames = await globalThis.caches.keys();
      for (const name of cacheNames) {
        try {
          const cache = await globalThis.caches.open(name);
          const keys = await cache.keys();
          buckets.push({ name, entryCount: keys.length });
        } catch {
          buckets.push({ name, entryCount: 0 });
        }
      }
    } catch {
      // Ignore cache API read failures
    }
  }

  let serviceWorkerActive = false;
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      serviceWorkerActive = Boolean(navigator.serviceWorker.controller);
      if (!serviceWorkerActive && typeof navigator.serviceWorker.getRegistrations === 'function') {
        const regs = await navigator.serviceWorker.getRegistrations();
        serviceWorkerActive = regs.some((reg) => Boolean(reg.active));
      }
    } catch {
      serviceWorkerActive = false;
    }
  }

  const localUsage = inspectLocalStorageUsage();

  return {
    checkedAt: new Date().toISOString(),
    storageEngine: overview.storageEngine,
    quota: {
      usageBytes,
      quotaBytes,
      usagePercent: computeUsagePercent(usageBytes, quotaBytes),
      persisted,
    },
    database: {
      totalRecords,
      totalEstimatedBytes,
      stores,
    },
    caches: {
      cacheStorageSupported,
      totalEntries: buckets.reduce((sum, b) => sum + b.entryCount, 0),
      buckets,
      localStorageKeysCount: localUsage.keysCount,
      localStorageBytes: localUsage.totalBytes,
      serviceWorkerActive,
    },
  };
}

export async function clearApplicationCaches(): Promise<ClearCacheResult> {
  indonesiaRegionService.clearCache();

  let deletedCacheBuckets = 0;
  if (
    typeof globalThis.caches !== 'undefined' &&
    typeof globalThis.caches.keys === 'function'
  ) {
    try {
      const names = await globalThis.caches.keys();
      for (const name of names) {
        const deleted = await globalThis.caches.delete(name);
        if (deleted) {
          deletedCacheBuckets += 1;
        }
      }
    } catch {
      // Ignore cache deletion error
    }
  }

  return {
    deletedCacheBuckets,
    clearedMemoryRegionCache: true,
  };
}
