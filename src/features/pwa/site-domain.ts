export const PRIMARY_VERCEL_DOMAIN = 'https://mypmpi.vercel.app';
export const CUSTOM_DOMAIN = 'https://pmpi.my.id';

export const ALLOWED_PORTAL_ORIGINS = [
  PRIMARY_VERCEL_DOMAIN,
  CUSTOM_DOMAIN,
  'https://www.pmpi.my.id',
] as const;

export function isOfficialPortalHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!normalized) return false;
  return (
    normalized === 'mypmpi.vercel.app' ||
    normalized === 'pmpi.my.id' ||
    normalized === 'www.pmpi.my.id' ||
    normalized.endsWith('.vercel.app')
  );
}

export function resolveConfiguredSiteOrigin(envSiteUrl?: string): string {
  const candidate = envSiteUrl?.trim();
  if (!candidate) {
    return PRIMARY_VERCEL_DOMAIN;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fallback to primary Vercel domain when env value is invalid
  }

  return PRIMARY_VERCEL_DOMAIN;
}

export function resolveActivePortalOrigin(options?: {
  currentOrigin?: string;
  envSiteUrl?: string;
}): string {
  const current = options?.currentOrigin?.trim();
  if (current) {
    try {
      const parsed = new URL(current);
      if (isOfficialPortalHostname(parsed.hostname)) {
        return parsed.origin;
      }
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed current origin and fall back cleanly
    }
  }

  return resolveConfiguredSiteOrigin(options?.envSiteUrl);
}

export function buildPortalUrl(
  path = '/',
  options?: {
    currentOrigin?: string;
    envSiteUrl?: string;
  },
): string {
  const baseOrigin = resolveActivePortalOrigin(options);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseOrigin}${normalizedPath}`;
}
