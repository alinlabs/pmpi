import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';

export const USER_PREFERENCES_STORAGE_KEY = 'my-pmpi:v1:user-preferences';

export const appLanguageSchema = z.enum(['id', 'en']);
export type AppLanguage = z.infer<typeof appLanguageSchema>;

export const contractReminderScopeSchema = z.enum([
  'expired_and_within_days',
  'within_days_only',
  'expired_only',
]);
export type ContractReminderScope = z.infer<typeof contractReminderScopeSchema>;

export const DAILY_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const DEFAULT_CONTRACT_REMINDER_DAILY_TIME = '08:00';
export const DEFAULT_CONTRACT_REMINDER_TIME_ZONE = 'Asia/Jakarta';
export const DEFAULT_CONTRACT_REMINDER_MAX_DAYS = 30;
export const DEFAULT_CONTRACT_REMINDER_SCOPE: ContractReminderScope =
  'expired_and_within_days';

export const CONTRACT_REMINDER_DAILY_TIME_PRESETS = [
  '07:30',
  '08:00',
  '09:00',
  '13:00',
  '16:00',
] as const;

export const notificationPreferencesSchema = z.object({
  enabled: z.boolean(),
  contractExpirationAlerts: z.boolean(),
  contractReminderDailyTime: z
    .string()
    .regex(DAILY_TIME_PATTERN)
    .default(DEFAULT_CONTRACT_REMINDER_DAILY_TIME),
  contractReminderTimeZone: z
    .string()
    .min(1)
    .default(DEFAULT_CONTRACT_REMINDER_TIME_ZONE),
  contractReminderMaxDays: z
    .number()
    .int()
    .min(1)
    .max(365)
    .default(DEFAULT_CONTRACT_REMINDER_MAX_DAYS),
  contractReminderScope: contractReminderScopeSchema.default(
    DEFAULT_CONTRACT_REMINDER_SCOPE,
  ),
  documentActivityAlerts: z.boolean(),
  systemCacheAlerts: z.boolean(),
});

export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

export const userPreferencesSchema = z.object({
  schemaVersion: z.literal(1),
  language: appLanguageSchema,
  notifications: notificationPreferencesSchema,
  updatedAt: z.string(),
});

export type UserPreferences = z.infer<typeof userPreferencesSchema>;

export interface UserPreferencesPatch {
  language?: AppLanguage;
  notifications?: Partial<NotificationPreferences>;
}

const DEFAULT_UPDATED_AT = '2026-12-10T00:00:00.000Z';

export function getDefaultUserPreferences(
  updatedAt = DEFAULT_UPDATED_AT,
): UserPreferences {
  return {
    schemaVersion: 1,
    language: 'id',
    notifications: {
      enabled: true,
      contractExpirationAlerts: true,
      contractReminderDailyTime: DEFAULT_CONTRACT_REMINDER_DAILY_TIME,
      contractReminderTimeZone: DEFAULT_CONTRACT_REMINDER_TIME_ZONE,
      contractReminderMaxDays: DEFAULT_CONTRACT_REMINDER_MAX_DAYS,
      contractReminderScope: DEFAULT_CONTRACT_REMINDER_SCOPE,
      documentActivityAlerts: true,
      systemCacheAlerts: true,
    },
    updatedAt,
  };
}

let cachedSnapshot: UserPreferences = getDefaultUserPreferences();
let hasLoadedSnapshot = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function syncDocumentLanguage(language: AppLanguage) {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = language;
  }
}

export function loadUserPreferences(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): UserPreferences {
  if (!storage) {
    return getDefaultUserPreferences();
  }

  try {
    const raw = storage.getItem(USER_PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return getDefaultUserPreferences();
    }
    const parsed = userPreferencesSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return getDefaultUserPreferences();
    }
    return parsed.data;
  } catch {
    return getDefaultUserPreferences();
  }
}

export function saveUserPreferences(
  next: UserPreferences,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): UserPreferences {
  const validated = userPreferencesSchema.parse(next);
  if (storage) {
    try {
      storage.setItem(USER_PREFERENCES_STORAGE_KEY, JSON.stringify(validated));
    } catch {
      // Ignore quota write error; keep in-memory state consistent
    }
  }
  if (storage === resolveBrowserLocalStorage()) {
    cachedSnapshot = validated;
    hasLoadedSnapshot = true;
    syncDocumentLanguage(validated.language);
    notifyListeners();
  }
  return validated;
}

export function updateUserPreferences(
  patch: UserPreferencesPatch,
  options?: {
    storage?: StorageLike | null;
    now?: () => Date;
  },
): UserPreferences {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const current = loadUserPreferences(storage);
  const next: UserPreferences = {
    schemaVersion: 1,
    language: patch.language ?? current.language,
    notifications: {
      ...current.notifications,
      ...(patch.notifications ?? {}),
    },
    updatedAt: (options?.now ?? (() => new Date()))().toISOString(),
  };
  return saveUserPreferences(next, storage);
}

export function resetUserPreferences(options?: {
  storage?: StorageLike | null;
  now?: () => Date;
}): UserPreferences {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const defaults = getDefaultUserPreferences(
    (options?.now ?? (() => new Date()))().toISOString(),
  );
  return saveUserPreferences(defaults, storage);
}

export function getUserPreferencesSnapshot(): UserPreferences {
  if (!hasLoadedSnapshot) {
    cachedSnapshot = loadUserPreferences();
    hasLoadedSnapshot = true;
    syncDocumentLanguage(cachedSnapshot.language);
  }
  return cachedSnapshot;
}

export function subscribeUserPreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUserPreferences(): UserPreferences {
  return useSyncExternalStore(
    subscribeUserPreferences,
    getUserPreferencesSnapshot,
    () => getDefaultUserPreferences(),
  );
}
