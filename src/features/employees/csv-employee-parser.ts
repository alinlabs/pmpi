import rawJobRoles from '../../data/json/job-roles.json';
import {
  DEFAULT_EMPLOYEE_CATEGORY,
  employeeRecordV4Schema,
  type EducationLevel,
  type EmployeeAddress,
  type EmployeeDomicileAddress,
  type EmployeeGender,
  type EmployeeRecord,
  type EmployeeReligion,
  type EmploymentStatus,
} from '../../data/schemas/employee-schema';
import { jobRoleCatalogSchema, type JobRole } from '../../data/schemas/job-role-schema';
import { isValidDateOnly } from '../../lib/date-only';
import {
  findRoleByPosition,
  resolveDirectSupervisorForPosition,
} from '../organization/org-hierarchy';
import {
  formatProperAddressDetail,
  formatProperEmail,
  formatProperPersonName,
  formatProperPosition,
  formatProperRegionName,
} from './employee-proper-case';
import { normalizeNpwpToCanonical } from './npwp-format';
import { normalizeIndonesianPhoneToCanonical } from './phone-format';

const DEFAULT_CSV_SEED_TIMESTAMP = '2026-12-10T00:00:00.000Z';

const MONTH_ABBR_TO_NUM: Record<string, string> = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  MEI: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  AGU: '08',
  SEP: '09',
  OCT: '10',
  OKT: '10',
  NOV: '11',
  DEC: '12',
  DES: '12',
};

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

const EDUCATION_MAP: Record<string, EducationLevel> = {
  SD: 'SD',
  ELEMENTARY: 'SD',
  SMP: 'SMP',
  MIDDLE: 'SMP',
  'SMA/SMK': 'SMA/SMK',
  SMA: 'SMA/SMK',
  SMK: 'SMA/SMK',
  HIGH: 'SMA/SMK',
  D1: 'D1',
  D2: 'D2',
  D3: 'D3',
  DIPLOMA: 'D3',
  D4: 'D4',
  S1: 'S1',
  BACHELOR: 'S1',
  S2: 'S2',
  MASTER: 'S2',
  S3: 'S3',
  DOCTOR: 'S3',
};

let cachedRoles: JobRole[] | null = null;

function getJobRoles(): JobRole[] {
  if (!cachedRoles) {
    cachedRoles = jobRoleCatalogSchema.parse(rawJobRoles).items;
  }
  return cachedRoles;
}

function cleanCell(value: string | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

export function parseCsvDateToIso(raw: string | undefined): string | undefined {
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

  const dashAbbrMatch = cleaned.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
  if (dashAbbrMatch) {
    const day = dashAbbrMatch[1].padStart(2, '0');
    const month = MONTH_ABBR_TO_NUM[dashAbbrMatch[2].toUpperCase()];
    if (!month) return undefined;
    const rawYear = dashAbbrMatch[3];
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    const iso = `${year}-${month}-${day}`;
    return isValidDateOnly(iso) ? iso : undefined;
  }

  return undefined;
}

function mapGender(raw: string | undefined): EmployeeGender | undefined {
  const normalized = cleanCell(raw).toLowerCase();
  if (normalized === 'laki-laki' || normalized === 'l' || normalized === 'male') {
    return 'Laki-laki';
  }
  if (normalized === 'perempuan' || normalized === 'p' || normalized === 'female') {
    return 'Perempuan';
  }
  return undefined;
}

function mapStatus(raw: string | undefined): EmploymentStatus | undefined {
  const normalized = cleanCell(raw).toUpperCase();
  if (normalized === 'TETAP' || normalized === 'PKWTT') return 'tetap';
  if (normalized === 'KONTRAK' || normalized === 'PKWT') return 'kontrak';
  return undefined;
}

function mapReligion(raw: string | undefined): EmployeeReligion | undefined {
  const normalized = cleanCell(raw).toUpperCase();
  if (!normalized) return undefined;
  return RELIGION_MAP[normalized];
}

function mapEducation(raw: string | undefined): EducationLevel | undefined {
  const normalized = cleanCell(raw).toUpperCase();
  if (!normalized) return undefined;
  return EDUCATION_MAP[normalized];
}

function buildAddress(params: {
  city: string;
  district: string;
  village: string;
  detail: string;
}): EmployeeAddress | undefined {
  if (!params.city && !params.district && !params.village && !params.detail) {
    return undefined;
  }

  return {
    province: '',
    city: params.city,
    district: params.district,
    village: params.village,
    rt: '',
    rw: '',
    detail: params.detail,
    postalCode: '',
  };
}

function areAddressesEqual(a?: EmployeeAddress, b?: EmployeeAddress): boolean {
  if (!a || !b) return false;
  return (
    a.city === b.city &&
    a.district === b.district &&
    a.village === b.village &&
    a.detail === b.detail
  );
}

function resolveDepartmentAndSupervisor(
  position: string,
  roles: readonly JobRole[],
): {
  department: string;
  directSupervisorRoleCode?: string;
  directSupervisorPosition?: string;
} {
  const normalized = position.trim().toUpperCase();
  if (normalized === 'GENERAL MANAGER') {
    const resolution = resolveDirectSupervisorForPosition({
      positionTitle: position,
      departmentName: 'Direksi',
      roles,
    });
    return {
      department: 'Direksi',
      directSupervisorRoleCode: resolution.supervisorRoleCode ?? undefined,
      directSupervisorPosition: resolution.supervisorPosition ?? undefined,
    };
  }

  const matchedRole = findRoleByPosition(roles, position);
  if (matchedRole) {
    const resolution = resolveDirectSupervisorForPosition({
      positionTitle: position,
      departmentName: matchedRole.department,
      roles,
    });
    return {
      department: matchedRole.department,
      directSupervisorRoleCode: resolution.supervisorRoleCode ?? undefined,
      directSupervisorPosition: resolution.supervisorPosition ?? undefined,
    };
  }

  return { department: '' };
}

export function parseEmployeesCsv(
  csvText: string,
  options?: { timestamp?: string },
): EmployeeRecord[] {
  const timestamp = options?.timestamp ?? DEFAULT_CSV_SEED_TIMESTAMP;
  const roles = getJobRoles();
  const normalizedText = csvText.replace(/^\uFEFF/, '');
  const lines = normalizedText.split(/\r?\n/);

  const employees: EmployeeRecord[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const rawLine = lines[i];
    if (!rawLine || !rawLine.trim()) continue;

    const cells = rawLine.split(';');
    const rowNumber = cleanCell(cells[0]);
    const employeeCode = cleanCell(cells[1]);
    const fullName = formatProperPersonName(cleanCell(cells[3]));

    if (!/^\d+$/.test(rowNumber) || !employeeCode || !fullName) {
      continue;
    }

    const fingerId = cleanCell(cells[2]) || undefined;
    const gender = mapGender(cells[4]);
    const birthDate = parseCsvDateToIso(cells[5]);
    const birthPlaceRaw = cleanCell(cells[6]);
    const birthPlace = birthPlaceRaw ? formatProperRegionName(birthPlaceRaw) : undefined;
    const nationalId = cleanCell(cells[7]);
    const rawTaxId = cleanCell(cells[8]);
    const taxId = rawTaxId ? normalizeNpwpToCanonical(rawTaxId) || undefined : undefined;
    const position = formatProperPosition(cleanCell(cells[9]));
    const grade = cleanCell(cells[10]) || undefined;
    const employmentStatus = mapStatus(cells[11]);
    const employmentStartDate = parseCsvDateToIso(cells[12]);
    const rawEndDate = parseCsvDateToIso(cells[13]);
    const employmentEndDate =
      employmentStatus === 'tetap' ? undefined : rawEndDate;
    const religion = mapReligion(cells[14]);
    const educationLevel = mapEducation(cells[15]);

    const domicileBase = buildAddress({
      city: formatProperRegionName(cleanCell(cells[16])),
      district: formatProperRegionName(cleanCell(cells[17])),
      village: formatProperRegionName(cleanCell(cells[18])),
      detail: formatProperAddressDetail(cleanCell(cells[19])),
    });

    const ktpAddress = buildAddress({
      city: formatProperRegionName(cleanCell(cells[20])),
      district: formatProperRegionName(cleanCell(cells[21])),
      village: formatProperRegionName(cleanCell(cells[22])),
      detail: formatProperAddressDetail(cleanCell(cells[23])),
    });

    const domicileAddress: EmployeeDomicileAddress | undefined = domicileBase
      ? {
          ...domicileBase,
          sameAsKtp: areAddressesEqual(domicileBase, ktpAddress),
        }
      : undefined;

    const rawWhatsappNumber = cleanCell(cells[24]);
    const whatsappNumber = rawWhatsappNumber
      ? normalizeIndonesianPhoneToCanonical(rawWhatsappNumber) || undefined
      : undefined;
    const rawEmail = cleanCell(cells[25]);
    const email = rawEmail ? formatProperEmail(rawEmail) : undefined;

    const { department, directSupervisorRoleCode, directSupervisorPosition } =
      resolveDepartmentAndSupervisor(position, roles);

    const record = employeeRecordV4Schema.parse({
      id: `emp-${employeeCode}`,
      schemaVersion: 4,
      employeeCode,
      fingerId,
      nationalId,
      taxId,
      fullName,
      birthPlace,
      birthDate,
      gender,
      religion,
      grade,
      educationLevel,
      whatsappNumber,
      email,
      position,
      department,
      employmentStatus,
      category: DEFAULT_EMPLOYEE_CATEGORY,
      employmentStartDate,
      employmentEndDate,
      directSupervisorRoleCode,
      directSupervisorPosition,
      ktpAddress,
      domicileAddress,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    employees.push(record);
  }

  return employees;
}
