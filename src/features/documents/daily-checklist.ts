import { compareDateOnly, formatDateOnlyId, getTodayDateOnly, isValidDateOnly, parseDateOnly } from '../../lib/date-only';

export type DailyChecklistPdfOrientationSetting = 'auto' | 'portrait' | 'landscape';
export type DailyChecklistResolvedOrientation = 'portrait' | 'landscape';

export interface DailyChecklistOrientationDecision {
  setting: DailyChecklistPdfOrientationSetting;
  resolved: DailyChecklistResolvedOrientation;
  recommended: DailyChecklistResolvedOrientation;
  isTooDenseForPortrait: boolean;
  dayCount: number;
  maxPortraitDays: number;
  estimatedPortraitDayColMm: number;
}

export interface DailyChecklistTaskItem {
  code: string;
  category?: string;
  label: string;
  checkedDays: number[];
  checkedDates?: string[];
  note?: string;
}

export interface DailyChecklistTaskTemplate {
  readonly code: string;
  readonly category: string;
  readonly label: string;
}

export interface DailyChecklistMonthDay {
  day: number;
  dateIso: string;
  weekdayIndex: number;
  weekdayShort: string;
  weekdayInitial: string;
  isSunday: boolean;
  isHoliday: boolean;
  isWorkingDay: boolean;
}

export interface DailyChecklistSummary {
  totalTasks: number;
  daysInMonth: number;
  totalDays: number;
  workingDaysCount: number;
  totalChecks: number;
  workingDayChecks: number;
  totalTargetSlots: number;
  completionRatePercent: number;
  perTaskCount: Record<string, number>;
  perDayCount: Record<number, number>;
  perDateCount: Record<string, number>;
}

const WEEKDAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
const WEEKDAY_INITIAL_ID = ['M', 'S', 'S', 'R', 'K', 'J', 'S'] as const;

const MONTH_NAMES_ID = [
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

const MONTH_SHORT_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export const MAX_DAILY_CHECKLIST_RANGE_DAYS = 62;

export const DEFAULT_DAILY_CHECKLIST_CATEGORIES = [
  'Absensi & Kehadiran',
  'Administrasi & SDM',
  'Database & Kepatuhan',
  'Koordinasi & Laporan',
] as const;

export const DEFAULT_DAILY_CHECKLIST_TASKS: readonly DailyChecklistTaskTemplate[] = [
  {
    code: 'DLY_CEK_PRESENSI_MASUK',
    category: 'Absensi & Kehadiran',
    label: 'Cek Presensi Masuk',
  },
  {
    code: 'DLY_CEK_KETIDAKHADIRAN',
    category: 'Absensi & Kehadiran',
    label: 'Cek Ketidakhadiran',
  },
  {
    code: 'DLY_CEK_KETERLAMBATAN',
    category: 'Absensi & Kehadiran',
    label: 'Cek Keterlambatan',
  },
  {
    code: 'DLY_VERIFIKASI_KETIDAKSESUAIAN',
    category: 'Absensi & Kehadiran',
    label: 'Verifikasi Ketidaksesuaian',
  },
  {
    code: 'DLY_PEMBUATAN_DOKUMEN',
    category: 'Administrasi & SDM',
    label: 'Pembuatan Dokumen',
  },
  {
    code: 'DLY_REKAP_NOTULENSI',
    category: 'Koordinasi & Laporan',
    label: 'Rekap Notulensi',
  },
  {
    code: 'DLY_CEK_PRESENSI_PULANG',
    category: 'Absensi & Kehadiran',
    label: 'Cek Presensi Pulang',
  },
  {
    code: 'DLY_TAMBAHAN',
    category: 'Operasional Khusus',
    label: 'Tambahan',
  },
  {
    code: 'DLY_LAPORAN_HARIAN',
    category: 'Koordinasi & Laporan',
    label: 'Laporan Harian',
  },
];

export function isValidPeriodMonth(value: string | null | undefined): boolean {
  if (!value) return false;
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value.trim());
}

export function resolveDefaultPeriodMonth(requestDate?: string | null, timeZone?: string): string {
  const trimmedDate = requestDate?.trim() ?? '';
  if (/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(trimmedDate)) {
    return trimmedDate.slice(0, 7);
  }
  return getTodayDateOnly(timeZone).slice(0, 7);
}

export function parsePeriodMonth(periodMonth: string): { year: number; month: number } | null {
  const trimmed = periodMonth.trim();
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || year > 2100) return null;
  return { year, month };
}

export function getMonthDayCount(periodMonth: string): number {
  const parsed = parsePeriodMonth(periodMonth);
  if (!parsed) return 31;
  return new Date(Date.UTC(parsed.year, parsed.month, 0)).getUTCDate();
}

export function getMonthDateBounds(periodMonth: string): { startDate: string; endDate: string } {
  const parsed = parsePeriodMonth(periodMonth);
  if (!parsed) {
    const fallback = getTodayDateOnly('Asia/Jakarta').slice(0, 7);
    return getMonthDateBounds(fallback);
  }
  const mm = String(parsed.month).padStart(2, '0');
  const lastDay = String(getMonthDayCount(periodMonth)).padStart(2, '0');
  return {
    startDate: `${parsed.year}-${mm}-01`,
    endDate: `${parsed.year}-${mm}-${lastDay}`,
  };
}

export function resolveChecklistDateRange(params: {
  startDate?: string | null;
  endDate?: string | null;
  periodMonth?: string | null;
  requestDate?: string | null;
  timeZone?: string;
}): { startDate: string; endDate: string; periodMonth: string } {
  const rawStart = params.startDate?.trim() ?? '';
  const rawEnd = params.endDate?.trim() ?? '';

  if (isValidDateOnly(rawStart) && isValidDateOnly(rawEnd) && compareDateOnly(rawStart, rawEnd) <= 0) {
    return {
      startDate: rawStart,
      endDate: rawEnd,
      periodMonth: rawStart.slice(0, 7),
    };
  }

  const periodMonth = isValidPeriodMonth(params.periodMonth)
    ? params.periodMonth!.trim()
    : resolveDefaultPeriodMonth(params.requestDate, params.timeZone);
  const bounds = getMonthDateBounds(periodMonth);
  return {
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    periodMonth,
  };
}

export function countInclusiveRangeDays(startDate: string, endDate: string): number {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end) return 0;
  const startMs = Date.UTC(start.year, start.month - 1, start.day);
  const endMs = Date.UTC(end.year, end.month - 1, end.day);
  if (endMs < startMs) return 0;
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

export function formatPeriodMonthId(periodMonth: string): string {
  const parsed = parsePeriodMonth(periodMonth);
  if (!parsed) return periodMonth.trim() || '—';
  const monthName = MONTH_NAMES_ID[parsed.month - 1] ?? String(parsed.month);
  return `${monthName} ${parsed.year}`;
}

export function formatDailyChecklistRangeLabel(
  startDate: string,
  endDate: string,
  shortMonth = false,
): string {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end) {
    return '—';
  }
  if (compareDateOnly(startDate, endDate) > 0) {
    return `${formatDateOnlyId(startDate)} – ${formatDateOnlyId(endDate)}`;
  }

  const monthNames = shortMonth ? MONTH_SHORT_NAMES_ID : MONTH_NAMES_ID;
  const startMonth = monthNames[start.month - 1] ?? String(start.month);
  const endMonth = monthNames[end.month - 1] ?? String(end.month);

  if (start.year === end.year && start.month === end.month && start.day === end.day) {
    return `${start.day} ${startMonth} ${start.year}`;
  }
  if (start.year === end.year && start.month === end.month) {
    return `${start.day} – ${end.day} ${endMonth} ${end.year}`;
  }
  if (start.year === end.year) {
    return `${start.day} ${startMonth} – ${end.day} ${endMonth} ${end.year}`;
  }
  return `${start.day} ${startMonth} ${start.year} – ${end.day} ${endMonth} ${end.year}`;
}

export function getDaysInDateRange(
  startDate: string,
  endDate: string,
  workWeek: readonly number[] = [1, 2, 3, 4, 5, 6],
  holidays: readonly string[] = [],
  maxDays = MAX_DAILY_CHECKLIST_RANGE_DAYS,
  includeSunday = true,
): DailyChecklistMonthDay[] {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end) return [];

  const startMs = Date.UTC(start.year, start.month - 1, start.day);
  const endMs = Date.UTC(end.year, end.month - 1, end.day);
  if (endMs < startMs) return [];

  const workWeekSet = new Set(workWeek);
  const holidaySet = new Set(holidays.map((item) => item.trim()));

  const result: DailyChecklistMonthDay[] = [];
  const totalDays = Math.min(maxDays, Math.round((endMs - startMs) / 86_400_000) + 1);

  for (let offset = 0; offset < totalDays; offset += 1) {
    const cursor = new Date(startMs + offset * 86_400_000);
    const yyyy = cursor.getUTCFullYear();
    const mm = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    const day = cursor.getUTCDate();
    const dd = String(day).padStart(2, '0');
    const dateIso = `${yyyy}-${mm}-${dd}`;
    const weekdayIndex = cursor.getUTCDay();
    const isSunday = weekdayIndex === 0;
    if (!includeSunday && isSunday) {
      continue;
    }
    const isHoliday = holidaySet.has(dateIso);
    const isWorkingDay = workWeekSet.has(weekdayIndex) && !isHoliday;

    result.push({
      day,
      dateIso,
      weekdayIndex,
      weekdayShort: WEEKDAY_SHORT_ID[weekdayIndex] ?? '',
      weekdayInitial: WEEKDAY_INITIAL_ID[weekdayIndex] ?? '',
      isSunday,
      isHoliday,
      isWorkingDay,
    });
  }

  return result;
}

export function getDaysInMonthCalendar(
  periodMonth: string,
  workWeek: readonly number[] = [1, 2, 3, 4, 5, 6],
  holidays: readonly string[] = [],
): DailyChecklistMonthDay[] {
  const parsed = parsePeriodMonth(periodMonth);
  if (!parsed) return [];
  const bounds = getMonthDateBounds(periodMonth);
  return getDaysInDateRange(bounds.startDate, bounds.endDate, workWeek, holidays, 31);
}

export function normalizeCheckedDays(
  checkedDays: readonly number[] | undefined,
  maxDay = 31,
): number[] {
  if (!Array.isArray(checkedDays)) return [];
  const validSet = new Set<number>();
  for (const raw of checkedDays) {
    if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= maxDay) {
      validSet.add(raw);
    }
  }
  return Array.from(validSet).sort((a, b) => a - b);
}

export function normalizeCheckedDates(
  checkedDates: readonly string[] | undefined,
  startDate?: string,
  endDate?: string,
): string[] {
  if (!Array.isArray(checkedDates)) return [];
  const hasStart = Boolean(startDate && isValidDateOnly(startDate));
  const hasEnd = Boolean(endDate && isValidDateOnly(endDate));
  const validSet = new Set<string>();
  for (const raw of checkedDates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!isValidDateOnly(trimmed)) continue;
    if (hasStart && compareDateOnly(trimmed, startDate!) < 0) continue;
    if (hasEnd && compareDateOnly(trimmed, endDate!) > 0) continue;
    validSet.add(trimmed);
  }
  return Array.from(validSet).sort((a, b) => compareDateOnly(a, b));
}

export function resolveTaskCheckedDatesForRange(
  task: Pick<DailyChecklistTaskItem, 'checkedDays' | 'checkedDates'>,
  days: readonly DailyChecklistMonthDay[],
): string[] {
  const validDateSet = new Set(days.map((d) => d.dateIso));
  if (Array.isArray(task.checkedDates)) {
    return normalizeCheckedDates(task.checkedDates).filter((d) => validDateSet.has(d));
  }
  const daySet = new Set(normalizeCheckedDays(task.checkedDays, 31));
  return days.filter((d) => daySet.has(d.day)).map((d) => d.dateIso);
}

function checkedDatesToDayNumbers(checkedDates: readonly string[]): number[] {
  const daySet = new Set<number>();
  for (const iso of checkedDates) {
    const parsed = parseDateOnly(iso);
    if (parsed) {
      daySet.add(parsed.day);
    }
  }
  return Array.from(daySet).sort((a, b) => a - b);
}

export function buildDefaultDailyChecklistTasks(): DailyChecklistTaskItem[] {
  return DEFAULT_DAILY_CHECKLIST_TASKS.map((item) => ({
    code: item.code,
    category: item.category,
    label: item.label,
    checkedDays: [],
    note: '',
  }));
}

export function mergeDailyChecklistTasks(
  existing?: readonly DailyChecklistTaskItem[] | null,
  maxDay = 31,
): DailyChecklistTaskItem[] {
  if (!existing || existing.length === 0) {
    return buildDefaultDailyChecklistTasks();
  }
  const seenCodes = new Set<string>();
  const normalized: DailyChecklistTaskItem[] = [];
  for (const item of existing) {
    const code = item.code?.trim();
    const label = item.label?.trim();
    if (!code || !label || seenCodes.has(code)) continue;
    seenCodes.add(code);
    const checkedDays = normalizeCheckedDays(item.checkedDays, maxDay);
    const checkedDates = Array.isArray(item.checkedDates)
      ? normalizeCheckedDates(item.checkedDates)
      : undefined;
    normalized.push({
      code,
      category: item.category?.trim() || 'Operasional HRD',
      label,
      checkedDays,
      ...(checkedDates ? { checkedDates } : {}),
      note: item.note?.trim() ?? '',
    });
  }
  return normalized.length > 0 ? normalized : buildDefaultDailyChecklistTasks();
}

export function mergeDailyChecklistTasksForRange(
  existing: readonly DailyChecklistTaskItem[] | null | undefined,
  startDate: string,
  endDate: string,
): DailyChecklistTaskItem[] {
  const days = getDaysInDateRange(startDate, endDate);
  if (!existing || existing.length === 0) {
    return buildDefaultDailyChecklistTasks();
  }
  const seenCodes = new Set<string>();
  const normalized: DailyChecklistTaskItem[] = [];
  for (const item of existing) {
    const code = item.code?.trim();
    const label = item.label?.trim();
    if (!code || !label || seenCodes.has(code)) continue;
    seenCodes.add(code);
    const resolvedDates = resolveTaskCheckedDatesForRange(item, days);
    normalized.push({
      code,
      category: item.category?.trim() || 'Operasional HRD',
      label,
      checkedDays: checkedDatesToDayNumbers(resolvedDates),
      checkedDates: resolvedDates,
      note: item.note?.trim() ?? '',
    });
  }
  return normalized.length > 0 ? normalized : buildDefaultDailyChecklistTasks();
}

export function toggleDailyChecklistCell(
  tasks: readonly DailyChecklistTaskItem[],
  code: string,
  day: number,
  maxDay = 31,
): DailyChecklistTaskItem[] {
  if (!Number.isInteger(day) || day < 1 || day > maxDay) {
    return [...tasks];
  }
  return tasks.map((item) => {
    if (item.code !== code) return item;
    const current = new Set(normalizeCheckedDays(item.checkedDays, maxDay));
    if (current.has(day)) {
      current.delete(day);
    } else {
      current.add(day);
    }
    const { checkedDates: _legacyClear, ...rest } = item;
    return {
      ...rest,
      checkedDays: Array.from(current).sort((a, b) => a - b),
    };
  });
}

export function toggleDailyChecklistDate(
  tasks: readonly DailyChecklistTaskItem[],
  code: string,
  dateIso: string,
  startDate?: string,
  endDate?: string,
): DailyChecklistTaskItem[] {
  if (!isValidDateOnly(dateIso)) return [...tasks];
  const days = startDate && endDate ? getDaysInDateRange(startDate, endDate) : [];
  return tasks.map((item) => {
    if (item.code !== code) return item;
    const baseDates =
      days.length > 0
        ? resolveTaskCheckedDatesForRange(item, days)
        : normalizeCheckedDates(item.checkedDates);
    const current = new Set(baseDates);
    if (current.has(dateIso)) {
      current.delete(dateIso);
    } else {
      current.add(dateIso);
    }
    const sorted = Array.from(current).sort((a, b) => compareDateOnly(a, b));
    return {
      ...item,
      checkedDates: sorted,
      checkedDays: checkedDatesToDayNumbers(sorted),
    };
  });
}

export function setDailyChecklistRowDays(
  tasks: readonly DailyChecklistTaskItem[],
  code: string,
  days: readonly number[],
  checked: boolean,
  maxDay = 31,
): DailyChecklistTaskItem[] {
  const validTargets = normalizeCheckedDays(days, maxDay);
  return tasks.map((item) => {
    if (item.code !== code) return item;
    const current = new Set(normalizeCheckedDays(item.checkedDays, maxDay));
    for (const d of validTargets) {
      if (checked) {
        current.add(d);
      } else {
        current.delete(d);
      }
    }
    const { checkedDates: _legacyClear, ...rest } = item;
    return {
      ...rest,
      checkedDays: Array.from(current).sort((a, b) => a - b),
    };
  });
}

export function setDailyChecklistRowDates(
  tasks: readonly DailyChecklistTaskItem[],
  code: string,
  targetDates: readonly string[],
  checked: boolean,
  startDate?: string,
  endDate?: string,
): DailyChecklistTaskItem[] {
  const validTargets = normalizeCheckedDates(targetDates, startDate, endDate);
  const days = startDate && endDate ? getDaysInDateRange(startDate, endDate) : [];
  return tasks.map((item) => {
    if (item.code !== code) return item;
    const baseDates =
      days.length > 0
        ? resolveTaskCheckedDatesForRange(item, days)
        : normalizeCheckedDates(item.checkedDates);
    const current = new Set(baseDates);
    for (const dateIso of validTargets) {
      if (checked) {
        current.add(dateIso);
      } else {
        current.delete(dateIso);
      }
    }
    const sorted = Array.from(current).sort((a, b) => compareDateOnly(a, b));
    return {
      ...item,
      checkedDates: sorted,
      checkedDays: checkedDatesToDayNumbers(sorted),
    };
  });
}

export function toggleDailyChecklistColumn(
  tasks: readonly DailyChecklistTaskItem[],
  day: number,
  checked?: boolean,
  maxDay = 31,
): DailyChecklistTaskItem[] {
  if (!Number.isInteger(day) || day < 1 || day > maxDay) {
    return [...tasks];
  }
  const allCheckedInColumn =
    tasks.length > 0 && tasks.every((item) => item.checkedDays.includes(day));
  const nextChecked = checked ?? !allCheckedInColumn;

  return tasks.map((item) => {
    const current = new Set(normalizeCheckedDays(item.checkedDays, maxDay));
    if (nextChecked) {
      current.add(day);
    } else {
      current.delete(day);
    }
    const { checkedDates: _legacyClear, ...rest } = item;
    return {
      ...rest,
      checkedDays: Array.from(current).sort((a, b) => a - b),
    };
  });
}

export function toggleDailyChecklistDateColumn(
  tasks: readonly DailyChecklistTaskItem[],
  dateIso: string,
  startDate?: string,
  endDate?: string,
  checked?: boolean,
): DailyChecklistTaskItem[] {
  if (!isValidDateOnly(dateIso)) return [...tasks];
  const days = startDate && endDate ? getDaysInDateRange(startDate, endDate) : [];
  const allCheckedInColumn =
    tasks.length > 0 &&
    tasks.every((item) => {
      const resolved =
        days.length > 0
          ? resolveTaskCheckedDatesForRange(item, days)
          : normalizeCheckedDates(item.checkedDates);
      return resolved.includes(dateIso);
    });
  const nextChecked = checked ?? !allCheckedInColumn;

  return tasks.map((item) => {
    const baseDates =
      days.length > 0
        ? resolveTaskCheckedDatesForRange(item, days)
        : normalizeCheckedDates(item.checkedDates);
    const current = new Set(baseDates);
    if (nextChecked) {
      current.add(dateIso);
    } else {
      current.delete(dateIso);
    }
    const sorted = Array.from(current).sort((a, b) => compareDateOnly(a, b));
    return {
      ...item,
      checkedDates: sorted,
      checkedDays: checkedDatesToDayNumbers(sorted),
    };
  });
}

export function addDailyChecklistTask(
  tasks: readonly DailyChecklistTaskItem[],
  label: string,
  category = 'Operasional HRD',
): DailyChecklistTaskItem[] {
  const cleanLabel = label.trim();
  if (!cleanLabel) return [...tasks];
  const existingCodes = new Set(tasks.map((t) => t.code));
  let seq = tasks.length + 1;
  let code = `DLY_CUSTOM_${String(seq).padStart(2, '0')}`;
  while (existingCodes.has(code)) {
    seq += 1;
    code = `DLY_CUSTOM_${String(seq).padStart(2, '0')}`;
  }
  return [
    ...tasks,
    {
      code,
      category: category.trim() || 'Operasional HRD',
      label: cleanLabel,
      checkedDays: [],
      note: '',
    },
  ];
}

export function removeDailyChecklistTask(
  tasks: readonly DailyChecklistTaskItem[],
  code: string,
): DailyChecklistTaskItem[] {
  if (tasks.length <= 1) return [...tasks];
  return tasks.filter((item) => item.code !== code);
}

export function updateDailyChecklistTask(
  tasks: readonly DailyChecklistTaskItem[],
  code: string,
  patch: { label?: string; category?: string; note?: string },
): DailyChecklistTaskItem[] {
  return tasks.map((item) => {
    if (item.code !== code) return item;
    return {
      ...item,
      ...(patch.label !== undefined ? { label: patch.label } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
    };
  });
}

export function calculateDailyChecklistSummaryByRange(
  tasks: readonly DailyChecklistTaskItem[],
  startDate: string,
  endDate: string,
  workWeek: readonly number[] = [1, 2, 3, 4, 5, 6],
  holidays: readonly string[] = [],
  includeSunday = true,
): DailyChecklistSummary {
  const days = getDaysInDateRange(
    startDate,
    endDate,
    workWeek,
    holidays,
    MAX_DAILY_CHECKLIST_RANGE_DAYS,
    includeSunday,
  );
  const totalDays = days.length;
  const workingDateSet = new Set(days.filter((d) => d.isWorkingDay).map((d) => d.dateIso));
  const workingDaysCount = workingDateSet.size;

  let totalChecks = 0;
  let workingDayChecks = 0;
  const perTaskCount: Record<string, number> = {};
  const perDayCount: Record<number, number> = {};
  const perDateCount: Record<string, number> = {};

  for (const dayInfo of days) {
    perDateCount[dayInfo.dateIso] = 0;
    perDayCount[dayInfo.day] = perDayCount[dayInfo.day] ?? 0;
  }

  const dayOfDateMap = new Map<string, number>(days.map((d) => [d.dateIso, d.day]));

  for (const task of tasks) {
    const validDates = resolveTaskCheckedDatesForRange(task, days);
    perTaskCount[task.code] = validDates.length;
    totalChecks += validDates.length;
    for (const dateIso of validDates) {
      perDateCount[dateIso] = (perDateCount[dateIso] ?? 0) + 1;
      const dayNum = dayOfDateMap.get(dateIso);
      if (dayNum !== undefined) {
        perDayCount[dayNum] = (perDayCount[dayNum] ?? 0) + 1;
      }
      if (workingDateSet.has(dateIso)) {
        workingDayChecks += 1;
      }
    }
  }

  const totalTargetSlots = tasks.length * workingDaysCount;
  const completionRatePercent =
    totalTargetSlots > 0
      ? Math.min(100, Math.round((totalChecks / totalTargetSlots) * 100))
      : 0;

  return {
    totalTasks: tasks.length,
    daysInMonth: totalDays,
    totalDays,
    workingDaysCount,
    totalChecks,
    workingDayChecks,
    totalTargetSlots,
    completionRatePercent,
    perTaskCount,
    perDayCount,
    perDateCount,
  };
}

export function calculateDailyChecklistSummary(
  tasks: readonly DailyChecklistTaskItem[],
  periodMonth: string,
  workWeek: readonly number[] = [1, 2, 3, 4, 5, 6],
  holidays: readonly string[] = [],
): DailyChecklistSummary {
  const bounds = getMonthDateBounds(periodMonth);
  return calculateDailyChecklistSummaryByRange(
    tasks,
    bounds.startDate,
    bounds.endDate,
    workWeek,
    holidays,
  );
}

export function formatDailyChecklistSubtitle(periodMonth: string, requestDate?: string): string {
  const monthLabel = formatPeriodMonthId(periodMonth);
  const printDate = requestDate ? formatDateOnlyId(requestDate) : '';
  return printDate
    ? `Periode ${monthLabel} · Tanggal Dokumen ${printDate}`
    : `Periode ${monthLabel}`;
}

const PORTRAIT_CONTENT_WIDTH_MM = 180;
const PORTRAIT_NO_COL_WIDTH_MM = 8;
const PORTRAIT_BASE_MIN_TASK_COL_MM = 67;
const PORTRAIT_MIN_DAY_COL_MM = 7.5;
const PORTRAIT_TASK_CHAR_COMFORT_THRESHOLD = 34;

export function normalizeDailyChecklistOrientation(
  value?: string | null,
): DailyChecklistPdfOrientationSetting {
  if (value === 'portrait' || value === 'landscape' || value === 'auto') {
    return value;
  }
  return 'auto';
}

export function resolveDailyChecklistPdfOrientation(params: {
  setting?: string | null;
  dayCount: number;
  tasks?: readonly Pick<DailyChecklistTaskItem, 'label' | 'note'>[];
}): DailyChecklistOrientationDecision {
  const setting = normalizeDailyChecklistOrientation(params.setting);
  const safeDayCount = Math.max(0, Math.floor(params.dayCount));

  let longestLineChars = 0;
  for (const task of params.tasks ?? []) {
    const labelLen = task.label?.trim().length ?? 0;
    if (labelLen > longestLineChars) {
      longestLineChars = labelLen;
    }
    const noteLen = task.note?.trim().length ?? 0;
    if (noteLen > 0) {
      const weightedNoteLen = Math.min(48, Math.round(noteLen * 0.72) + 6);
      if (weightedNoteLen > longestLineChars) {
        longestLineChars = weightedNoteLen;
      }
    }
  }

  const extraTaskWidthMm =
    longestLineChars > PORTRAIT_TASK_CHAR_COMFORT_THRESHOLD
      ? Math.min(
          25,
          Math.round((longestLineChars - PORTRAIT_TASK_CHAR_COMFORT_THRESHOLD) * 0.75 * 10) / 10,
        )
      : 0;
  const requiredTaskColMm = PORTRAIT_BASE_MIN_TASK_COL_MM + extraTaskWidthMm;
  const availableDayWidthMm = Math.max(
    0,
    PORTRAIT_CONTENT_WIDTH_MM - PORTRAIT_NO_COL_WIDTH_MM - requiredTaskColMm,
  );
  const maxPortraitDays = Math.max(
    1,
    Math.floor((availableDayWidthMm + 1e-6) / PORTRAIT_MIN_DAY_COL_MM),
  );
  const estimatedPortraitDayColMm =
    safeDayCount > 0 ? Math.round((availableDayWidthMm / safeDayCount) * 100) / 100 : 0;

  const isTooDenseForPortrait = safeDayCount > maxPortraitDays;
  const recommended: DailyChecklistResolvedOrientation = isTooDenseForPortrait
    ? 'landscape'
    : 'portrait';
  const resolved: DailyChecklistResolvedOrientation =
    setting === 'auto' ? recommended : setting;

  return {
    setting,
    resolved,
    recommended,
    isTooDenseForPortrait,
    dayCount: safeDayCount,
    maxPortraitDays,
    estimatedPortraitDayColMm,
  };
}

export function formatDailyChecklistOrientationLabel(
  orientation: DailyChecklistResolvedOrientation,
): string {
  return orientation === 'portrait' ? 'A4 Portrait' : 'A4 Landscape';
}

