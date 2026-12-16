import { useSyncExternalStore } from 'react';
import { documentService } from '../documents/document-service';
import { employeeService } from '../employees/employee-service';
import {
  getUserPreferencesSnapshot,
  subscribeUserPreferences,
  type AppLanguage,
} from '../settings/user-preferences';
import {
  evaluateContractRenewalAlarmTargets,
  formatContractRenewalAlarmMessage,
  isDailyContractAlarmDue,
  loadContractAlarmState,
  markContractAlarmTriggered,
  snoozeContractAlarmState,
  type ContractAlarmNotificationMessage,
  type ContractAlarmState,
  type ContractRenewalAlarmEvaluation,
} from './contract-renewal-alarm';
import {
  isPermissionDeclaredInMetadata,
  readSyncNotificationPermission,
} from './device-permissions';
import {
  sendServerTestWebPush,
  syncWebPushSubscriptionIfActive,
} from './web-push-client';

export interface ActiveContractAlarmAlert {
  message: ContractAlarmNotificationMessage;
  evaluation: ContractRenewalAlarmEvaluation;
  triggeredAt: string;
}

export interface ContractAlarmSnapshot {
  activeAlert: ActiveContractAlarmAlert | null;
  alarmState: ContractAlarmState;
}

export interface ContractAlarmTriggerResult {
  status: 'disabled' | 'not-due' | 'no-targets' | 'triggered';
  evaluation?: ContractRenewalAlarmEvaluation;
  deliveredToBrowser: boolean;
  deliveredViaPush?: boolean;
}

let cachedRuntimeSnapshot: ContractAlarmSnapshot = {
  activeAlert: null,
  alarmState: loadContractAlarmState(),
};

const listeners = new Set<() => void>();
let checkInFlight: Promise<ContractAlarmTriggerResult> | null = null;
let schedulerRefCount = 0;
let intervalTimerId: number | null = null;
let startupTimerId: number | null = null;
let unsubscribePrefs: (() => void) | null = null;
let visibilityHandler: (() => void) | null = null;

function notifyRuntimeListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function updateRuntimeSnapshot(patch: Partial<ContractAlarmSnapshot>) {
  cachedRuntimeSnapshot = {
    ...cachedRuntimeSnapshot,
    ...patch,
  };
  notifyRuntimeListeners();
}

export function getContractAlarmRuntimeSnapshot(): ContractAlarmSnapshot {
  return cachedRuntimeSnapshot;
}

export function subscribeContractAlarmRuntime(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useContractAlarmRuntime(): ContractAlarmSnapshot {
  return useSyncExternalStore(
    subscribeContractAlarmRuntime,
    getContractAlarmRuntimeSnapshot,
    () => ({
      activeAlert: null,
      alarmState: loadContractAlarmState(null),
    }),
  );
}

async function dispatchBrowserAlarmNotification(
  message: ContractAlarmNotificationMessage,
  onNavigate?: () => void,
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (!isPermissionDeclaredInMetadata('notifications')) {
    return false;
  }
  if (readSyncNotificationPermission() !== 'granted') {
    return false;
  }

  try {
    const notification = new window.Notification(message.title, {
      body: message.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: message.tag,
      requireInteraction: true,
    });
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors in restricted contexts
      }
      onNavigate?.();
      notification.close();
    };
    return true;
  } catch {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.ready;
        const swOptions: NotificationOptions & {
          renotify?: boolean;
          vibrate?: number[];
        } = {
          body: message.body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: message.tag,
          renotify: true,
          requireInteraction: true,
          vibrate: [250, 120, 250],
          data: { url: '/karyawan?status=kontrak&active=aktif' },
        };
        await registration.showNotification(message.title, swOptions);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export async function syncActiveWebPushSchedule(): Promise<boolean> {
  const prefs = getUserPreferencesSnapshot();
  const [employees, submissions] = await Promise.all([
    employeeService.list().catch(() => []),
    documentService.list().catch(() => []),
  ]);
  return syncWebPushSubscriptionIfActive({
    preferences: prefs,
    employees,
    submissions,
  });
}

export async function triggerContractAlarmCheck(options?: {
  force?: boolean;
  now?: Date;
  onNavigate?: () => void;
}): Promise<ContractAlarmTriggerResult> {
  if (checkInFlight && !options?.force) {
    return checkInFlight;
  }

  const run = async (): Promise<ContractAlarmTriggerResult> => {
    const prefs = getUserPreferencesSnapshot();
    const alarmState = loadContractAlarmState();
    const now = options?.now ?? new Date();

    const [employees, submissions] = await Promise.all([
      employeeService.list().catch(() => []),
      documentService.list().catch(() => []),
    ]);

    void syncWebPushSubscriptionIfActive({
      preferences: prefs,
      employees,
      submissions,
    });

    if (
      !prefs.notifications.enabled ||
      !prefs.notifications.contractExpirationAlerts
    ) {
      if (cachedRuntimeSnapshot.activeAlert !== null) {
        updateRuntimeSnapshot({ activeAlert: null, alarmState });
      }
      return { status: 'disabled', deliveredToBrowser: false };
    }

    if (
      !options?.force &&
      !isDailyContractAlarmDue({
        enabled: prefs.notifications.enabled,
        contractAlertsEnabled: prefs.notifications.contractExpirationAlerts,
        dailyTime: prefs.notifications.contractReminderDailyTime,
        timeZone: prefs.notifications.contractReminderTimeZone,
        lastTriggeredDate: alarmState.lastTriggeredDate,
        snoozedUntil: alarmState.snoozedUntil,
        now,
      })
    ) {
      return { status: 'not-due', deliveredToBrowser: false };
    }

    const evaluation = evaluateContractRenewalAlarmTargets({
      employees,
      submissions,
      maxDays: prefs.notifications.contractReminderMaxDays,
      scope: prefs.notifications.contractReminderScope,
      timeZone: prefs.notifications.contractReminderTimeZone,
    });

    const message = formatContractRenewalAlarmMessage(
      evaluation,
      prefs.language as AppLanguage,
    );

    if (!message) {
      return {
        status: 'no-targets',
        evaluation,
        deliveredToBrowser: false,
      };
    }

    const nextAlarmState = markContractAlarmTriggered(evaluation.targets.length, {
      now: () => now,
      timeZone: prefs.notifications.contractReminderTimeZone,
    });

    let deliveredViaPush = false;
    if (options?.force) {
      const pushResult = await sendServerTestWebPush();
      deliveredViaPush = pushResult.sent;
    }

    const deliveredToBrowser = deliveredViaPush
      ? true
      : await dispatchBrowserAlarmNotification(message, options?.onNavigate);

    updateRuntimeSnapshot({
      alarmState: nextAlarmState,
      activeAlert: {
        message,
        evaluation,
        triggeredAt: now.toISOString(),
      },
    });

    return {
      status: 'triggered',
      evaluation,
      deliveredToBrowser,
      deliveredViaPush,
    };
  };

  if (options?.force) {
    return run();
  }

  checkInFlight = run().finally(() => {
    checkInFlight = null;
  });
  return checkInFlight;
}

export function dismissActiveContractAlarm() {
  updateRuntimeSnapshot({ activeAlert: null });
}

export function snoozeActiveContractAlarm(snoozeMinutes = 15) {
  const nextState = snoozeContractAlarmState(snoozeMinutes);
  updateRuntimeSnapshot({
    alarmState: nextState,
    activeAlert: null,
  });
}

export function startContractAlarmScheduler(onNavigate?: () => void): () => void {
  schedulerRefCount += 1;

  if (schedulerRefCount === 1 && typeof window !== 'undefined') {
    startupTimerId = window.setTimeout(() => {
      void triggerContractAlarmCheck({ onNavigate });
    }, 1200);

    intervalTimerId = window.setInterval(() => {
      void triggerContractAlarmCheck({ onNavigate });
    }, 30_000);

    visibilityHandler = () => {
      if (document.visibilityState === 'visible') {
        void triggerContractAlarmCheck({ onNavigate });
      }
    };
    document.addEventListener('visibilitychange', visibilityHandler);

    unsubscribePrefs = subscribeUserPreferences(() => {
      const prefs = getUserPreferencesSnapshot();
      if (
        (!prefs.notifications.enabled ||
          !prefs.notifications.contractExpirationAlerts) &&
        cachedRuntimeSnapshot.activeAlert !== null
      ) {
        updateRuntimeSnapshot({ activeAlert: null });
      }
      void syncActiveWebPushSchedule();
    });
  }

  return () => {
    schedulerRefCount = Math.max(0, schedulerRefCount - 1);
    if (schedulerRefCount === 0 && typeof window !== 'undefined') {
      if (startupTimerId !== null) {
        window.clearTimeout(startupTimerId);
        startupTimerId = null;
      }
      if (intervalTimerId !== null) {
        window.clearInterval(intervalTimerId);
        intervalTimerId = null;
      }
      if (visibilityHandler) {
        document.removeEventListener('visibilitychange', visibilityHandler);
        visibilityHandler = null;
      }
      unsubscribePrefs?.();
      unsubscribePrefs = null;
    }
  };
}
