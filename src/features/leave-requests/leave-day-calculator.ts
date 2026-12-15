import {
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
