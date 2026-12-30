const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface CalendarDateParts {
  year: number;
  month: number; // 1-12
  day: number;   // 1-31
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

/**
 * Parses a strict YYYY-MM-DD date-only string without using UTC Date parsing,
 * preventing timezone off-by-one shifts.
 */
export function parseDateOnly(value: string): CalendarDateParts | null {
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;

  return { year, month, day };
}

export function isValidDateOnly(value: string): boolean {
  return parseDateOnly(value) !== null;
}

export function formatDateOnlyParts(parts: CalendarDateParts): string {
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Compares two valid YYYY-MM-DD strings chronologically.
 * Returns -1 if a < b, 0 if a === b, 1 if a > b.
 */
export function compareDateOnly(a: string, b: string): -1 | 0 | 1 {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Returns JS day-of-week index (0 = Sunday .. 6 = Saturday) for a calendar date.
 * Uses pure UTC noon arithmetic on explicit calendar parts so local TZ never shifts the day.
 */
export function getDayOfWeek(value: string): number {
  const parts = parseDateOnly(value);
  if (!parts) {
    throw new Error(`Format tanggal tidak valid: "${value}"`);
  }
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0)).getUTCDay();
}

export function addDaysToDateOnly(value: string, deltaDays: number): string {
  const parts = parseDateOnly(value);
  if (!parts) {
    throw new Error(`Format tanggal tidak valid: "${value}"`);
  }
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays, 12, 0, 0));
  return formatDateOnlyParts({
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  });
}

export function enumerateDateRange(startDate: string, endDate: string): string[] {
  if (!isValidDateOnly(startDate) || !isValidDateOnly(endDate)) {
    throw new Error('Rentang tanggal harus berformat YYYY-MM-DD yang valid.');
  }
  if (compareDateOnly(startDate, endDate) > 0) {
    return [];
  }

  const dates: string[] = [];
  let cursor = startDate;
  while (compareDateOnly(cursor, endDate) <= 0) {
    dates.push(cursor);
    cursor = addDaysToDateOnly(cursor, 1);
  }
  return dates;
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in the target IANA time zone (default Asia/Jakarta).
 */
export function getTodayDateOnly(timeZone = 'Asia/Jakarta', now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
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

const INDONESIAN_SHORT_MONTHS = [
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

/**
 * Formats YYYY-MM-DD as deterministic Bahasa Indonesia date (e.g. "09 Desember 2026")
 * without timezone drift.
 */
export function formatDateOnlyId(value: string): string {
  const parts = parseDateOnly(value);
  if (!parts) return value;
  const monthName = INDONESIAN_MONTHS[parts.month - 1];
  return `${parts.day} ${monthName} ${parts.year}`;
}

/**
 * Formats YYYY-MM-DD with 3-letter Bahasa Indonesia month abbreviation (e.g. "9 Des 2026").
 */
export function formatDateOnlyIdShort(value: string): string {
  const parts = parseDateOnly(value);
  if (!parts) return value;
  const monthName = INDONESIAN_SHORT_MONTHS[parts.month - 1];
  return `${parts.day} ${monthName} ${parts.year}`;
}

/**
 * Formats a start/end YYYY-MM-DD contract period in short Bahasa Indonesia form:
 * - If start is missing, returns only the formatted end date (and vice versa).
 * - If both share the same year, collapses the year to the end ("15 Jan - 14 Jun 2026").
 * - If years differ, formats both with years ("15 Jun 2026 - 16 Jan 2027").
 */
export function formatDateRangeIdShort(
  startDate?: string | null,
  endDate?: string | null,
): string {
  const start = startDate?.trim() ?? '';
  const end = endDate?.trim() ?? '';

  if (!start && !end) return '';
  if (!start) return formatDateOnlyIdShort(end);
  if (!end) return formatDateOnlyIdShort(start);

  const startParts = parseDateOnly(start);
  const endParts = parseDateOnly(end);

  if (startParts && endParts && startParts.year === endParts.year) {
    const startMonth = INDONESIAN_SHORT_MONTHS[startParts.month - 1];
    const endMonth = INDONESIAN_SHORT_MONTHS[endParts.month - 1];
    return `${startParts.day} ${startMonth} - ${endParts.day} ${endMonth} ${endParts.year}`;
  }

  return `${formatDateOnlyIdShort(start)} - ${formatDateOnlyIdShort(end)}`;
}
