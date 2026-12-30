import {
  OUTSOURCING_EMPLOYEE_CATEGORY,
  employeeRecordV4Schema,
  type EmployeeAddress,
  type EmployeeDomicileAddress,
  type EmployeeGender,
  type EmployeeRecord,
  type EmployeeReligion,
  type MaritalStatus,
} from '../../data/schemas/employee-schema';
import { isValidDateOnly } from '../../lib/date-only';
import {
  formatProperAddressDetail,
  formatProperEmail,
  formatProperPersonName,
  formatProperPosition,
  formatProperRegionName,
  simplifyCityName,
  simplifyProvinceName,
} from './employee-proper-case';
import { normalizeNpwpToCanonical } from './npwp-format';
import { normalizeIndonesianPhoneToCanonical } from './phone-format';

const DEFAULT_OS_SEED_TIMESTAMP = '2026-12-29T00:00:00.000Z';

const RELIGION_MAP: Record<string, EmployeeReligion> = {
  MOSLEM: 'Islam',
  MUSLIM: 'Islam',
  ISLAM: 'Islam',
  CHRISTIAN: 'Kristen',
  KRISTEN: 'Kristen',
  PROTESTANT: 'Kristen',
  CATHOLIC: 'Katolik',
  KATOLIK: 'Katolik',
  BUDHIST: 'Buddha',
  BUDDHIST: 'Buddha',
  BUDDHA: 'Buddha',
  HINDU: 'Hindu',
  KONGHUCU: 'Konghucu',
  CONFUCIAN: 'Konghucu',
};

const MARITAL_MAP: Record<string, MaritalStatus> = {
  SINGLE: 'Belum Menikah',
  'BELUM MENIKAH': 'Belum Menikah',
  LAJANG: 'Belum Menikah',
  MARRIED: 'Menikah',
  MENIKAH: 'Menikah',
  KAWIN: 'Menikah',
  'CERAI HIDUP': 'Cerai Hidup',
  'CERAI MATI': 'Cerai Mati',
};

const PROVINCE_TYPO_MAP: Record<string, string> = {
  JATENG: 'Jawa Tengah',
  'JAWA TENGAH': 'Jawa Tengah',
  JAWABARAT: 'Jawa Barat',
  'JAWA BARAT': 'Jawa Barat',
  JABAR: 'Jawa Barat',
  JATIM: 'Jawa Timur',
  'JAWA TIMUR': 'Jawa Timur',
  DKI: 'DKI Jakarta',
  'DKI JAKARTA': 'DKI Jakarta',
  'SUMATERA SELATAN': 'Sumatera Selatan',
  'SUMATERA UTARA': 'Sumatera Utara',
  'SUMATERA BARAT': 'Sumatera Barat',
  'KEPULAUAN RIAU': 'Kepulauan Riau',
  RIAU: 'Riau',
  BANTEN: 'Banten',
  LAMPUNG: 'Lampung',
  'KALIMANTAN TIMUR': 'Kalimantan Timur',
  'KALIMANTAN SELATAN': 'Kalimantan Selatan',
  'SULAWESI UTARA': 'Sulawesi Utara',
  'SULAWESI TENGAH': 'Sulawesi Tengah',
  MALUKU: 'Maluku',
  'NUSA TENGGARA BARAT': 'Nusa Tenggara Barat',
};

const CITY_TYPO_MAP: Record<string, string> = {
  BANYUSIN: 'Banyuasin',
};

const CITY_TO_PROVINCE_FALLBACK: Record<string, string> = {
  'KOTA SEMARANG': 'Jawa Tengah',
  SEMARANG: 'Jawa Tengah',
  TEGAL: 'Jawa Tengah',
  'KOTA TEGAL': 'Jawa Tengah',
};

const KNOWN_TEGAL_PROVINCE_FIX = 'Jawa Tengah';

const SUPERVISOR_AREA_MATCHERS: ReadonlyArray<{
  keyword: string;
  employeeCode: string;
  fallbackId: string;
  fallbackName: string;
}> = [
  {
    keyword: 'AREA ALDY',
    employeeCode: '151250021',
    fallbackId: 'emp-151250021',
    fallbackName: 'Muhammad Aldy Purnama R',
  },
  {
    keyword: 'AREA HADDY',
    employeeCode: '151190003',
    fallbackId: 'emp-151190003',
    fallbackName: 'Haddy Pratama',
  },
  {
    keyword: 'AREA ARTHER',
    employeeCode: '151250024',
    fallbackId: 'emp-151250024',
    fallbackName: 'Arther Abneer Kasenda',
  },
  {
    keyword: 'AREA KATONI',
    employeeCode: '151160003',
    fallbackId: 'emp-151160003',
    fallbackName: 'Katoni',
  },
];

export interface OsCsvSupervisorLookup {
  id: string;
  employeeCode: string;
  fullName: string;
}

export interface ParseOsEmployeesOptions {
  timestamp?: string;
  existingEmployees?: readonly EmployeeRecord[];
}

export interface ParseOsEmployeesResult {
  records: EmployeeRecord[];
  anomalies: string[];
}

function cleanCell(value: string | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * RFC-4180 compliant comma-delimited CSV row parser (handles quoted fields containing commas).
 */
export function parseOsCsvRows(csvText: string): string[][] {
  const normalized = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }

    if (ch === ',') {
      currentRow.push(currentCell);
      currentCell = '';
      continue;
    }

    if (ch === '\r') {
      if (normalized[i + 1] === '\n') i += 1;
      currentRow.push(currentCell);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      continue;
    }

    if (ch === '\n') {
      currentRow.push(currentCell);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      continue;
    }

    currentCell += ch;
  }

  currentRow.push(currentCell);
  if (currentRow.some((cell) => cell.trim() !== '')) {
    rows.push(currentRow);
  }

  return rows;
}

export function parseOsCsvDateToIso(raw: string | undefined): string | undefined {
  const cleaned = cleanCell(raw);
  if (!cleaned) return undefined;

  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned) && isValidDateOnly(cleaned)) {
    return cleaned;
  }

  const slashMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const day = slashMatch[1].padStart(2, '0');
    const month = slashMatch[2].padStart(2, '0');
    const year = slashMatch[3];
    const iso = `${year}-${month}-${day}`;
    return isValidDateOnly(iso) ? iso : undefined;
  }

  return undefined;
}

export function parseBasicSalaryIdr(raw: string | undefined): number | undefined {
  const cleaned = cleanCell(raw);
  if (!cleaned) return undefined;
  const digits = cleaned.replace(/[^\d]/g, '');
  if (!digits) return undefined;
  const parsed = Number(digits);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return undefined;
  return parsed;
}

export function parseBankAccountNumber(raw: string | undefined): string | undefined {
  const cleaned = cleanCell(raw);
  if (!cleaned) return undefined;
  const digits = cleaned.replace(/\D/g, '');
  if (!digits || /^0+$/.test(digits) || digits.length < 5) return undefined;
  return digits;
}

export function normalizeOsNationalId(raw: string | undefined): {
  value: string;
  anomaly?: string;
} {
  const cleaned = cleanCell(raw);
  if (!cleaned) return { value: '' };
  if (/e\+/i.test(cleaned)) {
    return {
      value: '',
      anomaly: `NIK "${cleaned}" rusak oleh notasi ilmiah Excel dan dikosongkan.`,
    };
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length !== 16) {
    return {
      value: digits || cleaned,
      anomaly: `NIK "${digits || cleaned}" terdiri dari ${digits.length} digit (seharusnya 16 digit).`,
    };
  }
  return { value: digits };
}

export function normalizeOsEmail(raw: string | undefined): {
  value?: string;
  anomaly?: string;
} {
  const cleaned = cleanCell(raw);
  if (!cleaned) return {};
  const lowered = formatProperEmail(cleaned);
  if (lowered.endsWith('.cpm')) {
    const fixed = lowered.replace(/\.cpm$/i, '.com');
    return {
      value: fixed,
      anomaly: `Typo email "${cleaned}" diperbaiki ke "${fixed}".`,
    };
  }
  return { value: lowered };
}

export function normalizeOsTaxIdCity(raw: string | undefined): string | undefined {
  const cleaned = cleanCell(raw);
  if (!cleaned || cleaned === '-') return undefined;
  const upper = cleaned.toUpperCase();
  const mapped = CITY_TYPO_MAP[upper] ?? cleaned;
  const simplified = simplifyCityName(formatProperRegionName(mapped, { force: true }));
  return simplified || undefined;
}

function normalizeProvinceRaw(rawProvince: string, city: string): string {
  const cleaned = cleanCell(rawProvince).replace(/[.,;]+$/, '');
  const cityUpper = cleanCell(city).toUpperCase();

  // Fix known mislabeled row: Kab. Tegal is in Jawa Tengah, not Jawa Barat.
  if (cityUpper === 'TEGAL' || cityUpper === 'KAB. TEGAL' || cityUpper === 'KOTA TEGAL') {
    return KNOWN_TEGAL_PROVINCE_FIX;
  }

  if (cleaned) {
    const upper = cleaned.toUpperCase();
    const mapped = PROVINCE_TYPO_MAP[upper];
    if (mapped) return mapped;
    return simplifyProvinceName(formatProperRegionName(cleaned, { force: true }));
  }

  return CITY_TO_PROVINCE_FALLBACK[cityUpper] ?? '';
}

function padRtRw(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  return digits.padStart(3, '0');
}

function extractRtRw(raw: string): { rt: string; rw: string; stripped: string } {
  let text = raw;
  let rt = '';
  let rw = '';

  // Matches: "RT/RW. 005/014", "RT.RW. 001/005", "RT/RW 004/008"
  const pairMatch = text.match(
    /\bRT\s*[./]\s*RW\s*\.?\s*(\d{1,3})\s*[/,]\s*(\d{1,3})\b/i,
  );
  if (pairMatch) {
    rt = padRtRw(pairMatch[1]);
    rw = padRtRw(pairMatch[2]);
    text = text.replace(pairMatch[0], ' ');
    return { rt, rw, stripped: text };
  }

  // Matches: "RT 005 RW 002", "RT. 002 RW. 002", "RT. 001 RW, 003"
  const separateMatch = text.match(
    /\bRT\s*\.?\s*(\d{1,3})\s*[,/]?\s*RW\s*[.,]?\s*(\d{1,3})\b/i,
  );
  if (separateMatch) {
    rt = padRtRw(separateMatch[1]);
    rw = padRtRw(separateMatch[2]);
    text = text.replace(separateMatch[0], ' ');
    return { rt, rw, stripped: text };
  }

  return { rt, rw, stripped: text };
}

function normalizeVillageName(rawVillage: string): string {
  const cleaned = cleanCell(rawVillage);
  if (!cleaned) return '';
  return cleaned
    .split(/\s+/)
    .map((word) => {
      if (/^(?:I|II|III|IV|V|VI|VII|VIII|IX|X)$/i.test(word)) {
        return word.toUpperCase();
      }
      if (/^\d+$/.test(word)) return word;
      return formatProperRegionName(word, { force: true });
    })
    .join(' ');
}

export function parseOsIndonesianAddress(params: {
  rawAddress?: string;
  rawCity?: string;
  rawDistrict?: string;
  rawVillage?: string;
}): EmployeeAddress | undefined {
  const rawAddress = cleanCell(params.rawAddress);
  const rawCity = cleanCell(params.rawCity);
  const rawDistrict = cleanCell(params.rawDistrict);
  const rawVillage = cleanCell(params.rawVillage);

  if (!rawAddress && !rawCity && !rawDistrict && !rawVillage) {
    return undefined;
  }

  const cityMapped = CITY_TYPO_MAP[rawCity.toUpperCase()] ?? rawCity;
  const city = simplifyCityName(formatProperRegionName(cityMapped, { force: true }));
  const district = formatProperRegionName(rawDistrict, { force: true });
  const village = normalizeVillageName(rawVillage);

  // Extract province from trailing "PROV. ..." / "PROV ..."
  let workingAddress = rawAddress;
  let extractedProvince = '';
  const provMatch = workingAddress.match(/\bPROV(?:INSI)?\.?\s+([A-Za-z\s]+?)\s*$/i);
  if (provMatch) {
    extractedProvince = provMatch[1].trim();
    workingAddress = workingAddress.slice(0, provMatch.index).trim();
  }

  const province = normalizeProvinceRaw(extractedProvince, rawCity);

  // Strip trailing region tokens (KEL/DS/KEC/KAB/KOTA) before cleaning RT/RW
  workingAddress = workingAddress
    .replace(/\b(?:KEL(?:URAHAN)?\.?|DESA|DS\.?)\s+.*$/i, '')
    .replace(/\bKEC(?:AMATAN)?\.?\s+.*$/i, '')
    .replace(/\b(?:KAB(?:UPATEN)?\.?|KOTA)\s+.*$/i, '')
    .trim();

  const { rt, rw, stripped } = extractRtRw(workingAddress);
  const detailCleaned = stripped
    .replace(/[,;./\s-]+$/g, '')
    .replace(/^[,;./\s-]+/g, '')
    .replace(/\s+,/g, ',')
    .replace(/\s+/g, ' ')
    .trim();

  const detail = detailCleaned
    ? formatProperAddressDetail(detailCleaned, { force: true })
    : '';

  return {
    province,
    city,
    district,
    village,
    rt,
    rw,
    detail,
    postalCode: '',
  };
}

function areAddressesEqual(a?: EmployeeAddress, b?: EmployeeAddress): boolean {
  if (!a || !b) return false;
  return (
    a.province === b.province &&
    a.city === b.city &&
    a.district === b.district &&
    a.village === b.village &&
    a.rt === b.rt &&
    a.rw === b.rw &&
    a.detail === b.detail
  );
}

function mapGender(raw: string | undefined): EmployeeGender | undefined {
  const normalized = cleanCell(raw).toLowerCase();
  if (normalized === 'male' || normalized === 'laki-laki' || normalized === 'l') {
    return 'Laki-laki';
  }
  if (normalized === 'female' || normalized === 'perempuan' || normalized === 'p') {
    return 'Perempuan';
  }
  return undefined;
}

function mapReligion(raw: string | undefined): EmployeeReligion | undefined {
  const normalized = cleanCell(raw).toUpperCase();
  return normalized ? RELIGION_MAP[normalized] : undefined;
}

function mapMaritalStatus(raw: string | undefined): MaritalStatus | undefined {
  const normalized = cleanCell(raw).toUpperCase();
  return normalized ? MARITAL_MAP[normalized] : undefined;
}

export function resolveOsPositionAndOrg(
  rawPosition: string,
  existingEmployees: readonly OsCsvSupervisorLookup[] = [],
): {
  position: string;
  department: string;
  directSupervisorRoleCode?: string;
  directSupervisorPosition?: string;
  directSupervisorEmployeeId?: string;
  directSupervisorEmployeeCode?: string;
  directSupervisorName?: string;
} {
  const cleaned = cleanCell(rawPosition);
  const upper = cleaned.toUpperCase();

  if (upper === 'JANITOR HELPER') {
    return {
      position: 'Janitor Helper',
      department: 'HRGA',
      directSupervisorRoleCode: 'HRGA-SPV',
      directSupervisorPosition: 'HRGA SPV',
    };
  }

  if (upper === 'DISLOG HELPER') {
    return {
      position: 'Dislog Helper',
      department: 'Distribution Logistic',
      directSupervisorRoleCode: 'LOG-SPV',
      directSupervisorPosition: 'Distribution Logistic SPV',
    };
  }

  if (upper === 'TRUCK DRIVER') {
    return {
      position: 'Truck Driver',
      department: 'Distribution Logistic',
      directSupervisorRoleCode: 'LOG-SPV',
      directSupervisorPosition: 'Distribution Logistic SPV',
    };
  }

  const areaMatcher = SUPERVISOR_AREA_MATCHERS.find((item) => upper.includes(item.keyword));
  const formattedPosition = formatProperPosition(cleaned, { force: true });

  if (areaMatcher) {
    const matchedSupervisor = existingEmployees.find(
      (emp) => emp.employeeCode.trim() === areaMatcher.employeeCode,
    );
    return {
      position: formattedPosition,
      department: 'Sales',
      directSupervisorRoleCode: 'SLS-SPV',
      directSupervisorPosition: 'Sales Supervisor',
      directSupervisorEmployeeId: matchedSupervisor?.id ?? areaMatcher.fallbackId,
      directSupervisorEmployeeCode: matchedSupervisor?.employeeCode ?? areaMatcher.employeeCode,
      directSupervisorName: matchedSupervisor?.fullName ?? areaMatcher.fallbackName,
    };
  }

  return {
    position: formattedPosition,
    department: 'Sales',
    directSupervisorRoleCode: 'SLS-SPV',
    directSupervisorPosition: 'Sales Supervisor',
  };
}

export function parseOsEmployeesCsv(
  csvText: string,
  options: ParseOsEmployeesOptions = {},
): ParseOsEmployeesResult {
  const timestamp = options.timestamp ?? DEFAULT_OS_SEED_TIMESTAMP;
  const rows = parseOsCsvRows(csvText);
  const records: EmployeeRecord[] = [];
  const anomalies: string[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const rowNumber = cleanCell(row[0]);
    const employeeCode = cleanCell(row[1]);
    const fullName = formatProperPersonName(cleanCell(row[2]), { force: true });

    if (!/^\d+$/.test(rowNumber) || !employeeCode || !fullName) {
      continue;
    }

    const org = resolveOsPositionAndOrg(row[3] ?? '', options.existingEmployees);
    const gender = mapGender(row[5]);
    const birthPlaceRaw = cleanCell(row[6]);
    const birthPlace = birthPlaceRaw
      ? formatProperRegionName(birthPlaceRaw, { force: true })
      : undefined;
    const birthDate = parseOsCsvDateToIso(row[7]);
    const maritalStatus = mapMaritalStatus(row[8]);
    const religion = mapReligion(row[9]);
    const grade = cleanCell(row[10]) || undefined;

    const nikResult = normalizeOsNationalId(row[11]);
    if (nikResult.anomaly) {
      anomalies.push(`${employeeCode} (${fullName}): ${nikResult.anomaly}`);
    }

    const rawTaxId = cleanCell(row[12]);
    const taxId = rawTaxId ? normalizeNpwpToCanonical(rawTaxId) || undefined : undefined;
    const taxIdCity = normalizeOsTaxIdCity(row[13]);

    const domicileBase = parseOsIndonesianAddress({
      rawAddress: row[14],
      rawCity: row[15],
      rawDistrict: row[16],
      rawVillage: row[17],
    });

    const ktpAddress = parseOsIndonesianAddress({
      rawAddress: row[18],
      rawCity: row[19],
      rawDistrict: row[20],
      rawVillage: row[21],
    });

    const domicileAddress: EmployeeDomicileAddress | undefined = domicileBase
      ? {
          ...domicileBase,
          sameAsKtp: areAddressesEqual(domicileBase, ktpAddress),
        }
      : undefined;

    const rawPhone = cleanCell(row[22]);
    const whatsappNumber = rawPhone
      ? normalizeIndonesianPhoneToCanonical(rawPhone) || undefined
      : undefined;

    const emailResult = normalizeOsEmail(row[23]);
    if (emailResult.anomaly) {
      anomalies.push(`${employeeCode} (${fullName}): ${emailResult.anomaly}`);
    }

    const startDate = parseOsCsvDateToIso(row[24]);
    const bankAccountNumber = parseBankAccountNumber(row[25]);
    if (cleanCell(row[25]) === '0') {
      anomalies.push(
        `${employeeCode} (${fullName}): Nomor rekening bernilai "0" dan dikosongkan.`,
      );
    } else if (bankAccountNumber && bankAccountNumber.length === 12) {
      anomalies.push(
        `${employeeCode} (${fullName}): Nomor rekening "${bankAccountNumber}" hanya 12 digit (perlu cek angka 0 di depan).`,
      );
    }
    const basicSalary = parseBasicSalaryIdr(row[26]);

    const record = employeeRecordV4Schema.parse({
      id: `emp-${employeeCode}`,
      schemaVersion: 4,
      employeeCode,
      nationalId: nikResult.value,
      taxId,
      taxIdCity,
      bankAccountNumber,
      basicSalary,
      fullName,
      birthPlace,
      birthDate,
      gender,
      religion,
      grade,
      maritalStatus,
      whatsappNumber,
      email: emailResult.value,
      position: org.position,
      department: org.department,
      employmentStatus: 'kontrak',
      category: OUTSOURCING_EMPLOYEE_CATEGORY,
      isActive: true,
      joinDate: startDate,
      employmentStartDate: startDate,
      directSupervisorRoleCode: org.directSupervisorRoleCode,
      directSupervisorPosition: org.directSupervisorPosition,
      directSupervisorEmployeeId: org.directSupervisorEmployeeId,
      directSupervisorEmployeeCode: org.directSupervisorEmployeeCode,
      directSupervisorName: org.directSupervisorName,
      ktpAddress,
      domicileAddress,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    records.push(record);
  }

  return { records, anomalies };
}

function normalizeKey(value: string | undefined): string {
  return (value ?? '').trim().toLocaleLowerCase('id-ID');
}

function isGenericSalesAreaPosition(position: string | undefined): boolean {
  return /^sales\s+area\s+/i.test(cleanCell(position));
}

/**
 * Idempotently merges Outsourcing seed employees into an existing employee list:
 * - If an existing Organic record matches a seed OS record by non-empty NIK (e.g.
 *   Organic -> Outsourcing transition), it is updated in-place while preserving
 *   its system id, fingerId, taxId, educationLevel, original joinDate, city-specific
 *   position, emergencyContacts, and createdAt.
 * - If an existing record already belongs to Outsourcing or matches by id/employeeCode,
 *   it is kept untouched to preserve user edits.
 * - Missing OS records are appended with no duplicate id/employeeCode/nationalId.
 */
export function mergeOsSeedEmployees(
  existing: readonly EmployeeRecord[],
  seedRecords: readonly EmployeeRecord[],
): EmployeeRecord[] {
  const result = existing.map((item) => ({ ...item }));
  const indexById = new Map<string, number>();
  const indexByCode = new Map<string, number>();
  const indexByNik = new Map<string, number>();

  result.forEach((item, index) => {
    indexById.set(normalizeKey(item.id), index);
    if (item.employeeCode) {
      indexByCode.set(normalizeKey(item.employeeCode), index);
    }
    if (item.nationalId) {
      indexByNik.set(normalizeKey(item.nationalId), index);
    }
  });

  for (const seed of seedRecords) {
    if (normalizeKey(seed.category) !== normalizeKey(OUTSOURCING_EMPLOYEE_CATEGORY)) {
      continue;
    }

    const seedIdKey = normalizeKey(seed.id);
    const seedCodeKey = normalizeKey(seed.employeeCode);
    const seedNikKey = normalizeKey(seed.nationalId);

    const matchedIndex =
      indexById.get(seedIdKey) ??
      (seedCodeKey ? indexByCode.get(seedCodeKey) : undefined) ??
      (seedNikKey ? indexByNik.get(seedNikKey) : undefined);

    if (matchedIndex !== undefined) {
      const current = result[matchedIndex];
      const isAlreadyOutsourcing =
        normalizeKey(current.category) === normalizeKey(OUTSOURCING_EMPLOYEE_CATEGORY);

      if (!isAlreadyOutsourcing) {
        const oldCodeKey = normalizeKey(current.employeeCode);
        const keepExistingPosition =
          Boolean(current.position?.trim()) && isGenericSalesAreaPosition(seed.position);

        const sharedFields = {
          employeeCode: seed.employeeCode,
          grade: seed.grade ?? current.grade,
          category: OUTSOURCING_EMPLOYEE_CATEGORY,
          employmentStatus: 'kontrak' as const,
          isActive: current.isActive ?? true,
          maritalStatus: seed.maritalStatus ?? current.maritalStatus,
          taxId: current.taxId ?? seed.taxId,
          taxIdCity: seed.taxIdCity ?? current.taxIdCity,
          bankAccountNumber: seed.bankAccountNumber ?? current.bankAccountNumber,
          basicSalary: seed.basicSalary ?? current.basicSalary,
          joinDate: current.joinDate ?? seed.joinDate,
          employmentStartDate: seed.employmentStartDate ?? current.employmentStartDate,
          employmentEndDate: undefined,
          position: keepExistingPosition ? current.position : seed.position,
          department: seed.department || current.department,
          directSupervisorRoleCode:
            seed.directSupervisorRoleCode ?? current.directSupervisorRoleCode,
          directSupervisorPosition:
            seed.directSupervisorPosition ?? current.directSupervisorPosition,
          directSupervisorEmployeeId:
            seed.directSupervisorEmployeeId ?? current.directSupervisorEmployeeId,
          directSupervisorEmployeeCode:
            seed.directSupervisorEmployeeCode ?? current.directSupervisorEmployeeCode,
          directSupervisorName:
            seed.directSupervisorName ?? current.directSupervisorName,
          updatedAt: seed.updatedAt,
        };

        const merged: EmployeeRecord =
          current.schemaVersion === 2 || current.schemaVersion === 3
            ? {
                ...current,
                ...sharedFields,
                ktpAddress: seed.ktpAddress ?? current.ktpAddress,
                domicileAddress: seed.domicileAddress ?? current.domicileAddress,
              }
            : {
                ...current,
                ...sharedFields,
                ktpAddress: seed.ktpAddress ?? current.ktpAddress,
                domicileAddress: seed.domicileAddress ?? current.domicileAddress,
              };

        result[matchedIndex] = merged;
        if (oldCodeKey && oldCodeKey !== seedCodeKey) {
          indexByCode.delete(oldCodeKey);
        }
        if (seedCodeKey) {
          indexByCode.set(seedCodeKey, matchedIndex);
        }
      }
      continue;
    }

    const nextIndex = result.length;
    result.push({ ...seed });
    indexById.set(seedIdKey, nextIndex);
    if (seedCodeKey) {
      indexByCode.set(seedCodeKey, nextIndex);
    }
    if (seedNikKey) {
      indexByNik.set(seedNikKey, nextIndex);
    }
  }

  return result;
}
