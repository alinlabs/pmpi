import { z } from 'zod';
import rawJobRoles from '../../data/json/job-roles.json';
import {
  DEFAULT_EMPLOYEE_CATEGORY,
  employeeRecordSchema,
  employeeRecordV4Schema,
  isEmployeeActive,
  type EducationLevel,
  type EmergencyContact,
  type EmployeeAddress,
  type EmployeeDomicileAddress,
  type EmployeeGender,
  type EmployeeRecord,
  type EmployeeReligion,
  type EmploymentStatus,
  type MaritalStatus,
} from '../../data/schemas/employee-schema';
import { jobRoleCatalogSchema, type JobRole } from '../../data/schemas/job-role-schema';
import {
  kpiGeneralConfigSchema,
  type KpiGeneralConfig,
} from '../../data/schemas/kpi-general-schema';
import {
  kpiRecordSchema,
  type KpiRecord,
} from '../../data/schemas/kpi-record-schema';
import {
  leaveRequestSchema,
  type LeaveRequest,
} from '../../data/schemas/leave-request-schema';
import {
  submissionRequestSchema,
  type SubmissionRequest,
} from '../../data/schemas/submission-request-schema';
import {
  letterNumberRegisterEntrySchema,
  type LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import { resolveRegisterEntryBook } from '../documents/hrga-letter-number';
import { parseCsvDateToIso } from '../employees/csv-employee-parser';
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
  normalizeDepartmentName,
  simplifyCityName,
  simplifyProvinceName,
} from '../employees/employee-proper-case';
import { normalizeNpwpToCanonical } from '../employees/npwp-format';
import { normalizeIndonesianPhoneToCanonical } from '../employees/phone-format';

export type DatabaseImportMode = 'merge' | 'replace';

export type DatabaseTransferFormat =
  | 'full-json'
  | 'employees-json'
  | 'submissions-json'
  | 'kpi-records-json'
  | 'leave-requests-json'
  | 'letter-number-registers-json'
  | 'employees-csv'
  | 'full-csv';

export interface FullDatabaseStoresPayload {
  employees: EmployeeRecord[];
  submissions: SubmissionRequest[];
  kpiRecords: KpiRecord[];
  kpiGeneral: KpiGeneralConfig | null;
  leaveRequests: LeaveRequest[];
  letterNumberRegisters: LetterNumberRegisterEntry[];
}

export interface FullDatabaseBackupBundle {
  format: 'my-pmpi-full-backup';
  schemaVersion: 1;
  exportedAt: string;
  source: 'local-browser-storage';
  stores: FullDatabaseStoresPayload;
}

export const fullDatabaseBackupSchema = z.object({
  format: z.literal('my-pmpi-full-backup'),
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  source: z.literal('local-browser-storage').optional(),
  stores: z.object({
    employees: z.array(z.unknown()).default([]),
    submissions: z.array(z.unknown()).default([]),
    kpiRecords: z.array(z.unknown()).default([]),
    kpiGeneral: z.unknown().nullable().optional(),
    leaveRequests: z.array(z.unknown()).default([]),
    letterNumberRegisters: z.array(z.unknown()).default([]),
  }),
});

export interface ParsedDatabaseImport {
  format: DatabaseTransferFormat;
  formatLabel: string;
  hasEmployees: boolean;
  hasSubmissions: boolean;
  hasKpiRecords: boolean;
  hasKpiGeneral: boolean;
  hasLeaveRequests: boolean;
  hasLetterNumberRegisters: boolean;
  stores: {
    employees: EmployeeRecord[];
    submissions: SubmissionRequest[];
    kpiRecords: KpiRecord[];
    kpiGeneral: KpiGeneralConfig | null;
    leaveRequests: LeaveRequest[];
    letterNumberRegisters: LetterNumberRegisterEntry[];
  };
  warnings: string[];
}

export interface MergeSummary<T> {
  nextRecords: T[];
  addedCount: number;
  updatedCount: number;
}

export const EMPLOYEE_CSV_HEADERS = [
  'No.',
  'ID Karyawan',
  'Finger ID',
  'Nama',
  'Jenis Kelamin',
  'Tanggal Lahir',
  'tempat lahir',
  'NIK',
  'NPWP',
  'Kota NPWP',
  'posisi',
  'Grade',
  'Status Kontrak',
  'Kategori',
  'Nomor Rekening',
  'Gaji Pokok',
  'Status Keaktifan',
  'Mulai Bergabung',
  'Mulai Kontrak',
  'Selesai Kontrak',
  'Agama',
  'Pendidikan',
  'Kota Domisili',
  'Kecamatan Domisili',
  'Desa Domisili',
  'Detail Domisili',
  'Kota KTP',
  'Kecamatan KTP',
  'Desa KTP',
  'Detail KTP',
  'Mobile Phone',
  'Email Address',
  'ID Sistem',
  'Departemen',
  'Kode Atasan',
  'Jabatan Atasan',
  'ID Sistem Atasan',
  'Kode Karyawan Atasan',
  'Nama Atasan Langsung',
  'Nomor Referensi',
  'Nilai Pendidikan',
  'Status Pernikahan',
  'Jumlah Tanggungan',
  'Provinsi Domisili',
  'RT Domisili',
  'RW Domisili',
  'Kode Pos Domisili',
  'Sama Dengan KTP',
  'Latitude Domisili',
  'Longitude Domisili',
  'Provinsi KTP',
  'RT KTP',
  'RW KTP',
  'Kode Pos KTP',
  'Kontak Darurat 1',
  'Kontak Darurat 2',
  'Kontak Darurat 3',
  'Dibuat Pada',
  'Diperbarui Pada',
] as const;

export const FULL_DATABASE_CSV_HEADERS = [
  'Tabel',
  'ID Record',
  'Kode / Nomor',
  'Nama / Judul',
  'Jabatan / Kategori',
  'Departemen',
  'Status',
  'Tanggal Utama',
  'Ringkasan',
  'Dibuat Pada',
  'Diperbarui Pada',
  'Data JSON Lengkap',
] as const;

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

const MARITAL_MAP: Record<string, MaritalStatus> = {
  'BELUM MENIKAH': 'Belum Menikah',
  LAJANG: 'Belum Menikah',
  SINGLE: 'Belum Menikah',
  MENIKAH: 'Menikah',
  KAWIN: 'Menikah',
  MARRIED: 'Menikah',
  'CERAI HIDUP': 'Cerai Hidup',
  'CERAI MATI': 'Cerai Mati',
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

function normalizeHeaderKey(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function escapeCsvCell(value: unknown, delimiter = ';'): string {
  if (value === undefined || value === null) return '';
  const text = String(value);
  if (
    text.includes(delimiter) ||
    text.includes('"') ||
    text.includes('\n') ||
    text.includes('\r')
  ) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function detectCsvDelimiter(csvText: string): ';' | ',' {
  const firstLine = csvText.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? '';
  let semicolons = 0;
  let commas = 0;
  let inQuotes = false;

  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') {
      if (inQuotes && firstLine[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ';') semicolons += 1;
      if (ch === ',') commas += 1;
    }
  }

  return semicolons >= commas ? ';' : ',';
}

export function parseCsvRows(
  csvText: string,
  explicitDelimiter?: ';' | ',',
): { delimiter: ';' | ','; rows: string[][] } {
  const normalized = csvText.replace(/^\uFEFF/, '');
  const delimiter = explicitDelimiter ?? detectCsvDelimiter(normalized);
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

    if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = '';
      continue;
    }

    if (ch === '\r') {
      if (normalized[i + 1] === '\n') {
        i += 1;
      }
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

  return { delimiter, rows };
}

function formatEmergencyContactCell(contact: EmergencyContact | undefined): string {
  if (!contact) return '';
  const parts = [
    contact.relationship.trim(),
    contact.fullName.trim(),
    normalizeIndonesianPhoneToCanonical(contact.phoneNumber),
  ];
  if (parts.every((p) => !p)) return '';
  return parts.join(' | ');
}

function parseEmergencyContactCell(raw: string | undefined): EmergencyContact | null {
  const cleaned = cleanCell(raw);
  if (!cleaned) return null;
  const parts = cleaned.split('|').map((part) => part.trim());
  const relationship = formatProperPersonName(parts[0] ?? '');
  const fullName = formatProperPersonName(parts[1] ?? '');
  const phoneNumber = normalizeIndonesianPhoneToCanonical(parts[2] ?? '');
  if (!relationship && !fullName && !phoneNumber) return null;
  return {
    relationship,
    fullName,
    phoneNumber,
  };
}

export function serializeEmployeesCsv(employees: readonly EmployeeRecord[]): string {
  const delimiter = ';';
  const lines: string[] = [
    EMPLOYEE_CSV_HEADERS.map((header) => escapeCsvCell(header, delimiter)).join(delimiter),
  ];

  employees.forEach((emp, index) => {
    const dom = emp.domicileAddress;
    const ktp = emp.ktpAddress;
    const contacts = emp.emergencyContacts ?? [];

    const rowValues: unknown[] = [
      index + 1,
      emp.employeeCode,
      emp.fingerId ?? '',
      emp.fullName,
      emp.gender ?? '',
      emp.birthDate ?? '',
      emp.birthPlace ?? '',
      emp.nationalId,
      normalizeNpwpToCanonical(emp.taxId),
      emp.taxIdCity ?? '',
      emp.position,
      emp.grade ?? '',
      emp.employmentStatus === 'tetap'
        ? 'TETAP'
        : emp.employmentStatus === 'kontrak'
          ? 'KONTRAK'
          : '',
      emp.category?.trim() || DEFAULT_EMPLOYEE_CATEGORY,
      emp.bankAccountNumber ? emp.bankAccountNumber.replace(/\D/g, '') : '',
      emp.basicSalary !== undefined ? emp.basicSalary : '',
      isEmployeeActive(emp) ? 'Aktif' : 'Tidak Aktif',
      emp.joinDate ?? '',
      emp.employmentStartDate ?? '',
      emp.employmentStatus === 'tetap' ? '' : (emp.employmentEndDate ?? ''),
      emp.religion ?? '',
      emp.educationLevel ?? '',
      dom?.city ?? '',
      dom?.district ?? '',
      dom?.village ?? '',
      dom?.detail ?? '',
      ktp?.city ?? '',
      ktp?.district ?? '',
      ktp?.village ?? '',
      ktp?.detail ?? '',
      normalizeIndonesianPhoneToCanonical(emp.whatsappNumber),
      emp.email ?? '',
      emp.id,
      emp.department,
      emp.directSupervisorRoleCode ?? '',
      emp.directSupervisorPosition ?? '',
      emp.directSupervisorEmployeeId ?? '',
      emp.directSupervisorEmployeeCode ?? '',
      emp.directSupervisorName ?? '',
      emp.referenceNumber ?? '',
      emp.educationScore ?? '',
      emp.maritalStatus ?? '',
      emp.dependentsCount ?? '',
      dom?.province ?? '',
      dom?.rt ?? '',
      dom?.rw ?? '',
      dom?.postalCode ?? '',
      dom?.sameAsKtp === true ? 'Ya' : dom?.sameAsKtp === false ? 'Tidak' : '',
      dom?.coordinates?.latitude ?? '',
      dom?.coordinates?.longitude ?? '',
      ktp?.province ?? '',
      ktp?.rt ?? '',
      ktp?.rw ?? '',
      ktp?.postalCode ?? '',
      formatEmergencyContactCell(contacts[0]),
      formatEmergencyContactCell(contacts[1]),
      formatEmergencyContactCell(contacts[2]),
      emp.createdAt,
      emp.updatedAt,
    ];

    lines.push(rowValues.map((value) => escapeCsvCell(value, delimiter)).join(delimiter));
  });

  return `\uFEFF${lines.join('\r\n')}`;
}

export function serializeFullDatabaseCsv(bundle: FullDatabaseBackupBundle): string {
  const delimiter = ';';
  const lines: string[] = [
    FULL_DATABASE_CSV_HEADERS.map((header) => escapeCsvCell(header, delimiter)).join(
      delimiter,
    ),
  ];

  const pushRow = (values: readonly unknown[]) => {
    lines.push(values.map((value) => escapeCsvCell(value, delimiter)).join(delimiter));
  };

  for (const emp of bundle.stores.employees) {
    const cleanTaxId = emp.taxId ? normalizeNpwpToCanonical(emp.taxId) || undefined : undefined;
    const normalizedEmp = cleanTaxId === emp.taxId ? emp : { ...emp, taxId: cleanTaxId };
    pushRow([
      'employees',
      emp.id,
      emp.employeeCode || '-',
      emp.fullName,
      emp.position || '-',
      emp.department || '-',
      emp.employmentStatus ?? '-',
      emp.employmentStartDate ?? '',
      [emp.grade, emp.whatsappNumber, emp.email].filter(Boolean).join(' · '),
      emp.createdAt,
      emp.updatedAt,
      JSON.stringify(normalizedEmp),
    ]);
  }

  for (const sub of bundle.stores.submissions) {
    pushRow([
      'submissions',
      sub.id,
      sub.documentNumber,
      sub.employee.fullName,
      sub.category,
      sub.employee.department,
      sub.status,
      sub.requestDate,
      sub.employee.position,
      sub.createdAt,
      sub.updatedAt,
      JSON.stringify(sub),
    ]);
  }

  for (const rec of bundle.stores.kpiRecords) {
    pushRow([
      'kpiRecords',
      rec.id,
      rec.documentNumber,
      rec.employee.fullName,
      rec.roleTitle,
      rec.departmentName,
      rec.status,
      rec.period.evaluationDate,
      rec.period.periodLabel,
      rec.createdAt,
      rec.updatedAt,
      JSON.stringify(rec),
    ]);
  }

  if (bundle.stores.kpiGeneral) {
    const cfg = bundle.stores.kpiGeneral;
    pushRow([
      'kpiGeneral',
      'default',
      'KPI-UMUM',
      `Konfigurasi KPI Umum (${cfg.generalSharePercent}%)`,
      'kpiGeneral',
      'HRGA',
      'active',
      cfg.updatedAt?.slice(0, 10) ?? '',
      `${cfg.items.filter((i) => i.active).length} indikator aktif · oleh ${cfg.updatedBy}`,
      cfg.updatedAt ?? '',
      cfg.updatedAt ?? '',
      JSON.stringify(cfg),
    ]);
  }

  for (const leave of bundle.stores.leaveRequests) {
    pushRow([
      'leaveRequests',
      leave.id,
      leave.documentNumber,
      leave.employee.fullName,
      leave.leave.typeCode,
      leave.employee.department,
      leave.status,
      leave.leave.startDate,
      `${leave.leave.workingDays} hari kerja (${leave.leave.startDate} s.d. ${leave.leave.endDate})`,
      leave.createdAt,
      leave.updatedAt,
      JSON.stringify(leave),
    ]);
  }

  for (const reg of bundle.stores.letterNumberRegisters) {
    pushRow([
      'letterNumberRegisters',
      reg.id,
      reg.letterNumber,
      reg.recipientName || '-',
      reg.category,
      'HRGA',
      String(reg.year),
      reg.letterDate ?? '',
      reg.notes || '-',
      reg.createdAt,
      reg.updatedAt,
      JSON.stringify(reg),
    ]);
  }

  return `\uFEFF${lines.join('\r\n')}`;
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

function mapActiveStatus(raw: string | undefined): boolean | undefined {
  const normalized = cleanCell(raw).toLowerCase();
  if (!normalized) return undefined;
  if (
    normalized === 'tidak aktif' ||
    normalized === 'nonaktif' ||
    normalized === 'non-aktif' ||
    normalized === 'inactive' ||
    normalized === 'tidak' ||
    normalized === 'false' ||
    normalized === '0'
  ) {
    return false;
  }
  if (
    normalized === 'aktif' ||
    normalized === 'active' ||
    normalized === 'ya' ||
    normalized === 'true' ||
    normalized === '1'
  ) {
    return true;
  }
  return undefined;
}

function mapReligion(raw: string | undefined): EmployeeReligion | undefined {
  const normalized = cleanCell(raw).toUpperCase();
  return normalized ? RELIGION_MAP[normalized] : undefined;
}

function mapEducation(raw: string | undefined): EducationLevel | undefined {
  const normalized = cleanCell(raw).toUpperCase();
  return normalized ? EDUCATION_MAP[normalized] : undefined;
}

function mapMaritalStatus(raw: string | undefined): MaritalStatus | undefined {
  const normalized = cleanCell(raw).toUpperCase();
  return normalized ? MARITAL_MAP[normalized] : undefined;
}

function mapBooleanCell(raw: string | undefined): boolean | undefined {
  const normalized = cleanCell(raw).toLowerCase();
  if (normalized === 'ya' || normalized === 'true' || normalized === '1') return true;
  if (normalized === 'tidak' || normalized === 'false' || normalized === '0') return false;
  return undefined;
}

function normalizeImportedKtpAddress(address: EmployeeAddress): EmployeeAddress {
  return {
    ...address,
    province: simplifyProvinceName(address.province),
    city: simplifyCityName(address.city),
  };
}

function normalizeImportedDomicileAddress(
  address: EmployeeDomicileAddress,
): EmployeeDomicileAddress {
  return {
    ...address,
    province: simplifyProvinceName(address.province),
    city: simplifyCityName(address.city),
  };
}

function normalizeImportedEmployee(record: EmployeeRecord): EmployeeRecord {
  const department = normalizeDepartmentName(record.department);
  const taxId = record.taxId ? normalizeNpwpToCanonical(record.taxId) || undefined : undefined;
  const taxIdCity = record.taxIdCity?.trim() || undefined;
  const bankAccountNumber = record.bankAccountNumber
    ? record.bankAccountNumber.replace(/\D/g, '') || undefined
    : undefined;
  const whatsappNumber = record.whatsappNumber
    ? normalizeIndonesianPhoneToCanonical(record.whatsappNumber) || undefined
    : undefined;
  const emergencyContacts = record.emergencyContacts?.map((contact) => ({
    ...contact,
    phoneNumber: normalizeIndonesianPhoneToCanonical(contact.phoneNumber),
  }));
  if (record.schemaVersion === 2 || record.schemaVersion === 3) {
    return {
      ...record,
      taxId,
      taxIdCity,
      bankAccountNumber,
      department,
      whatsappNumber,
      ktpAddress: normalizeImportedKtpAddress(record.ktpAddress),
      domicileAddress: normalizeImportedDomicileAddress(record.domicileAddress),
    };
  }
  return {
    ...record,
    taxId,
    taxIdCity,
    bankAccountNumber,
    department,
    whatsappNumber,
    emergencyContacts,
    ktpAddress: record.ktpAddress
      ? normalizeImportedKtpAddress(record.ktpAddress)
      : undefined,
    domicileAddress: record.domicileAddress
      ? normalizeImportedDomicileAddress(record.domicileAddress)
      : undefined,
  };
}

function buildAddressRecord(params: {
  province?: string;
  city?: string;
  district?: string;
  village?: string;
  rt?: string;
  rw?: string;
  detail?: string;
  postalCode?: string;
}): EmployeeAddress | undefined {
  const province = simplifyProvinceName(cleanCell(params.province));
  const city = simplifyCityName(cleanCell(params.city));
  const district = formatProperRegionName(cleanCell(params.district));
  const village = formatProperRegionName(cleanCell(params.village));
  const rt = cleanCell(params.rt);
  const rw = cleanCell(params.rw);
  const detail = formatProperAddressDetail(cleanCell(params.detail));
  const postalCode = cleanCell(params.postalCode);

  if (!province && !city && !district && !village && !rt && !rw && !detail && !postalCode) {
    return undefined;
  }

  return {
    province,
    city,
    district,
    village,
    rt,
    rw,
    detail,
    postalCode,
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
  explicitDepartment: string,
  roles: readonly JobRole[],
): {
  department: string;
  directSupervisorRoleCode?: string;
  directSupervisorPosition?: string;
} {
  const trimmedDept = normalizeDepartmentName(explicitDepartment);
  const normalizedPos = position.trim().toUpperCase();

  if (normalizedPos === 'GENERAL MANAGER') {
    const dept = trimmedDept || 'Direksi';
    const resolution = resolveDirectSupervisorForPosition({
      positionTitle: position,
      departmentName: dept,
      roles,
    });
    return {
      department: dept,
      directSupervisorRoleCode: resolution.supervisorRoleCode ?? undefined,
      directSupervisorPosition: resolution.supervisorPosition ?? undefined,
    };
  }

  const matchedRole = position ? findRoleByPosition(roles, position) : null;
  const resolvedDept = trimmedDept || matchedRole?.department || '';
  if (position && resolvedDept) {
    const resolution = resolveDirectSupervisorForPosition({
      positionTitle: position,
      departmentName: resolvedDept,
      roles,
    });
    return {
      department: resolvedDept,
      directSupervisorRoleCode: resolution.supervisorRoleCode ?? undefined,
      directSupervisorPosition: resolution.supervisorPosition ?? undefined,
    };
  }

  return { department: resolvedDept };
}

function parseEmployeeCsvRows(
  rows: string[][],
  timestamp: string,
): { employees: EmployeeRecord[]; warnings: string[] } {
  if (rows.length < 2) {
    throw new Error('File CSV tidak memiliki baris data karyawan.');
  }

  const headerRow = rows[0].map(normalizeHeaderKey);
  const indexByHeader = new Map<string, number>();
  headerRow.forEach((key, idx) => {
    if (key && !indexByHeader.has(key)) {
      indexByHeader.set(key, idx);
    }
  });

  const getIndex = (aliases: readonly string[]): number => {
    for (const alias of aliases) {
      const idx = indexByHeader.get(alias);
      if (idx !== undefined) return idx;
    }
    return -1;
  };

  const hasStandardCsvLayout =
    indexByHeader.has('id karyawan') ||
    indexByHeader.has('nama') ||
    indexByHeader.has('nama lengkap') ||
    indexByHeader.has('fullname');

  if (!hasStandardCsvLayout) {
    throw new Error(
      'Header CSV karyawan tidak dikenali. Pastikan minimal terdapat kolom "Nama" atau gunakan format ekspor CSV resmi.',
    );
  }

  const col = {
    no: getIndex(['no', 'no.']),
    employeeCode: getIndex(['id karyawan', 'kode karyawan', 'employeecode']),
    fingerId: getIndex(['finger id', 'fingerid']),
    fullName: getIndex(['nama', 'nama lengkap', 'fullname']),
    gender: getIndex(['jenis kelamin', 'gender']),
    birthDate: getIndex(['tanggal lahir', 'birthdate']),
    birthPlace: getIndex(['tempat lahir', 'birthplace']),
    nationalId: getIndex(['nik', 'nationalid']),
    taxId: getIndex(['npwp', 'taxid']),
    taxIdCity: getIndex(['kota npwp', 'tax id city', 'taxidcity']),
    position: getIndex(['posisi', 'jabatan', 'position']),
    grade: getIndex(['grade']),
    status: getIndex(['status kontrak', 'status', 'status karyawan', 'employmentstatus']),
    category: getIndex(['kategori', 'kategori karyawan', 'category']),
    bankAccountNumber: getIndex([
      'nomor rekening',
      'no rekening',
      'bank account number',
      'bankaccountnumber',
    ]),
    basicSalary: getIndex(['gaji pokok', 'basic salary', 'basicsalary']),
    activeStatus: getIndex(['status keaktifan', 'status aktif', 'keaktifan', 'isactive']),
    joinDate: getIndex(['mulai bergabung', 'tanggal bergabung', 'tanggal mulai bergabung', 'joindate']),
    startDate: getIndex(['mulai kontrak', 'tanggal mulai', 'employmentstartdate']),
    endDate: getIndex(['selesai kontrak', 'berakhir kontrak', 'employmentenddate']),
    religion: getIndex(['agama', 'religion']),
    educationLevel: getIndex(['pendidikan', 'educationlevel']),
    domCity: getIndex(['kota domisili']),
    domDistrict: getIndex(['kecamatan domisili']),
    domVillage: getIndex(['desa domisili', 'kelurahan domisili']),
    domDetail: getIndex(['detail domisili', 'alamat domisili']),
    ktpCity: getIndex(['kota ktp']),
    ktpDistrict: getIndex(['kecamatan ktp']),
    ktpVillage: getIndex(['desa ktp', 'kelurahan ktp']),
    ktpDetail: getIndex(['detail ktp', 'alamat ktp']),
    whatsapp: getIndex(['mobile phone', 'whatsapp', 'no hp', 'nomor whatsapp']),
    email: getIndex(['email address', 'email']),
    systemId: getIndex(['id sistem', 'id']),
    department: getIndex(['departemen', 'department']),
    supervisorCode: getIndex(['kode atasan', 'directsupervisorrolecode']),
    supervisorPos: getIndex(['jabatan atasan', 'atasan langsung', 'directsupervisorposition']),
    supervisorEmpId: getIndex(['id sistem atasan', 'directsupervisoremployeeid']),
    supervisorEmpCode: getIndex(['kode karyawan atasan', 'id karyawan atasan', 'directsupervisoremployeecode']),
    supervisorName: getIndex(['nama atasan langsung', 'nama atasan', 'directsupervisorname']),
    referenceNumber: getIndex(['nomor referensi', 'referencenumber']),
    educationScore: getIndex(['nilai pendidikan', 'educationscore']),
    maritalStatus: getIndex(['status pernikahan', 'maritalstatus']),
    dependentsCount: getIndex(['jumlah tanggungan', 'dependentscount']),
    domProvince: getIndex(['provinsi domisili']),
    domRt: getIndex(['rt domisili']),
    domRw: getIndex(['rw domisili']),
    domPostal: getIndex(['kode pos domisili']),
    domSameAsKtp: getIndex(['sama dengan ktp']),
    domLat: getIndex(['latitude domisili', 'latitude']),
    domLng: getIndex(['longitude domisili', 'longitude']),
    ktpProvince: getIndex(['provinsi ktp']),
    ktpRt: getIndex(['rt ktp']),
    ktpRw: getIndex(['rw ktp']),
    ktpPostal: getIndex(['kode pos ktp']),
    ec1: getIndex(['kontak darurat 1']),
    ec2: getIndex(['kontak darurat 2']),
    ec3: getIndex(['kontak darurat 3']),
    createdAt: getIndex(['dibuat pada', 'createdat']),
    updatedAt: getIndex(['diperbarui pada', 'updatedat']),
  };

  const roles = getJobRoles();
  const employees: EmployeeRecord[] = [];
  const warnings: string[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const cell = (idx: number) => (idx >= 0 ? row[idx] : undefined);

    const noValue = cleanCell(cell(col.no));
    const employeeCode = cleanCell(cell(col.employeeCode));
    const fullName = formatProperPersonName(cleanCell(cell(col.fullName)));

    // Skip footer/note lines in raw template like "REZA - ..." when No. is non-numeric and employeeCode is empty
    if (!fullName) {
      if (noValue || employeeCode) {
        warnings.push(`Baris ${i + 1}: Nama karyawan kosong dan dilewati.`);
      }
      continue;
    }
    if (noValue && !/^\d+$/.test(noValue) && !employeeCode) {
      continue;
    }

    const position = formatProperPosition(cleanCell(cell(col.position)));
    const explicitDept = cleanCell(cell(col.department));
    const resolvedOrg = resolveDepartmentAndSupervisor(position, explicitDept, roles);

    const employmentStatus = mapStatus(cell(col.status));
    const isActive = mapActiveStatus(cell(col.activeStatus));
    const joinDate = parseCsvDateToIso(cell(col.joinDate));
    const startDate = parseCsvDateToIso(cell(col.startDate));
    const rawEndDate = parseCsvDateToIso(cell(col.endDate));
    const employmentEndDate = employmentStatus === 'tetap' ? undefined : rawEndDate;

    const domBase = buildAddressRecord({
      province: cell(col.domProvince),
      city: cell(col.domCity),
      district: cell(col.domDistrict),
      village: cell(col.domVillage),
      rt: cell(col.domRt),
      rw: cell(col.domRw),
      detail: cell(col.domDetail),
      postalCode: cell(col.domPostal),
    });

    const ktpAddress = buildAddressRecord({
      province: cell(col.ktpProvince),
      city: cell(col.ktpCity),
      district: cell(col.ktpDistrict),
      village: cell(col.ktpVillage),
      rt: cell(col.ktpRt),
      rw: cell(col.ktpRw),
      detail: cell(col.ktpDetail),
      postalCode: cell(col.ktpPostal),
    });

    const rawLat = cleanCell(cell(col.domLat));
    const rawLng = cleanCell(cell(col.domLng));
    const latNum = rawLat ? Number(rawLat) : NaN;
    const lngNum = rawLng ? Number(rawLng) : NaN;
    const coordinates =
      Number.isFinite(latNum) && Number.isFinite(lngNum)
        ? { latitude: latNum, longitude: lngNum }
        : undefined;

    const explicitSameAsKtp = mapBooleanCell(cell(col.domSameAsKtp));
    const domicileAddress: EmployeeDomicileAddress | undefined = domBase
      ? {
          ...domBase,
          sameAsKtp:
            explicitSameAsKtp !== undefined
              ? explicitSameAsKtp
              : areAddressesEqual(domBase, ktpAddress),
          ...(coordinates ? { coordinates } : {}),
        }
      : undefined;

    const emergencyContacts = [
      parseEmergencyContactCell(cell(col.ec1)),
      parseEmergencyContactCell(cell(col.ec2)),
      parseEmergencyContactCell(cell(col.ec3)),
    ].filter((c): c is EmergencyContact => c !== null);

    const rawDeps = cleanCell(cell(col.dependentsCount));
    const dependentsCount =
      rawDeps !== '' && /^\d+$/.test(rawDeps) ? Number(rawDeps) : undefined;

    const systemId = cleanCell(cell(col.systemId));
    const fallbackId = employeeCode ? `emp-${employeeCode}` : `emp-import-${i}`;
    const createdAtRaw = cleanCell(cell(col.createdAt));
    const updatedAtRaw = cleanCell(cell(col.updatedAt));
    const createdAt =
      createdAtRaw && !Number.isNaN(Date.parse(createdAtRaw)) ? createdAtRaw : timestamp;
    const updatedAt =
      updatedAtRaw && !Number.isNaN(Date.parse(updatedAtRaw)) ? updatedAtRaw : timestamp;

    const rawBirthPlace = cleanCell(cell(col.birthPlace));
    const rawEmail = cleanCell(cell(col.email));

    const rawBankAccount = cleanCell(cell(col.bankAccountNumber)).replace(/\D/g, '');
    const bankAccountNumber =
      rawBankAccount && !/^0+$/.test(rawBankAccount) && rawBankAccount.length >= 5
        ? rawBankAccount
        : undefined;
    const rawSalaryDigits = cleanCell(cell(col.basicSalary)).replace(/[^\d]/g, '');
    const parsedSalary = rawSalaryDigits ? Number(rawSalaryDigits) : NaN;
    const basicSalary =
      Number.isSafeInteger(parsedSalary) && parsedSalary >= 0 ? parsedSalary : undefined;
    const rawTaxIdCity = cleanCell(cell(col.taxIdCity));
    const taxIdCity = rawTaxIdCity && rawTaxIdCity !== '-' ? rawTaxIdCity : undefined;

    const candidate = {
      id: systemId || fallbackId,
      schemaVersion: 4 as const,
      employeeCode,
      fingerId: cleanCell(cell(col.fingerId)) || undefined,
      nationalId: cleanCell(cell(col.nationalId)),
      taxId: normalizeNpwpToCanonical(cleanCell(cell(col.taxId))) || undefined,
      taxIdCity,
      bankAccountNumber,
      basicSalary,
      fullName,
      birthPlace: rawBirthPlace ? formatProperRegionName(rawBirthPlace) : undefined,
      birthDate: parseCsvDateToIso(cell(col.birthDate)),
      gender: mapGender(cell(col.gender)),
      religion: mapReligion(cell(col.religion)),
      grade: cleanCell(cell(col.grade)) || undefined,
      educationLevel: mapEducation(cell(col.educationLevel)),
      educationScore: cleanCell(cell(col.educationScore)) || undefined,
      maritalStatus: mapMaritalStatus(cell(col.maritalStatus)),
      dependentsCount,
      whatsappNumber: normalizeIndonesianPhoneToCanonical(cleanCell(cell(col.whatsapp))) || undefined,
      email: rawEmail ? formatProperEmail(rawEmail) : undefined,
      position,
      department: resolvedOrg.department,
      employmentStatus,
      category: cleanCell(cell(col.category)) || DEFAULT_EMPLOYEE_CATEGORY,
      isActive,
      joinDate,
      employmentStartDate: startDate,
      employmentEndDate,
      referenceNumber: cleanCell(cell(col.referenceNumber)) || undefined,
      directSupervisorRoleCode:
        cleanCell(cell(col.supervisorCode)) || resolvedOrg.directSupervisorRoleCode,
      directSupervisorPosition:
        cleanCell(cell(col.supervisorPos)) || resolvedOrg.directSupervisorPosition,
      directSupervisorEmployeeId: cleanCell(cell(col.supervisorEmpId)) || undefined,
      directSupervisorEmployeeCode: cleanCell(cell(col.supervisorEmpCode)) || undefined,
      directSupervisorName: cleanCell(cell(col.supervisorName))
        ? formatProperPersonName(cleanCell(cell(col.supervisorName)))
        : undefined,
      ktpAddress,
      domicileAddress,
      emergencyContacts: emergencyContacts.length > 0 ? emergencyContacts : undefined,
      createdAt,
      updatedAt,
    };

    const parsed = employeeRecordV4Schema.safeParse(candidate);
    if (!parsed.success) {
      warnings.push(
        `Baris ${i + 1} (${fullName}): ${parsed.error.issues[0]?.message ?? 'Format kolom tidak valid.'}`,
      );
      continue;
    }

    employees.push(parsed.data);
  }

  return { employees, warnings };
}

function parseFullDatabaseCsvRows(rows: string[][]): ParsedDatabaseImport {
  const headerRow = rows[0].map(normalizeHeaderKey);
  const tableIdx = headerRow.indexOf('tabel');
  const payloadIdx = headerRow.indexOf('data json lengkap');

  if (tableIdx === -1 || payloadIdx === -1) {
    throw new Error('Kolom CSV arsip menyeluruh tidak lengkap.');
  }

  const employees: EmployeeRecord[] = [];
  const submissions: SubmissionRequest[] = [];
  const kpiRecords: KpiRecord[] = [];
  const leaveRequests: LeaveRequest[] = [];
  const letterNumberRegisters: LetterNumberRegisterEntry[] = [];
  let kpiGeneral: KpiGeneralConfig | null = null;
  const warnings: string[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const tableName = cleanCell(row[tableIdx]);
    const rawJson = row[payloadIdx]?.trim();
    if (!tableName || !rawJson) {
      warnings.push(`Baris ${i + 1}: Data JSON kosong dan dilewati.`);
      continue;
    }

    let parsedObj: unknown;
    try {
      parsedObj = JSON.parse(rawJson);
    } catch {
      warnings.push(`Baris ${i + 1} (${tableName}): JSON tidak valid.`);
      continue;
    }

    if (tableName === 'employees') {
      const res = employeeRecordSchema.safeParse(parsedObj);
      if (res.success) {
        employees.push(normalizeImportedEmployee(res.data));
      } else {
        warnings.push(`Baris ${i + 1} (employees): ${res.error.issues[0]?.message ?? 'Tidak valid'}`);
      }
    } else if (tableName === 'submissions') {
      const res = submissionRequestSchema.safeParse(parsedObj);
      if (res.success) {
        submissions.push({
          ...res.data,
          employee: {
            ...res.data.employee,
            department: normalizeDepartmentName(res.data.employee.department),
          },
        });
      } else {
        warnings.push(`Baris ${i + 1} (submissions): ${res.error.issues[0]?.message ?? 'Tidak valid'}`);
      }
    } else if (tableName === 'kpiRecords') {
      const res = kpiRecordSchema.safeParse(parsedObj);
      if (res.success) {
        kpiRecords.push({
          ...res.data,
          departmentName: normalizeDepartmentName(res.data.departmentName),
        });
      } else {
        warnings.push(`Baris ${i + 1} (kpiRecords): ${res.error.issues[0]?.message ?? 'Tidak valid'}`);
      }
    } else if (tableName === 'kpiGeneral') {
      const res = kpiGeneralConfigSchema.safeParse(parsedObj);
      if (res.success) {
        kpiGeneral = res.data;
      } else {
        warnings.push(`Baris ${i + 1} (kpiGeneral): ${res.error.issues[0]?.message ?? 'Tidak valid'}`);
      }
    } else if (tableName === 'leaveRequests') {
      const res = leaveRequestSchema.safeParse(parsedObj);
      if (res.success) {
        leaveRequests.push({
          ...res.data,
          employee: {
            ...res.data.employee,
            department: normalizeDepartmentName(res.data.employee.department),
          },
        });
      } else {
        warnings.push(`Baris ${i + 1} (leaveRequests): ${res.error.issues[0]?.message ?? 'Tidak valid'}`);
      }
    } else if (tableName === 'letterNumberRegisters') {
      const res = letterNumberRegisterEntrySchema.safeParse(parsedObj);
      if (res.success) {
        letterNumberRegisters.push(res.data);
      } else {
        warnings.push(
          `Baris ${i + 1} (letterNumberRegisters): ${res.error.issues[0]?.message ?? 'Tidak valid'}`,
        );
      }
    } else {
      warnings.push(`Baris ${i + 1}: Tabel "${tableName}" tidak dikenal dan dilewati.`);
    }
  }

  return {
    format: 'full-csv',
    formatLabel: 'CSV Database Menyeluruh',
    hasEmployees: employees.length > 0,
    hasSubmissions: submissions.length > 0,
    hasKpiRecords: kpiRecords.length > 0,
    hasKpiGeneral: kpiGeneral !== null,
    hasLeaveRequests: leaveRequests.length > 0,
    hasLetterNumberRegisters: letterNumberRegisters.length > 0,
    stores: {
      employees,
      submissions,
      kpiRecords,
      kpiGeneral,
      leaveRequests,
      letterNumberRegisters,
    },
    warnings,
  };
}

function validateArrayWithWarnings<T>(
  rawItems: readonly unknown[],
  schema: z.ZodType<T>,
  label: string,
  warnings: string[],
): T[] {
  const valid: T[] = [];
  rawItems.forEach((item, index) => {
    const parsed = schema.safeParse(item);
    if (parsed.success) {
      valid.push(parsed.data);
    } else {
      warnings.push(
        `${label} #${index + 1}: ${parsed.error.issues[0]?.message ?? 'Struktur tidak valid.'}`,
      );
    }
  });
  return valid;
}

function parseJsonImport(rawText: string): ParsedDatabaseImport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('File JSON tidak valid atau rusak.');
  }

  const warnings: string[] = [];

  // 1. Full database backup bundle
  const fullCheck = fullDatabaseBackupSchema.safeParse(parsed);
  if (fullCheck.success) {
    const storesRaw = fullCheck.data.stores;
    const employees = validateArrayWithWarnings(
      storesRaw.employees,
      employeeRecordSchema,
      'Karyawan',
      warnings,
    ).map(normalizeImportedEmployee);
    const submissions = validateArrayWithWarnings(
      storesRaw.submissions,
      submissionRequestSchema,
      'Dokumen',
      warnings,
    ).map((sub) => ({
      ...sub,
      employee: {
        ...sub.employee,
        department: normalizeDepartmentName(sub.employee.department),
      },
    }));
    const kpiRecords = validateArrayWithWarnings(
      storesRaw.kpiRecords,
      kpiRecordSchema,
      'Record KPI',
      warnings,
    ).map((rec) => ({
      ...rec,
      departmentName: normalizeDepartmentName(rec.departmentName),
    }));
    const leaveRequests = validateArrayWithWarnings(
      storesRaw.leaveRequests,
      leaveRequestSchema,
      'Pengajuan Cuti',
      warnings,
    ).map((req) => ({
      ...req,
      employee: {
        ...req.employee,
        department: normalizeDepartmentName(req.employee.department),
      },
    }));
    const letterNumberRegisters = validateArrayWithWarnings(
      storesRaw.letterNumberRegisters,
      letterNumberRegisterEntrySchema,
      'Register Nomor Surat',
      warnings,
    );

    let kpiGeneral: KpiGeneralConfig | null = null;
    if (storesRaw.kpiGeneral) {
      const cfg = kpiGeneralConfigSchema.safeParse(storesRaw.kpiGeneral);
      if (cfg.success) {
        kpiGeneral = cfg.data;
      } else {
        warnings.push(
          `KPI Umum: ${cfg.error.issues[0]?.message ?? 'Struktur konfigurasi tidak valid.'}`,
        );
      }
    }

    return {
      format: 'full-json',
      formatLabel: 'JSON Database Menyeluruh',
      hasEmployees: true,
      hasSubmissions: true,
      hasKpiRecords: true,
      hasKpiGeneral: kpiGeneral !== null,
      hasLeaveRequests: true,
      hasLetterNumberRegisters: Array.isArray(
        (parsed as { stores?: { letterNumberRegisters?: unknown } }).stores?.letterNumberRegisters,
      ),
      stores: {
        employees,
        submissions,
        kpiRecords,
        kpiGeneral,
        leaveRequests,
        letterNumberRegisters,
      },
      warnings,
    };
  }

  // 2. Single-store ExportBundle ({ items: [...] }) or raw array ([...])
  const candidateItems = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' &&
        parsed !== null &&
        'items' in parsed &&
        Array.isArray((parsed as { items?: unknown }).items)
      ? ((parsed as { items: unknown[] }).items)
      : null;

  if (!candidateItems) {
    throw new Error(
      'Struktur JSON tidak dikenali. Gunakan file hasil ekspor JSON aplikasi ini.',
    );
  }

  if (candidateItems.length === 0) {
    return {
      format: 'employees-json',
      formatLabel: 'JSON Karyawan (Kosong)',
      hasEmployees: true,
      hasSubmissions: false,
      hasKpiRecords: false,
      hasKpiGeneral: false,
      hasLeaveRequests: false,
      hasLetterNumberRegisters: false,
      stores: {
        employees: [],
        submissions: [],
        kpiRecords: [],
        kpiGeneral: null,
        leaveRequests: [],
        letterNumberRegisters: [],
      },
      warnings,
    };
  }

  const first = candidateItems[0] as Record<string, unknown>;
  if (typeof first === 'object' && first !== null) {
    if ('letterNumber' in first && 'year' in first && !('details' in first)) {
      const letterNumberRegisters = validateArrayWithWarnings(
        candidateItems,
        letterNumberRegisterEntrySchema,
        'Register Nomor Surat',
        warnings,
      );
      return {
        format: 'letter-number-registers-json',
        formatLabel: 'JSON Register Nomor Surat',
        hasEmployees: false,
        hasSubmissions: false,
        hasKpiRecords: false,
        hasKpiGeneral: false,
        hasLeaveRequests: false,
        hasLetterNumberRegisters: true,
        stores: {
          employees: [],
          submissions: [],
          kpiRecords: [],
          kpiGeneral: null,
          leaveRequests: [],
          letterNumberRegisters,
        },
        warnings,
      };
    }

    if ('category' in first && 'details' in first) {
      const submissions = validateArrayWithWarnings(
        candidateItems,
        submissionRequestSchema,
        'Dokumen',
        warnings,
      ).map((sub) => ({
        ...sub,
        employee: {
          ...sub.employee,
          department: normalizeDepartmentName(sub.employee.department),
        },
      }));
      return {
        format: 'submissions-json',
        formatLabel: 'JSON Riwayat Dokumen',
        hasEmployees: false,
        hasSubmissions: true,
        hasKpiRecords: false,
        hasKpiGeneral: false,
        hasLeaveRequests: false,
        hasLetterNumberRegisters: false,
        stores: {
          employees: [],
          submissions,
          kpiRecords: [],
          kpiGeneral: null,
          leaveRequests: [],
          letterNumberRegisters: [],
        },
        warnings,
      };
    }

    if ('roleEntries' in first && 'period' in first) {
      const kpiRecords = validateArrayWithWarnings(
        candidateItems,
        kpiRecordSchema,
        'Record KPI',
        warnings,
      ).map((rec) => ({
        ...rec,
        departmentName: normalizeDepartmentName(rec.departmentName),
      }));
      return {
        format: 'kpi-records-json',
        formatLabel: 'JSON Record KPI',
        hasEmployees: false,
        hasSubmissions: false,
        hasKpiRecords: true,
        hasKpiGeneral: false,
        hasLeaveRequests: false,
        hasLetterNumberRegisters: false,
        stores: {
          employees: [],
          submissions: [],
          kpiRecords,
          kpiGeneral: null,
          leaveRequests: [],
          letterNumberRegisters: [],
        },
        warnings,
      };
    }

    if ('leave' in first && 'documentNumber' in first) {
      const leaveRequests = validateArrayWithWarnings(
        candidateItems,
        leaveRequestSchema,
        'Pengajuan Cuti',
        warnings,
      ).map((req) => ({
        ...req,
        employee: {
          ...req.employee,
          department: normalizeDepartmentName(req.employee.department),
        },
      }));
      return {
        format: 'leave-requests-json',
        formatLabel: 'JSON Pengajuan Cuti',
        hasEmployees: false,
        hasSubmissions: false,
        hasKpiRecords: false,
        hasKpiGeneral: false,
        hasLeaveRequests: true,
        hasLetterNumberRegisters: false,
        stores: {
          employees: [],
          submissions: [],
          kpiRecords: [],
          kpiGeneral: null,
          leaveRequests,
          letterNumberRegisters: [],
        },
        warnings,
      };
    }
  }

  const employees = validateArrayWithWarnings(
    candidateItems,
    employeeRecordSchema,
    'Karyawan',
    warnings,
  ).map(normalizeImportedEmployee);
  if (employees.length === 0 && warnings.length > 0) {
    throw new Error(`Tidak ada data valid yang dapat diimpor (${warnings[0]}).`);
  }

  return {
    format: 'employees-json',
    formatLabel: 'JSON Data Karyawan',
    hasEmployees: true,
    hasSubmissions: false,
    hasKpiRecords: false,
    hasKpiGeneral: false,
    hasLeaveRequests: false,
    hasLetterNumberRegisters: false,
    stores: {
      employees,
      submissions: [],
      kpiRecords: [],
      kpiGeneral: null,
      leaveRequests: [],
      letterNumberRegisters: [],
    },
    warnings,
  };
}

export function parseDatabaseImportFile(
  fileName: string,
  rawText: string,
  options?: { timestamp?: string },
): ParsedDatabaseImport {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error('File yang dipilih kosong.');
  }

  const lowerName = fileName.toLowerCase();
  const looksLikeJson =
    lowerName.endsWith('.json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');

  if (looksLikeJson && !lowerName.endsWith('.csv')) {
    return parseJsonImport(rawText);
  }

  const { rows } = parseCsvRows(rawText);
  if (rows.length === 0) {
    throw new Error('File CSV kosong.');
  }

  const headerKeys = rows[0].map(normalizeHeaderKey);
  if (headerKeys.includes('tabel') && headerKeys.includes('data json lengkap')) {
    return parseFullDatabaseCsvRows(rows);
  }

  const timestamp = options?.timestamp ?? new Date().toISOString();
  const { employees, warnings } = parseEmployeeCsvRows(rows, timestamp);
  if (employees.length === 0 && warnings.length > 0) {
    throw new Error(`Tidak ada baris karyawan yang valid (${warnings[0]}).`);
  }

  return {
    format: 'employees-csv',
    formatLabel: 'CSV Data Karyawan',
    hasEmployees: true,
    hasSubmissions: false,
    hasKpiRecords: false,
    hasKpiGeneral: false,
    hasLeaveRequests: false,
    hasLetterNumberRegisters: false,
    stores: {
      employees,
      submissions: [],
      kpiRecords: [],
      kpiGeneral: null,
      leaveRequests: [],
      letterNumberRegisters: [],
    },
    warnings,
  };
}

function normalizeIdentity(value: string | undefined): string {
  return (value ?? '').trim().toLocaleLowerCase('id-ID');
}

export function mergeEmployeeRecords(
  existing: readonly EmployeeRecord[],
  incoming: readonly EmployeeRecord[],
  mode: DatabaseImportMode,
  timestamp: string,
): MergeSummary<EmployeeRecord> {
  // Validate internal uniqueness inside incoming file
  const seenCodes = new Set<string>();
  const seenNiks = new Set<string>();
  for (const item of incoming) {
    const code = normalizeIdentity(item.employeeCode);
    const nik = normalizeIdentity(item.nationalId);
    if (code) {
      if (seenCodes.has(code)) {
        throw new Error(
          `File import memiliki ID Karyawan duplikat: "${item.employeeCode}" (${item.fullName}).`,
        );
      }
      seenCodes.add(code);
    }
    if (nik) {
      if (seenNiks.has(nik)) {
        throw new Error(
          `File import memiliki NIK duplikat: "${item.nationalId}" (${item.fullName}).`,
        );
      }
      seenNiks.add(nik);
    }
  }

  if (mode === 'replace') {
    const cleaned = incoming.map((record) =>
      record.employmentStatus === 'tetap' && record.employmentEndDate
        ? { ...record, employmentEndDate: undefined }
        : record,
    );
    return {
      nextRecords: cleaned,
      addedCount: cleaned.length,
      updatedCount: 0,
    };
  }

  const nextRecords = existing.map((item) => ({ ...item }));
  let addedCount = 0;
  let updatedCount = 0;

  for (const candidate of incoming) {
    const targetCode = normalizeIdentity(candidate.employeeCode);
    const targetNik = normalizeIdentity(candidate.nationalId);

    const matchIndex = nextRecords.findIndex((item) => {
      if (item.id === candidate.id) return true;
      if (targetCode && normalizeIdentity(item.employeeCode) === targetCode) return true;
      if (targetNik && normalizeIdentity(item.nationalId) === targetNik) return true;
      return false;
    });

    if (matchIndex >= 0) {
      const current = nextRecords[matchIndex];
      const merged: EmployeeRecord = {
        ...current,
        ...candidate,
        id: current.id,
        createdAt: current.createdAt,
        updatedAt: candidate.updatedAt || timestamp,
        employmentEndDate:
          candidate.employmentStatus === 'tetap'
            ? undefined
            : candidate.employmentEndDate,
      };
      nextRecords[matchIndex] = merged;
      updatedCount += 1;
    } else {
      nextRecords.push({
        ...candidate,
        employmentEndDate:
          candidate.employmentStatus === 'tetap'
            ? undefined
            : candidate.employmentEndDate,
      });
      addedCount += 1;
    }
  }

  const finalCodes = new Map<string, string>();
  const finalNiks = new Map<string, string>();
  for (const record of nextRecords) {
    const code = normalizeIdentity(record.employeeCode);
    const nik = normalizeIdentity(record.nationalId);
    if (code) {
      const owner = finalCodes.get(code);
      if (owner) {
        throw new Error(
          `Konflik ID Karyawan "${record.employeeCode}" antara ${owner} dan ${record.fullName}.`,
        );
      }
      finalCodes.set(code, record.fullName);
    }
    if (nik) {
      const owner = finalNiks.get(nik);
      if (owner) {
        throw new Error(
          `Konflik NIK "${record.nationalId}" antara ${owner} dan ${record.fullName}.`,
        );
      }
      finalNiks.set(nik, record.fullName);
    }
  }

  return {
    nextRecords,
    addedCount,
    updatedCount,
  };
}

export function mergeDocumentLikeRecords<
  T extends { id: string; documentNumber?: string; updatedAt: string },
>(
  existing: readonly T[],
  incoming: readonly T[],
  mode: DatabaseImportMode,
): MergeSummary<T> {
  if (mode === 'replace') {
    return {
      nextRecords: incoming.map((item) => ({ ...item })),
      addedCount: incoming.length,
      updatedCount: 0,
    };
  }

  const nextRecords = existing.map((item) => ({ ...item }));
  let addedCount = 0;
  let updatedCount = 0;

  for (const candidate of incoming) {
    const matchIndex = nextRecords.findIndex(
      (item) =>
        item.id === candidate.id ||
        (candidate.documentNumber &&
          item.documentNumber &&
          item.documentNumber === candidate.documentNumber),
    );

    if (matchIndex >= 0) {
      const current = nextRecords[matchIndex];
      nextRecords[matchIndex] = {
        ...candidate,
        id: current.id,
      };
      updatedCount += 1;
    } else {
      nextRecords.push({ ...candidate });
      addedCount += 1;
    }
  }

  return {
    nextRecords,
    addedCount,
    updatedCount,
  };
}

export function mergeLetterNumberRegisters(
  existing: readonly LetterNumberRegisterEntry[],
  incoming: readonly LetterNumberRegisterEntry[],
  mode: DatabaseImportMode,
): MergeSummary<LetterNumberRegisterEntry> {
  if (mode === 'replace') {
    return {
      nextRecords: incoming.map((item) => ({
        ...item,
        letterBook: item.letterBook ?? resolveRegisterEntryBook(item),
      })),
      addedCount: incoming.length,
      updatedCount: 0,
    };
  }

  const normalizeKey = (
    entry: Pick<
      LetterNumberRegisterEntry,
      'letterBook' | 'category' | 'letterNumber' | 'letterCode' | 'notes'
    >,
  ) =>
    `${resolveRegisterEntryBook(entry)}::${entry.letterNumber.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID')}`;

  const nextRecords: LetterNumberRegisterEntry[] = existing.map((item) => ({
    ...item,
    letterBook: item.letterBook ?? resolveRegisterEntryBook(item),
  }));
  let addedCount = 0;
  let updatedCount = 0;

  for (const candidate of incoming) {
    const normalizedCandidate: LetterNumberRegisterEntry = {
      ...candidate,
      letterBook: candidate.letterBook ?? resolveRegisterEntryBook(candidate),
    };
    const targetKey = normalizeKey(normalizedCandidate);
    const matchIndex = nextRecords.findIndex(
      (item) => item.id === normalizedCandidate.id || normalizeKey(item) === targetKey,
    );

    if (matchIndex >= 0) {
      const current = nextRecords[matchIndex];
      nextRecords[matchIndex] = {
        ...normalizedCandidate,
        id: current.id,
      };
      updatedCount += 1;
    } else {
      nextRecords.push(normalizedCandidate);
      addedCount += 1;
    }
  }

  return {
    nextRecords,
    addedCount,
    updatedCount,
  };
}
