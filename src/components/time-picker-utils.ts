export interface TimeParts24 {
  hour: number;
  minute: number;
  hourStr: string;
  minuteStr: string;
  formatted: string;
}

export const TIME_HOURS_24: readonly string[] = Array.from({ length: 24 }, (_, idx) =>
  String(idx).padStart(2, '0'),
);

export const TIME_MINUTES_60: readonly string[] = Array.from({ length: 60 }, (_, idx) =>
  String(idx).padStart(2, '0'),
);

export const DEFAULT_TIME_QUICK_PRESETS: readonly string[] = [
  '08:00',
  '09:00',
  '12:00',
  '13:00',
  '17:00',
];

const STRICT_TIME_24_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function formatTimeParts(hour: number, minute: number): string | null {
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function parseTimeParts(value: string): TimeParts24 | null {
  const trimmed = value.trim();
  const match = STRICT_TIME_24_PATTERN.exec(trimmed);
  if (!match) return null;
  const hourStr = match[1];
  const minuteStr = match[2];
  return {
    hour: Number(hourStr),
    minute: Number(minuteStr),
    hourStr,
    minuteStr,
    formatted: `${hourStr}:${minuteStr}`,
  };
}

export function toTimeMinutesOfDay(value: string): number | null {
  const parsed = parseTimeParts(value);
  if (!parsed) return null;
  return parsed.hour * 60 + parsed.minute;
}

/**
 * Parses manual user 24-hour time input into a strict HH:MM string (00:00–23:59).
 * Supports:
 * - HH:MM or H:MM (e.g. 08:30, 8:30, 23:45)
 * - HH.MM or H.MM (e.g. 08.30, 14.00)
 * - HH MM or H MM (space-separated)
 * - HHMM or HMM compact numeric (e.g. 0830, 830, 1415)
 * - Hour-only H or HH (e.g. 8 -> 08:00, 14 -> 14:00)
 * - Optional trailing "WIB" / "WITA" / "WIT"
 * Explicitly rejects 12-hour AM/PM suffixes and out-of-range values (24:00, 25:10, 08:65).
 */
export function parseManualTimeInput(raw: string): string | null {
  let trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;

  // Reject 12-hour AM/PM markers explicitly so 24-hour discipline is unambiguous
  if (/\b(am|pm)\b/i.test(trimmed)) {
    return null;
  }

  // Strip optional Indonesian timezone suffix such as "08:30 WIB"
  trimmed = trimmed.replace(/\s*(wib|wita|wit)$/i, '').trim();
  if (!trimmed) return null;

  // 1. Separated HH:MM, H:MM, HH.MM, H.MM, or HH MM
  const sepMatch = /^(\d{1,2})\s*[:.\s]\s*(\d{2})$/.exec(trimmed);
  if (sepMatch) {
    return formatTimeParts(Number(sepMatch[1]), Number(sepMatch[2]));
  }

  // 2. Compact 4-digit HHMM (e.g. 0830, 1745)
  const compact4Match = /^(\d{2})(\d{2})$/.exec(trimmed);
  if (compact4Match) {
    return formatTimeParts(Number(compact4Match[1]), Number(compact4Match[2]));
  }

  // 3. Compact 3-digit HMM (e.g. 830 -> 08:30)
  const compact3Match = /^(\d)(\d{2})$/.exec(trimmed);
  if (compact3Match) {
    return formatTimeParts(Number(compact3Match[1]), Number(compact3Match[2]));
  }

  // 4. Hour-only H or HH (e.g. 8 -> 08:00, 14 -> 14:00)
  const hourOnlyMatch = /^(\d{1,2})$/.exec(trimmed);
  if (hourOnlyMatch) {
    return formatTimeParts(Number(hourOnlyMatch[1]), 0);
  }

  return null;
}

export function isTimeDisabled(value: string, min?: string, max?: string): boolean {
  const target = toTimeMinutesOfDay(value);
  if (target === null) return true;

  const minMinutes = min ? toTimeMinutesOfDay(min) : null;
  if (minMinutes !== null && target < minMinutes) {
    return true;
  }

  const maxMinutes = max ? toTimeMinutesOfDay(max) : null;
  if (maxMinutes !== null && target > maxMinutes) {
    return true;
  }

  return false;
}

export function isHourDisabled(hour: number, min?: string, max?: string): boolean {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return true;
  const hourStart = hour * 60;
  const hourEnd = hour * 60 + 59;

  const minMinutes = min ? toTimeMinutesOfDay(min) : null;
  if (minMinutes !== null && hourEnd < minMinutes) {
    return true;
  }

  const maxMinutes = max ? toTimeMinutesOfDay(max) : null;
  if (maxMinutes !== null && hourStart > maxMinutes) {
    return true;
  }

  return false;
}

export function isMinuteDisabledForHour(
  hour: number,
  minute: number,
  min?: string,
  max?: string,
): boolean {
  const formatted = formatTimeParts(hour, minute);
  if (!formatted) return true;
  return isTimeDisabled(formatted, min, max);
}

export function clampTimeToRange(
  hour: number,
  minute: number,
  min?: string,
  max?: string,
): TimeParts24 {
  const baseMinutes = Math.max(0, Math.min(23 * 60 + 59, hour * 60 + minute));
  const minMinutes = min ? toTimeMinutesOfDay(min) : null;
  const maxMinutes = max ? toTimeMinutesOfDay(max) : null;

  let clamped = baseMinutes;
  if (minMinutes !== null && clamped < minMinutes) {
    clamped = minMinutes;
  }
  if (maxMinutes !== null && clamped > maxMinutes) {
    clamped = maxMinutes;
  }

  const nextHour = Math.floor(clamped / 60);
  const nextMinute = clamped % 60;
  const hourStr = String(nextHour).padStart(2, '0');
  const minuteStr = String(nextMinute).padStart(2, '0');
  return {
    hour: nextHour,
    minute: nextMinute,
    hourStr,
    minuteStr,
    formatted: `${hourStr}:${minuteStr}`,
  };
}

export function resolveInitialTimePreview(
  value: string,
  fallbackTime = '08:00',
  min?: string,
  max?: string,
): TimeParts24 {
  const parsedValue = parseTimeParts(value);
  if (parsedValue) {
    return parsedValue;
  }

  const parsedFallback = parseTimeParts(fallbackTime) ?? {
    hour: 8,
    minute: 0,
    hourStr: '08',
    minuteStr: '00',
    formatted: '08:00',
  };

  return clampTimeToRange(parsedFallback.hour, parsedFallback.minute, min, max);
}

export function getCurrentLocalTime24(now: Date = new Date()): string {
  const hour = Math.max(0, Math.min(23, now.getHours()));
  const minute = Math.max(0, Math.min(59, now.getMinutes()));
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function stepWrappedValue(current: number, delta: number, count: number): number {
  if (count <= 0) return 0;
  return (((current + delta) % count) + count) % count;
}
