const RELOAD_STORAGE_KEY = 'hr-pmpi:stale-module-reload';
const RELOAD_COOLDOWN_MS = 15_000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STALE_MODULE_ERROR_PATTERNS: readonly RegExp[] = [
  /Cannot read properties of null \(reading ['"]use[A-Z][A-Za-z]*['"]\)/,
  /Invalid hook call\./,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Loading chunk [\w-]+ failed/i,
];

function extractErrorMessage(error: unknown): string {
  if (typeof error === 'string') {
    return error;
  }
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  if (error && typeof error === 'object') {
    const record = error as { message?: unknown; statusText?: unknown };
    if (typeof record.message === 'string') {
      return record.message;
    }
    if (typeof record.statusText === 'string') {
      return record.statusText;
    }
  }
  return '';
}

export function isStaleModuleMismatchError(error: unknown): boolean {
  const message = extractErrorMessage(error);
  if (!message) {
    return false;
  }
  return STALE_MODULE_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export function claimStaleModuleReload(
  error: unknown,
  storage: StorageLike | null | undefined,
  currentHref: string,
  nowMs: number = Date.now(),
): boolean {
  if (!isStaleModuleMismatchError(error) || !storage) {
    return false;
  }

  try {
    const rawPrevious = storage.getItem(RELOAD_STORAGE_KEY);
    if (rawPrevious) {
      const parsed = JSON.parse(rawPrevious) as {
        href?: unknown;
        timestamp?: unknown;
      };
      if (
        parsed.href === currentHref &&
        typeof parsed.timestamp === 'number' &&
        nowMs - parsed.timestamp >= 0 &&
        nowMs - parsed.timestamp < RELOAD_COOLDOWN_MS
      ) {
        return false;
      }
    }

    storage.setItem(
      RELOAD_STORAGE_KEY,
      JSON.stringify({ href: currentHref, timestamp: nowMs }),
    );
    return true;
  } catch {
    return false;
  }
}
