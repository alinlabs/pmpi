import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONTRACT_REMINDER_DAILY_TIME,
  DEFAULT_CONTRACT_REMINDER_MAX_DAYS,
  DEFAULT_CONTRACT_REMINDER_SCOPE,
  USER_PREFERENCES_STORAGE_KEY,
  getDefaultUserPreferences,
  loadUserPreferences,
  resetUserPreferences,
  updateUserPreferences,
} from './user-preferences';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
  };
}

test('loadUserPreferences mengembalikan nilai default saat storage kosong atau rusak serta migrasi aman preferensi lama', () => {
  const emptyStorage = createMemoryStorage();
  const defaults = loadUserPreferences(emptyStorage);
  assert.equal(defaults.language, 'id');
  assert.equal(defaults.notifications.enabled, true);
  assert.equal(
    defaults.notifications.contractReminderDailyTime,
    DEFAULT_CONTRACT_REMINDER_DAILY_TIME,
  );
  assert.equal(
    defaults.notifications.contractReminderMaxDays,
    DEFAULT_CONTRACT_REMINDER_MAX_DAYS,
  );
  assert.equal(
    defaults.notifications.contractReminderScope,
    DEFAULT_CONTRACT_REMINDER_SCOPE,
  );

  const legacyPayload = JSON.stringify({
    schemaVersion: 1,
    language: 'en',
    notifications: {
      enabled: true,
      contractExpirationAlerts: true,
      contractReminderIntervalMinutes: 60,
      documentActivityAlerts: true,
      systemCacheAlerts: false,
    },
    updatedAt: '2026-12-01T00:00:00.000Z',
  });
  const migrated = loadUserPreferences(
    createMemoryStorage({ [USER_PREFERENCES_STORAGE_KEY]: legacyPayload }),
  );
  assert.equal(migrated.language, 'en');
  assert.equal(migrated.notifications.contractReminderDailyTime, '08:00');
  assert.equal(migrated.notifications.contractReminderMaxDays, 30);

  const brokenStorage = createMemoryStorage({
    [USER_PREFERENCES_STORAGE_KEY]: '{broken',
  });
  assert.deepEqual(loadUserPreferences(brokenStorage), getDefaultUserPreferences());
});

test('updateUserPreferences menyimpan jam pengingat harian dan aturan kontrak lalu dapat direset', () => {
  const storage = createMemoryStorage();
  const updated = updateUserPreferences(
    {
      language: 'en',
      notifications: {
        contractReminderDailyTime: '09:30',
        contractReminderMaxDays: 14,
        contractReminderScope: 'within_days_only',
      },
    },
    {
      storage,
      now: () => new Date('2026-12-13T01:00:00.000Z'),
    },
  );

  assert.equal(updated.language, 'en');
  assert.equal(updated.notifications.contractReminderDailyTime, '09:30');
  assert.equal(updated.notifications.contractReminderMaxDays, 14);
  assert.equal(updated.notifications.contractReminderScope, 'within_days_only');

  const reset = resetUserPreferences({
    storage,
    now: () => new Date('2026-12-13T02:00:00.000Z'),
  });
  assert.equal(reset.language, 'id');
  assert.equal(reset.notifications.contractReminderDailyTime, '08:00');
  assert.equal(reset.notifications.contractReminderMaxDays, 30);
});
