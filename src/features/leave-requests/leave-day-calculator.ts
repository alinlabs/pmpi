import {
  addDaysToDateOnly,
  compareDateOnly,
  enumerateDateRange,
  getDayOfWeek,
  isValidDateOnly,
} from '../../lib/date-only';

export interface WorkingDayCalculationInput {
  startDate: string;
  endDate: string;
  workWeek: readonly number[]; // JS day index: 0 = Minggu .. 6 = Sabtu
  holidays: readonly string[]; // YYYY-MM-DD
}

export interface WorkingDayCalculationResult {
  valid: boolean;
  totalCalendarDays: number;
  workingDays: number;
  weekendDays: number;
  holidayDays: number;
  error?: string;
}

export function calculateWorkingDays(
  input: WorkingDayCalculationInput,
): WorkingDayCalculationResult {
  const { startDate, endDate, workWeek, holidays } = input;

  if (!isValidDateOnly(startDate) || !isValidDateOnly(endDate)) {
    return {
      valid: false,
      totalCalendarDays: 0,
      workingDays: 0,
      weekendDays: 0,
      holidayDays: 0,
      error: 'Format tanggal mulai atau tanggal selesai tidak valid.',
    };
  }

  if (compareDateOnly(startDate, endDate) > 0) {
    return {
      valid: false,
      totalCalendarDays: 0,
      workingDays: 0,
      weekendDays: 0,
      holidayDays: 0,
      error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
    };
  }

  const workDaySet = new Set(workWeek);
  const holidaySet = new Set(holidays.filter(isValidDateOnly));
  const dates = enumerateDateRange(startDate, endDate);

  let workingDays = 0;
  let weekendDays = 0;
  let holidayDays = 0;

  for (const date of dates) {
    const dayOfWeek = getDayOfWeek(date);
    if (!workDaySet.has(dayOfWeek)) {
      weekendDays += 1;
      continue;
    }
    if (holidaySet.has(date)) {
      holidayDays += 1;
      continue;
    }
    workingDays += 1;
  }

  return {
    valid: true,
    totalCalendarDays: dates.length,
    workingDays,
    weekendDays,
    holidayDays,
  };
}

export interface LeaveDateSegment {
  startDate: string;
  endDate: string;
  isSingleDay: boolean;
  days: number;
}

/**
 * Filters valid YYYY-MM-DD dates, removes duplicates, and sorts chronologically.
 */
export function normalizeSelectedLeaveDates(dates: readonly string[]): string[] {
  const unique = new Set<string>();
  for (const raw of dates) {
    const clean = raw.trim();
    if (isValidDateOnly(clean)) {
      unique.add(clean);
    }
  }
  return Array.from(unique).sort(compareDateOnly);
}

/**
 * Groups sorted unique dates into contiguous calendar-day segments.
 * Example: ['2026-12-24', '2026-12-25', '2026-12-27']
 *   -> [{ startDate: '2026-12-24', endDate: '2026-12-25', isSingleDay: false, days: 2 },
 *       { startDate: '2026-12-27', endDate: '2026-12-27', isSingleDay: true, days: 1 }]
 */
export function groupConsecutiveDates(dates: readonly string[]): LeaveDateSegment[] {
  const sorted = normalizeSelectedLeaveDates(dates);
  if (sorted.length === 0) return [];

  const segments: LeaveDateSegment[] = [];
  let runStart = sorted[0];
  let runEnd = sorted[0];
  let runDays = 1;

  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i];
    const expectedNext = addDaysToDateOnly(runEnd, 1);
    if (current === expectedNext) {
      runEnd = current;
      runDays += 1;
    } else {
      segments.push({
        startDate: runStart,
        endDate: runEnd,
        isSingleDay: runStart === runEnd,
        days: runDays,
      });
      runStart = current;
      runEnd = current;
      runDays = 1;
    }
  }

  segments.push({
    startDate: runStart,
    endDate: runEnd,
    isSingleDay: runStart === runEnd,
    days: runDays,
  });

  return segments;
}

/**
 * Calculates working/weekend/holiday days ONLY for the explicitly selected dates
 * (never counting skipped gap days in between non-consecutive segments).
 */
export function calculateWorkingDaysForDates(
  dates: readonly string[],
  workWeek: readonly number[],
  holidays: readonly string[],
): WorkingDayCalculationResult {
  const validDates = normalizeSelectedLeaveDates(dates);
  if (validDates.length === 0) {
    return {
      valid: false,
      totalCalendarDays: 0,
      workingDays: 0,
      weekendDays: 0,
      holidayDays: 0,
      error: 'Pilih minimal 1 tanggal cuti / izin yang valid.',
    };
  }

  const workDaySet = new Set(workWeek);
  const holidaySet = new Set(holidays.filter(isValidDateOnly));

  let workingDays = 0;
  let weekendDays = 0;
  let holidayDays = 0;

  for (const date of validDates) {
    const dayOfWeek = getDayOfWeek(date);
    if (!workDaySet.has(dayOfWeek)) {
      weekendDays += 1;
      continue;
    }
    if (holidaySet.has(date)) {
      holidayDays += 1;
      continue;
    }
    workingDays += 1;
  }

  return {
    valid: true,
    totalCalendarDays: validDates.length,
    workingDays,
    weekendDays,
    holidayDays,
  };
}

/**
 * Returns the sorted subset of explicitly selected dates that fall on working days
 * (excluding weekends and company holidays).
 */
export function filterWorkingDates(
  dates: readonly string[],
  workWeek: readonly number[],
  holidays: readonly string[],
): string[] {
  const validDates = normalizeSelectedLeaveDates(dates);
  if (validDates.length === 0) return [];
  const workDaySet = new Set(workWeek);
  const holidaySet = new Set(holidays.filter(isValidDateOnly));
  return validDates.filter(
    (date) => workDaySet.has(getDayOfWeek(date)) && !holidaySet.has(date),
  );
}


const DAY_NAMES_ID: Record<number, string> = {
  0: 'Minggu',
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

export function formatWorkWeekSummary(workWeek: readonly number[]): string {
  const uniqueSorted = Array.from(new Set(workWeek)).sort((a, b) => a - b);
  if (uniqueSorted.length === 0) return 'Belum diatur';

  if (
    uniqueSorted.length === 5 &&
    uniqueSorted.every((day, idx) => day === idx + 1)
  ) {
    return 'Senin–Jumat';
  }

  if (
    uniqueSorted.length === 6 &&
    uniqueSorted.every((day, idx) => day === idx + 1)
  ) {
    return 'Senin–Sabtu';
  }

  return uniqueSorted.map((day) => DAY_NAMES_ID[day] ?? String(day)).join(', ');
}
