/**
 * Generates a client-side stable string identifier.
 * Authoritative record IDs and sequences can be moved server-side when migrating to Cloudflare D1.
 */
export function generateId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).slice(2, 10);
  const randomPart2 = Math.random().toString(36).slice(2, 10);
  return `local-${timestamp}-${randomPart}-${randomPart2}`;
}
