import fs from 'node:fs';
import path from 'node:path';
import {
  generateVAPIDKeys,
  sendNotification,
  setVapidDetails,
} from 'web-push';
import { z } from 'zod';

const DAILY_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_TIME_ZONE = 'Asia/Jakarta';
const DEFAULT_VAPID_SUBJECT = 'mailto:hrga@mypmpi.local';

export const contractReminderScopeSchema = z.enum([
  'expired_and_within_days',
  'within_days_only',
  'expired_only',
]);
export type ServerContractReminderScope = z.infer<
  typeof contractReminderScopeSchema
>;

export const appLanguageSchema = z.enum(['id', 'en']);
export type ServerAppLanguage = z.infer<typeof appLanguageSchema>;

export function isPrivateOrUnsafePushHostname(hostnameRaw: string): boolean {
  const hostname = hostnameRaw.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) return true;
  if (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname === '0.0.0.0' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return true;
  }

  // Block raw IPv4 private, loopback, and link-local ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (ipv4Match) {
    const a = Number.parseInt(ipv4Match[1] ?? '0', 10);
    const b = Number.parseInt(ipv4Match[2] ?? '0', 10);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }

  // Block unique-local / link-local IPv6 (fc00::/7, fe80::/10)
  if (
    hostname.includes(':') &&
    (hostname.startsWith('fe80:') ||
      hostname.startsWith('fc') ||
      hostname.startsWith('fd'))
  ) {
    return true;
  }

  return false;
}

export function validatePushEndpointUrl(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    return !isPrivateOrUnsafePushHostname(parsed.hostname);
  } catch {
    return false;
  }
}

export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .min(16)
    .max(2048)
    .refine(validatePushEndpointUrl, {
      message: 'Endpoint push harus menggunakan HTTPS publik yang valid.',
    }),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(10).max(512),
    auth: z.string().min(10).max(256),
  }),
});

export const pushScheduleConfigSchema = z.object({
  enabled: z.boolean(),
  contractAlertsEnabled: z.boolean(),
  dailyTime: z.string().regex(DAILY_TIME_PATTERN).default('08:00'),
  timeZone: z.string().min(1).max(64).default(DEFAULT_TIME_ZONE),
  maxDays: z.number().int().min(1).max(365).default(30),
  scope: contractReminderScopeSchema.default('expired_and_within_days'),
  language: appLanguageSchema.default('id'),
});

export const contractSnapshotItemSchema = z.object({
  employeeId: z.string().min(1).max(120),
  fullName: z.string().min(1).max(160),
  contractEndDate: z.string().regex(DATE_ONLY_PATTERN),
});

export const subscribeRequestSchema = z.object({
  subscription: pushSubscriptionSchema,
  schedule: pushScheduleConfigSchema,
  contracts: z.array(contractSnapshotItemSchema).max(500).default([]),
});

export const syncRequestSchema = z.object({
  endpoint: z.string().min(16).max(2048).refine(validatePushEndpointUrl),
  schedule: pushScheduleConfigSchema,
  contracts: z.array(contractSnapshotItemSchema).max(500).default([]),
});

export const endpointRequestSchema = z.object({
  endpoint: z.string().min(16).max(2048).refine(validatePushEndpointUrl),
});

export type PushSubscriptionPayload = z.infer<typeof pushSubscriptionSchema>;
export type PushScheduleConfig = z.infer<typeof pushScheduleConfigSchema>;
export type ContractSnapshotItem = z.infer<typeof contractSnapshotItemSchema>;

export interface StoredPushRecord {
  subscription: PushSubscriptionPayload;
  schedule: PushScheduleConfig;
  contracts: ContractSnapshotItem[];
  lastSentDate: string | null;
  lastSentAt: string | null;
  updatedAt: string;
}

interface StoredVapidKeys {
  publicKey: string;
  privateKey: string;
  createdAt: string;
}

interface PushStoreState {
  records: Record<string, StoredPushRecord>;
}

const storedPushRecordSchema = z.object({
  subscription: pushSubscriptionSchema,
  schedule: pushScheduleConfigSchema,
  contracts: z.array(contractSnapshotItemSchema),
  lastSentDate: z.string().nullable(),
  lastSentAt: z.string().nullable(),
  updatedAt: z.string(),
});

const pushStoreStateSchema = z.object({
  records: z.record(z.string(), storedPushRecordSchema),
});

function resolveDataDir(customDir?: string): string {
  return customDir ?? path.resolve(process.cwd(), '.data');
}

export function getZonedDateAndMinutesServer(
  now: Date = new Date(),
  timeZone: string = DEFAULT_TIME_ZONE,
): { dateIso: string; minutesOfDay: number } {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(now);
    const map = new Map(parts.map((part) => [part.type, part.value]));
    const year = map.get('year') ?? '2026';
    const month = map.get('month') ?? '01';
    const day = map.get('day') ?? '01';
    const hour = Math.min(
      23,
      Math.max(0, Number.parseInt(map.get('hour') ?? '00', 10) || 0),
    );
    const minute = Math.min(
      59,
      Math.max(0, Number.parseInt(map.get('minute') ?? '00', 10) || 0),
    );
    return {
      dateIso: `${year}-${month}-${day}`,
      minutesOfDay: hour * 60 + minute,
    };
  } catch {
    const iso = now.toISOString();
    return {
      dateIso: iso.slice(0, 10),
      minutesOfDay: now.getHours() * 60 + now.getMinutes(),
    };
  }
}

export function parseDailyTimeToMinutes(dailyTime: string): number {
  const match = DAILY_TIME_PATTERN.exec(dailyTime.trim());
  if (!match) return 8 * 60;
  const h = Number.parseInt(match[1] ?? '8', 10);
  const m = Number.parseInt(match[2] ?? '0', 10);
  return h * 60 + m;
}

export function diffDateOnlyDaysServer(targetDateIso: string, referenceDateIso: string): number {
  const [ty, tm, td] = targetDateIso.split('-').map((n) => Number.parseInt(n, 10));
  const [ry, rm, rd] = referenceDateIso.split('-').map((n) => Number.parseInt(n, 10));
  const tMs = Date.UTC(ty ?? 2026, (tm ?? 1) - 1, td ?? 1);
  const rMs = Date.UTC(ry ?? 2026, (rm ?? 1) - 1, rd ?? 1);
  return Math.round((tMs - rMs) / 86_400_000);
}

export function buildPushNotificationMessageFromSnapshot(params: {
  contracts: readonly ContractSnapshotItem[];
  schedule: PushScheduleConfig;
  referenceDateIso: string;
}): { title: string; body: string; url: string; tag: string } | null {
  const matches: Array<{
    fullName: string;
    daysRemaining: number;
    statusLabel: string;
  }> = [];

  for (const item of params.contracts) {
    const daysRemaining = diffDateOnlyDaysServer(
      item.contractEndDate,
      params.referenceDateIso,
    );

    if (daysRemaining < 0) {
      if (
        params.schedule.scope === 'expired_and_within_days' ||
        params.schedule.scope === 'expired_only'
      ) {
        const overdueDays = Math.abs(daysRemaining);
        matches.push({
          fullName: item.fullName,
          daysRemaining,
          statusLabel:
            params.schedule.language === 'en'
              ? `overdue ${overdueDays}d`
              : `lewat ${overdueDays} hr`,
        });
      }
      continue;
    }

    if (
      daysRemaining <= params.schedule.maxDays &&
      (params.schedule.scope === 'expired_and_within_days' ||
        params.schedule.scope === 'within_days_only')
    ) {
      matches.push({
        fullName: item.fullName,
        daysRemaining,
        statusLabel:
          daysRemaining === 0
            ? params.schedule.language === 'en'
              ? 'today'
              : 'hari ini'
            : params.schedule.language === 'en'
              ? `${daysRemaining}d left`
              : `${daysRemaining} hr lagi`,
      });
    }
  }

  if (matches.length === 0) {
    return null;
  }

  matches.sort((a, b) => a.daysRemaining - b.daysRemaining);
  const expiredCount = matches.filter((m) => m.daysRemaining < 0).length;
  const withinCount = matches.length - expiredCount;
  const preview = matches
    .slice(0, 3)
    .map((m) => `${m.fullName} (${m.statusLabel})`)
    .join(', ');
  const extraCount = matches.length - Math.min(3, matches.length);

  if (params.schedule.language === 'en') {
    const parts: string[] = [];
    if (expiredCount > 0) parts.push(`${expiredCount} overdue`);
    if (withinCount > 0) parts.push(`${withinCount} within ${params.schedule.maxDays}d`);
    return {
      title: `Contract Renewal Reminder (${matches.length} employee${matches.length > 1 ? 's' : ''})`,
      body: `${parts.join(', ')}: ${preview}${extraCount > 0 ? ` + ${extraCount} more.` : '.'}`,
      url: '/karyawan?status=kontrak&active=aktif',
      tag: 'my-pmpi-contract-renewal-daily',
    };
  }

  const parts: string[] = [];
  if (expiredCount > 0) parts.push(`${expiredCount} lewat tanggal`);
  if (withinCount > 0) {
    parts.push(`${withinCount} sisa <= ${params.schedule.maxDays} hari`);
  }
  return {
    title: `Pengingat Kontrak: ${matches.length} Karyawan Perlu Diperpanjang`,
    body: `${parts.join(' · ')}: ${preview}${extraCount > 0 ? ` + ${extraCount} lainnya.` : '.'}`,
    url: '/karyawan?status=kontrak&active=aktif',
    tag: 'my-pmpi-contract-renewal-daily',
  };
}

export function isServerDailyScheduleDue(
  record: Pick<StoredPushRecord, 'schedule' | 'lastSentDate'>,
  now: Date = new Date(),
): { due: boolean; dateIso: string } {
  const { dateIso, minutesOfDay } = getZonedDateAndMinutesServer(
    now,
    record.schedule.timeZone || DEFAULT_TIME_ZONE,
  );
  if (!record.schedule.enabled || !record.schedule.contractAlertsEnabled) {
    return { due: false, dateIso };
  }
  if (record.lastSentDate && record.lastSentDate >= dateIso) {
    return { due: false, dateIso };
  }
  const scheduledMinutes = parseDailyTimeToMinutes(record.schedule.dailyTime);
  return {
    due: minutesOfDay >= scheduledMinutes,
    dateIso,
  };
}

export function computeInitialLastSentDateForSchedule(
  schedule: PushScheduleConfig,
  now: Date = new Date(),
): string | null {
  const { dateIso, minutesOfDay } = getZonedDateAndMinutesServer(
    now,
    schedule.timeZone || DEFAULT_TIME_ZONE,
  );
  const scheduledMinutes = parseDailyTimeToMinutes(schedule.dailyTime);
  // If user registers/reschedules for a time that already passed > 2 minutes ago today,
  // avoid firing an unexpected push immediately and start cleanly from tomorrow (unless edited to upcoming time).
  if (minutesOfDay > scheduledMinutes + 2) {
    return dateIso;
  }
  return null;
}

export class WebPushServerManager {
  private readonly dataDir: string;
  private readonly vapidFile: string;
  private readonly storeFile: string;
  private cachedVapid: StoredVapidKeys | null = null;
  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor(dataDir?: string) {
    this.dataDir = resolveDataDir(dataDir);
    this.vapidFile = path.join(this.dataDir, 'vapid-keys.json');
    this.storeFile = path.join(this.dataDir, 'push-subscriptions.json');
  }

  private ensureDir() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    }
  }

  ensureVapidKeys(): { publicKey: string; privateKey: string; subject: string } {
    const subject = DEFAULT_VAPID_SUBJECT;

    if (this.cachedVapid) {
      setVapidDetails(
        subject,
        this.cachedVapid.publicKey,
        this.cachedVapid.privateKey,
      );
      return {
        publicKey: this.cachedVapid.publicKey,
        privateKey: this.cachedVapid.privateKey,
        subject,
      };
    }

    this.ensureDir();

    if (fs.existsSync(this.vapidFile)) {
      try {
        const raw = JSON.parse(fs.readFileSync(this.vapidFile, 'utf8'));
        if (
          raw &&
          typeof raw.publicKey === 'string' &&
          typeof raw.privateKey === 'string' &&
          raw.publicKey.length > 20 &&
          raw.privateKey.length > 20
        ) {
          this.cachedVapid = {
            publicKey: raw.publicKey,
            privateKey: raw.privateKey,
            createdAt:
              typeof raw.createdAt === 'string'
                ? raw.createdAt
                : new Date().toISOString(),
          };
          setVapidDetails(
            subject,
            this.cachedVapid.publicKey,
            this.cachedVapid.privateKey,
          );
          return {
            publicKey: this.cachedVapid.publicKey,
            privateKey: this.cachedVapid.privateKey,
            subject,
          };
        }
      } catch {
        // Re-generate below if corrupt
      }
    }

    const generated = generateVAPIDKeys();
    const record: StoredVapidKeys = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      createdAt: new Date().toISOString(),
    };
    fs.writeFileSync(this.vapidFile, JSON.stringify(record, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    this.cachedVapid = record;
    setVapidDetails(subject, record.publicKey, record.privateKey);
    return {
      publicKey: record.publicKey,
      privateKey: record.privateKey,
      subject,
    };
  }

  getPublicKey(): string {
    return this.ensureVapidKeys().publicKey;
  }

  private readStore(): PushStoreState {
    if (!fs.existsSync(this.storeFile)) {
      return { records: {} };
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.storeFile, 'utf8'));
      const parsed = pushStoreStateSchema.safeParse(raw);
      return parsed.success ? parsed.data : { records: {} };
    } catch {
      return { records: {} };
    }
  }

  private writeStore(state: PushStoreState) {
    this.ensureDir();
    fs.writeFileSync(this.storeFile, JSON.stringify(state, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  }

  getSubscriptionCount(): number {
    return Object.keys(this.readStore().records).length;
  }

  upsertSubscription(
    input: z.infer<typeof subscribeRequestSchema>,
    now: Date = new Date(),
  ): StoredPushRecord {
    const store = this.readStore();
    const existing = store.records[input.subscription.endpoint];
    const scheduleChanged =
      !existing ||
      existing.schedule.dailyTime !== input.schedule.dailyTime ||
      existing.schedule.timeZone !== input.schedule.timeZone;

    const lastSentDate = scheduleChanged
      ? computeInitialLastSentDateForSchedule(input.schedule, now)
      : existing.lastSentDate;

    const nextRecord: StoredPushRecord = {
      subscription: input.subscription,
      schedule: input.schedule,
      contracts: input.contracts,
      lastSentDate,
      lastSentAt: existing?.lastSentAt ?? null,
      updatedAt: now.toISOString(),
    };
    store.records[input.subscription.endpoint] = nextRecord;
    this.writeStore(store);
    return nextRecord;
  }

  syncSubscription(
    input: z.infer<typeof syncRequestSchema>,
    now: Date = new Date(),
  ): StoredPushRecord | null {
    const store = this.readStore();
    const existing = store.records[input.endpoint];
    if (!existing) {
      return null;
    }

    const scheduleChanged =
      existing.schedule.dailyTime !== input.schedule.dailyTime ||
      existing.schedule.timeZone !== input.schedule.timeZone;

    const lastSentDate = scheduleChanged
      ? computeInitialLastSentDateForSchedule(input.schedule, now)
      : existing.lastSentDate;

    const updated: StoredPushRecord = {
      ...existing,
      schedule: input.schedule,
      contracts: input.contracts,
      lastSentDate,
      updatedAt: now.toISOString(),
    };
    store.records[input.endpoint] = updated;
    this.writeStore(store);
    return updated;
  }

  removeSubscription(endpoint: string): boolean {
    const store = this.readStore();
    if (!(endpoint in store.records)) {
      return false;
    }
    delete store.records[endpoint];
    this.writeStore(store);
    return true;
  }

  async sendTestNotification(
    endpoint: string,
    now: Date = new Date(),
  ): Promise<{ sent: boolean; reason?: string }> {
    this.ensureVapidKeys();
    const store = this.readStore();
    const record = store.records[endpoint];
    if (!record) {
      return { sent: false, reason: 'subscription-not-found' };
    }

    const { dateIso } = getZonedDateAndMinutesServer(
      now,
      record.schedule.timeZone || DEFAULT_TIME_ZONE,
    );
    const snapshotMessage = buildPushNotificationMessageFromSnapshot({
      contracts: record.contracts,
      schedule: record.schedule,
      referenceDateIso: dateIso,
    });

    const payload = snapshotMessage ?? {
      title:
        record.schedule.language === 'en'
          ? 'HR PMPI Push Notification Ready'
          : 'Notifikasi Push HR PMPI Aktif',
      body:
        record.schedule.language === 'en'
          ? `Daily contract reminders will arrive at ${record.schedule.dailyTime} WIB even when the portal is closed.`
          : `Pengingat kontrak harian akan dikirim setiap pukul ${record.schedule.dailyTime} WIB meski aplikasi ditutup.`,
      url: '/karyawan?status=kontrak&active=aktif',
      tag: 'my-pmpi-push-test',
    };

    try {
      await sendNotification(
        record.subscription,
        JSON.stringify({
          ...payload,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
        }),
        { TTL: 3600, urgency: 'high' },
      );
      return { sent: true };
    } catch (error) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: unknown }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        delete store.records[endpoint];
        this.writeStore(store);
        return { sent: false, reason: 'subscription-expired' };
      }
      return { sent: false, reason: 'delivery-failed' };
    }
  }

  async processDueNotifications(now: Date = new Date()): Promise<number> {
    const store = this.readStore();
    const entries = Object.entries(store.records);
    if (entries.length === 0) {
      return 0;
    }

    this.ensureVapidKeys();
    let sentCount = 0;
    let storeDirty = false;

    for (const [endpoint, record] of entries) {
      const { due, dateIso } = isServerDailyScheduleDue(record, now);
      if (!due) {
        continue;
      }

      const message = buildPushNotificationMessageFromSnapshot({
        contracts: record.contracts,
        schedule: record.schedule,
        referenceDateIso: dateIso,
      });

      if (!message) {
        // No matching contract today; mark date so we don't spin needlessly on empty checks
        record.lastSentDate = dateIso;
        record.updatedAt = now.toISOString();
        storeDirty = true;
        continue;
      }

      try {
        await sendNotification(
          record.subscription,
          JSON.stringify({
            ...message,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
          }),
          { TTL: 14_400, urgency: 'high' },
        );
        record.lastSentDate = dateIso;
        record.lastSentAt = now.toISOString();
        record.updatedAt = now.toISOString();
        sentCount += 1;
        storeDirty = true;
      } catch (error) {
        const statusCode =
          typeof error === 'object' && error !== null && 'statusCode' in error
            ? Number((error as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          delete store.records[endpoint];
          storeDirty = true;
        }
      }
    }

    if (storeDirty) {
      this.writeStore(store);
    }

    return sentCount;
  }

  startScheduler(intervalMs = 30_000): () => void {
    if (this.timerId) {
      return () => this.stopScheduler();
    }
    this.ensureVapidKeys();
    this.timerId = setInterval(() => {
      void this.processDueNotifications().catch(() => {
        // Keep background scheduler resilient
      });
    }, intervalMs);

    return () => this.stopScheduler();
  }

  stopScheduler() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}

export const defaultPushServerManager = new WebPushServerManager();
