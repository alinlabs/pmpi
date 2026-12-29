import { z } from 'zod';
import type {
  AddressCoordinates,
  EmployeeAddress,
} from '../../data/schemas/employee-schema';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  simplifyCityName,
  simplifyProvinceName,
} from './employee-proper-case';

export interface RegionItem {
  id: string;
  name: string;
  latitude?: number;
  longitude?: number;
}

const REGION_CACHE_PREFIX = 'my-pmpi:v1:region-cache:';
const KODEPOS_CACHE_KEY = `${REGION_CACHE_PREFIX}kodepos`;

const IBNUX_CDN_BASE_URL =
  'https://cdn.jsdelivr.net/gh/ibnux/data-indonesia@master';
const IBNUX_PAGES_BASE_URL = 'https://ibnux.github.io/data-indonesia';
const EMSIFA_BASE_URL = 'https://www.emsifa.com/api-wilayah-indonesia/api';
const KODEPOS_INDEX_URL =
  'https://cdn.jsdelivr.net/gh/cahyadsn/wilayah_kodepos@main/json/wilayah_kodepos.min.json';

const FETCH_TIMEOUT_MS = 8000;

const ibnuxItemSchema = z.object({
  id: z.union([z.string(), z.number()]).transform((val) => String(val).trim()),
  nama: z.string().transform((val) => val.trim()),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

const emsifaItemSchema = z.object({
  id: z.union([z.string(), z.number()]).transform((val) => String(val).trim()),
  name: z.string().transform((val) => val.trim()),
});

const regionItemListSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
  }),
);

const ibnuxListSchema = z.array(ibnuxItemSchema);
const emsifaListSchema = z.array(emsifaItemSchema);
const kodeposMapSchema = z.record(z.string(), z.string());

const SMALL_UPPER_WORDS = new Set(['di', 'ke', 'dari', 'dan', 'atau']);
const KEEP_UPPER_WORDS = new Set(['DKI', 'DI', 'DIY', 'NAD', 'NTB', 'NTT']);

export function toTitleCaseRegionName(rawName: string): string {
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  return cleaned
    .split(' ')
    .map((word, index) => {
      const upper = word.toUpperCase();
      if (KEEP_UPPER_WORDS.has(upper)) {
        return upper;
      }
      const lower = word.toLowerCase();
      if (index > 0 && SMALL_UPPER_WORDS.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function formatKemendagriVillageCode(rawId: string): string | null {
  const trimmed = rawId.trim();
  if (/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(trimmed)) {
    return trimmed;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length !== 10) {
    return null;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 10)}`;
}

export function parseCoordinateInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

export function formatCoordinatesLabel(coordinates?: AddressCoordinates | null): string {
  if (!coordinates) return '—';
  return `${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)}`;
}

export function formatAddressSummary(address?: Partial<EmployeeAddress> | null): string {
  if (!address) return 'Belum dilengkapi';
  const rt = address.rt?.trim() ?? '';
  const rw = address.rw?.trim() ?? '';
  const rtrw =
    rt && rw
      ? `RT ${rt.padStart(3, '0')}/RW ${rw.padStart(3, '0')}`
      : rt
        ? `RT ${rt.padStart(3, '0')}`
        : rw
          ? `RW ${rw.padStart(3, '0')}`
          : '';
  const parts = [
    address.detail,
    rtrw,
    address.village,
    address.district,
    address.city ? simplifyCityName(address.city) : undefined,
    address.province ? simplifyProvinceName(address.province) : undefined,
    address.postalCode,
  ]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part && part.length > 0));
  return parts.length > 0 ? parts.join(', ') : 'Belum dilengkapi';
}

function hasValidNonZeroCoords(lat?: number, lng?: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (Math.abs(lat) > 0.0001 || Math.abs(lng) > 0.0001) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

async function fetchJsonWithTimeout(url: string, fetcher: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetcher(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeIbnuxList(
  payload: unknown,
  transformName?: (name: string) => string,
): RegionItem[] {
  const parsed = ibnuxListSchema.parse(payload);
  return parsed
    .filter((item) => item.id.length > 0 && item.nama.length > 0)
    .map((item) => {
      const result: RegionItem = {
        id: item.id,
        name: transformName ? transformName(item.nama) : item.nama,
      };
      if (hasValidNonZeroCoords(item.latitude, item.longitude)) {
        result.latitude = item.latitude;
        result.longitude = item.longitude;
      }
      return result;
    });
}

export function normalizeEmsifaList(
  payload: unknown,
  transformName?: (name: string) => string,
): RegionItem[] {
  const parsed = emsifaListSchema.parse(payload);
  return parsed
    .filter((item) => item.id.length > 0 && item.name.length > 0)
    .map((item) => {
      const titleName = toTitleCaseRegionName(item.name);
      return {
        id: item.id,
        name: transformName ? transformName(titleName) : titleName,
      };
    });
}

const regionCache = new Map<string, Promise<RegionItem[]>>();
let kodeposCachePromise: Promise<Record<string, string>> | null = null;

function readPersistedRegionList(
  cacheKey: string,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): RegionItem[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(`${REGION_CACHE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = regionItemListSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writePersistedRegionList(
  cacheKey: string,
  items: readonly RegionItem[],
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(`${REGION_CACHE_PREFIX}${cacheKey}`, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors for optional offline cache
  }
}

function readPersistedKodeposIndex(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): Record<string, string> | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(KODEPOS_CACHE_KEY);
    if (!raw) return null;
    const parsed = kodeposMapSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writePersistedKodeposIndex(
  index: Record<string, string>,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(KODEPOS_CACHE_KEY, JSON.stringify(index));
  } catch {
    // Ignore storage quota errors for optional large postal-code index
  }
}

function clearPersistedRegionCaches(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): void {
  if (!storage || typeof storage.length !== 'number' || typeof storage.key !== 'function') {
    return;
  }
  const keysToRemove: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key && key.startsWith(REGION_CACHE_PREFIX)) {
      keysToRemove.push(key);
    }
  }
  for (const key of keysToRemove) {
    storage.removeItem(key);
  }
}

function sanitizeParentId(parentId: string): string {
  const cleaned = parentId.trim().replace(/[^0-9]/g, '');
  if (!cleaned) {
    throw new Error('Kode wilayah tidak valid.');
  }
  return cleaned;
}

async function loadCachedRegionLevel(
  cacheKey: string,
  ibnuxPath: string,
  emsifaUrl: string,
  fetcher: typeof fetch = fetch,
  transformName?: (name: string) => string,
): Promise<RegionItem[]> {
  const existing = regionCache.get(cacheKey);
  if (existing && fetcher === fetch) {
    return existing;
  }

  const task = (async () => {
    const isNavigatorOffline =
      fetcher === fetch &&
      typeof navigator !== 'undefined' &&
      navigator.onLine === false;

    if (isNavigatorOffline) {
      const offlineCached = readPersistedRegionList(cacheKey);
      if (offlineCached) {
        return offlineCached;
      }
    }

    try {
      let result: RegionItem[];
      try {
        const rawCdn = await fetchJsonWithTimeout(`${IBNUX_CDN_BASE_URL}${ibnuxPath}`, fetcher);
        result = normalizeIbnuxList(rawCdn, transformName);
      } catch {
        try {
          const rawPages = await fetchJsonWithTimeout(
            `${IBNUX_PAGES_BASE_URL}${ibnuxPath}`,
            fetcher,
          );
          result = normalizeIbnuxList(rawPages, transformName);
        } catch {
          const rawFallback = await fetchJsonWithTimeout(emsifaUrl, fetcher);
          result = normalizeEmsifaList(rawFallback, transformName);
        }
      }

      if (fetcher === fetch) {
        writePersistedRegionList(cacheKey, result);
      }
      return result;
    } catch (error) {
      if (fetcher === fetch) {
        const offlineFallback = readPersistedRegionList(cacheKey);
        if (offlineFallback) {
          return offlineFallback;
        }
      }
      throw error;
    }
  })().catch((error) => {
    if (fetcher === fetch) {
      regionCache.delete(cacheKey);
    }
    throw error;
  });

  if (fetcher === fetch) {
    regionCache.set(cacheKey, task);
  }

  return task;
}

async function loadKodeposIndex(
  fetcher: typeof fetch = fetch,
): Promise<Record<string, string>> {
  if (kodeposCachePromise && fetcher === fetch) {
    return kodeposCachePromise;
  }

  const task = (async () => {
    const isNavigatorOffline =
      fetcher === fetch &&
      typeof navigator !== 'undefined' &&
      navigator.onLine === false;

    if (isNavigatorOffline) {
      const offlineCached = readPersistedKodeposIndex();
      if (offlineCached) {
        return offlineCached;
      }
    }

    try {
      const raw = await fetchJsonWithTimeout(KODEPOS_INDEX_URL, fetcher);
      const parsed = kodeposMapSchema.parse(raw);
      if (fetcher === fetch) {
        writePersistedKodeposIndex(parsed);
      }
      return parsed;
    } catch (error) {
      if (fetcher === fetch) {
        const offlineFallback = readPersistedKodeposIndex();
        if (offlineFallback) {
          return offlineFallback;
        }
      }
      throw error;
    }
  })().catch((error) => {
    if (fetcher === fetch) {
      kodeposCachePromise = null;
    }
    throw error;
  });

  if (fetcher === fetch) {
    kodeposCachePromise = task;
  }

  return task;
}

export const indonesiaRegionService = {
  clearCache() {
    regionCache.clear();
    kodeposCachePromise = null;
    clearPersistedRegionCaches();
  },

  async listProvinces(fetcher: typeof fetch = fetch): Promise<RegionItem[]> {
    return loadCachedRegionLevel(
      'provinces',
      '/provinsi.json',
      `${EMSIFA_BASE_URL}/provinces.json`,
      fetcher,
      simplifyProvinceName,
    );
  },

  async listCities(provinceId: string, fetcher: typeof fetch = fetch): Promise<RegionItem[]> {
    const safeId = sanitizeParentId(provinceId);
    return loadCachedRegionLevel(
      `cities:${safeId}`,
      `/kabupaten/${safeId}.json`,
      `${EMSIFA_BASE_URL}/regencies/${safeId}.json`,
      fetcher,
      simplifyCityName,
    );
  },

  async listDistricts(cityId: string, fetcher: typeof fetch = fetch): Promise<RegionItem[]> {
    const safeId = sanitizeParentId(cityId);
    return loadCachedRegionLevel(
      `districts:${safeId}`,
      `/kecamatan/${safeId}.json`,
      `${EMSIFA_BASE_URL}/districts/${safeId}.json`,
      fetcher,
    );
  },

  async listVillages(districtId: string, fetcher: typeof fetch = fetch): Promise<RegionItem[]> {
    const safeId = sanitizeParentId(districtId);
    return loadCachedRegionLevel(
      `villages:${safeId}`,
      `/kelurahan/${safeId}.json`,
      `${EMSIFA_BASE_URL}/villages/${safeId}.json`,
      fetcher,
    );
  },

  async lookupPostalCode(
    villageId: string,
    fetcher: typeof fetch = fetch,
  ): Promise<string | null> {
    const dotCode = formatKemendagriVillageCode(villageId);
    if (!dotCode) return null;
    try {
      const index = await loadKodeposIndex(fetcher);
      const match = index[dotCode];
      return match && /^\d{5}$/.test(match) ? match : null;
    } catch {
      return null;
    }
  },
};
