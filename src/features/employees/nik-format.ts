export const REQUIRED_NIK_LENGTH = 16;

/**
 * Validates Indonesian NIK input.
 * Empty string is allowed because NIK is optional on initial creation.
 * Non-empty NIK must be exactly 16 numeric digits.
 */
export function validateNikInput(raw?: string | null): string | undefined {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return undefined;
  }

  if (trimmed.length < REQUIRED_NIK_LENGTH) {
    return `NIK tidak boleh kurang dari 16 karakter (saat ini ${trimmed.length} karakter).`;
  }

  if (trimmed.length > REQUIRED_NIK_LENGTH) {
    return `NIK tidak boleh lebih dari 16 karakter (saat ini ${trimmed.length} karakter).`;
  }

  if (!/^\d{16}$/.test(trimmed)) {
    return 'NIK harus terdiri dari 16 digit angka.';
  }

  return undefined;
}
