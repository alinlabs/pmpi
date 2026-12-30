export const BASE_DOMAIN = 'pmpi.my.id';
export const ROOT_DOMAIN = 'https://pmpi.my.id';
export const CUSTOM_DOMAIN = ROOT_DOMAIN;
export const HRGA_DOMAIN = 'https://hrga.pmpi.my.id';
export const FORM_DOMAIN = 'https://form.pmpi.my.id';
export const ESIGN_DOMAIN = 'https://esign.pmpi.my.id';
export const PRIMARY_VERCEL_DOMAIN = 'https://mypmpi.vercel.app';

export const ALLOWED_PORTAL_ORIGINS = [
  PRIMARY_VERCEL_DOMAIN,
  ROOT_DOMAIN,
  'https://www.pmpi.my.id',
  HRGA_DOMAIN,
  FORM_DOMAIN,
  ESIGN_DOMAIN,
] as const;

export type PortalHostMode = 'root' | 'hrga' | 'form' | 'esign' | 'adaptive';

export function normalizeHostname(hostname?: string | null): string {
  return (hostname ?? '').trim().toLowerCase().replace(/\.$/, '');
}

export function extractHostnameFromOrigin(originOrUrl?: string | null): string {
  const raw = (originOrUrl ?? '').trim();
  if (!raw) return '';
  try {
    return normalizeHostname(new URL(raw).hostname);
  } catch {
    return normalizeHostname(raw.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').split(':')[0]);
  }
}

export function isPmpiCustomDomainHostname(hostname?: string | null): boolean {
  const normalized = normalizeHostname(hostname);
  if (!normalized) return false;
  return normalized === BASE_DOMAIN || normalized.endsWith(`.${BASE_DOMAIN}`);
}

export function isOfficialPortalHostname(hostname?: string | null): boolean {
  const normalized = normalizeHostname(hostname);
  if (!normalized) return false;
  return (
    normalized === 'mypmpi.vercel.app' ||
    normalized.endsWith('.vercel.app') ||
    isPmpiCustomDomainHostname(normalized)
  );
}

/**
 * Determines which subdomain application mode to serve based on active hostname:
 * - `pmpi.my.id` / `www.pmpi.my.id` -> `'root'` (minimal logo + PT name landing page)
 * - `hrga.pmpi.my.id` -> `'hrga'` (full HRGA portal)
 * - `form.pmpi.my.id` -> `'form'` (public standalone form at `/:category`)
 * - `esign.pmpi.my.id` -> `'esign'` (standalone e-sign verify & history)
 * - `*.vercel.app`, `*.run.app`, `localhost`, etc. -> `'adaptive'` (full portal + `/form/:category` + `/sign`)
 */
export function resolveHostMode(hostname?: string | null): PortalHostMode {
  const normalized = normalizeHostname(hostname);
  if (!normalized) return 'adaptive';

  if (normalized === BASE_DOMAIN || normalized === `www.${BASE_DOMAIN}`) {
    return 'root';
  }
  if (normalized === `hrga.${BASE_DOMAIN}`) {
    return 'hrga';
  }
  if (normalized === `form.${BASE_DOMAIN}`) {
    return 'form';
  }
  if (normalized === `esign.${BASE_DOMAIN}`) {
    return 'esign';
  }

  return 'adaptive';
}

export function isFormSubdomainHostname(hostname?: string | null): boolean {
  return resolveHostMode(hostname) === 'form';
}

export function resolveConfiguredSiteOrigin(envSiteUrl?: string): string {
  const candidate = envSiteUrl?.trim();
  if (!candidate) {
    return HRGA_DOMAIN;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fallback to HRGA subdomain when env value is invalid
  }

  return HRGA_DOMAIN;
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
      if (
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname.endsWith('.run.app')
      ) {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed current origin and fall back cleanly
    }
  }

  return resolveConfiguredSiteOrigin(options?.envSiteUrl);
}

/**
 * Resolves the link target back to the HRGA portal home:
 * - On any `pmpi.my.id` subdomain -> absolute `https://hrga.pmpi.my.id/`
 * - On adaptive hosts (Vercel, AI Studio, localhost) -> relative `'/'`
 */
export function resolvePortalHomeHref(currentOrigin?: string): {
  href: string;
  external: boolean;
} {
  const host = extractHostnameFromOrigin(currentOrigin);
  if (isPmpiCustomDomainHostname(host) && host !== `hrga.${BASE_DOMAIN}`) {
    return { href: `${HRGA_DOMAIN}/`, external: true };
  }
  return { href: '/', external: false };
}

export function buildPortalUrl(
  path = '/',
  options?: {
    currentOrigin?: string;
    envSiteUrl?: string;
  },
): string {
  const currentHost = extractHostnameFromOrigin(options?.currentOrigin);
  const baseOrigin =
    isPmpiCustomDomainHostname(currentHost) &&
    currentHost !== `hrga.${BASE_DOMAIN}`
      ? HRGA_DOMAIN
      : resolveActivePortalOrigin(options);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseOrigin}${normalizedPath}`;
}
