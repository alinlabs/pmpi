import { formatDateOnlyId, isValidDateOnly, parseDateOnly } from '../../lib/date-only';
import {
  calculateDailyChecklistSummaryByRange,
  DEFAULT_DAILY_CHECKLIST_CATEGORIES,
  DEFAULT_DAILY_CHECKLIST_TASKS,
  formatDailyChecklistRangeLabel,
  getDaysInDateRange,
  MAX_DAILY_CHECKLIST_RANGE_DAYS,
  mergeDailyChecklistTasksForRange,
  resolveChecklistDateRange,
  resolveTaskCheckedDatesForRange,
  type DailyChecklistTaskItem,
} from './daily-checklist';

export type DailyReportSubtypeCode =
  | 'DAILY_REPORT_HARIAN'
  | 'DAILY_REPORT_PERIODE';

export type DailyReportItemStatus =
  | 'SELESAI'
  | 'PROSES'
  | 'BELUM'
  | 'TIDAK_RELEVAN';

export interface DailyReportEntry {
  code: string;
  category?: string;
  label: string;
  status: DailyReportItemStatus;
  detail?: string;
  output?: string;
  obstacle?: string;
  followUp?: string;
  evidenceNote?: string;
  checkedCount?: number;
  totalTargetDays?: number;
  checkedDates?: string[];
  fromChecklist?: boolean;
}

export interface DailyReportSummary {
  total: number;
  selesai: number;
  proses: number;
  belum: number;
  tidakRelevan: number;
  activeTotal: number;
  completionPercent: number;
  withDetailCount: number;
  withObstacleCount: number;
}

export interface DailyChecklistSourceLike {
  id: string;
  category: string;
  documentNumber: string;
  requestDate: string;
  updatedAt: string;
  employee: {
    fullName: string;
    employeeNumber?: string;
    position: string;
    department: string;
  };
  details: {
    typeCode?: string;
    periodMonth?: string;
    startDate?: string;
    endDate?: string;
    includeSunday?: boolean;
    tasks?: DailyChecklistTaskItem[];
    notes?: string;
    representativeName?: string;
    representativeTitle?: string;
  };
}

export interface SelectableDailyChecklistOption {
  id: string;
  documentNumber: string;
  employeeName: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  includeSunday: boolean;
  totalTasks: number;
  totalChecks: number;
  completionRatePercent: number;
  record: DailyChecklistSourceLike;
}

export interface DailyReportChecklistImportResult {
  entries: DailyReportEntry[];
  typeCode: DailyReportSubtypeCode;
  reportDate: string;
  startDate: string;
  endDate: string;
  sourceChecklistId: string;
  sourceChecklistNumber: string;
  sourceChecklistPeriod: string;
  suggestedSummary?: string;
  suggestedRepresentativeName?: string;
  suggestedRepresentativeTitle?: string;
  importedCount: number;
  matchedExistingCount: number;
}

export const DAILY_REPORT_CATEGORIES = [
  ...DEFAULT_DAILY_CHECKLIST_CATEGORIES,
  'Operasional Khusus',
  'Operasional HRD',
] as const;

export const DAILY_REPORT_STATUS_OPTIONS: ReadonlyArray<{
  value: DailyReportItemStatus;
  label: string;
  shortLabel: string;
}> = [
  { value: 'SELESAI', label: 'Selesai', shortLabel: 'Selesai' },
  { value: 'PROSES', label: 'Dalam Proses', shortLabel: 'Proses' },
  { value: 'BELUM', label: 'Belum Dikerjakan', shortLabel: 'Belum' },
  { value: 'TIDAK_RELEVAN', label: 'Tidak Relevan / N/A', shortLabel: 'N/A' },
];

const WEEKDAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export function isDailyReportPeriodMode(typeCode?: string | null): boolean {
  return typeCode === 'DAILY_REPORT_PERIODE';
}

export function buildDefaultDailyReportEntries(): DailyReportEntry[] {
  return DEFAULT_DAILY_CHECKLIST_TASKS.map((item) => ({
    code: item.code,
    category: item.category,
    label: item.label,
    status: 'BELUM',
    detail: '',
    output: '',
    obstacle: '',
    followUp: '',
    evidenceNote: '',
  }));
}

export function mergeDailyReportEntries(
  existing?: readonly DailyReportEntry[] | null,
): DailyReportEntry[] {
  if (!existing || existing.length === 0) {
    return buildDefaultDailyReportEntries();
  }
  const seenCodes = new Set<string>();
  const normalized: DailyReportEntry[] = [];
  for (const item of existing) {
    const code = item.code?.trim();
    const label = item.label?.trim();
    if (!code || !label || seenCodes.has(code)) continue;
    seenCodes.add(code);
    normalized.push({
      code,
      category: item.category?.trim() || 'Operasional HRD',
      label,
      status: item.status ?? 'BELUM',
      detail: item.detail?.trim() ?? '',
      output: item.output?.trim() ?? '',
      obstacle: item.obstacle?.trim() ?? '',
      followUp: item.followUp?.trim() ?? '',
      evidenceNote: item.evidenceNote?.trim() ?? '',
      ...(typeof item.checkedCount === 'number' ? { checkedCount: item.checkedCount } : {}),
      ...(typeof item.totalTargetDays === 'number'
        ? { totalTargetDays: item.totalTargetDays }
        : {}),
      ...(Array.isArray(item.checkedDates) ? { checkedDates: [...item.checkedDates] } : {}),
      ...(item.fromChecklist ? { fromChecklist: true } : {}),
    });
  }
  return normalized.length > 0 ? normalized : buildDefaultDailyReportEntries();
}

export function addDailyReportEntry(
  entries: readonly DailyReportEntry[],
  label: string,
  category = 'Operasional HRD',
): DailyReportEntry[] {
  const cleanLabel = label.trim();
  if (!cleanLabel) return [...entries];
  const existingCodes = new Set(entries.map((item) => item.code));
  let seq = entries.length + 1;
  let code = `DLR_CUSTOM_${String(seq).padStart(2, '0')}`;
  while (existingCodes.has(code)) {
    seq += 1;
    code = `DLR_CUSTOM_${String(seq).padStart(2, '0')}`;
  }
  return [
    ...entries,
    {
      code,
      category: category.trim() || 'Operasional HRD',
      label: cleanLabel,
      status: 'PROSES',
      detail: '',
      output: '',
      obstacle: '',
      followUp: '',
      evidenceNote: '',
    },
  ];
}

export function removeDailyReportEntry(
  entries: readonly DailyReportEntry[],
  code: string,
): DailyReportEntry[] {
  if (entries.length <= 1) return [...entries];
  return entries.filter((item) => item.code !== code);
}

export function updateDailyReportEntry(
  entries: readonly DailyReportEntry[],
  code: string,
  patch: Partial<Omit<DailyReportEntry, 'code'>>,
): DailyReportEntry[] {
  return entries.map((item) => {
    if (item.code !== code) return item;
    return {
      ...item,
      ...patch,
    };
  });
}

export function setAllDailyReportEntriesStatus(
  entries: readonly DailyReportEntry[],
  status: DailyReportItemStatus,
): DailyReportEntry[] {
  return entries.map((item) => ({ ...item, status }));
}

export function listSelectableDailyChecklists(
  existingDocuments: readonly { category: string }[],
  workWeek: readonly number[] = [1, 2, 3, 4, 5, 6],
  holidays: readonly string[] = [],
): SelectableDailyChecklistOption[] {
  const checklists = existingDocuments.filter(
    (doc): doc is DailyChecklistSourceLike => doc.category === 'checklist-daily',
  );

  return checklists
    .map((record) => {
      const range = resolveChecklistDateRange({
        startDate: record.details.startDate,
        endDate: record.details.endDate,
        periodMonth: record.details.periodMonth,
        requestDate: record.requestDate,
      });
      const includeSunday = record.details.includeSunday ?? true;
      const tasks = mergeDailyChecklistTasksForRange(
        record.details.tasks,
        range.startDate,
        range.endDate,
      );
      const summary = calculateDailyChecklistSummaryByRange(
        tasks,
        range.startDate,
        range.endDate,
        workWeek,
        holidays,
        includeSunday,
      );
      return {
        id: record.id,
        documentNumber: record.documentNumber,
        employeeName: record.employee.fullName || '—',
        periodLabel: formatDailyChecklistRangeLabel(range.startDate, range.endDate, true),
        startDate: range.startDate,
        endDate: range.endDate,
        includeSunday,
        totalTasks: tasks.length,
        totalChecks: summary.totalChecks,
        completionRatePercent: summary.completionRatePercent,
        record,
      };
    })
    .sort((a, b) => b.record.updatedAt.localeCompare(a.record.updatedAt));
}

export function buildDailyReportEntriesFromChecklist(params: {
  checklist: DailyChecklistSourceLike;
  mode?: DailyReportSubtypeCode;
  reportDate?: string;
  existingEntries?: readonly DailyReportEntry[];
  workWeek?: readonly number[];
  holidays?: readonly string[];
}): DailyReportChecklistImportResult {
  const {
    checklist,
    reportDate,
    existingEntries = [],
    workWeek = [1, 2, 3, 4, 5, 6],
    holidays = [],
  } = params;

  const range = resolveChecklistDateRange({
    startDate: checklist.details.startDate,
    endDate: checklist.details.endDate,
    periodMonth: checklist.details.periodMonth,
    requestDate: checklist.requestDate,
  });
  const includeSunday = checklist.details.includeSunday ?? true;
  const days = getDaysInDateRange(
    range.startDate,
    range.endDate,
    workWeek,
    holidays,
    MAX_DAILY_CHECKLIST_RANGE_DAYS,
    includeSunday,
  );
  const workingDaysCount = days.filter((d) => d.isWorkingDay).length || days.length;
  const tasks = mergeDailyChecklistTasksForRange(
    checklist.details.tasks,
    range.startDate,
    range.endDate,
  );

  const isSingleDayRange = range.startDate === range.endDate;
  const effectiveMode: DailyReportSubtypeCode =
    params.mode ?? (isSingleDayRange ? 'DAILY_REPORT_HARIAN' : 'DAILY_REPORT_PERIODE');

  const trimmedReportDate = reportDate?.trim() ?? '';
  const targetDate = isValidDateOnly(trimmedReportDate)
    ? trimmedReportDate
    : isSingleDayRange
      ? range.startDate
      : range.endDate;

  const existingByCode = new Map<string, DailyReportEntry>();
  for (const entry of existingEntries) {
    existingByCode.set(entry.code, entry);
  }

  let matchedExistingCount = 0;

  const mappedEntries: DailyReportEntry[] = tasks.map((task) => {
    const checkedDates = resolveTaskCheckedDatesForRange(task, days);
    const prev = existingByCode.get(task.code);
    if (prev) matchedExistingCount += 1;

    let derivedStatus: DailyReportItemStatus;
    let checkedCount: number;
    let totalTargetDays: number;

    if (effectiveMode === 'DAILY_REPORT_HARIAN') {
      const checkedOnDate = checkedDates.includes(targetDate);
      derivedStatus = checkedOnDate ? 'SELESAI' : 'BELUM';
      checkedCount = checkedOnDate ? 1 : 0;
      totalTargetDays = 1;
    } else {
      checkedCount = checkedDates.length;
      totalTargetDays = workingDaysCount;
      if (checkedCount === 0) {
        derivedStatus = 'BELUM';
      } else if (workingDaysCount > 0 && checkedCount >= workingDaysCount) {
        derivedStatus = 'SELESAI';
      } else {
        derivedStatus = 'PROSES';
      }
    }

    const checklistNote = task.note?.trim() ?? '';
    const existingDetail = prev?.detail?.trim() ?? '';
    const mergedDetail = existingDetail || checklistNote;

    return {
      code: task.code,
      category: task.category?.trim() || prev?.category?.trim() || 'Operasional HRD',
      label: task.label.trim(),
      status: prev?.status === 'TIDAK_RELEVAN' ? 'TIDAK_RELEVAN' : derivedStatus,
      detail: mergedDetail,
      output: prev?.output?.trim() ?? '',
      obstacle: prev?.obstacle?.trim() ?? '',
      followUp: prev?.followUp?.trim() ?? '',
      evidenceNote: prev?.evidenceNote?.trim() ?? '',
      checkedCount,
      totalTargetDays,
      checkedDates,
      fromChecklist: true,
    };
  });

  // Keep user-added custom daily report entries that do not belong to the checklist
  const checklistCodes = new Set(tasks.map((t) => t.code));
  for (const prev of existingEntries) {
    if (!checklistCodes.has(prev.code) && prev.code.startsWith('DLR_CUSTOM_')) {
      mappedEntries.push({ ...prev });
    }
  }

  return {
    entries: mappedEntries,
    typeCode: effectiveMode,
    reportDate: targetDate,
    startDate: range.startDate,
    endDate: range.endDate,
    sourceChecklistId: checklist.id,
    sourceChecklistNumber: checklist.documentNumber,
    sourceChecklistPeriod: formatDailyChecklistRangeLabel(range.startDate, range.endDate, false),
    suggestedSummary: checklist.details.notes?.trim() || undefined,
    suggestedRepresentativeName: checklist.details.representativeName?.trim() || undefined,
    suggestedRepresentativeTitle: checklist.details.representativeTitle?.trim() || undefined,
    importedCount: tasks.length,
    matchedExistingCount,
  };
}

export function calculateDailyReportSummary(
  entries: readonly DailyReportEntry[],
): DailyReportSummary {
  let selesai = 0;
  let proses = 0;
  let belum = 0;
  let tidakRelevan = 0;
  let withDetailCount = 0;
  let withObstacleCount = 0;

  for (const item of entries) {
    switch (item.status) {
      case 'SELESAI':
        selesai += 1;
        break;
      case 'PROSES':
        proses += 1;
        break;
      case 'TIDAK_RELEVAN':
        tidakRelevan += 1;
        break;
      case 'BELUM':
      default:
        belum += 1;
        break;
    }
    if (item.detail?.trim() || item.output?.trim()) {
      withDetailCount += 1;
    }
    if (item.obstacle?.trim()) {
      withObstacleCount += 1;
    }
  }

  const total = entries.length;
  const activeTotal = Math.max(0, total - tidakRelevan);
  const completionPercent =
    activeTotal > 0 ? Math.min(100, Math.round((selesai / activeTotal) * 100)) : 0;

  return {
    total,
    selesai,
    proses,
    belum,
    tidakRelevan,
    activeTotal,
    completionPercent,
    withDetailCount,
    withObstacleCount,
  };
}

export function formatDailyReportStatusLabel(status?: DailyReportItemStatus | null): string {
  switch (status) {
    case 'SELESAI':
      return 'Selesai';
    case 'PROSES':
      return 'Proses';
    case 'TIDAK_RELEVAN':
      return 'N/A';
    case 'BELUM':
    default:
      return 'Belum';
  }
}

export function formatDailyReportDateWithDay(dateIso?: string | null): string {
  const trimmed = dateIso?.trim() ?? '';
  const parsed = parseDateOnly(trimmed);
  if (!parsed) return trimmed || '—';
  const dayIdx = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay();
  const weekday = WEEKDAY_NAMES_ID[dayIdx] ?? '';
  const dateLabel = formatDateOnlyId(trimmed);
  return weekday ? `${weekday}, ${dateLabel}` : dateLabel;
}

export function formatDailyReportPeriodLabel(params: {
  typeCode?: string | null;
  reportDate?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  shortMonth?: boolean;
}): string {
  if (isDailyReportPeriodMode(params.typeCode)) {
    const start = params.startDate?.trim() ?? '';
    const end = params.endDate?.trim() ?? '';
    if (isValidDateOnly(start) && isValidDateOnly(end)) {
      return formatDailyChecklistRangeLabel(start, end, params.shortMonth ?? false);
    }
  }
  const rep = params.reportDate?.trim() ?? '';
  if (isValidDateOnly(rep)) {
    return params.shortMonth ? formatDateOnlyId(rep) : formatDailyReportDateWithDay(rep);
  }
  return '—';
}
