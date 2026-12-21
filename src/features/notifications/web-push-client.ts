import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { UserPreferences } from '../settings/user-preferences';
import { buildContractPushSnapshot } from './contract-renewal-alarm';
import {
  isPermissionDeclaredInMetadata,
  readSyncNotificationPermission,
  requestDevicePermission,
} from './device-permissions';

export interface WebPushEnvironmentInfo {
  supported: boolean;
  serviceWorkerSupported: boolean;
  pushManagerSupported: boolean;
  notificationSupported: boolean;
  isIos: boolean;
  isStandalone: boolean;
  requiresIosHomeScreenInstall: boolean;
}

export interface WebPushServerStatus {
  reachable: boolean;
  configured: boolean;
  publicKey: string | null;
  subscriptionCount: number;
}

export interface WebPushActivateResult {
  ok: boolean;
  reason?:
    | 'unsupported'
    | 'metadata-disabled'
    | 'ios-requires-home-screen'
    | 'permission-denied'
    | 'server-unavailable'
    | 'subscribe-failed';
  subscription?: PushSubscription;
}

export function urlBase64ToUint8Array(
  base64String: string,
): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getWebPushEnvironmentInfo(): WebPushEnvironmentInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      serviceWorkerSupported: false,
      pushManagerSupported: false,
      notificationSupported: false,
      isIos: false,
      isStandalone: false,
      requiresIosHomeScreenInstall: false,
    };
  }

  const ua = navigator.userAgent || '';
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const serviceWorkerSupported = 'serviceWorker' in navigator;
  const pushManagerSupported = 'PushManager' in window;
  const notificationSupported = 'Notification' in window;

  return {
    supported:
      serviceWorkerSupported && pushManagerSupported && notificationSupported,
    serviceWorkerSupported,
    pushManagerSupported,
    notificationSupported,
    isIos,
    isStandalone,
    requiresIosHomeScreenInstall: isIos && !isStandalone,
  };
}

export function buildPushScheduleFromPreferences(prefs: UserPreferences) {
  return {
    enabled: prefs.notifications.enabled,
    contractAlertsEnabled: prefs.notifications.contractExpirationAlerts,
    dailyTime: prefs.notifications.contractReminderDailyTime,
    timeZone: prefs.notifications.contractReminderTimeZone,
    maxDays: prefs.notifications.contractReminderMaxDays,
    scope: prefs.notifications.contractReminderScope,
    language: prefs.language,
  };
}

export async function fetchWebPushServerStatus(): Promise<WebPushServerStatus> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      reachable: false,
      configured: false,
      publicKey: null,
      subscriptionCount: 0,
    };
  }
  try {
    const response = await fetch('/api/push/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return {
        reachable: false,
        configured: false,
        publicKey: null,
        subscriptionCount: 0,
      };
    }
    const data = (await response.json()) as {
      configured?: boolean;
      publicKey?: string | null;
      subscriptionCount?: number;
    };
    return {
      reachable: true,
      configured: Boolean(data.configured && data.publicKey),
      publicKey: typeof data.publicKey === 'string' ? data.publicKey : null,
      subscriptionCount:
        typeof data.subscriptionCount === 'number' ? data.subscriptionCount : 0,
    };
  } catch {
    return {
      reachable: false,
      configured: false,
      publicKey: null,
      subscriptionCount: 0,
    };
  }
}

async function resolveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) {
      if (existing.active || existing.waiting || existing.installing) {
        return existing;
      }
    }

    const readyWithTimeout = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => {
        window.setTimeout(() => resolve(null), 4000);
      }),
    ]);
    if (readyWithTimeout) {
      return readyWithTimeout;
    }

    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) {
      return null;
    }
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function activateWebPushNotifications(params: {
  preferences: UserPreferences;
  employees: readonly EmployeeRecord[];
  submissions: readonly SubmissionRequest[];
}): Promise<WebPushActivateResult> {
  const env = getWebPushEnvironmentInfo();
  if (env.requiresIosHomeScreenInstall) {
    return { ok: false, reason: 'ios-requires-home-screen' };
  }
  if (!env.supported) {
    return { ok: false, reason: 'unsupported' };
  }
  if (!isPermissionDeclaredInMetadata('notifications')) {
    return { ok: false, reason: 'metadata-disabled' };
  }

  const currentPerm = readSyncNotificationPermission();
  const nextPerm =
    currentPerm === 'granted'
      ? 'granted'
      : await requestDevicePermission('notifications');
  if (nextPerm !== 'granted') {
    return { ok: false, reason: 'permission-denied' };
  }

  const status = await fetchWebPushServerStatus();
  if (!status.reachable || !status.configured || !status.publicKey) {
    return { ok: false, reason: 'server-unavailable' };
  }

  const registration = await resolveServiceWorkerRegistration();
  if (!registration) {
    return { ok: false, reason: 'subscribe-failed' };
  }

  try {
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(status.publicKey),
      });
    }

    const schedule = buildPushScheduleFromPreferences(params.preferences);
    const contracts = buildContractPushSnapshot({
      employees: params.employees,
      submissions: params.submissions,
      timeZone: params.preferences.notifications.contractReminderTimeZone,
    });

    const response = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        schedule,
        contracts,
      }),
    });

    if (!response.ok) {
      return { ok: false, reason: 'server-unavailable' };
    }

    return { ok: true, subscription };
  } catch {
    return { ok: false, reason: 'subscribe-failed' };
  }
}

export async function syncWebPushSubscriptionIfActive(params: {
  preferences: UserPreferences;
  employees: readonly EmployeeRecord[];
  submissions: readonly SubmissionRequest[];
}): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const subscription = await getExistingPushSubscription();
  if (!subscription) {
    return false;
  }

  const schedule = buildPushScheduleFromPreferences(params.preferences);
  const contracts = buildContractPushSnapshot({
    employees: params.employees,
    submissions: params.submissions,
    timeZone: params.preferences.notifications.contractReminderTimeZone,
  });

  try {
    const response = await fetch('/api/push/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: subscription.endpoint,
        schedule,
        contracts,
      }),
    });

    if (response.status === 404) {
      const registerResponse = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          schedule,
          contracts,
        }),
      });
      return registerResponse.ok;
    }

    return response.ok;
  } catch {
    return false;
  }
}

export async function deactivateWebPushNotifications(): Promise<boolean> {
  const subscription = await getExistingPushSubscription();
  if (!subscription) {
    return true;
  }

  try {
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
  } catch {
    // Ignore network error; still unsubscribe local PushManager
  }

  try {
    return await subscription.unsubscribe();
  } catch {
    return false;
  }
}

export async function sendServerTestWebPush(): Promise<{
  sent: boolean;
  reason?: string;
}> {
  const subscription = await getExistingPushSubscription();
  if (!subscription) {
    return { sent: false, reason: 'not-subscribed' };
  }

  try {
    const response = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
    if (!response.ok) {
      return { sent: false, reason: 'delivery-failed' };
    }
    return { sent: true };
  } catch {
    return { sent: false, reason: 'network-error' };
  }
}
