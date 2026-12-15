import {
  simplifyCityName,
  simplifyProvinceName,
} from './employee-proper-case';
import type { RegionItem } from './indonesia-region-service';

export function normalizeRegionLookupKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\./g, ' ')
    .replace(/[-/]/g, ' ')
    .replace(/\s+/g, ' ');
}

function stripRegionPrefix(normalizedKey: string, prefixes: readonly string[]): string {
  let current = normalizedKey;
  for (const prefix of prefixes) {
    if (current.startsWith(`${prefix} `)) {
      current = current.slice(prefix.length + 1).trim();
    }
  }
  return current;
}

function compactAlphanumericKey(key: string): string {
  return key.replace(/\s+/g, '');
}

const PROVINCE_ALIASES: Record<string, string> = {
  jakarta: 'dki jakarta',
  'dki jakarta': 'dki jakarta',
  yogyakarta: 'diy yogyakarta',
  jogjakarta: 'diy yogyakarta',
  'di yogyakarta': 'diy yogyakarta',
  'diy yogyakarta': 'diy yogyakarta',
  'bangka belitung': 'kepulauan bangka belitung',
  'kep bangka belitung': 'kepulauan bangka belitung',
  'kepulauan riau': 'kepulauan riau',
  'kep riau': 'kepulauan riau',
  nad: 'aceh',
  'nanggroe aceh darussalam': 'aceh',
};

export function findMatchingProvince(
  rawProvince: string,
  provinces: readonly RegionItem[],
): RegionItem | null {
  const simplified = simplifyProvinceName(rawProvince);
  const key = normalizeRegionLookupKey(simplified || rawProvince);
  if (!key) return null;

  const aliased = PROVINCE_ALIASES[key] ?? key;

  for (const item of provinces) {
    const itemKey = normalizeRegionLookupKey(item.name);
    if (itemKey === key || itemKey === aliased) {
      return item;
    }
  }

  for (const item of provinces) {
    const itemKey = normalizeRegionLookupKey(item.name);
    if (compactAlphanumericKey(itemKey) === compactAlphanumericKey(aliased)) {
      return item;
    }
  }

  return null;
}

const CITY_PREFIXES = ['kota administrasi', 'kabupaten administrasi', 'kota adm', 'kab adm', 'kabupaten', 'kab', 'kota'];

export function findMatchingCity(
  rawCity: string,
  cities: readonly RegionItem[],
): RegionItem | null {
  const simplified = simplifyCityName(rawCity);
  const key = normalizeRegionLookupKey(simplified || rawCity);
  if (!key) return null;

  for (const item of cities) {
    if (normalizeRegionLookupKey(item.name) === key) {
      return item;
    }
  }

  const wantsKota = key.startsWith('kota ');
  const wantsKab = key.startsWith('kab ') || key.startsWith('kabupaten ');
  const bareInput = stripRegionPrefix(key, CITY_PREFIXES);
  if (!bareInput) return null;

  const bareMatches = cities.filter((item) => {
    const itemKey = normalizeRegionLookupKey(item.name);
    const bareItem = stripRegionPrefix(itemKey, CITY_PREFIXES);
    return (
      bareItem === bareInput ||
      compactAlphanumericKey(bareItem) === compactAlphanumericKey(bareInput)
    );
  });

  if (bareMatches.length === 0) {
    if (bareInput.includes('kep') && bareInput.includes('seribu')) {
      return (
        cities.find((item) => {
          const itemKey = normalizeRegionLookupKey(item.name);
          return itemKey.includes('kep') && itemKey.includes('seribu');
        }) ?? null
      );
    }
    return null;
  }

  if (bareMatches.length === 1) {
    return bareMatches[0];
  }

  if (wantsKota) {
    return (
      bareMatches.find((item) =>
        normalizeRegionLookupKey(item.name).startsWith('kota '),
      ) ?? bareMatches[0]
    );
  }

  if (wantsKab || (!wantsKota && bareMatches.length > 1)) {
    return (
      bareMatches.find((item) => {
        const itemKey = normalizeRegionLookupKey(item.name);
        return itemKey.startsWith('kab ') || itemKey.startsWith('kabupaten ');
      }) ?? bareMatches[0]
    );
  }

  return bareMatches[0];
}

const DISTRICT_PREFIXES = ['kecamatan', 'kec'];
const VILLAGE_PREFIXES = ['kelurahan', 'kel', 'desa'];

function findMatchingSubRegion(
  rawName: string,
  items: readonly RegionItem[],
  prefixes: readonly string[],
): RegionItem | null {
  const rawKey = normalizeRegionLookupKey(rawName);
  if (!rawKey) return null;
  const bareInput = stripRegionPrefix(rawKey, prefixes);

  for (const item of items) {
    const itemKey = normalizeRegionLookupKey(item.name);
    const bareItem = stripRegionPrefix(itemKey, prefixes);
    if (itemKey === rawKey || bareItem === bareInput) {
      return item;
    }
  }

  const compactInput = compactAlphanumericKey(bareInput);
  for (const item of items) {
    const itemKey = normalizeRegionLookupKey(item.name);
    const bareItem = stripRegionPrefix(itemKey, prefixes);
    if (compactAlphanumericKey(bareItem) === compactInput) {
      return item;
    }
  }

  return null;
}

export function findMatchingDistrict(
  rawDistrict: string,
  districts: readonly RegionItem[],
): RegionItem | null {
  return findMatchingSubRegion(rawDistrict, districts, DISTRICT_PREFIXES);
}

export function findMatchingVillage(
  rawVillage: string,
  villages: readonly RegionItem[],
): RegionItem | null {
  return findMatchingSubRegion(rawVillage, villages, VILLAGE_PREFIXES);
}

const CITY_KEYWORD_PROVINCE_HINTS: ReadonlyArray<{
  keywords: readonly string[];
  provinceId: string;
}> = [
  {
    keywords: ['jakarta', 'kepulauan seribu', 'kep seribu'],
    provinceId: '31',
  },
  {
    keywords: [
      'bandung',
      'bekasi',
      'bogor',
      'depok',
      'cimahi',
      'sukabumi',
      'cianjur',
      'garut',
      'tasikmalaya',
      'ciamis',
      'kuningan',
      'cirebon',
      'majalengka',
      'sumedang',
      'indramayu',
      'subang',
      'purwakarta',
      'karawang',
      'banjar',
      'pangandaran',
    ],
    provinceId: '32',
  },
  {
    keywords: ['tangerang', 'serang', 'cilegon', 'lebak', 'pandeglang'],
    provinceId: '36',
  },
  {
    keywords: [
      'semarang',
      'surakarta',
      'solo',
      'magelang',
      'salatiga',
      'pekalongan',
      'tegal',
      'wonosobo',
      'banyumas',
      'purwokerto',
      'cilacap',
      'kebumen',
      'purworejo',
      'temanggung',
      'kendal',
      'batang',
      'pemalang',
      'brebes',
      'klaten',
      'boyolali',
      'sragen',
      'karanganyar',
      'wonogiri',
      'sukoharjo',
      'demak',
      'kudus',
      'jepara',
      'pati',
      'rembang',
      'blora',
      'grobogan',
      'banjarnegara',
      'purbalingga',
    ],
    provinceId: '33',
  },
  {
    keywords: ['yogyakarta', 'jogjakarta', 'sleman', 'bantul', 'gunungkidul', 'kulon progo'],
    provinceId: '34',
  },
  {
    keywords: [
      'surabaya',
      'malang',
      'sidoarjo',
      'gresik',
      'mojokerto',
      'pasuruan',
      'probolinggo',
      'blitar',
      'kediri',
      'madiun',
      'batu',
      'ngawi',
      'jombang',
      'lamongan',
      'tuban',
      'bojonegoro',
      'banyuwangi',
      'jember',
      'lumajang',
      'bondowoso',
      'situbondo',
      'tulungagung',
      'trenggalek',
      'ponorogo',
      'pacitan',
      'magetan',
      'nganjuk',
      'bangkalan',
      'sampang',
      'pamekasan',
      'sumenep',
    ],
    provinceId: '35',
  },
  {
    keywords: ['lampung', 'metro', 'kalianda'],
    provinceId: '18',
  },
  {
    keywords: ['makassar', 'parepare', 'palopo', 'gowa', 'maros'],
    provinceId: '73',
  },
  {
    keywords: ['medan', 'binjai', 'deli serdang', 'pematangsiantar'],
    provinceId: '12',
  },
  {
    keywords: ['denpasar', 'badung', 'gianyar', 'tabanan', 'buleleng'],
    provinceId: '51',
  },
];

export function getCandidateProvinceIdsForCity(
  rawCity: string,
  provinces: readonly RegionItem[],
): string[] {
  const bareInput = stripRegionPrefix(
    normalizeRegionLookupKey(simplifyCityName(rawCity) || rawCity),
    CITY_PREFIXES,
  );
  if (!bareInput) return [];

  const availableIds = new Set(provinces.map((p) => p.id));
  const prioritized: string[] = [];

  for (const entry of CITY_KEYWORD_PROVINCE_HINTS) {
    if (
      availableIds.has(entry.provinceId) &&
      entry.keywords.some((kw) => bareInput.includes(kw)) &&
      !prioritized.includes(entry.provinceId)
    ) {
      prioritized.push(entry.provinceId);
    }
  }

  for (const province of provinces) {
    if (!prioritized.includes(province.id)) {
      prioritized.push(province.id);
    }
  }

  return prioritized;
}
