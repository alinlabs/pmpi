import type {
  PdfCorsConfig,
  PdfCorsHeaders,
  PdfPreflightResult,
  PdfResourceFetchOptions,
  PdfResourceFetchResult,
} from './types';

export const DEFAULT_PDF_CORS_METHODS = ['GET', 'POST', 'OPTIONS'] as const;
export const DEFAULT_PDF_CORS_HEADERS = [
  'Content-Type',
  'Accept',
  'X-Requested-With',
] as const;
export const DEFAULT_PDF_EXPOSED_HEADERS = [
  'Content-Type',
  'Content-Disposition',
  'Content-Length',
] as const;

const DEFAULT_FETCH_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_ASSET_BYTES = 5 * 1024 * 1024;

function normalizeOrigin(origin: string): string | null {
  const trimmed = origin.trim();
  if (!trimmed) return null;
  if (trimmed === '*') return '*';

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isPdfOriginAllowed(
  requestOrigin: string | null | undefined,
  allowedOrigins: readonly string[] = [],
): boolean {
  if (!requestOrigin) {
    return false;
  }

  const normalizedRequest = normalizeOrigin(requestOrigin);
  if (!normalizedRequest || normalizedRequest === '*') {
    return false;
  }

  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    normalizedRequest === window.location.origin
  ) {
    return true;
  }

  for (const candidate of allowedOrigins) {
    const normalizedAllowed = normalizeOrigin(candidate);
    if (!normalizedAllowed) continue;
    if (normalizedAllowed === '*' || normalizedAllowed === normalizedRequest) {
      return true;
    }
  }

  return false;
}

export function buildPdfCorsHeaders(
  requestOrigin: string | null | undefined,
  config: PdfCorsConfig = {},
): PdfCorsHeaders {
  const allowedOrigins = config.allowedOrigins ?? [];
  const allowCredentials = Boolean(config.allowCredentials);
  const methods = config.allowedMethods ?? DEFAULT_PDF_CORS_METHODS;
  const headers = config.allowedHeaders ?? DEFAULT_PDF_CORS_HEADERS;
  const exposedHeaders = config.exposedHeaders ?? DEFAULT_PDF_EXPOSED_HEADERS;
  const maxAgeSeconds = config.maxAgeSeconds ?? 600;

  const normalizedRequest = requestOrigin ? normalizeOrigin(requestOrigin) : null;
  const wildcardConfigured = allowedOrigins.some((item) => item.trim() === '*');

  const corsHeaders: PdfCorsHeaders = {
    Vary: 'Origin',
    'Access-Control-Allow-Methods': methods.join(', '),
    'Access-Control-Allow-Headers': headers.join(', '),
    'Access-Control-Expose-Headers': exposedHeaders.join(', '),
    'Access-Control-Max-Age': String(Math.max(0, Math.floor(maxAgeSeconds))),
  };

  if (!normalizedRequest || normalizedRequest === '*') {
    if (wildcardConfigured && !allowCredentials) {
      corsHeaders['Access-Control-Allow-Origin'] = '*';
    }
    return corsHeaders;
  }

  if (isPdfOriginAllowed(normalizedRequest, allowedOrigins)) {
    corsHeaders['Access-Control-Allow-Origin'] =
      wildcardConfigured && !allowCredentials ? '*' : normalizedRequest;
    if (allowCredentials && corsHeaders['Access-Control-Allow-Origin'] !== '*') {
      corsHeaders['Access-Control-Allow-Credentials'] = 'true';
    }
  }

  return corsHeaders;
}

export function handlePdfCorsPreflight(
  requestOrigin: string | null | undefined,
  config: PdfCorsConfig = {},
): PdfPreflightResult {
  const headers = buildPdfCorsHeaders(requestOrigin, config);
  const allowed = Boolean(headers['Access-Control-Allow-Origin']);

  return {
    allowed,
    status: allowed ? 204 : 403,
    headers,
  };
}

export interface NodeLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

export interface NodeLikeResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(chunk?: string): void;
}

export function applyPdfCorsToNodeResponse(
  req: NodeLikeRequest,
  res: NodeLikeResponse,
  config: PdfCorsConfig = {},
): boolean {
  const rawOrigin = req.headers.origin;
  const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
  const headers = buildPdfCorsHeaders(origin, config);

  for (const [key, value] of Object.entries(headers)) {
    res.setHeader(key, value);
  }

  if ((req.method ?? '').toUpperCase() === 'OPTIONS') {
    const preflight = handlePdfCorsPreflight(origin, config);
    res.statusCode = preflight.status;
    res.end();
    return true;
  }

  return false;
}

function isDisallowedPrivateOrLocalHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;

  if (
    clean === 'localhost' ||
    clean.endsWith('.localhost') ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    clean === 'metadata.google.internal'
  ) {
    return true;
  }

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (clean.includes(':')) {
    if (
      clean === '::' ||
      clean === '::1' ||
      clean.startsWith('fe80:') ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('ff') ||
      clean.startsWith('::ffff:127.') ||
      clean.startsWith('::ffff:10.') ||
      clean.startsWith('::ffff:169.254.') ||
      clean.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
  }

  return false;
}

export function isPdfMagicHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export function validatePdfResourceUrl(
  resourceUrl: string,
  allowedOrigins: readonly string[] = [],
): URL {
  const trimmed = resourceUrl.trim();
  if (!trimmed) {
    throw new Error('URL sumber PDF tidak boleh kosong.');
  }

  const isRelativeSameOrigin = trimmed.startsWith('/') && !trimmed.startsWith('//');
  const currentOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost';

  const parsed = new URL(trimmed, currentOrigin);
  const isSameOrigin =
    isRelativeSameOrigin ||
    (typeof window !== 'undefined' &&
      Boolean(window.location?.origin) &&
      parsed.origin === window.location.origin);

  if (isSameOrigin) {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Skema URL aset PDF tidak diizinkan.');
    }
    return parsed;
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Aset PDF lintas-origin wajib menggunakan protokol HTTPS.');
  }

  if (isDisallowedPrivateOrLocalHostname(parsed.hostname)) {
    throw new Error('Host internal atau lokal tidak diizinkan untuk pengambilan aset PDF.');
  }

  if (allowedOrigins.length > 0 && !isPdfOriginAllowed(parsed.origin, allowedOrigins)) {
    throw new Error(`Origin ${parsed.origin} tidak termasuk dalam daftar origin PDF yang diizinkan.`);
  }

  return parsed;
}

export async function fetchPdfResourceWithCors(
  resourceUrl: string,
  options: PdfResourceFetchOptions = {},
): Promise<PdfResourceFetchResult> {
  const validatedUrl = validatePdfResourceUrl(resourceUrl, options.allowedOrigins);
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_ASSET_BYTES;

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(validatedUrl.toString(), {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        Accept: 'application/pdf, image/png, image/jpeg, font/*, */*;q=0.8',
      },
    });

    if (!response.ok) {
      throw new Error(`Gagal memuat sumber PDF (status HTTP ${response.status}).`);
    }

    const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
    if (
      options.expectedMimePrefixes &&
      options.expectedMimePrefixes.length > 0 &&
      !options.expectedMimePrefixes.some((prefix) =>
        contentType.toLowerCase().startsWith(prefix.toLowerCase()),
      )
    ) {
      throw new Error(`Tipe konten tidak sesuai (${contentType}).`);
    }

    const declaredLength = Number(response.headers.get('content-length') ?? '0');
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new Error('Ukuran berkas melebihi batas aman generator PDF.');
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) {
      throw new Error('Ukuran berkas melebihi batas aman generator PDF.');
    }

    const bytes = new Uint8Array(buffer);
    if (options.verifyPdfSignature && !isPdfMagicHeader(bytes)) {
      throw new Error('Berkas yang dimuat bukan dokumen PDF yang valid.');
    }

    return {
      bytes,
      contentType,
      url: response.url || validatedUrl.toString(),
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}
