const MAX_LOCAL_PHONE_DIGITS = 15;

/**
 * Extracts Indonesian subscriber digits without country code (+62 / 62) or leading 0.
 * Examples:
 * - "+62 812-3456-7890" -> "81234567890"
 * - "62818818293"       -> "818818293"
 * - "62085882355647"    -> "85882355647"
 * - "0896-6518-1118"    -> "89665181118"
 * - "812-3456-7890"     -> "81234567890"
 */
export function extractLocalIndonesianPhoneDigits(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const hasExplicitPlus62 = /^\+\s*62/.test(trimmed);
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  if (hasExplicitPlus62) {
    digits = digits.slice(2).replace(/^0+/, '');
  } else if (digits.startsWith('0')) {
    digits = digits.replace(/^0+/, '');
  } else if (
    digits.startsWith('62') &&
    digits.length >= 3 &&
    (digits[2] === '8' || digits[2] === '0')
  ) {
    digits = digits.slice(2).replace(/^0+/, '');
  } else if (digits === '62') {
    return '';
  }

  return digits.slice(0, MAX_LOCAL_PHONE_DIGITS);
}

/**
 * Formats Indonesian local digits as 8xx-xxxx-xxxx-xxxx:
 * first 3 digits, hyphen, then groups of 4 digits separated by hyphens.
 */
export function formatLocalIndonesianPhoneInput(raw: string): string {
  const digits = extractLocalIndonesianPhoneDigits(raw);
  if (!digits) return '';

  const groups: string[] = [digits.slice(0, 3)];
  for (let i = 3; i < digits.length; i += 4) {
    groups.push(digits.slice(i, i + 4));
  }
  return groups.join('-');
}

/**
 * Converts any phone representation into canonical "628xxxxx" digits
 * without "+" and without "-" for storage and CSV/Excel export.
 * Non-empty strings containing no digits are returned trimmed so validation catches them.
 */
export function normalizeIndonesianPhoneToCanonical(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';

  const allDigits = trimmed.replace(/\D/g, '');
  if (!allDigits) return trimmed;

  const localDigits = extractLocalIndonesianPhoneDigits(trimmed);
  if (!localDigits) {
    return allDigits === '62' ? '' : `62${allDigits}`;
  }
  return `62${localDigits}`;
}

/**
 * Formats stored or input phone numbers into "+62 8xx-xxxx-xxxx" for readable
 * read-only display in employee detail cards and tooltips.
 */
export function formatIndonesianPhoneDisplay(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';

  const localFormatted = formatLocalIndonesianPhoneInput(trimmed);
  if (!localFormatted) {
    return trimmed;
  }
  return `+62 ${localFormatted}`;
}
