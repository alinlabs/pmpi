const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseTimeMinutes(value: string): number | null {
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function isValidTimeString(value: string): boolean {
  return parseTimeMinutes(value) !== null;
}

export function compareTimeStrings(a: string, b: string): -1 | 0 | 1 | null {
  const minsA = parseTimeMinutes(a);
  const minsB = parseTimeMinutes(b);
  if (minsA === null || minsB === null) return null;
  if (minsA === minsB) return 0;
  return minsA < minsB ? -1 : 1;
}

export interface TimeDurationResult {
  valid: boolean;
  minutes: number;
  error?: string;
}

export function calculateTimeDurationMinutes(
  startTime: string,
  endTime: string,
): TimeDurationResult {
  const startMinutes = parseTimeMinutes(startTime);
  const endMinutes = parseTimeMinutes(endTime);

  if (startMinutes === null || endMinutes === null) {
    return {
      valid: false,
      minutes: 0,
      error: 'Format jam harus berupa HH:MM yang valid (00:00 sampai 23:59).',
    };
  }

  if (endMinutes <= startMinutes) {
    return {
      valid: false,
      minutes: 0,
      error: 'Jam selesai harus lebih akhir dari jam mulai.',
    };
  }

  return {
    valid: true,
    minutes: endMinutes - startMinutes,
  };
}

export function formatDurationMinutesId(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;

  if (hours > 0 && minutes > 0) {
    return `${hours} jam ${minutes} menit`;
  }
  if (hours > 0) {
    return `${hours} jam`;
  }
  return `${minutes} menit`;
}
