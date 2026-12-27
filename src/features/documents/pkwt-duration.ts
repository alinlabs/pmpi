import {
  daysInMonth,
  formatDateOnlyParts,
  isValidDateOnly,
  parseDateOnly,
} from '../../lib/date-only';

export const PKWT_MIN_DURATION_MONTHS = 1;
export const PKWT_MAX_DURATION_MONTHS = 60;

export interface PkwtDurationSummary {
  valid: boolean;
  totalCalendarDays: number;
  fullMonths: number;
  remainingDays: number;
  isExactMonths: boolean;
  label: string;
}

export interface PkwtDateDurationState {
  startDate: string;
  durationMonths: string;
  endDate: string;
}

/**
 * Parses positive integer month count entered in the PKWT duration control.
 */
export function parsePkwtDurationMonthsInput(rawValue: string): number | null {
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(parsed) || parsed < PKWT_MIN_DURATION_MONTHS || parsed > 120) {
    return null;
  }
  return parsed;
}

/**
 * Computes PKWT contract end date using Indonesian HR monthly boundary standard:
 * - Starting day D (D > 1) for N months ends on day (D - 1) of month (M + N),
 *   clamped to the target month's last day when the target month is shorter.
 *   Example: 2026-03-05 + 1 month -> 2026-04-04 (because extension is decided on the 5th).
 * - Starting on the 1st of month M for N months ends on the last day of month (M + N - 1).
 *   Example: 2026-01-01 + 1 month -> 2026-01-31.
 */
export function calculatePkwtEndDateFromDurationMonths(
  startDate: string,
  months: number,
): string | null {
  const start = parseDateOnly(startDate);
  if (!start || !Number.isInteger(months) || months < PKWT_MIN_DURATION_MONTHS) {
    return null;
  }

  if (start.day === 1) {
    const endTotalMonths = start.year * 12 + (start.month - 1) + (months - 1);
    const endYear = Math.floor(endTotalMonths / 12);
    const endMonth = (endTotalMonths % 12) + 1;
    const endDay = daysInMonth(endYear, endMonth);
    return formatDateOnlyParts({ year: endYear, month: endMonth, day: endDay });
  }

  const endTotalMonths = start.year * 12 + (start.month - 1) + months;
  const endYear = Math.floor(endTotalMonths / 12);
  const endMonth = (endTotalMonths % 12) + 1;
  const endDay = Math.min(start.day - 1, daysInMonth(endYear, endMonth));
  return formatDateOnlyParts({ year: endYear, month: endMonth, day: endDay });
}

export function calculatePkwtDurationSummary(
  startDate: string,
  endDate: string,
): PkwtDurationSummary {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end) {
    return {
      valid: false,
      totalCalendarDays: 0,
      fullMonths: 0,
      remainingDays: 0,
      isExactMonths: false,
      label: 'Tanggal kontrak tidak valid',
    };
  }

  const startMs = Date.UTC(start.year, start.month - 1, start.day);
  const endMs = Date.UTC(end.year, end.month - 1, end.day);
  if (endMs < startMs) {
    return {
      valid: false,
      totalCalendarDays: 0,
      fullMonths: 0,
      remainingDays: 0,
      isExactMonths: false,
      label: 'Rentang tanggal terbalik',
    };
  }

  const totalCalendarDays = Math.round((endMs - startMs) / 86_400_000) + 1;

  let candidateMonths = Math.max(
    0,
    (end.year - start.year) * 12 + (end.month - start.month) + 1,
  );
  while (candidateMonths > 0) {
    const candidateEnd = calculatePkwtEndDateFromDurationMonths(startDate, candidateMonths);
    if (candidateEnd && candidateEnd <= endDate) {
      break;
    }
    candidateMonths -= 1;
  }

  const fullMonths = candidateMonths;
  let remainingDays = totalCalendarDays;
  if (fullMonths >= 1) {
    const exactMonthEnd = calculatePkwtEndDateFromDurationMonths(startDate, fullMonths);
    const exactParsed = exactMonthEnd ? parseDateOnly(exactMonthEnd) : null;
    if (exactParsed) {
      const exactMs = Date.UTC(exactParsed.year, exactParsed.month - 1, exactParsed.day);
      remainingDays = Math.max(0, Math.round((endMs - exactMs) / 86_400_000));
    }
  }

  const isExactMonths = fullMonths >= 1 && remainingDays === 0;

  if (isExactMonths) {
    return {
      valid: true,
      totalCalendarDays,
      fullMonths,
      remainingDays: 0,
      isExactMonths: true,
      label: `${fullMonths} bulan (${totalCalendarDays} hari kalender)`,
    };
  }

  if (fullMonths >= 1) {
    return {
      valid: true,
      totalCalendarDays,
      fullMonths,
      remainingDays,
      isExactMonths: false,
      label: `${fullMonths} bulan ${remainingDays} hari (${totalCalendarDays} hari kalender)`,
    };
  }

  return {
    valid: true,
    totalCalendarDays,
    fullMonths: 0,
    remainingDays: totalCalendarDays,
    isExactMonths: false,
    label: `${totalCalendarDays} hari kalender`,
  };
}

export function detectPkwtExactDurationMonths(
  startDate: string,
  endDate: string,
): number | null {
  const summary = calculatePkwtDurationSummary(startDate, endDate);
  return summary.valid && summary.isExactMonths ? summary.fullMonths : null;
}

export function syncPkwtOnStartDateChange(
  prev: PkwtDateDurationState,
  nextStartDate: string,
): PkwtDateDurationState {
  const activeMonths = parsePkwtDurationMonthsInput(prev.durationMonths);
  if (activeMonths !== null) {
    if (isValidDateOnly(nextStartDate)) {
      const nextEnd =
        calculatePkwtEndDateFromDurationMonths(nextStartDate, activeMonths) ?? prev.endDate;
      return {
        startDate: nextStartDate,
        durationMonths: String(activeMonths),
        endDate: nextEnd,
      };
    }
    return {
      startDate: nextStartDate,
      durationMonths: String(activeMonths),
      endDate: prev.endDate,
    };
  }

  const clampedEnd =
    prev.endDate && nextStartDate && prev.endDate < nextStartDate
      ? nextStartDate
      : prev.endDate;
  const detected =
    isValidDateOnly(nextStartDate) && isValidDateOnly(clampedEnd)
      ? detectPkwtExactDurationMonths(nextStartDate, clampedEnd)
      : null;

  return {
    startDate: nextStartDate,
    durationMonths: detected !== null ? String(detected) : '',
    endDate: clampedEnd,
  };
}

export function syncPkwtOnDurationChange(
  prev: PkwtDateDurationState,
  nextDurationRaw: string,
): PkwtDateDurationState {
  const cleanDigits = nextDurationRaw.replace(/\D+/g, '');
  if (!cleanDigits) {
    return {
      ...prev,
      durationMonths: '',
    };
  }

  const parsedMonths = parsePkwtDurationMonthsInput(cleanDigits);
  if (parsedMonths === null) {
    return {
      ...prev,
      durationMonths: cleanDigits,
    };
  }

  const normalizedDuration = String(parsedMonths);
  if (!isValidDateOnly(prev.startDate)) {
    return {
      ...prev,
      durationMonths: normalizedDuration,
    };
  }

  const computedEnd =
    calculatePkwtEndDateFromDurationMonths(prev.startDate, parsedMonths) ?? prev.endDate;

  return {
    startDate: prev.startDate,
    durationMonths: normalizedDuration,
    endDate: computedEnd,
  };
}

export function syncPkwtOnEndDateChange(
  prev: PkwtDateDurationState,
  nextEndDate: string,
): PkwtDateDurationState {
  if (
    !isValidDateOnly(prev.startDate) ||
    !isValidDateOnly(nextEndDate) ||
    nextEndDate < prev.startDate
  ) {
    return {
      ...prev,
      endDate: nextEndDate,
      durationMonths: '',
    };
  }

  const detected = detectPkwtExactDurationMonths(prev.startDate, nextEndDate);
  return {
    startDate: prev.startDate,
    durationMonths: detected !== null ? String(detected) : '',
    endDate: nextEndDate,
  };
}

export function syncPkwtOnEmployeePrefill(
  prev: PkwtDateDurationState,
  employeeStart?: string,
  employeeEnd?: string,
): PkwtDateDurationState {
  const nextStart = employeeStart?.trim() || prev.startDate;
  const rawEnd = employeeEnd?.trim();
  const activeMonths = parsePkwtDurationMonthsInput(prev.durationMonths);

  if (rawEnd) {
    const detected =
      isValidDateOnly(nextStart) && isValidDateOnly(rawEnd)
        ? detectPkwtExactDurationMonths(nextStart, rawEnd)
        : null;
    return {
      startDate: nextStart,
      durationMonths: detected !== null ? String(detected) : '',
      endDate: rawEnd,
    };
  }

  if (isValidDateOnly(nextStart) && activeMonths !== null) {
    return {
      startDate: nextStart,
      durationMonths: String(activeMonths),
      endDate: calculatePkwtEndDateFromDurationMonths(nextStart, activeMonths) ?? prev.endDate,
    };
  }

  const fallbackEnd = prev.endDate;
  const detected =
    isValidDateOnly(nextStart) && isValidDateOnly(fallbackEnd)
      ? detectPkwtExactDurationMonths(nextStart, fallbackEnd)
      : null;
  return {
    startDate: nextStart,
    durationMonths: detected !== null ? String(detected) : '',
    endDate: fallbackEnd,
  };
}
