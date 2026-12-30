export const MAX_NPWP_DIGITS = 16;

export function extractNpwpDigits(raw?: string | null): string {
  return (raw ?? '').replace(/\D/g, '').slice(0, MAX_NPWP_DIGITS);
}

function formatNpwp15Digits(digits: string): string {
  if (!digits) return '';
  let result = digits.slice(0, 2);
  if (digits.length > 2) {
    result += `.${digits.slice(2, 5)}`;
  }
  if (digits.length > 5) {
    result += `.${digits.slice(5, 8)}`;
  }
  if (digits.length > 8) {
    result += `.${digits.slice(8, 9)}`;
  }
  if (digits.length > 9) {
    result += `-${digits.slice(9, 12)}`;
  }
  if (digits.length > 12) {
    result += `.${digits.slice(12, 15)}`;
  }
  return result;
}

function formatNpwp16Digits(digits: string): string {
  return [
    digits.slice(0, 4),
    digits.slice(4, 8),
    digits.slice(8, 12),
    digits.slice(12, 16),
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Formats NPWP for interactive UI input:
 * - 1..15 digits -> progressive XX.XXX.XXX.X-XXX.XXX
 * - 16 digits    -> XXXX XXXX XXXX XXXX
 */
export function formatNpwpInput(raw?: string | null): string {
  const digits = extractNpwpDigits(raw);
  if (!digits) return '';
  if (digits.length >= MAX_NPWP_DIGITS) {
    return formatNpwp16Digits(digits);
  }
  return formatNpwp15Digits(digits);
}

/**
 * Formats NPWP for read-only display:
 * - 10..15 digits -> XX.XXX.XXX.X-XXX.XXX
 * - 16 digits     -> XXXX XXXX XXXX XXXX
 * - other short/legacy values -> trimmed raw text
 */
export function formatNpwpDisplay(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const cleaned = normalizeNpwpToCanonical(trimmed);
  if (/^\d{16}$/.test(cleaned)) {
    return formatNpwp16Digits(cleaned);
  }
  if (/^\d{10,15}$/.test(cleaned)) {
    return formatNpwp15Digits(cleaned);
  }
  return trimmed;
}

/**
 * Strips dots, hyphens/dashes, and whitespace so stored and exported
 * NPWP values (CSV, JSON, Excel-ready CSV) contain no punctuation or spaces.
 */
export function normalizeNpwpToCanonical(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/[.\-\u2013\u2014\s]/g, '');
}
