import { z } from 'zod';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import { formatDateOnlyId, isValidDateOnly } from '../../lib/date-only';

/**
 * Exact 7-column schema matching the planned SQL table (Cloudflare D1):
 * id, employee_id, document_type, created_at, expires_at, description, token.
 * Employee name, position, and department are deliberately NOT duplicated here;
 * they are resolved dynamically by querying the employee table using employee_id.
 */
export const ESIGN_TOKEN_REGEX = /^[A-Za-z0-9_-]{12}$/;

export const esignVerifyRecordSchema = z.object({
  id: z.string().trim().min(1).max(80),
  employee_id: z.string().trim().min(1).max(80),
  document_type: z.string().trim().min(1).max(160),
  created_at: z.string().trim().refine(isValidDateOnly, {
    message: 'Tanggal dibuat harus berformat YYYY-MM-DD.',
  }),
  expires_at: z.string().trim().refine(isValidDateOnly, {
    message: 'Masa berlaku harus berformat YYYY-MM-DD.',
  }),
  description: z.string().trim().min(1).max(600),
  token: z.string().trim().regex(ESIGN_TOKEN_REGEX, {
    message: 'Token harus berupa 12 karakter Base64 URL-safe.',
  }),
});

export type EsignVerifyRecord = z.infer<typeof esignVerifyRecordSchema>;

export const createEsignVerifyInputSchema = z.object({
  employee_id: z.string().trim().min(1, 'ID karyawan wajib diisi.').max(80),
  document_type: z.string().trim().min(1, 'Jenis dokumen wajib diisi.').max(160),
  created_at: z.string().trim().refine(isValidDateOnly, {
    message: 'Tanggal dibuat harus berformat YYYY-MM-DD.',
  }),
  expires_at: z.string().trim().refine(isValidDateOnly, {
    message: 'Masa berlaku harus berformat YYYY-MM-DD.',
  }),
  description: z.string().trim().min(1, 'Keterangan wajib diisi.').max(600),
  token: z
    .string()
    .trim()
    .regex(ESIGN_TOKEN_REGEX, 'Token harus berupa 12 karakter Base64 URL-safe.')
    .optional(),
});

export type CreateEsignVerifyInput = z.infer<typeof createEsignVerifyInputSchema>;

export const esignStoreFileSchema = z.object({
  schemaVersion: z.number().int().positive(),
  items: z.array(esignVerifyRecordSchema),
});

export type EsignStoreFile = z.infer<typeof esignStoreFileSchema>;

export type EsignVerifyStatus = 'valid' | 'expired' | 'not-yet-valid';

/**
 * Permanent / indefinite contract expiry sentinel for PKWTT (stored as a valid DATE
 * in SQL/JSON so schema constraints remain uniform).
 */
export const ESIGN_INDEFINITE_EXPIRY_DATE = '2099-12-31';

/**
 * Converts 9 raw bytes to a 12-character URL-safe Base64 string without padding.
 */
export function encodeBytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Generates a cryptographically random 12-character URL-safe Base64 token.
 * 9 random bytes = 72 bits -> exactly 12 Base64URL characters.
 */
export function generateEsignToken(): string {
  const bytes = new Uint8Array(9);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Web Crypto API tidak tersedia untuk membuat token verifikasi.');
  }
  return encodeBytesToBase64Url(bytes);
}

export function isValidEsignToken(token?: string | null): token is string {
  if (!token) return false;
  return ESIGN_TOKEN_REGEX.test(token.trim());
}

/**
 * Returns true when running on the custom `esign.<domain>` subdomain or `pmpi.my.id` domain family.
 */
export function isCustomEsignOrigin(origin?: string): boolean {
  const raw = origin?.trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    return (
      host.startsWith('esign.') ||
      host === 'pmpi.my.id' ||
      host.endsWith('.pmpi.my.id')
    );
  } catch {
    return false;
  }
}

/**
 * Builds the verification URL encoded into the QR Verify code:
 * - On custom domain (`pmpi.my.id`, `*.pmpi.my.id`, `esign.*`): `https://esign.pmpi.my.id/verify?auth=[token]`
 * - On Vercel (`*.vercel.app`), localhost, or preview (`*.run.app`): `https://domain/sign?verify=[token]`
 */
export function buildEsignVerifyUrl(
  token: string,
  options?: {
    currentOrigin?: string;
    canonicalDomain?: string;
  },
): string {
  const safeToken = encodeURIComponent(token.trim());
  const current = options?.currentOrigin?.trim();

  if (current) {
    try {
      const parsed = new URL(current);
      const host = parsed.hostname.toLowerCase();
      if (host.startsWith('esign.')) {
        return `${parsed.origin}/verify?auth=${safeToken}`;
      }
      if (host === 'pmpi.my.id' || host.endsWith('.pmpi.my.id')) {
        return `https://esign.pmpi.my.id/verify?auth=${safeToken}`;
      }
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.endsWith('.vercel.app') ||
        host.endsWith('.run.app')
      ) {
        return `${parsed.origin}/sign?verify=${safeToken}`;
      }
      return `${parsed.origin}/sign?verify=${safeToken}`;
    } catch {
      // Fall through to canonical domain
    }
  }

  const domain = (options?.canonicalDomain?.trim() || 'pmpi.my.id')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/^(esign|hrga|form)\./i, '')
    .replace(/\/.*$/, '');
  return `https://esign.${domain}/verify?auth=${safeToken}`;
}

/**
 * Builds the history URL matching:
 * - Custom domain (`pmpi.my.id`, `*.pmpi.my.id`, `esign.*`): `https://esign.pmpi.my.id/history`
 * - Vercel / preview / localhost: `https://domain/sign?verify=history`
 */
export function buildEsignHistoryUrl(options?: {
  currentOrigin?: string;
  canonicalDomain?: string;
}): string {
  const current = options?.currentOrigin?.trim();
  if (current) {
    try {
      const parsed = new URL(current);
      const host = parsed.hostname.toLowerCase();
      if (host.startsWith('esign.')) {
        return `${parsed.origin}/history`;
      }
      if (host === 'pmpi.my.id' || host.endsWith('.pmpi.my.id')) {
        return 'https://esign.pmpi.my.id/history';
      }
      return `${parsed.origin}/sign?verify=history`;
    } catch {
      // Fall through
    }
  }
  const domain = (options?.canonicalDomain?.trim() || 'pmpi.my.id')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/^(esign|hrga|form)\./i, '')
    .replace(/\/.*$/, '');
  return `https://esign.${domain}/history`;
}

/**
 * Resolves internal SPA paths for verify and history links based on active host.
 */
export function resolveEsignAppPaths(token?: string, currentOrigin?: string): {
  verifyPath: string;
  historyPath: string;
} {
  const onCustom = isCustomEsignOrigin(currentOrigin);
  const safeToken = token ? encodeURIComponent(token.trim()) : '';
  if (onCustom) {
    return {
      verifyPath: safeToken ? `/verify?auth=${safeToken}` : '/verify',
      historyPath: '/history',
    };
  }
  return {
    verifyPath: safeToken ? `/sign?verify=${safeToken}` : '/sign',
    historyPath: '/sign?verify=history',
  };
}

/**
 * Builds the canonical display URL matching `https://esign.<domain>/verify?auth=<token>`.
 */
export function buildEsignDisplayUrl(token: string, domain = 'pmpi.my.id'): string {
  const cleanDomain = domain
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/^esign\./i, '')
    .replace(/\/.*$/, '');
  return `https://esign.${cleanDomain || 'pmpi.my.id'}/verify?auth=${encodeURIComponent(token.trim())}`;
}

/**
 * Builds the payload for the "QR ID" option: strictly Employee ID and Name only.
 */
export function buildEsignQrIdPayload(params: {
  employeeCode?: string | null;
  fullName?: string | null;
}): string {
  const id = (params.employeeCode ?? '').trim();
  const name = (params.fullName ?? '').trim();
  if (id && name) {
    return `${id}\n${name}`;
  }
  return id || name || '-';
}

/**
 * Resolves the canonical Indonesian document type label stored in `document_type`.
 */
export function resolveEsignDocumentTypeLabel(params: {
  category?: SubmissionCategory | string;
  documentLabel?: string;
  contractType?: 'PKWT' | 'PKWTT';
}): string {
  if (params.category === 'surat-pkwt') {
    return params.contractType === 'PKWTT'
      ? 'Perjanjian Kerja Waktu Tidak Tertentu (PKWTT)'
      : 'Perjanjian Kerja Waktu Tertentu (PKWT)';
  }
  const cleanLabel = (params.documentLabel ?? '').trim();
  return cleanLabel || 'Dokumen Resmi HR PMPI';
}

/**
 * Automatically composes the verification description explaining which document number
 * and subject the signature is intended for and restricted to.
 */
export function buildEsignAutoDescription(params: {
  category?: SubmissionCategory | string;
  documentLabel?: string;
  documentNumber?: string;
  employeeName?: string;
  contractType?: 'PKWT' | 'PKWTT';
}): string {
  const cleanNumber = (params.documentNumber ?? '').trim();
  const cleanTarget = (params.employeeName ?? '').trim();
  const subject = resolveEsignDocumentTypeLabel(params);

  const numberPart = cleanNumber ? ` Nomor ${cleanNumber}` : '';
  const targetPart = cleanTarget ? ` atas nama ${cleanTarget}` : '';

  return `Tanda tangan ini ditujukan dan hanya berlaku untuk ${subject}${numberPart}${targetPart}.`;
}

/**
 * Evaluates verification validity based on ISO dates (YYYY-MM-DD).
 */
export function evaluateEsignStatus(
  record: Pick<EsignVerifyRecord, 'created_at' | 'expires_at'>,
  todayIso: string,
): EsignVerifyStatus {
  const today = todayIso.trim().slice(0, 10);
  if (!isValidDateOnly(today)) return 'valid';
  if (record.created_at && today < record.created_at) {
    return 'not-yet-valid';
  }
  if (
    record.expires_at &&
    record.expires_at !== ESIGN_INDEFINITE_EXPIRY_DATE &&
    today > record.expires_at
  ) {
    return 'expired';
  }
  return 'valid';
}

export function formatEsignExpiryLabel(expiresAt: string): string {
  if (expiresAt === ESIGN_INDEFINITE_EXPIRY_DATE) {
    return 'Selama masa kerja (PKWTT)';
  }
  return isValidDateOnly(expiresAt) ? formatDateOnlyId(expiresAt) : expiresAt;
}

export function formatEsignCreatedLabel(createdAt: string): string {
  return isValidDateOnly(createdAt) ? formatDateOnlyId(createdAt) : createdAt;
}

/**
 * Dynamically joins/resolves an employee record using the stored `employee_id`.
 */
export function resolveEmployeeByEsignId(
  employeeId: string,
  employees: readonly EmployeeRecord[],
): EmployeeRecord | null {
  const normalized = employeeId.trim().toLowerCase();
  if (!normalized) return null;

  return (
    employees.find((emp) => emp.employeeCode.trim().toLowerCase() === normalized) ??
    employees.find((emp) => emp.id.trim().toLowerCase() === normalized) ??
    null
  );
}

/**
 * Adds a specified number of calendar years to a YYYY-MM-DD date string.
 */
export function addYearsToDateOnly(dateIso: string, years: number): string {
  if (!isValidDateOnly(dateIso)) return dateIso;
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y + years, m - 1, d));
  const outY = dt.getUTCFullYear();
  const outM = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const outD = String(dt.getUTCDate()).padStart(2, '0');
  return `${outY}-${outM}-${outD}`;
}
