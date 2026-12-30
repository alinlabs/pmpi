import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  WebPushServerManager,
  buildPushNotificationMessageFromSnapshot,
  computeInitialLastSentDateForSchedule,
  isServerDailyScheduleDue,
  validatePushEndpointUrl,
} from './push-service.ts';

test('validatePushEndpointUrl menolak HTTP dan host internal SSRF, menerima endpoint HTTPS FCM/Apple', () => {
  assert.equal(
    validatePushEndpointUrl('https://fcm.googleapis.com/fcm/send/abc123token'),
    true,
  );
  assert.equal(
    validatePushEndpointUrl('https://web.push.apple.com/QHJ4Z1abc'),
    true,
  );
  assert.equal(validatePushEndpointUrl('http://fcm.googleapis.com/send'), false);
  assert.equal(validatePushEndpointUrl('https://localhost:3000/hook'), false);
  assert.equal(validatePushEndpointUrl('https://127.0.0.1/hook'), false);
  assert.equal(validatePushEndpointUrl('https://192.168.1.10/hook'), false);
  assert.equal(validatePushEndpointUrl('https://169.254.169.254/latest'), false);
});

test('isServerDailyScheduleDue mengevaluasi jam WIB tepat 1 kali per hari', () => {
  const baseSchedule = {
    enabled: true,
    contractAlertsEnabled: true,
    dailyTime: '08:00',
    timeZone: 'Asia/Jakarta',
    maxDays: 30,
    scope: 'expired_and_within_days' as const,
    language: 'id' as const,
  };

  // 07:59 WIB -> 00:59Z
  assert.equal(
    isServerDailyScheduleDue(
      { schedule: baseSchedule, lastSentDate: null },
      new Date('2026-12-13T00:59:00.000Z'),
    ).due,
    false,
  );

  // 08:00 WIB -> 01:00Z
  assert.equal(
    isServerDailyScheduleDue(
      { schedule: baseSchedule, lastSentDate: null },
      new Date('2026-12-13T01:00:00.000Z'),
    ).due,
    true,
  );

  // Already sent on 2026-12-13
  assert.equal(
    isServerDailyScheduleDue(
      { schedule: baseSchedule, lastSentDate: '2026-12-13' },
      new Date('2026-12-13T05:00:00.000Z'),
    ).due,
    false,
  );

  // Next day 08:00 WIB -> due again
  assert.equal(
    isServerDailyScheduleDue(
      { schedule: baseSchedule, lastSentDate: '2026-12-13' },
      new Date('2026-12-14T01:00:00.000Z'),
    ).due,
    true,
  );
});

test('computeInitialLastSentDateForSchedule mencegah kejutan push jika jadwal sudah lewat > 2 menit hari ini', () => {
  const schedule = {
    enabled: true,
    contractAlertsEnabled: true,
    dailyTime: '08:00',
    timeZone: 'Asia/Jakarta',
    maxDays: 30,
    scope: 'expired_and_within_days' as const,
    language: 'id' as const,
  };

  // 07:30 WIB (before 08:00) -> null (fires today at 08:00)
  assert.equal(
    computeInitialLastSentDateForSchedule(
      schedule,
      new Date('2026-12-13T00:30:00.000Z'),
    ),
    null,
  );

  // 08:01 WIB (within 2-minute window) -> null (fires right away)
  assert.equal(
    computeInitialLastSentDateForSchedule(
      schedule,
      new Date('2026-12-13T01:01:00.000Z'),
    ),
    null,
  );

  // 10:00 WIB (already passed) -> today's date (starts tomorrow 08:00)
  assert.equal(
    computeInitialLastSentDateForSchedule(
      schedule,
      new Date('2026-12-13T03:00:00.000Z'),
    ),
    '2026-12-13',
  );
});

test('buildPushNotificationMessageFromSnapshot menyusun ringkasan karyawan kontrak', () => {
  const msg = buildPushNotificationMessageFromSnapshot({
    contracts: [
      {
        employeeId: 'e1',
        fullName: 'Budi Santoso',
        contractEndDate: '2026-12-20',
      },
      {
        employeeId: 'e2',
        fullName: 'Siti Aminah',
        contractEndDate: '2026-12-10',
      },
      {
        employeeId: 'e3',
        fullName: 'Raka Pratama',
        contractEndDate: '2027-06-01',
      },
    ],
    schedule: {
      enabled: true,
      contractAlertsEnabled: true,
      dailyTime: '08:00',
      timeZone: 'Asia/Jakarta',
      maxDays: 30,
      scope: 'expired_and_within_days',
      language: 'id',
    },
    referenceDateIso: '2026-12-13',
  });

  assert.ok(msg);
  assert.match(msg.title, /2 Karyawan Perlu Diperpanjang/);
  assert.match(msg.body, /Siti Aminah \(lewat 3 hr\)/);
  assert.match(msg.body, /Budi Santoso \(7 hr lagi\)/);
  assert.doesNotMatch(msg.body, /Raka Pratama/);
});

test('WebPushServerManager membuat key VAPID dan mengelola CRUD langganan', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pmpi-push-test-'));
  try {
    const manager = new WebPushServerManager(tmpDir);
    const pub1 = manager.getPublicKey();
    const pub2 = manager.getPublicKey();
    assert.ok(pub1.length > 20);
    assert.equal(pub1, pub2);

    const endpoint = 'https://fcm.googleapis.com/fcm/send/device-test-1';
    manager.upsertSubscription({
      subscription: {
        endpoint,
        expirationTime: null,
        keys: {
          p256dh: 'BOr7x2MockPublicKeyPayload1234567890',
          auth: 'AuthSecretPayload123',
        },
      },
      schedule: {
        enabled: true,
        contractAlertsEnabled: true,
        dailyTime: '08:00',
        timeZone: 'Asia/Jakarta',
        maxDays: 30,
        scope: 'expired_and_within_days',
        language: 'id',
      },
      contracts: [
        {
          employeeId: 'e1',
          fullName: 'Budi Santoso',
          contractEndDate: '2026-12-20',
        },
      ],
    });
    assert.equal(manager.getSubscriptionCount(), 1);

    const synced = manager.syncSubscription({
      endpoint,
      schedule: {
        enabled: true,
        contractAlertsEnabled: true,
        dailyTime: '09:00',
        timeZone: 'Asia/Jakarta',
        maxDays: 14,
        scope: 'within_days_only',
        language: 'id',
      },
      contracts: [],
    });
    assert.ok(synced);
    assert.equal(synced.schedule.dailyTime, '09:00');
    assert.equal(synced.schedule.maxDays, 14);

    assert.equal(manager.removeSubscription(endpoint), true);
    assert.equal(manager.getSubscriptionCount(), 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
