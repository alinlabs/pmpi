import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import {
  FORM_DOMAIN,
  HRGA_DOMAIN,
  extractHostnameFromOrigin,
  isFormSubdomainHostname,
  isPmpiCustomDomainHostname,
} from '../pwa/site-domain.ts';
import { getDocumentSlug } from './document-route-slugs.ts';

export type DocumentShareAudience = 'management' | 'public';

export interface DocumentShareLinks {
  managementPath: string;
  publicFormPath: string;
  managementUrl: string;
  publicFormUrl: string;
}

function normalizeOrigin(origin?: string): string {
  const candidate =
    typeof origin === 'string' && origin.trim().length > 0
      ? origin.trim()
      : typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
  return candidate.replace(/\/+$/, '');
}

export function buildDocumentManagementPath(category: SubmissionCategory): string {
  return `/dokumen/${getDocumentSlug(category)}`;
}

export function buildDocumentPublicFormPath(
  category: SubmissionCategory,
  options?: { hostname?: string | null },
): string {
  const slug = getDocumentSlug(category);
  if (isFormSubdomainHostname(options?.hostname)) {
    return `/${slug}`;
  }
  return `/form/${slug}`;
}

export function buildDocumentShareLinks(
  category: SubmissionCategory,
  origin?: string,
): DocumentShareLinks {
  const slug = getDocumentSlug(category);
  const managementPath = buildDocumentManagementPath(category);
  const baseOrigin = normalizeOrigin(origin);
  const hostname = extractHostnameFromOrigin(baseOrigin);

  if (isPmpiCustomDomainHostname(hostname)) {
    const publicFormPath = `/${slug}`;
    return {
      managementPath,
      publicFormPath,
      managementUrl: `${HRGA_DOMAIN}${managementPath}`,
      publicFormUrl: `${FORM_DOMAIN}${publicFormPath}`,
    };
  }

  const publicFormPath = `/form/${slug}`;

  return {
    managementPath,
    publicFormPath,
    managementUrl: baseOrigin ? `${baseOrigin}${managementPath}` : managementPath,
    publicFormUrl: baseOrigin ? `${baseOrigin}${publicFormPath}` : publicFormPath,
  };
}

export async function copyTextToClipboard(
  text: string,
  container?: HTMLElement | null,
): Promise<boolean> {
  if (!text) return false;

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback (common in restricted iframes).
    }
  }

  if (typeof document === 'undefined') {
    return false;
  }

  const host = container ?? document.body;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'true');
  textarea.setAttribute('aria-hidden', 'true');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  host.appendChild(textarea);

  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    host.removeChild(textarea);
  }
}
