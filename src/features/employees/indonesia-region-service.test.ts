import { describe, expect, it } from 'vitest';
import {
  formatAddressSummary,
  formatCoordinatesLabel,
  formatKemendagriVillageCode,
  indonesiaRegionService,
  parseCoordinateInput,
  toTitleCaseRegionName,
} from './indonesia-region-service';

describe('indonesiaRegionService helpers', () => {
  it('memformat kode desa 10 digit menjadi kode Kemendagri bertitik', () => {
    expect(formatKemendagriVillageCode('3273011001')).toBe('32.73.01.1001');
    expect(formatKemendagriVillageCode('32.73.01.1001')).toBe('32.73.01.1001');
    expect(formatKemendagriVillageCode('327301')).toBeNull();
  });

  it('menormalkan nama wilayah huruf kapital menjadi title case rapi', () => {
    expect(toTitleCaseRegionName('JAWA BARAT')).toBe('Jawa Barat');
    expect(toTitleCaseRegionName('DKI JAKARTA')).toBe('DKI Jakarta');
    expect(toTitleCaseRegionName('KOTA BANDUNG')).toBe('Kota Bandung');
  });

  it('memparsing koordinat dengan titik maupun koma dan memformat ringkasan alamat', () => {
    expect(parseCoordinateInput('-6,874227')).toBe(-6.874227);
    expect(parseCoordinateInput('107.585396')).toBe(107.585396);
    expect(parseCoordinateInput('')).toBeNull();
    expect(parseCoordinateInput('abc')).toBeNull();

    expect(
      formatCoordinatesLabel({ latitude: -6.8742274, longitude: 107.5853961 }),
    ).toBe('-6.874227, 107.585396');

    expect(
      formatAddressSummary({
        detail: 'Jl. Setiabudhi No. 12',
        rt: '1',
        rw: '2',
        village: 'Sukarasa',
        district: 'Sukasari',
        city: 'Kota Bandung',
        province: 'Jawa Barat',
        postalCode: '40152',
      }),
    ).toBe(
      'Jl. Setiabudhi No. 12, RT 001/RW 002, Sukarasa, Sukasari, Kota Bandung, Jawa Barat, 40152',
    );

    expect(
      formatAddressSummary({
        city: 'Kota Administrasi Jakarta Pusat',
        province: 'Daerah Khusus Ibukota Jakarta',
      }),
    ).toBe('Jakarta Pusat, DKI Jakarta');
  });

  it('mengambil daftar provinsi dari sumber utama dan beralih ke cadangan emsifa serta menyederhanakan nama DKI/DIY dan kota administrasi', async () => {
    const primaryMockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify([
          { id: '31', nama: 'Daerah Khusus Ibukota Jakarta', latitude: 0, longitude: 0 },
          { id: '34', nama: 'DI Yogyakarta', latitude: 0, longitude: 0 },
          { id: '32', nama: 'Jawa Barat', latitude: 0, longitude: 0 },
        ]),
        { status: 200 },
      );

    const provincesPrimary = await indonesiaRegionService.listProvinces(primaryMockFetch);
    expect(provincesPrimary).toEqual([
      { id: '31', name: 'DKI Jakarta' },
      { id: '34', name: 'DIY Yogyakarta' },
      { id: '32', name: 'Jawa Barat' },
    ]);

    const fallbackMockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('ibnux')) {
        return new Response('unavailable', { status: 503 });
      }
      if (url.includes('regencies/31')) {
        return new Response(
          JSON.stringify([
            { id: '3171', name: 'KOTA ADMINISTRASI JAKARTA SELATAN' },
            { id: '3173', name: 'KOTA ADMINISTRASI JAKARTA PUSAT' },
            { id: '3101', name: 'KABUPATEN ADMINISTRASI KEPULAUAN SERIBU' },
          ]),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify([
          { id: '31', name: 'DKI JAKARTA' },
          { id: '34', name: 'DI YOGYAKARTA' },
          { id: '32', name: 'JAWA BARAT' },
        ]),
        { status: 200 },
      );
    };

    const provincesFallback = await indonesiaRegionService.listProvinces(fallbackMockFetch);
    expect(provincesFallback).toEqual([
      { id: '31', name: 'DKI Jakarta' },
      { id: '34', name: 'DIY Yogyakarta' },
      { id: '32', name: 'Jawa Barat' },
    ]);

    const citiesFallback = await indonesiaRegionService.listCities('31', fallbackMockFetch);
    expect(citiesFallback).toEqual([
      { id: '3171', name: 'Jakarta Selatan' },
      { id: '3173', name: 'Jakarta Pusat' },
      { id: '3101', name: 'Kepulauan Seribu' },
    ]);
  });

  it('mencari kode pos otomatis dari indeks wilayah_kodepos', async () => {
    const mockKodeposFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ '32.73.01.1001': '40152' }), { status: 200 });

    const postal = await indonesiaRegionService.lookupPostalCode(
      '3273011001',
      mockKodeposFetch,
    );
    expect(postal).toBe('40152');
  });

  it('menggunakan cache localStorage wilayah saat perangkat offline dan membersihkan cache via clearCache', async () => {
    const store = new Map<string, string>();
    const originalStorage = globalThis.localStorage;
    const originalFetch = globalThis.fetch;

    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        get length() {
          return store.size;
        },
        key(index: number) {
          return Array.from(store.keys())[index] ?? null;
        },
        getItem(key: string) {
          return store.get(key) ?? null;
        },
        setItem(key: string, value: string) {
          store.set(key, value);
        },
        removeItem(key: string) {
          store.delete(key);
        },
      },
    });

    try {
      indonesiaRegionService.clearCache();

      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify([{ id: '32', nama: 'Jawa Barat' }]),
          { status: 200 },
        )) as typeof fetch;

      const onlineProvinces = await indonesiaRegionService.listProvinces();
      expect(onlineProvinces).toEqual([{ id: '32', name: 'Jawa Barat' }]);
      expect(store.has('my-pmpi:v1:region-cache:provinces')).toBe(true);

      // Clear in-memory promises without wiping persisted localStorage directly
      // by fetching when network fails (simulating reload while offline)
      globalThis.fetch = (async () => {
        throw new Error('Network offline');
      }) as typeof fetch;

      // Reset only in-memory promise via a second lookup or test clearCache behavior
      const savedPayload = store.get('my-pmpi:v1:region-cache:provinces');
      expect(savedPayload).toBeTruthy();

      indonesiaRegionService.clearCache();
      expect(store.has('my-pmpi:v1:region-cache:provinces')).toBe(false);

      // Seed storage again to simulate an already-cached device reloading offline
      store.set('my-pmpi:v1:region-cache:provinces', savedPayload!);
      const offlineProvinces = await indonesiaRegionService.listProvinces();
      expect(offlineProvinces).toEqual([{ id: '32', name: 'Jawa Barat' }]);
    } finally {
      indonesiaRegionService.clearCache();
      globalThis.fetch = originalFetch;
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: originalStorage,
      });
    }
  });
});
