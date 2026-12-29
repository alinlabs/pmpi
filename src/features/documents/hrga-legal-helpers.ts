import type { EmployeeAddress, EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import { formatDateOnlyId, parseDateOnly } from '../../lib/date-only';
import {
  formatContractPersonName,
  simplifyCityName,
  simplifyProvinceName,
} from '../employees/employee-proper-case';
import { calculatePkwtDurationSummary } from './pkwt-duration';

export { formatContractPersonName };

export interface HrgaEmployeeSnapshot {
  employeeCode?: string;
  nationalId?: string;
  birthPlace?: string;
  birthDate?: string;
  gender?: 'Laki-laki' | 'Perempuan';
  phoneNumber?: string;
  ktpAddress?: string;
  ktpStreet?: string;
  ktpVillage?: string;
  ktpDistrict?: string;
  ktpCity?: string;
  ktpProvince?: string;
  directSupervisorPosition?: string;
  joinDate?: string;
  employmentStartDate?: string;
  employmentEndDate?: string;
  referenceNumber?: string;
}

export const PMPI_OFFICIAL_ENTITY = {
  companyNameFull: 'PT Putra Mandiri Perkasa Indonesia',
  companyNameUpper: 'PT. PUTRA MANDIRI PERKASA INDONESIA',
  kopAddressLine1: 'Komplek Rukan Puri Mutiara, Jl. Griya Utama Blok A19, Sunter Agung',
  kopAddressLine2: 'Tanjung Priok, Jakarta Utara, DKI Jakarta',
  kopAddressLine3: 'Telp: (021) 65310892 / 65310893 / 65310894, Fax: (021) 65310895',
  legalDomicileFull:
    'Rukan Puri Mutiara Blok A Rendah No.19, Jl. Griya Utama, Kelurahan Sunter Agung, Kecamatan Tanjung Priok, Kota Jakarta Utara, Provinsi DKI Jakarta',
  businessLine: 'Perdagangan Eceran Alat-alat Pertukangan',
  cityName: 'Jakarta',
  defaultHrgaSignerEmployeeNumber: '151260020',
  defaultHrgaSignerName: 'Maria Dini Prasetio',
  defaultHrgaSignerTitle: 'HRGA SPV',
  defaultDirectorSignerName: 'Ferry Dwicahya Ksatria',
  defaultDirectorSignerTitle: 'Direktur – PT. PMPI',
} as const;

export function resolveDocumentIssueCity(issueCity?: string | null): string {
  const trimmed = issueCity?.trim();
  return trimmed || PMPI_OFFICIAL_ENTITY.cityName;
}

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const INDONESIAN_WEEKDAYS_UPPER = [
  'MINGGU',
  'SENIN',
  'SELASA',
  'RABU',
  'KAMIS',
  'JUMAT',
  'SABTU',
] as const;

const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
] as const;

const ID_UNITS = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
] as const;

const EN_NUMBERS = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
] as const;

const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'] as const;

function convertChunkToIndonesianWords(n: number): string {
  if (n === 0) return '';
  if (n < 12) return ID_UNITS[n];
  if (n < 20) return `${ID_UNITS[n - 10]} Belas`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rem = n % 10;
    return [ `${ID_UNITS[tens]} Puluh`, convertChunkToIndonesianWords(rem) ].filter(Boolean).join(' ');
  }
  if (n < 200) {
    return ['Seratus', convertChunkToIndonesianWords(n - 100)].filter(Boolean).join(' ');
  }
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    return [`${ID_UNITS[hundreds]} Ratus`, convertChunkToIndonesianWords(rem)].filter(Boolean).join(' ');
  }
  if (n < 2000) {
    return ['Seribu', convertChunkToIndonesianWords(n - 1000)].filter(Boolean).join(' ');
  }
  if (n < 1_000_000) {
    const thousands = Math.floor(n / 1000);
    const rem = n % 1000;
    return [`${convertChunkToIndonesianWords(thousands)} Ribu`, convertChunkToIndonesianWords(rem)]
      .filter(Boolean)
      .join(' ');
  }
  if (n < 1_000_000_000) {
    const millions = Math.floor(n / 1_000_000);
    const rem = n % 1_000_000;
    return [`${convertChunkToIndonesianWords(millions)} Juta`, convertChunkToIndonesianWords(rem)]
      .filter(Boolean)
      .join(' ');
  }
  const billions = Math.floor(n / 1_000_000_000);
  const rem = n % 1_000_000_000;
  return [`${convertChunkToIndonesianWords(billions)} Miliar`, convertChunkToIndonesianWords(rem)]
    .filter(Boolean)
    .join(' ');
}

export function numberToIndonesianWords(value: number): string {
  const safe = Math.floor(Math.abs(value));
  if (!Number.isFinite(safe) || safe === 0) return 'Nol';
  return convertChunkToIndonesianWords(safe);
}

export function numberToEnglishWords(value: number): string {
  const safe = Math.floor(Math.abs(value));
  if (safe < 20) return EN_NUMBERS[safe] ?? String(safe);
  if (safe < 100) {
    const tens = Math.floor(safe / 10);
    const rem = safe % 10;
    return rem === 0 ? EN_TENS[tens] : `${EN_TENS[tens]}-${EN_NUMBERS[rem]}`;
  }
  return String(safe);
}

export function formatDateZeroPaddedId(value: string): string {
  const parts = parseDateOnly(value);
  if (!parts) return value;
  const day = String(parts.day).padStart(2, '0');
  const month = INDONESIAN_MONTHS[parts.month - 1];
  return `${day} ${month} ${parts.year}`;
}

const INDONESIAN_WEEKDAYS_TITLE = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export interface LegalDateSentenceParts {
  dayUpper: string;
  dateWordsUpper: string;
  monthUpper: string;
  yearWordsUpper: string;
}

export interface LegalDateTitleCaseParts {
  dayTitle: string;
  dateWordsTitle: string;
  monthTitle: string;
  yearWordsTitle: string;
}

export function formatLegalDateSentenceParts(dateIso: string): LegalDateSentenceParts {
  const parsed = parseDateOnly(dateIso);
  if (!parsed) {
    return {
      dayUpper: '-',
      dateWordsUpper: dateIso.trim() ? dateIso.trim().toUpperCase() : '-',
      monthUpper: '-',
      yearWordsUpper: '-',
    };
  }
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0));
  const dayUpper = INDONESIAN_WEEKDAYS_UPPER[utc.getUTCDay()];
  const dateWordsUpper = numberToIndonesianWords(parsed.day).toUpperCase();
  const monthUpper = INDONESIAN_MONTHS[parsed.month - 1].toUpperCase();
  const yearWordsUpper = numberToIndonesianWords(parsed.year).toUpperCase();
  return { dayUpper, dateWordsUpper, monthUpper, yearWordsUpper };
}

export function formatLegalDateTitleCaseParts(dateIso: string): LegalDateTitleCaseParts {
  const parsed = parseDateOnly(dateIso);
  if (!parsed) {
    return {
      dayTitle: '-',
      dateWordsTitle: dateIso.trim() || '-',
      monthTitle: '-',
      yearWordsTitle: '-',
    };
  }
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0));
  return {
    dayTitle: INDONESIAN_WEEKDAYS_TITLE[utc.getUTCDay()],
    dateWordsTitle: numberToIndonesianWords(parsed.day),
    monthTitle: INDONESIAN_MONTHS[parsed.month - 1],
    yearWordsTitle: numberToIndonesianWords(parsed.year),
  };
}

export function parseRupiahAmount(raw: string | number | undefined | null): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : null;
  }
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Strip currency prefix/suffix and dot thousand separators if purely digits/dots
  const normalized = trimmed.replace(/[^\d]/g, '');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function formatRupiahNumberId(amount: number): string {
  return Math.round(amount).toLocaleString('id-ID');
}

export function formatRupiahWithTerbilang(amount: number): string {
  return `Rp. ${formatRupiahNumberId(amount)},- (${numberToIndonesianWords(amount)} Rupiah)`;
}

export const PB_COMPENSATION_RATE_PER_MONTH = 100_000;

export interface PbCompensationCalculation {
  valid: boolean;
  months: number;
  remainingDays: number;
  amount: number;
  formattedInput: string;
  formattedWithTerbilang: string;
  formulaLabel: string;
}

export function calculatePbCompensation(
  startDate?: string,
  endDate?: string,
): PbCompensationCalculation {
  const cleanStart = startDate?.trim() ?? '';
  const cleanEnd = endDate?.trim() ?? '';
  if (!cleanStart || !cleanEnd) {
    return {
      valid: false,
      months: 0,
      remainingDays: 0,
      amount: 0,
      formattedInput: '',
      formattedWithTerbilang: '',
      formulaLabel: '',
    };
  }

  const summary = calculatePkwtDurationSummary(cleanStart, cleanEnd);
  if (!summary.valid) {
    return {
      valid: false,
      months: 0,
      remainingDays: 0,
      amount: 0,
      formattedInput: '',
      formattedWithTerbilang: '',
      formulaLabel: '',
    };
  }

  const months = summary.fullMonths;
  const amount = months * PB_COMPENSATION_RATE_PER_MONTH;
  const formattedInput = formatRupiahNumberId(amount);
  const formattedWithTerbilang = formatRupiahWithTerbilang(amount);
  const rateLabel = formatRupiahNumberId(PB_COMPENSATION_RATE_PER_MONTH);
  const remainderNote =
    summary.remainingDays > 0 ? ` (+ ${summary.remainingDays} hari)` : '';

  return {
    valid: true,
    months,
    remainingDays: summary.remainingDays,
    amount,
    formattedInput,
    formattedWithTerbilang,
    formulaLabel: `${months} bulan${remainderNote} × Rp ${rateLabel} = ${formattedWithTerbilang}`,
  };
}

export function toRomanMonthUpper(monthOneBased: number): string {
  if (!Number.isInteger(monthOneBased) || monthOneBased < 1 || monthOneBased > 12) {
    return 'I';
  }
  return ROMAN_MONTHS[monthOneBased - 1];
}

export function extractDocumentSequence(documentNumber?: string, padLength = 3): string {
  const match = documentNumber?.match(/-(\d+)$/);
  const seqNum = match ? Number(match[1]) : 1;
  return String(Number.isFinite(seqNum) && seqNum > 0 ? seqNum : 1).padStart(padLength, '0');
}

export function generateHrgaOfficialLetterNumber(
  category: SubmissionCategory,
  requestDate: string,
  documentNumber?: string,
): string {
  const parsed = parseDateOnly(requestDate);
  const day = parsed ? String(parsed.day).padStart(2, '0') : '01';
  const month = parsed ? String(parsed.month).padStart(2, '0') : '01';
  const year = parsed ? String(parsed.year) : String(new Date().getFullYear());
  const romanMonth = parsed ? toRomanMonthUpper(parsed.month) : 'I';
  const seq3 = extractDocumentSequence(documentNumber, 3);

  switch (category) {
    case 'surat-pkwt':
      return `${seq3}/PKWT-PMPI/${romanMonth}/${year}`;
    case 'perjanjian-kerahasiaan':
    case 'surat-offering':
    case 'pb-kompensasi':
    case 'surat-phk':
    case 'pb-pengakhiran':
    case 'risalah-bipartite':
      return `${seq3}/PK/HGA.PMPI/${day}.${month}/${year}`;
    case 'surat-teguran':
      return `${seq3}/ST/HRGA.PMPI/${day}.${month}/${year}`;
    case 'surat-peringatan-hrga':
      return `${seq3}/SP/HGA.PMPI/${day}.${month}/${year}`;
    case 'surat-umum':
    case 'internal-memo':
    case 'surat-pemberitahuan':
      return `${seq3}/IN/HGA.PMPI/${day}.${month}/${year}`;
    case 'surat-referensi':
    case 'sk-kerja':
      return `${seq3}/SK/HRGA.PMPI/${day}.${month}/${year}`;
    default:
      return documentNumber || `${seq3}/HRGA.PMPI/${day}.${month}/${year}`;
  }
}

export function calculateBilingualTenure(
  startDateIso: string,
  endDateIso: string,
): {
  valid: boolean;
  years: number;
  months: number;
  idLabel: string;
  enLabel: string;
} {
  const start = parseDateOnly(startDateIso);
  const end = parseDateOnly(endDateIso);
  if (!start || !end) {
    return { valid: false, years: 0, months: 0, idLabel: '-', enLabel: '-' };
  }
  const startMs = Date.UTC(start.year, start.month - 1, start.day);
  const endMs = Date.UTC(end.year, end.month - 1, end.day);
  if (endMs < startMs) {
    return { valid: false, years: 0, months: 0, idLabel: '-', enLabel: '-' };
  }

  let totalMonths = (end.year - start.year) * 12 + (end.month - start.month);
  if (end.day + 1 < start.day) {
    totalMonths = Math.max(0, totalMonths - 1);
  }
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  const idLabel = `${years} Tahun ${months} Bulan`;
  const yearEn =
    years === 0
      ? 'No Year'
      : years === 1
        ? 'One Year'
        : `${numberToEnglishWords(years)} Years`;
  const monthEn =
    months === 0
      ? 'No Month'
      : months === 1
        ? 'One Month'
        : `${numberToEnglishWords(months)} Months`;

  return {
    valid: true,
    years,
    months,
    idLabel,
    enLabel: `${yearEn} ${monthEn}`,
  };
}

const REASON_TRANSLATION_MAP: Record<string, string> = {
  'habis kontrak': 'End Contract',
  'berakhir kontrak': 'End Contract',
  'kontrak berakhir': 'End Contract',
  'mengundurkan diri': 'Resignation',
  'pengunduran diri': 'Resignation',
  resign: 'Resignation',
  'kesepakatan bersama': 'Mutual Agreement',
  pensiun: 'Retirement',
  'masih aktif bekerja': 'Active Employee',
  'karyawan aktif': 'Active Employee',
  'evaluasi kinerja': 'Performance Evaluation',
  'pelanggaran peraturan': 'Disciplinary Action',
};

export function translateReasonToEnglish(reasonId?: string, explicitEn?: string): string {
  if (explicitEn?.trim()) return explicitEn.trim();
  const clean = (reasonId ?? '').trim();
  if (!clean) return 'End Contract';
  const mapped = REASON_TRANSLATION_MAP[clean.toLowerCase()];
  return mapped ?? clean;
}

export function formatKtpStreetWithRtRw(address?: Partial<EmployeeAddress>): string {
  if (!address) return '-';
  const detail = address.detail?.trim() ?? '';
  const rt = address.rt?.trim();
  const rw = address.rw?.trim();
  const rtRw = rt && rw ? `RT.${rt.padStart(3, '0')} / RW.${rw.padStart(3, '0')}` : '';
  return [detail, rtRw].filter(Boolean).join(', ') || '-';
}

export function formatFullKtpAddress(address?: Partial<EmployeeAddress>): string {
  if (!address) return '-';
  const rt = address.rt?.trim();
  const rw = address.rw?.trim();
  const rtRw = rt && rw ? `RT ${rt.padStart(3, '0')} / RW ${rw.padStart(3, '0')}` : '';
  const parts = [
    address.detail?.trim(),
    rtRw,
    address.village?.trim() ? `Kel. ${address.village.trim()}` : '',
    address.district?.trim() ? `Kec. ${address.district.trim()}` : '',
    address.city?.trim() ? simplifyCityName(address.city) : '',
    address.province?.trim() ? simplifyProvinceName(address.province) : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : '-';
}

export function buildHrgaEmployeeSnapshot(employee: EmployeeRecord): HrgaEmployeeSnapshot {
  return {
    employeeCode: employee.employeeCode.trim(),
    nationalId: employee.nationalId.trim(),
    birthPlace: employee.birthPlace?.trim() || undefined,
    birthDate: employee.birthDate ? formatDateZeroPaddedId(employee.birthDate) : undefined,
    gender: employee.gender,
    phoneNumber: employee.whatsappNumber?.trim() || undefined,
    ktpAddress: formatFullKtpAddress(employee.ktpAddress),
    ktpStreet: formatKtpStreetWithRtRw(employee.ktpAddress),
    ktpVillage: employee.ktpAddress?.village?.trim() || undefined,
    ktpDistrict: employee.ktpAddress?.district?.trim() || undefined,
    ktpCity: employee.ktpAddress?.city?.trim()
      ? simplifyCityName(employee.ktpAddress.city)
      : undefined,
    ktpProvince: employee.ktpAddress?.province?.trim()
      ? simplifyProvinceName(employee.ktpAddress.province)
      : undefined,
    directSupervisorPosition: employee.directSupervisorPosition?.trim() || undefined,
    joinDate: employee.joinDate,
    employmentStartDate: employee.employmentStartDate,
    employmentEndDate: employee.employmentEndDate,
    referenceNumber: employee.referenceNumber?.trim() || undefined,
  };
}

export function resolveHrgaEmployeeIdentity(params: {
  employee: {
    fullName: string;
    employeeNumber?: string;
    position: string;
    department: string;
  };
  snapshot?: HrgaEmployeeSnapshot;
  employeeRecord?: EmployeeRecord | null;
}) {
  const derived = params.employeeRecord
    ? buildHrgaEmployeeSnapshot(params.employeeRecord)
    : undefined;
  const snap = params.snapshot;

  const fallbackTokens = params.employee.employeeNumber?.split('/') ?? [];
  const employeeCode =
    snap?.employeeCode || derived?.employeeCode || fallbackTokens[0]?.trim() || '-';
  const nationalId =
    snap?.nationalId ||
    derived?.nationalId ||
    (fallbackTokens[1]?.trim() || '-');
  const birthPlace = snap?.birthPlace || derived?.birthPlace || '';
  const rawBirthDate = snap?.birthDate || derived?.birthDate || '';
  const birthDate = parseDateOnly(rawBirthDate)
    ? formatDateZeroPaddedId(rawBirthDate)
    : rawBirthDate;
  const birthPlaceDate =
    birthPlace && birthDate
      ? `${birthPlace}, ${birthDate}`
      : birthPlace || birthDate || '-';

  const gender = snap?.gender || derived?.gender || '-';
  const phoneNumber = snap?.phoneNumber || derived?.phoneNumber || '-';
  const ktpAddress = snap?.ktpAddress || derived?.ktpAddress || '-';
  const ktpStreet = snap?.ktpStreet || derived?.ktpStreet || ktpAddress;
  const ktpVillage = snap?.ktpVillage || derived?.ktpVillage || '-';
  const ktpDistrict = snap?.ktpDistrict || derived?.ktpDistrict || '-';
  const rawKtpCity = snap?.ktpCity || derived?.ktpCity || '-';
  const ktpCity = rawKtpCity !== '-' ? simplifyCityName(rawKtpCity) : '-';
  const directSupervisorPosition =
    snap?.directSupervisorPosition || derived?.directSupervisorPosition || '';
  const referenceNumber = snap?.referenceNumber || derived?.referenceNumber || '';

  const fullName =
    formatContractPersonName(params.employee.fullName) ||
    formatContractPersonName(params.employeeRecord?.fullName ?? '');

  return {
    fullName,
    position: params.employee.position,
    department: params.employee.department,
    employeeCode,
    nationalId,
    birthPlaceDate,
    gender,
    phoneNumber,
    ktpAddress,
    ktpStreet,
    ktpVillage,
    ktpDistrict,
    ktpCity,
    directSupervisorPosition,
    referenceNumber,
    startDateDefault: snap?.employmentStartDate || derived?.employmentStartDate,
    endDateDefault: snap?.employmentEndDate || derived?.employmentEndDate,
    agreementDateShort: (dateIso: string) => formatDateOnlyId(dateIso),
  };
}

export function findMatchingEmployeeByCodeOrName(
  employees: readonly EmployeeRecord[],
  criteria: { employeeNumber?: string | null; name?: string | null },
): EmployeeRecord | null {
  const cleanCode = criteria.employeeNumber?.trim().toLowerCase() ?? '';
  if (cleanCode) {
    const byCode = employees.find(
      (item) => item.employeeCode.trim().toLowerCase() === cleanCode,
    );
    if (byCode) return byCode;
  }

  const cleanName = formatContractPersonName(criteria.name ?? '').toLowerCase();
  if (cleanName) {
    const byName = employees.find(
      (item) => formatContractPersonName(item.fullName).toLowerCase() === cleanName,
    );
    if (byName) return byName;
  }

  return null;
}

export function formatSuratTeguranQrText(params: {
  employeeNumber?: string | null;
  name?: string | null;
  title?: string | null;
  fallbackName?: string | null;
}): string {
  const cleanId = params.employeeNumber?.trim() || '-';
  const cleanName =
    formatContractPersonName(params.name?.trim() || params.fallbackName?.trim() || '') || '-';
  const cleanTitle = params.title?.trim() || '-';
  return `${cleanId}\n${cleanName}\n${cleanTitle}`;
}

export type SuratTeguranSignatureType = 'image' | 'qr';

export function isMariaDiniSignatureSigner(params: {
  employeeNumber?: string | null;
  name?: string | null;
  title?: string | null;
}): boolean {
  const normalizedName = (params.name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const normalizedCode = (params.employeeNumber ?? '').trim();
  const normalizedTitle = (params.title ?? '').trim().toLowerCase();

  if (/^maria\s+dini(\s+praset[iy]o)?(\b|,|$)/.test(normalizedName)) {
    return true;
  }

  if (
    normalizedCode === PMPI_OFFICIAL_ENTITY.defaultHrgaSignerEmployeeNumber &&
    (!normalizedName || normalizedName.includes('maria dini'))
  ) {
    return true;
  }

  if (
    !normalizedName &&
    (normalizedTitle === 'hrga spv' || normalizedTitle === 'spv hrga')
  ) {
    return true;
  }

  return false;
}

export interface ResolvedSuratTeguranQrSigner {
  employeeNumber: string;
  name: string;
  title: string;
  qrText: string;
  signatureType: SuratTeguranSignatureType;
}

export function resolveSuratTeguranQrSigner(params: {
  representativeEmployeeNumber?: string | null;
  representativeName?: string | null;
  representativeTitle?: string | null;
  representativeRecord?: EmployeeRecord | null;
}): ResolvedSuratTeguranQrSigner {
  const matched = params.representativeRecord ?? null;
  const rawName = params.representativeName?.trim() ?? '';
  const rawTitle = params.representativeTitle?.trim() ?? '';
  const rawId = params.representativeEmployeeNumber?.trim() ?? '';

  const isDefaultName =
    !rawName ||
    formatContractPersonName(rawName).toLowerCase() ===
      PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName.toLowerCase();

  const employeeNumber =
    rawId ||
    matched?.employeeCode?.trim() ||
    (isDefaultName ? PMPI_OFFICIAL_ENTITY.defaultHrgaSignerEmployeeNumber : '');

  const name = formatContractPersonName(
    rawName || matched?.fullName || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  );

  const title =
    rawTitle ||
    matched?.position?.trim() ||
    (isDefaultName ? PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle : '');

  const signatureType: SuratTeguranSignatureType = isMariaDiniSignatureSigner({
    employeeNumber,
    name,
    title,
  })
    ? 'image'
    : 'qr';

  return {
    employeeNumber,
    name,
    title,
    qrText: formatSuratTeguranQrText({
      employeeNumber,
      name,
      title,
      fallbackName: name,
    }),
    signatureType,
  };
}

