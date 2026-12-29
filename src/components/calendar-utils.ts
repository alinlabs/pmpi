import {
  addDaysToDateOnly,
  compareDateOnly,
  daysInMonth,
  formatDateOnlyParts,
  getDayOfWeek,
  parseDateOnly,
} from '../lib/date-only';

export const INDONESIAN_MONTHS_LONG = [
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

export const INDONESIAN_MONTHS_SHORT = [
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

export const INDONESIAN_WEEKDAYS_SHORT = [
  'Sen',
  'Sel',
  'Rab',
  'Kam',
  'Jum',
  'Sab',
  'Min',
] as const;

export interface CalendarCell {
  iso: string;
  day: number;
  month: number;
  year: number;
  inCurrentMonth: boolean;
}

export interface CalendarMonthYear {
  year: number;
  month: number; // 1-12
}

export function clampViewMonth(year: number, month: number): CalendarMonthYear {
  const zeroBasedMonth = year * 12 + (month - 1);
  const clampedYear = Math.floor(zeroBasedMonth / 12);
  const clampedMonth = ((zeroBasedMonth % 12) + 12) % 12 + 1;
  return {
    year: Math.max(1900, Math.min(2199, clampedYear)),
    month: clampedMonth,
  };
}

export function shiftViewMonth(
  current: CalendarMonthYear,
  deltaMonths: number,
): CalendarMonthYear {
  return clampViewMonth(current.year, current.month + deltaMonths);
}

/**
 * Produces 35 cells (5 weeks x 7 Monday-first columns) by default, expanding to
 * 42 cells only when a month's own days spill into a 6th calendar week.
 */
export function buildCalendarGrid(year: number, month: number): CalendarCell[] {
  const safe = clampViewMonth(year, month);
  const firstDayIso = formatDateOnlyParts({
    year: safe.year,
    month: safe.month,
    day: 1,
  });

  // JS getDayOfWeek: 0=Sun..6=Sat -> Monday-first: 0=Sen..6=Min
  const leadingEmptyDays = (getDayOfWeek(firstDayIso) + 6) % 7;
  const totalDays = daysInMonth(safe.year, safe.month);
  const totalWeeks = Math.max(5, Math.ceil((leadingEmptyDays + totalDays) / 7));
  const totalCells = totalWeeks * 7;
  const cells: CalendarCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    const iso = addDaysToDateOnly(firstDayIso, i - leadingEmptyDays);
    const parts = parseDateOnly(iso);
    if (!parts) continue;
    cells.push({
      iso,
      day: parts.day,
      month: parts.month,
      year: parts.year,
      inCurrentMonth: parts.year === safe.year && parts.month === safe.month,
    });
  }

  return cells;
}

export function isDateDisabled(iso: string, min?: string, max?: string): boolean {
  if (!parseDateOnly(iso)) return true;
  if (min && parseDateOnly(min) && compareDateOnly(iso, min) < 0) {
    return true;
  }
  if (max && parseDateOnly(max) && compareDateOnly(iso, max) > 0) {
    return true;
  }
  return false;
}

export interface YearPageRange {
  startYear: number;
  endYear: number;
  years: number[];
}

export function getYearPageRange(anchorYear: number): YearPageRange {
  const safeYear = Math.max(1900, Math.min(2199, anchorYear));
  const startYear = Math.max(1900, Math.floor((safeYear - 1900) / 12) * 12 + 1900);
  const years = Array.from({ length: 12 }, (_, idx) => startYear + idx).filter(
    (y) => y <= 2199,
  );
  return {
    startYear,
    endYear: years[years.length - 1] ?? startYear,
    years,
  };
}

export function resolveInitialViewMonth(
  value: string,
  fallbackTodayIso: string,
  min?: string,
): CalendarMonthYear {
  const valueParts = parseDateOnly(value);
  if (valueParts) {
    return { year: valueParts.year, month: valueParts.month };
  }
  const minParts = min ? parseDateOnly(min) : null;
  const todayParts = parseDateOnly(fallbackTodayIso);
  if (minParts && todayParts && compareDateOnly(fallbackTodayIso, min!) < 0) {
    return { year: minParts.year, month: minParts.month };
  }
  if (todayParts) {
    return { year: todayParts.year, month: todayParts.month };
  }
  return { year: 2026, month: 1 };
}

export function resolveCalendarPreviewIso(
  currentValue: string,
  inputText: string,
): string {
  const manualIso = parseManualDateInput(inputText);
  if (manualIso) {
    return manualIso;
  }
  const trimmed = inputText.trim();
  if (!trimmed) {
    return '';
  }
  return parseDateOnly(currentValue) ? currentValue : '';
}

export function clampDateDayInMonth(
  year: number,
  month: number,
  preferredDay: number,
): string {
  const maxDay = daysInMonth(year, month);
  return formatDateOnlyParts({
    year,
    month,
    day: Math.min(preferredDay, maxDay),
  });
}

const MONTH_NAME_MAP: Record<string, number> = {
  januari: 1,
  jan: 1,
  january: 1,
  februari: 2,
  feb: 2,
  pebruari: 2,
  february: 2,
  maret: 3,
  mar: 3,
  march: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  june: 6,
  juli: 7,
  jul: 7,
  july: 7,
  agustus: 8,
  agu: 8,
  ags: 8,
  agt: 8,
  aug: 8,
  august: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  october: 10,
  november: 11,
  nov: 11,
  nopember: 11,
  nop: 11,
  desember: 12,
  des: 12,
  dec: 12,
  december: 12,
};

function validateAndFormatCalendarParts(
  year: number,
  month: number,
  day: number,
): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (year < 1900 || year > 2199) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return formatDateOnlyParts({ year, month, day });
}

/**
 * Formats YYYY-MM-DD as zero-padded standard Indonesian date (e.g. "01 Januari 2001").
 */
export function formatDateInputDisplay(value: string): string {
  const parts = parseDateOnly(value);
  if (!parts) return '';
  const day = String(parts.day).padStart(2, '0');
  const monthName = INDONESIAN_MONTHS_LONG[parts.month - 1];
  return `${day} ${monthName} ${parts.year}`;
}

/**
 * Parses manual user date input into a validated YYYY-MM-DD string.
 * Supports:
 * - DD/MM/YYYY and D/M/YYYY (e.g. 01/01/2001, 1/1/2001)
 * - DD-MM-YYYY and D-M-YYYY (e.g. 01-01-2001, 1-1-2001)
 * - DD.MM.YYYY and D.M.YYYY
 * - DDMMYYYY 8-digit compact numeric (e.g. 01012001)
 * - Standard Indonesian text format (e.g. 01 Januari 2001, 1 Jan 2001)
 * - ISO YYYY-MM-DD (e.g. 2001-01-01)
 */
export function parseManualDateInput(raw: string): string | null {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;

  // 1. 8-digit compact DDMMYYYY (e.g. 01012001)
  const compactMatch = /^(\d{2})(\d{2})(\d{4})$/.exec(trimmed);
  if (compactMatch) {
    return validateAndFormatCalendarParts(
      Number(compactMatch[3]),
      Number(compactMatch[2]),
      Number(compactMatch[1]),
    );
  }

  // 2. ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    return validateAndFormatCalendarParts(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
    );
  }

  // 3. Numeric D/M/YYYY, D-M-YYYY, D.M.YYYY
  const numericMatch = /^(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})$/.exec(
    trimmed,
  );
  if (numericMatch) {
    return validateAndFormatCalendarParts(
      Number(numericMatch[3]),
      Number(numericMatch[2]),
      Number(numericMatch[1]),
    );
  }

  // 4. Textual Indonesian/English month format (e.g. 01 Januari 2001, 1 Jan 2001)
  const textMatch = /^(\d{1,2})[\s\-\/]+([a-zA-Z]+)[\s\-\/,]+(\d{4})$/.exec(trimmed);
  if (textMatch) {
    const day = Number(textMatch[1]);
    const monthToken = textMatch[2].toLowerCase();
    const year = Number(textMatch[3]);
    const month = MONTH_NAME_MAP[monthToken];
    if (!month) return null;
    return validateAndFormatCalendarParts(year, month, day);
  }

  return null;
}

