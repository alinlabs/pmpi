import { z } from 'zod';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import { addDaysToDateOnly, compareDateOnly } from '../../lib/date-only';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  buildContractRenewalSummary,
  hasActiveFinalizedPkwtRenewal,
  type ContractRenewalItem,
} from '../employees/contract-renewal-summary';
import { formatContractPersonName } from '../employees/employee-proper-case';
import {
  DAILY_TIME_PATTERN,
  DEFAULT_CONTRACT_REMINDER_DAILY_TIME,
  DEFAULT_CONTRACT_REMINDER_MAX_DAYS,
  DEFAULT_CONTRACT_REMINDER_SCOPE,
  DEFAULT_CONTRACT_REMINDER_TIME_ZONE,
  type AppLanguage,
  type ContractReminderScope,
} from '../settings/user-preferences';

export const CONTRACT_ALARM_STATE_STORAGE_KEY = 'my-pmpi:v1:contract-alarm-state';

export const contractAlarmStateSchema = z.object({
  lastTriggeredAt: z.string().nullable().default(null),
  lastTriggeredDate: z.string().nullable().default(null),
  snoozedUntil: z.string().nullable().default(null),
  lastTargetCount: z.number().int().min(0).default(0),
});

export type ContractAlarmState = z.infer<typeof contractAlarmStateSchema>;

export interface ContractRenewalAlarmEvaluation {
  referenceDate: string;
  maxDays: number;
  scope: ContractReminderScope;
  targets: ContractRenewalItem[];
  expiredCount: number;
  withinLimitCount: number;
}

export interface ContractAlarmNotificationMessage {
  title: string;
  body: string;
  tag: string;
  targetCount: number;
}

export interface ContractPushSnapshotItem {
  employeeId: string;
  fullName: string;
  contractEndDate: string;
}

export function getDefaultContractAlarmState(): ContractAlarmState {
  return {
    lastTriggeredAt: null,
    lastTriggeredDate: null,
    snoozedUntil: null,
    lastTargetCount: 0,
  };
}

export function clampContractReminderMaxDays(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CONTRACT_REMINDER_MAX_DAYS;
  return Math.max(1, Math.min(365, Math.round(value)));
}

export function normalizeReminderDailyTime(raw: string): string {
  const trimmed = raw.trim();
  if (DAILY_TIME_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_CONTRACT_REMINDER_DAILY_TIME;
}

export function parseReminderDailyTimeMinutes(dailyTime: string): number {
  const normalized = normalizeReminderDailyTime(dailyTime);
  const [hoursStr, minutesStr] = normalized.split(':');
  const hours = Number.parseInt(hoursStr ?? '8', 10);
  const minutes = Number.parseInt(minutesStr ?? '0', 10);
  return hours * 60 + minutes;
}

export function getZonedDateAndMinutes(
  now: Date = new Date(),
  timeZone: string = DEFAULT_CONTRACT_REMINDER_TIME_ZONE,
): { dateIso: string; minutesOfDay: number; timeLabel: string } {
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
    const hourRaw = map.get('hour') ?? '00';
    const minuteRaw = map.get('minute') ?? '00';
    const hour = Math.min(23, Math.max(0, Number.parseInt(hourRaw, 10) || 0));
    const minute = Math.min(59, Math.max(0, Number.parseInt(minuteRaw, 10) || 0));
    const hh = String(hour).padStart(2, '0');
    const mm = String(minute).padStart(2, '0');

    return {
      dateIso: `${year}-${month}-${day}`,
      minutesOfDay: hour * 60 + minute,
      timeLabel: `${hh}:${mm}`,
    };
  } catch {
    const iso = now.toISOString();
    const hour = now.getHours();
    const minute = now.getMinutes();
    return {
      dateIso: iso.slice(0, 10),
      minutesOfDay: hour * 60 + minute,
      timeLabel: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    };
  }
}

export function evaluateContractRenewalAlarmTargets(params: {
  employees: readonly EmployeeRecord[];
  submissions: readonly SubmissionRequest[];
  maxDays?: number;
  scope?: ContractReminderScope;
  referenceDate?: string;
  timeZone?: string;
}): ContractRenewalAlarmEvaluation {
  const maxDays = clampContractReminderMaxDays(
    params.maxDays ?? DEFAULT_CONTRACT_REMINDER_MAX_DAYS,
  );
  const scope = params.scope ?? DEFAULT_CONTRACT_REMINDER_SCOPE;

  const summary = buildContractRenewalSummary(params.employees, {
    referenceDate: params.referenceDate,
    timeZone: params.timeZone ?? DEFAULT_CONTRACT_REMINDER_TIME_ZONE,
  });

  let expiredCount = 0;
  let withinLimitCount = 0;
  const targets: ContractRenewalItem[] = [];

  for (const item of summary.items) {
    if (item.daysRemaining === null) {
      continue;
    }

    const alreadyRenewed = hasActiveFinalizedPkwtRenewal(
      item.employee,
      params.submissions,
      summary.referenceDate,
    );
    if (alreadyRenewed) {
      continue;
    }

    if (item.daysRemaining < 0) {
      if (scope === 'expired_and_within_days' || scope === 'expired_only') {
        expiredCount += 1;
        targets.push(item);
      }
      continue;
    }

    if (
      item.daysRemaining <= maxDays &&
      (scope === 'expired_and_within_days' || scope === 'within_days_only')
    ) {
      withinLimitCount += 1;
      targets.push(item);
    }
  }

  return {
    referenceDate: summary.referenceDate,
    maxDays,
    scope,
    targets,
    expiredCount,
    withinLimitCount,
  };
}

/**
 * Extracts a minimal, non-sensitive list of active unrenewed contract employees
 * so the background Web Push scheduler can re-evaluate remaining days each morning
 * even when the browser tab or app is closed.
 */
export function buildContractPushSnapshot(params: {
  employees: readonly EmployeeRecord[];
  submissions: readonly SubmissionRequest[];
  referenceDate?: string;
  timeZone?: string;
}): ContractPushSnapshotItem[] {
  const summary = buildContractRenewalSummary(params.employees, {
    referenceDate: params.referenceDate,
    timeZone: params.timeZone ?? DEFAULT_CONTRACT_REMINDER_TIME_ZONE,
  });

  const items: ContractPushSnapshotItem[] = [];
  for (const item of summary.items) {
    if (!item.endDate) continue;
    if (
      hasActiveFinalizedPkwtRenewal(
        item.employee,
        params.submissions,
        summary.referenceDate,
      )
    ) {
      continue;
    }
    items.push({
      employeeId: item.employee.id,
      fullName: formatContractPersonName(item.employee.fullName),
      contractEndDate: item.endDate,
    });
  }
  return items;
}

export function formatDailyReminderScheduleLabel(
  dailyTime: string,
  language: AppLanguage = 'id',
): string {
  const normalized = normalizeReminderDailyTime(dailyTime);
  if (language === 'en') {
    return `Every day at ${normalized} WIB`;
  }
  return `Setiap hari pukul ${normalized} WIB`;
}

export function formatContractReminderScopeSummary(
  scope: ContractReminderScope,
  maxDays: number,
  language: AppLanguage = 'id',
): string {
  const safeDays = clampContractReminderMaxDays(maxDays);
  if (language === 'en') {
    if (scope === 'expired_only') {
      return 'Overdue contracts only';
    }
    if (scope === 'within_days_only') {
      return `Ending within ≤ ${safeDays} days`;
    }
    return `Overdue & ending within ≤ ${safeDays} days`;
  }

  if (scope === 'expired_only') {
    return 'Hanya kontrak yang sudah lewat tanggal';
  }
  if (scope === 'within_days_only') {
    return `Kontrak berakhir dalam ≤ ${safeDays} hari`;
  }
  return `Kontrak lewat tanggal & sisa ≤ ${safeDays} hari`;
}

export function formatContractRenewalAlarmMessage(
  evaluation: ContractRenewalAlarmEvaluation,
  language: AppLanguage = 'id',
): ContractAlarmNotificationMessage | null {
  const { targets, expiredCount, withinLimitCount, maxDays, scope } = evaluation;
  if (targets.length === 0) {
    return null;
  }

  const previewNames = targets
    .slice(0, 3)
    .map((item) => `${formatContractPersonName(item.employee.fullName)} (${item.statusLabel})`)
    .join(', ');
  const extraCount = targets.length - Math.min(3, targets.length);

  if (language === 'en') {
    const title = `Contract Renewal Reminder (${targets.length} employee${targets.length > 1 ? 's' : ''})`;
    const parts: string[] = [];
    if (expiredCount > 0) parts.push(`${expiredCount} overdue`);
    if (withinLimitCount > 0) parts.push(`${withinLimitCount} within ${maxDays}d`);
    const summaryText = parts.join(', ');
    const suffix = extraCount > 0 ? ` + ${extraCount} more.` : '.';
    return {
      title,
      body: `${summaryText}: ${previewNames}${suffix}`,
      tag: 'my-pmpi-contract-renewal-daily',
      targetCount: targets.length,
    };
  }

  const title = `Pengingat Kontrak: ${targets.length} Karyawan Perlu Diperpanjang`;
  const parts: string[] = [];
  if (expiredCount > 0) parts.push(`${expiredCount} lewat tanggal`);
  if (withinLimitCount > 0) {
    parts.push(
      scope === 'expired_only'
        ? `${withinLimitCount} mendekati akhir`
        : `${withinLimitCount} sisa ≤ ${maxDays} hari`,
    );
  }
  const summaryText = parts.join(' · ');
  const suffix = extraCount > 0 ? ` + ${extraCount} lainnya.` : '.';

  return {
    title,
    body: `${summaryText}: ${previewNames}${suffix}`,
    tag: 'my-pmpi-contract-renewal-daily',
    targetCount: targets.length,
  };
}

export function isDailyContractAlarmDue(params: {
  enabled: boolean;
  contractAlertsEnabled: boolean;
  dailyTime: string;
  timeZone?: string;
  lastTriggeredDate: string | null;
  snoozedUntil?: string | null;
  now?: Date;
}): boolean {
  if (!params.enabled || !params.contractAlertsEnabled) {
    return false;
  }

  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  if (params.snoozedUntil) {
    const snoozeMs = Date.parse(params.snoozedUntil);
    if (Number.isFinite(snoozeMs) && nowMs < snoozeMs) {
      return false;
    }
  }

  const timeZone = params.timeZone ?? DEFAULT_CONTRACT_REMINDER_TIME_ZONE;
  const { dateIso, minutesOfDay } = getZonedDateAndMinutes(now, timeZone);

  if (params.lastTriggeredDate && compareDateOnly(params.lastTriggeredDate, dateIso) >= 0) {
    return false;
  }

  const scheduledMinutes = parseReminderDailyTimeMinutes(params.dailyTime);
  return minutesOfDay >= scheduledMinutes;
}

export function getNextDailyAlarmDescription(params: {
  enabled: boolean;
  contractAlertsEnabled: boolean;
  dailyTime: string;
  timeZone?: string;
  lastTriggeredDate: string | null;
  snoozedUntil?: string | null;
  language?: AppLanguage;
  now?: Date;
}): string {
  const language = params.language ?? 'id';
  if (!params.enabled || !params.contractAlertsEnabled) {
    return language === 'en' ? 'Daily reminder paused' : 'Pengingat harian nonaktif';
  }

  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  if (params.snoozedUntil) {
    const snoozeMs = Date.parse(params.snoozedUntil);
    if (Number.isFinite(snoozeMs) && snoozeMs > nowMs) {
      const formatted = new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: params.timeZone ?? DEFAULT_CONTRACT_REMINDER_TIME_ZONE,
      }).format(new Date(snoozeMs));
      return language === 'en'
        ? `Snoozed until ${formatted} WIB`
        : `Ditunda hingga pukul ${formatted} WIB`;
    }
  }

  const normalizedTime = normalizeReminderDailyTime(params.dailyTime);
  const timeZone = params.timeZone ?? DEFAULT_CONTRACT_REMINDER_TIME_ZONE;
  const { dateIso, minutesOfDay } = getZonedDateAndMinutes(now, timeZone);
  const scheduledMinutes = parseReminderDailyTimeMinutes(normalizedTime);
  const alreadySentToday =
    Boolean(params.lastTriggeredDate) &&
    compareDateOnly(params.lastTriggeredDate!, dateIso) >= 0;

  if (!alreadySentToday && minutesOfDay < scheduledMinutes) {
    return language === 'en'
      ? `Today at ${normalizedTime} WIB`
      : `Hari ini pukul ${normalizedTime} WIB`;
  }

  if (!alreadySentToday && minutesOfDay >= scheduledMinutes) {
    return language === 'en'
      ? `Today (scheduled ${normalizedTime} WIB)`
      : `Hari ini (jadwal ${normalizedTime} WIB)`;
  }

  const tomorrowIso = addDaysToDateOnly(dateIso, 1);
  return language === 'en'
    ? `Tomorrow (${tomorrowIso}) at ${normalizedTime} WIB`
    : `Besok pukul ${normalizedTime} WIB`;
}

export function loadContractAlarmState(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): ContractAlarmState {
  if (!storage) return getDefaultContractAlarmState();
  try {
    const raw = storage.getItem(CONTRACT_ALARM_STATE_STORAGE_KEY);
    if (!raw) return getDefaultContractAlarmState();
    const parsed = contractAlarmStateSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return getDefaultContractAlarmState();
    return parsed.data;
  } catch {
    return getDefaultContractAlarmState();
  }
}

export function saveContractAlarmState(
  next: ContractAlarmState,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): ContractAlarmState {
  const validated = contractAlarmStateSchema.parse(next);
  if (storage) {
    try {
      storage.setItem(CONTRACT_ALARM_STATE_STORAGE_KEY, JSON.stringify(validated));
    } catch {
      // Ignore storage quota errors
    }
  }
  return validated;
}

export function markContractAlarmTriggered(
  targetCount: number,
  options?: {
    storage?: StorageLike | null;
    now?: () => Date;
    timeZone?: string;
  },
): ContractAlarmState {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const now = (options?.now ?? (() => new Date()))();
  const { dateIso } = getZonedDateAndMinutes(
    now,
    options?.timeZone ?? DEFAULT_CONTRACT_REMINDER_TIME_ZONE,
  );
  return saveContractAlarmState(
    {
      lastTriggeredAt: now.toISOString(),
      lastTriggeredDate: dateIso,
      snoozedUntil: null,
      lastTargetCount: Math.max(0, Math.round(targetCount)),
    },
    storage,
  );
}

export function snoozeContractAlarmState(
  snoozeMinutes: number,
  options?: { storage?: StorageLike | null; now?: () => Date },
): ContractAlarmState {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const current = loadContractAlarmState(storage);
  const nowMs = (options?.now ?? (() => new Date()))().getTime();
  const safeMinutes = Math.max(1, Math.min(1440, Math.round(snoozeMinutes)));
  const snoozedUntil = new Date(nowMs + safeMinutes * 60_000).toISOString();

  return saveContractAlarmState(
    {
      ...current,
      snoozedUntil,
    },
    storage,
  );
}
