import {
  ATTENDANCE_ABSENCE_TYPES,
  ATTENDANCE_PRESENT_STATUS,
  attendanceRecapStoreSchema,
  normalizeAttendanceStatusLabel,
  type AttendanceAbsenceType,
  type AttendanceNoteItem,
  type AttendanceNoteKind,
  type AttendanceRecapEntry,
  type AttendanceRecapRecord,
  type AttendanceRecapStore,
} from '../../data/schemas/attendance-recap-schema';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { DailyReportEntry } from '../documents/daily-report';
import { addDaysToDateOnly, formatDateOnlyId, isValidDateOnly, parseDateOnly } from '../../lib/date-only';
import { generateId } from '../../lib/id';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';

export const ATTENDANCE_RECAP_STORAGE_KEY = 'hr-pmpi:attendance-recap:v1';

const WEEKDAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const ABSENCE_TYPE_GROUPS: Record<
  AttendanceAbsenceType,
  'izin-cuti' | 'keterlambatan' | 'presensi-tidak-lengkap'
> = {
  Cuti: 'izin-cuti',
  Sakit: 'izin-cuti',
  'Izin Tidak Masuk': 'izin-cuti',
  'Izin Masuk Terlambat': 'keterlambatan',
  'Izin Pulang Cepat': 'izin-cuti',
  'Masuk Terlambat': 'keterlambatan',
  'Pulang Cepat': 'izin-cuti',
  'Tidak Ada Absen Masuk': 'presensi-tidak-lengkap',
  'Tidak Ada Absen Pulang': 'presensi-tidak-lengkap',
  'Tanpa Keterangan': 'izin-cuti',
};

export interface AttendanceRecapSummary {
  totalEntries: number;
  withTypeCount: number;
  countsByType: Record<string, number>;
  uniqueEmployeesCount: number;
  estimatedPresentCount: number;
  izinCutiCount: number;
  lateCount: number;
  missingPunchCount: number;
}

export type AttendanceStatCardTone = 'total' | 'green' | 'orange' | 'red' | 'neutral';

export interface AttendanceStatusStatCard {
  id: string;
  label: string;
  count: number;
  tone: AttendanceStatCardTone;
}

const GREEN_STATUS_SET = new Set<string>(['Hadir', 'Cuti', 'Sakit']);
const RED_STATUS_SET = new Set<string>(['Izin Tidak Masuk', 'Tanpa Keterangan']);
const ORANGE_STATUS_SET = new Set<string>([
  'Izin Masuk Terlambat',
  'Izin Pulang Cepat',
  'Masuk Terlambat',
  'Pulang Cepat',
  'Tidak Ada Absen Masuk',
  'Tidak Ada Absen Pulang',
]);

const SUMMARY_CARD_STATUS_ORDER: readonly string[] = [
  'Cuti',
  'Sakit',
  'Masuk Terlambat',
  'Pulang Cepat',
  'Izin Masuk Terlambat',
  'Izin Pulang Cepat',
  'Tidak Ada Absen Masuk',
  'Tidak Ada Absen Pulang',
  'Izin Tidak Masuk',
  'Tanpa Keterangan',
];

function resolveAttendanceStatCardTone(statusLabel: string): AttendanceStatCardTone {
  if (GREEN_STATUS_SET.has(statusLabel)) return 'green';
  if (RED_STATUS_SET.has(statusLabel)) return 'red';
  if (ORANGE_STATUS_SET.has(statusLabel)) return 'orange';
  return 'neutral';
}

export function buildAttendanceStatusCardStats(
  entries: readonly AttendanceRecapEntry[],
  totalActiveEmployees = 0,
): AttendanceStatusStatCard[] {
  const countsByStatus = new Map<string, number>();
  let presentCount = 0;
  let validRosterCount = 0;

  for (const entry of entries) {
    const rawStatus = normalizeAttendanceStatusLabel(entry.absenceType);
    const isPresent = isAttendancePresentStatus(rawStatus);
    const hasName = entry.employeeName.trim().length > 0;
    const hasNotes = entry.notes.trim().length > 0;
    if (!hasName && !hasNotes && isPresent) continue;

    validRosterCount += 1;
    if (isPresent) {
      presentCount += 1;
    } else {
      countsByStatus.set(rawStatus, (countsByStatus.get(rawStatus) ?? 0) + 1);
    }
  }

  const totalCount = Math.max(validRosterCount, totalActiveEmployees);

  const cards: AttendanceStatusStatCard[] = [
    {
      id: 'total',
      label: 'Total Karyawan',
      count: totalCount,
      tone: 'total',
    },
    {
      id: 'hadir',
      label: ATTENDANCE_PRESENT_STATUS,
      count: presentCount,
      tone: 'green',
    },
  ];

  for (const typeLabel of SUMMARY_CARD_STATUS_ORDER) {
    const count = countsByStatus.get(typeLabel) ?? 0;
    cards.push({
      id: typeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      label: typeLabel,
      count,
      tone: resolveAttendanceStatCardTone(typeLabel),
    });
    countsByStatus.delete(typeLabel);
  }

  const customKeys = Array.from(countsByStatus.keys()).sort((a, b) =>
    a.localeCompare(b, 'id-ID'),
  );
  for (const customKey of customKeys) {
    cards.push({
      id: `custom-${customKey.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      label: customKey,
      count: countsByStatus.get(customKey) ?? 0,
      tone: 'neutral',
    });
  }

  return cards;
}

export const ATTENDANCE_STATUS_CODES: Readonly<Record<string, string>> = {
  Hadir: 'PRS',
  Cuti: 'AL',
  Sakit: 'OP',
  'Izin Tidak Masuk': 'FD',
  'Izin Masuk Terlambat': 'PLT',
  'Izin Pulang Cepat': 'PLE',
  'Masuk Terlambat': 'LT',
  'Pulang Cepat': 'LE',
  'Tidak Ada Absen Masuk': 'ICC/IN',
  'Tidak Ada Absen Pulang': 'ICC/OUT',
  'Tanpa Keterangan': 'FD',
};

export function resolveAttendanceStatusCode(statusLabel: string): string {
  const normalized = normalizeAttendanceStatusLabel(statusLabel);
  return ATTENDANCE_STATUS_CODES[normalized] ?? '';
}

export function formatAttendanceSectionCodeLabel(statusLabel: string): string {
  const code = resolveAttendanceStatusCode(statusLabel);
  return code ? `CODE : ${code}` : '';
}

export function formatAttendanceSectionHeading(
  statusLabel: string,
  count?: number,
): string {
  const base = `STATUS : ${statusLabel.trim().toLocaleUpperCase('id-ID')}`;
  return count !== undefined ? `${base} (${count})` : base;
}

export interface AttendanceRecapFilterCriteria {
  query?: string;
  absenceType?: string;
  month?: string;
}

export type AttendanceRosterFilterMode = 'all' | 'present' | 'exception';

export interface AttendanceRosterEmployeeInput {
  id: string;
  employeeCode: string;
  fullName: string;
  department: string;
  position: string;
}

export const ATTENDANCE_ROSTER_ID_PREFIX = 'roster:';

export function isAttendanceRosterEntryId(id: string): boolean {
  return id.startsWith(ATTENDANCE_ROSTER_ID_PREFIX);
}

export function formatAttendanceShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return parts.join(' ');
  return `${parts[0]} ${parts[1]}`;
}

export function isAttendancePresentStatus(status: string): boolean {
  const normalized = status.trim().toLocaleLowerCase('id-ID');
  return (
    normalized.length === 0 ||
    normalized === ATTENDANCE_PRESENT_STATUS.toLocaleLowerCase('id-ID')
  );
}

export function isAttendanceExceptionEntry(entry: AttendanceRecapEntry): boolean {
  return (
    !isAttendancePresentStatus(entry.absenceType) &&
    (entry.employeeName.trim().length > 0 || entry.notes.trim().length > 0)
  );
}

export function buildAttendanceRosterRows(
  rosterEmployees: readonly AttendanceRosterEmployeeInput[],
  savedEntries: readonly AttendanceRecapEntry[],
): AttendanceRecapEntry[] {
  const consumedIndexes = new Set<number>();

  const rosterRows: AttendanceRecapEntry[] = rosterEmployees.map((emp) => {
    const empIdTrimmed = emp.id.trim();
    const empNameLower = emp.fullName.trim().toLocaleLowerCase('id-ID');

    let matchedIdx = -1;
    for (let i = 0; i < savedEntries.length; i += 1) {
      if (consumedIndexes.has(i)) continue;
      const saved = savedEntries[i];
      if (saved.employeeId?.trim() && saved.employeeId.trim() === empIdTrimmed) {
        matchedIdx = i;
        break;
      }
    }
    if (matchedIdx === -1 && empNameLower) {
      for (let i = 0; i < savedEntries.length; i += 1) {
        if (consumedIndexes.has(i)) continue;
        const saved = savedEntries[i];
        if (
          !saved.employeeId?.trim() &&
          saved.employeeName.trim().toLocaleLowerCase('id-ID') === empNameLower
        ) {
          matchedIdx = i;
          break;
        }
      }
    }

    if (matchedIdx !== -1) {
      consumedIndexes.add(matchedIdx);
      const saved = savedEntries[matchedIdx];
      return {
        id: `${ATTENDANCE_ROSTER_ID_PREFIX}${empIdTrimmed}`,
        employeeId: empIdTrimmed,
        employeeCode: emp.employeeCode.trim() || saved.employeeCode?.trim() || '',
        employeeName: emp.fullName.trim() || saved.employeeName.trim(),
        department: emp.department.trim() || saved.department?.trim() || '',
        position: emp.position.trim() || saved.position?.trim() || '',
        absenceType: saved.absenceType.trim() || ATTENDANCE_PRESENT_STATUS,
        notes: saved.notes ?? '',
      };
    }

    return {
      id: `${ATTENDANCE_ROSTER_ID_PREFIX}${empIdTrimmed}`,
      employeeId: empIdTrimmed,
      employeeCode: emp.employeeCode.trim(),
      employeeName: emp.fullName.trim(),
      department: emp.department.trim(),
      position: emp.position.trim(),
      absenceType: ATTENDANCE_PRESENT_STATUS,
      notes: '',
    };
  });

  const extraRows: AttendanceRecapEntry[] = [];
  for (let i = 0; i < savedEntries.length; i += 1) {
    if (consumedIndexes.has(i)) continue;
    const saved = savedEntries[i];
    extraRows.push({
      id: saved.id.trim() || generateId(),
      employeeId: saved.employeeId?.trim() || '',
      employeeCode: saved.employeeCode?.trim() || '',
      employeeName: saved.employeeName.trim(),
      department: saved.department?.trim() || '',
      position: saved.position?.trim() || '',
      absenceType: saved.absenceType.trim() || ATTENDANCE_PRESENT_STATUS,
      notes: saved.notes ?? '',
    });
  }

  return [...rosterRows, ...extraRows];
}

export function filterAttendanceRosterRows(
  rows: readonly AttendanceRecapEntry[],
  criteria: { query?: string; mode?: AttendanceRosterFilterMode },
): AttendanceRecapEntry[] {
  const mode = criteria.mode ?? 'all';
  const q = (criteria.query ?? '').trim().toLocaleLowerCase('id-ID');

  return rows.filter((row) => {
    const isPresent = isAttendancePresentStatus(row.absenceType);
    if (mode === 'present' && !isPresent) return false;
    if (mode === 'exception' && isPresent) return false;

    if (q) {
      const hay = [
        row.employeeName,
        row.employeeCode ?? '',
        row.department ?? '',
        row.position ?? '',
        row.absenceType,
        row.notes,
      ]
        .join(' ')
        .toLocaleLowerCase('id-ID');
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

export function createEmptyAttendanceRecapEntry(
  overrides: Partial<AttendanceRecapEntry> = {},
): AttendanceRecapEntry {
  return {
    id: overrides.id ?? generateId(),
    employeeId: overrides.employeeId ?? '',
    employeeCode: overrides.employeeCode ?? '',
    employeeName: overrides.employeeName ?? '',
    department: overrides.department ?? '',
    position: overrides.position ?? '',
    absenceType: overrides.absenceType ?? '',
    notes: overrides.notes ?? '',
  };
}

export function createEmptyAttendanceNoteItem(
  kind: AttendanceNoteKind,
  overrides: Partial<AttendanceNoteItem> = {},
): AttendanceNoteItem {
  return {
    id: overrides.id ?? generateId(),
    kind,
    content: overrides.content ?? '',
    employeeId: overrides.employeeId ?? '',
    employeeCode: overrides.employeeCode ?? '',
    employeeName: overrides.employeeName ?? '',
    department: overrides.department ?? '',
    position: overrides.position ?? '',
  };
}

export function parseGeneralNotesToNoteItems(generalNotes: string): AttendanceNoteItem[] {
  return generalNotes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => line.replace(/^[-•*]\s+/, ''))
    .map((content) => createEmptyAttendanceNoteItem('custom', { content }));
}

export function resolveInitialAttendanceNoteItems(
  record: Pick<AttendanceRecapRecord, 'generalNotes' | 'noteItems'> | null | undefined,
): AttendanceNoteItem[] {
  if (!record) return [];
  if (record.noteItems && record.noteItems.length > 0) {
    return record.noteItems.map((item) => ({
      id: item.id.trim() || generateId(),
      kind: item.kind === 'employee' ? 'employee' : 'custom',
      content: item.content ?? '',
      employeeId: item.employeeId?.trim() || '',
      employeeCode: item.employeeCode?.trim() || '',
      employeeName: item.employeeName?.trim() || '',
      department: item.department?.trim() || '',
      position: item.position?.trim() || '',
    }));
  }
  return parseGeneralNotesToNoteItems(record.generalNotes ?? '');
}

export function sanitizeAttendanceNoteItems(
  items: readonly AttendanceNoteItem[],
): AttendanceNoteItem[] {
  return items
    .map((item) => ({
      id: item.id.trim() || generateId(),
      kind: item.kind === 'employee' ? ('employee' as const) : ('custom' as const),
      content: item.content.trim(),
      employeeId: item.employeeId?.trim() || '',
      employeeCode: item.employeeCode?.trim() || '',
      employeeName: item.employeeName?.trim() || '',
      department: item.department?.trim() || '',
      position: item.position?.trim() || '',
    }))
    .filter((item) => item.content.length > 0);
}

export function formatAttendanceNoteItemsText(
  items: readonly AttendanceNoteItem[],
): string {
  return sanitizeAttendanceNoteItems(items)
    .map((item) => {
      if (item.kind === 'employee' && item.employeeName) {
        return `${item.employeeName} : ${item.content}`;
      }
      return item.content;
    })
    .join('\n');
}

export function createEmptyAttendanceRecapRecord(dateIso: string): AttendanceRecapRecord {
  return {
    date: dateIso,
    entries: [],
    generalNotes: '',
    noteItems: [],
    updatedAt: new Date().toISOString(),
  };
}

export function formatAttendanceDateWithDay(dateIso: string): string {
  const trimmed = dateIso.trim();
  const parsed = parseDateOnly(trimmed);
  if (!parsed) return trimmed || '—';
  const dayIdx = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay();
  const weekday = WEEKDAY_NAMES_ID[dayIdx] ?? '';
  const dateLabel = formatDateOnlyId(trimmed);
  return weekday ? `${weekday}, ${dateLabel}` : dateLabel;
}

export function shiftAttendanceDate(dateIso: string, deltaDays: number): string {
  if (!isValidDateOnly(dateIso)) return dateIso;
  return addDaysToDateOnly(dateIso, deltaDays);
}

export function loadAttendanceRecapStore(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): AttendanceRecapStore {
  if (!storage) {
    return { schemaVersion: 1, records: [] };
  }
  try {
    const raw = storage.getItem(ATTENDANCE_RECAP_STORAGE_KEY);
    if (!raw) {
      return { schemaVersion: 1, records: [] };
    }
    const parsedJson: unknown = JSON.parse(raw);
    const validated = attendanceRecapStoreSchema.safeParse(parsedJson);
    if (!validated.success) {
      return { schemaVersion: 1, records: [] };
    }
    return {
      schemaVersion: 1,
      records: [...validated.data.records]
        .map((record) => ({
          ...record,
          entries: record.entries.map((entry) => ({
            ...entry,
            absenceType: normalizeAttendanceStatusLabel(entry.absenceType),
          })),
        }))
        .sort((a, b) => b.date.localeCompare(a.date)),
    };
  } catch {
    return { schemaVersion: 1, records: [] };
  }
}

export function saveAttendanceRecapStore(
  store: AttendanceRecapStore,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): boolean {
  if (!storage) return false;
  try {
    const sorted: AttendanceRecapStore = {
      schemaVersion: 1,
      records: [...store.records].sort((a, b) => b.date.localeCompare(a.date)),
    };
    storage.setItem(ATTENDANCE_RECAP_STORAGE_KEY, JSON.stringify(sorted));
    return true;
  } catch {
    return false;
  }
}

export function getAttendanceRecapByDate(
  dateIso: string,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): AttendanceRecapRecord | null {
  if (!isValidDateOnly(dateIso)) return null;
  const store = loadAttendanceRecapStore(storage);
  return store.records.find((record) => record.date === dateIso) ?? null;
}

export function sanitizeAttendanceRecapEntries(
  entries: readonly AttendanceRecapEntry[],
): AttendanceRecapEntry[] {
  return entries
    .map((entry) => ({
      id: entry.id.trim() || generateId(),
      employeeId: entry.employeeId?.trim() || '',
      employeeCode: entry.employeeCode?.trim() || '',
      employeeName: entry.employeeName.trim(),
      department: entry.department?.trim() || '',
      position: entry.position?.trim() || '',
      absenceType: normalizeAttendanceStatusLabel(entry.absenceType),
      notes: entry.notes.trim(),
    }))
    .filter((entry) => {
      const hasName = entry.employeeName.length > 0;
      const hasNotes = entry.notes.length > 0;
      const isPresent = isAttendancePresentStatus(entry.absenceType);
      // Keep non-Hadir rows (absences/issues) or Hadir rows that carry explicit notes
      if (!isPresent) {
        return hasName || hasNotes || entry.absenceType.length > 0;
      }
      return hasNotes;
    });
}

export function validateAttendanceRecapEntries(
  entries: readonly AttendanceRecapEntry[],
): Record<string, { employeeName?: string; absenceType?: string }> {
  const errors: Record<string, { employeeName?: string; absenceType?: string }> = {};
  for (const entry of entries) {
    const hasName = entry.employeeName.trim().length > 0;
    const isPresent = isAttendancePresentStatus(entry.absenceType);
    const hasType = entry.absenceType.trim().length > 0;
    const hasNotes = entry.notes.trim().length > 0;
    if (!hasName && isPresent && !hasNotes) continue;
    if (isPresent && !hasNotes) continue;
    const rowError: { employeeName?: string; absenceType?: string } = {};
    if (!hasName) {
      rowError.employeeName = 'Pilih atau ketik nama karyawan.';
    }
    if (!hasType && !isAttendanceRosterEntryId(entry.id)) {
      rowError.absenceType = 'Pilih status atau jenis ketidakhadiran.';
    }
    if (rowError.employeeName || rowError.absenceType) {
      errors[entry.id] = rowError;
    }
  }
  return errors;
}

export function upsertAttendanceRecapRecord(
  input: {
    date: string;
    entries: readonly AttendanceRecapEntry[];
    generalNotes: string;
    noteItems?: readonly AttendanceNoteItem[];
    updatedAt?: string;
  },
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): AttendanceRecapRecord {
  const store = loadAttendanceRecapStore(storage);
  const cleanedEntries = sanitizeAttendanceRecapEntries(input.entries);
  const cleanedNoteItems = input.noteItems
    ? sanitizeAttendanceNoteItems(input.noteItems)
    : undefined;
  const serializedNotes =
    cleanedNoteItems !== undefined
      ? formatAttendanceNoteItemsText(cleanedNoteItems)
      : input.generalNotes.trim();
  const record: AttendanceRecapRecord = {
    date: input.date.trim(),
    entries: cleanedEntries,
    generalNotes: serializedNotes,
    noteItems: cleanedNoteItems ?? parseGeneralNotesToNoteItems(serializedNotes),
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  };

  const nextRecords = store.records.filter((item) => item.date !== record.date);
  nextRecords.push(record);
  nextRecords.sort((a, b) => b.date.localeCompare(a.date));
  saveAttendanceRecapStore({ schemaVersion: 1, records: nextRecords }, storage);
  return record;
}

export function deleteAttendanceRecapByDate(
  dateIso: string,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): AttendanceRecapRecord[] {
  const store = loadAttendanceRecapStore(storage);
  const nextRecords = store.records.filter((item) => item.date !== dateIso);
  saveAttendanceRecapStore({ schemaVersion: 1, records: nextRecords }, storage);
  return nextRecords;
}

export function calculateAttendanceRecapSummary(
  entries: readonly AttendanceRecapEntry[],
  totalActiveEmployees = 0,
): AttendanceRecapSummary {
  const countsByType: Record<string, number> = {};
  for (const label of ATTENDANCE_ABSENCE_TYPES) {
    countsByType[label] = 0;
  }

  const uniqueEmployees = new Set<string>();
  const absentFullDayEmployees = new Set<string>();
  let totalEntries = 0;
  let withTypeCount = 0;
  let izinCutiCount = 0;
  let lateCount = 0;
  let missingPunchCount = 0;

  for (const entry of entries) {
    const cleanName = entry.employeeName.trim();
    const cleanType = normalizeAttendanceStatusLabel(entry.absenceType);
    if (isAttendancePresentStatus(cleanType)) continue;
    if (!cleanName && !cleanType) continue;

    totalEntries += 1;
    const empKey = (entry.employeeId?.trim() || cleanName).toLocaleLowerCase('id-ID');
    if (empKey) {
      uniqueEmployees.add(empKey);
    }

    if (cleanType) {
      withTypeCount += 1;
      countsByType[cleanType] = (countsByType[cleanType] ?? 0) + 1;

      if (
        cleanType === 'Izin Tidak Masuk' ||
        cleanType === 'Sakit' ||
        cleanType === 'Cuti' ||
        cleanType === 'Tanpa Keterangan'
      ) {
        izinCutiCount += 1;
        if (empKey) absentFullDayEmployees.add(empKey);
      } else if (
        cleanType === 'Izin Pulang Cepat' ||
        cleanType === 'Pulang Cepat' ||
        cleanType === 'Pulang Lebih Awal'
      ) {
        izinCutiCount += 1;
      } else if (
        cleanType === 'Izin Masuk Terlambat' ||
        cleanType === 'Masuk Terlambat' ||
        cleanType === 'Terlambat Masuk'
      ) {
        lateCount += 1;
      } else if (
        cleanType === 'Tidak Ada Absen Masuk' ||
        cleanType === 'Tidak Ada Absen Pulang'
      ) {
        missingPunchCount += 1;
      }
    }
  }

  const estimatedPresentCount =
    totalActiveEmployees > 0
      ? Math.max(0, totalActiveEmployees - absentFullDayEmployees.size)
      : 0;

  return {
    totalEntries,
    withTypeCount,
    countsByType,
    uniqueEmployeesCount: uniqueEmployees.size,
    estimatedPresentCount,
    izinCutiCount,
    lateCount,
    missingPunchCount,
  };
}

export function filterAttendanceRecapRecords(
  records: readonly AttendanceRecapRecord[],
  criteria: AttendanceRecapFilterCriteria,
): AttendanceRecapRecord[] {
  const q = (criteria.query ?? '').trim().toLocaleLowerCase('id-ID');
  const typeFilter = (criteria.absenceType ?? '').trim();
  const monthFilter = (criteria.month ?? '').trim();

  return records.filter((record) => {
    if (monthFilter && !record.date.startsWith(monthFilter)) {
      return false;
    }

    if (typeFilter) {
      const hasType = record.entries.some((entry) => entry.absenceType === typeFilter);
      if (!hasType) return false;
    }

    if (q) {
      const dateLabel = formatAttendanceDateWithDay(record.date).toLocaleLowerCase('id-ID');
      const matchesDate = record.date.includes(q) || dateLabel.includes(q);
      const matchesGeneralNotes = record.generalNotes
        .toLocaleLowerCase('id-ID')
        .includes(q);
      const matchesNoteItems = (record.noteItems ?? []).some(
        (item) =>
          item.content.toLocaleLowerCase('id-ID').includes(q) ||
          (item.employeeName ?? '').toLocaleLowerCase('id-ID').includes(q) ||
          (item.employeeCode ?? '').toLocaleLowerCase('id-ID').includes(q),
      );
      const matchesEntry = record.entries.some((entry) => {
        return (
          entry.employeeName.toLocaleLowerCase('id-ID').includes(q) ||
          (entry.employeeCode ?? '').toLocaleLowerCase('id-ID').includes(q) ||
          (entry.department ?? '').toLocaleLowerCase('id-ID').includes(q) ||
          entry.absenceType.toLocaleLowerCase('id-ID').includes(q) ||
          entry.notes.toLocaleLowerCase('id-ID').includes(q)
        );
      });
      if (!matchesDate && !matchesGeneralNotes && !matchesNoteItems && !matchesEntry) {
        return false;
      }
    }

    return true;
  });
}

export function formatAttendanceRecapTextSummary(params: {
  date: string;
  entries: readonly AttendanceRecapEntry[];
  generalNotes: string;
  noteItems?: readonly AttendanceNoteItem[];
}): string {
  const cleaned = sanitizeAttendanceRecapEntries(params.entries).filter(
    (entry) => !isAttendancePresentStatus(entry.absenceType),
  );
  const upperDate = formatDateOnlyId(params.date.trim()).toLocaleUpperCase('id-ID');

  const lines: string[] = [
    '*DAILY REPORT*',
    `*${upperDate || params.date.trim().toUpperCase()}*`,
    '----------------------------------',
  ];

  // Group entries by absenceType while preserving canonical order first, then custom types
  const grouped = new Map<string, AttendanceRecapEntry[]>();
  for (const type of ATTENDANCE_ABSENCE_TYPES) {
    grouped.set(type, []);
  }
  for (const entry of cleaned) {
    const key = entry.absenceType || 'Lainnya';
    const bucket = grouped.get(key) ?? [];
    bucket.push(entry);
    grouped.set(key, bucket);
  }

  let hasSection = false;
  for (const [absenceType, items] of grouped.entries()) {
    if (items.length === 0) continue;
    if (hasSection) {
      lines.push('');
    }
    hasSection = true;
    lines.push(`*${absenceType}*`);
    items.forEach((item, index) => {
      const name = item.employeeName || '—';
      const note = item.notes.trim();
      lines.push(note ? `${index + 1}. ${name} : ${note}` : `${index + 1}. ${name}`);
    });
  }

  const rawNotesText =
    params.noteItems !== undefined
      ? formatAttendanceNoteItemsText(params.noteItems)
      : params.generalNotes;

  const noteLines = rawNotesText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => line.replace(/^[-•*]\s+/, ''));

  if (noteLines.length > 0) {
    if (hasSection) {
      lines.push('');
    }
    lines.push('*Catatan Lainnya*');
    for (const line of noteLines) {
      lines.push(`- ${line}`);
    }
  }

  return lines.join('\n');
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildAttendanceRecapCsv(records: readonly AttendanceRecapRecord[]): string {
  const header = [
    'Tanggal',
    'ID Karyawan',
    'Nama Karyawan',
    'Departemen',
    'Jenis Ketidakhadiran',
    'Keterangan',
    'Catatan Lainnya / Daily Report',
  ];
  const rows: string[] = [header.map(escapeCsvCell).join(',')];

  for (const record of records) {
    const exceptionEntries = record.entries.filter(
      (entry) => !isAttendancePresentStatus(entry.absenceType),
    );
    if (exceptionEntries.length === 0) {
      rows.push(
        [
          record.date,
          '',
          'Nihil (Semua Hadir)',
          '',
          '',
          '',
          record.generalNotes.replace(/\r?\n/g, ' | '),
        ]
          .map(escapeCsvCell)
          .join(','),
      );
      continue;
    }

    for (const entry of exceptionEntries) {
      rows.push(
        [
          record.date,
          entry.employeeCode ?? '',
          entry.employeeName,
          entry.department ?? '',
          entry.absenceType,
          entry.notes,
          record.generalNotes.replace(/\r?\n/g, ' | '),
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function applyAttendanceRecapToDailyReportEntries(
  baseEntries: readonly DailyReportEntry[],
  recap: AttendanceRecapRecord,
): {
  entries: DailyReportEntry[];
  summaryText: string;
} {
  const cleaned = sanitizeAttendanceRecapEntries(recap.entries).filter(
    (entry) => !isAttendancePresentStatus(entry.absenceType),
  );
  const izinCutiItems = cleaned.filter(
    (e) =>
      e.absenceType === 'Izin Tidak Masuk' ||
      e.absenceType === 'Sakit' ||
      e.absenceType === 'Cuti' ||
      e.absenceType === 'Tanpa Keterangan' ||
      e.absenceType === 'Izin Pulang Cepat' ||
      e.absenceType === 'Pulang Cepat' ||
      e.absenceType === 'Pulang Lebih Awal',
  );
  const lateItems = cleaned.filter(
    (e) =>
      e.absenceType === 'Izin Masuk Terlambat' ||
      e.absenceType === 'Masuk Terlambat' ||
      e.absenceType === 'Terlambat Masuk',
  );
  const missingItems = cleaned.filter(
    (e) =>
      e.absenceType === 'Tidak Ada Absen Masuk' ||
      e.absenceType === 'Tidak Ada Absen Pulang',
  );

  const formatList = (items: readonly AttendanceRecapEntry[]): string =>
    items
      .map((item) => {
        const parts = [`${item.employeeName} (${item.absenceType})`];
        if (item.notes) parts.push(item.notes);
        return parts.join(' — ');
      })
      .join('; ');

  const updatedEntries = baseEntries.map((entry) => {
    if (entry.code === 'DLY_CEK_KETIDAKHADIRAN') {
      return {
        ...entry,
        status: 'SELESAI' as const,
        detail:
          izinCutiItems.length > 0
            ? `Rekap ketidakhadiran: ${formatList(izinCutiItems)}`
            : 'Tidak ada karyawan izin/sakit/cuti/pulang cepat yang tercatat.',
        output: `${izinCutiItems.length} catatan ketidakhadiran`,
      };
    }
    if (entry.code === 'DLY_CEK_KETERLAMBATAN') {
      return {
        ...entry,
        status: 'SELESAI' as const,
        detail:
          lateItems.length > 0
            ? `Rekap keterlambatan: ${formatList(lateItems)}`
            : 'Tidak ada karyawan terlambat yang tercatat.',
        output: `${lateItems.length} catatan keterlambatan`,
      };
    }
    if (entry.code === 'DLY_VERIFIKASI_KETIDAKSESUAIAN') {
      return {
        ...entry,
        status: 'SELESAI' as const,
        detail:
          missingItems.length > 0
            ? `Presensi tidak lengkap: ${formatList(missingItems)}`
            : 'Tidak ada data absen masuk/pulang yang hilang.',
        output: `${missingItems.length} ketidaksesuaian presensi`,
      };
    }
    if (entry.code === 'DLY_LAPORAN_HARIAN' && recap.generalNotes.trim()) {
      return {
        ...entry,
        status: 'SELESAI' as const,
        detail: recap.generalNotes.trim(),
      };
    }
    return entry;
  });

  const summaryText = recap.generalNotes.trim()
    ? recap.generalNotes.trim()
    : cleaned.length > 0
      ? `Rekap presensi ${formatAttendanceDateWithDay(recap.date)}: ${cleaned.length} catatan (${izinCutiItems.length} izin/cuti/pulang awal, ${lateItems.length} terlambat, ${missingItems.length} absen tidak lengkap).`
      : `Rekap presensi ${formatAttendanceDateWithDay(recap.date)}: seluruh karyawan tercatat hadir normal.`;

  return {
    entries: updatedEntries,
    summaryText,
  };
}

export function resolveMatchedEmployeeForRecapEntry(
  employees: readonly EmployeeRecord[],
  value: string,
): EmployeeRecord | null {
  const byId = employees.find((emp) => emp.id === value);
  if (byId) return byId;
  const normalized = value.trim().toLocaleLowerCase('id-ID');
  if (!normalized) return null;
  return (
    employees.find(
      (emp) => emp.fullName.trim().toLocaleLowerCase('id-ID') === normalized,
    ) ?? null
  );
}
