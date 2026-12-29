import appMetadata from '../../../metadata.json';

export type DevicePermissionKey = 'notifications' | 'geolocation' | 'camera';
export type DevicePermissionStatus = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface DeclaredDevicePermission {
  key: DevicePermissionKey;
  declaredInMetadata: boolean;
  status: DevicePermissionStatus;
}

const SUPPORTED_METADATA_PERMISSIONS: readonly DevicePermissionKey[] = [
  'notifications',
  'geolocation',
  'camera',
];

export function getDeclaredMetadataPermissions(): DevicePermissionKey[] {
  const raw = Array.isArray(appMetadata.requestFramePermissions)
    ? appMetadata.requestFramePermissions
    : [];

  return raw.filter((item): item is DevicePermissionKey =>
    SUPPORTED_METADATA_PERMISSIONS.includes(item as DevicePermissionKey),
  );
}

export function isPermissionDeclaredInMetadata(key: DevicePermissionKey): boolean {
  return getDeclaredMetadataPermissions().includes(key);
}

export function canRequestDevicePermissionInSettings(
  key: DevicePermissionKey,
): boolean {
  return key === 'notifications';
}

export function readSyncNotificationPermission(): DevicePermissionStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  const perm = window.Notification.permission;
  if (perm === 'granted') return 'granted';
  if (perm === 'denied') return 'denied';
  return 'prompt';
}

export async function queryDevicePermissionStatus(
  key: DevicePermissionKey,
): Promise<DevicePermissionStatus> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'unsupported';
  }

  if (key === 'notifications') {
    return readSyncNotificationPermission();
  }

  if (key === 'camera') {
    if (
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return 'unsupported';
    }
    if ('permissions' in navigator && typeof navigator.permissions?.query === 'function') {
      try {
        const status = await navigator.permissions.query({
          name: 'camera' as PermissionName,
        });
        if (status.state === 'granted') return 'granted';
        if (status.state === 'denied') return 'denied';
        return 'prompt';
      } catch {
        return 'prompt';
      }
    }
    return 'prompt';
  }

  if (!('geolocation' in navigator)) {
    return 'unsupported';
  }

  if ('permissions' in navigator && typeof navigator.permissions?.query === 'function') {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      if (status.state === 'granted') return 'granted';
      if (status.state === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'prompt';
    }
  }

  return 'prompt';
}

export async function readAllDeclaredDevicePermissions(): Promise<
  DeclaredDevicePermission[]
> {
  const declared = getDeclaredMetadataPermissions();
  const keys =
    declared.length > 0 ? declared : [...SUPPORTED_METADATA_PERMISSIONS];

  return Promise.all(
    keys.map(async (key) => ({
      key,
      declaredInMetadata: declared.includes(key),
      status: await queryDevicePermissionStatus(key),
    })),
  );
}

export async function requestDevicePermission(
  key: DevicePermissionKey,
): Promise<DevicePermissionStatus> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'unsupported';
  }

  if (key === 'notifications') {
    if (!('Notification' in window)) {
      return 'unsupported';
    }
    try {
      const result = await window.Notification.requestPermission();
      if (result === 'granted') return 'granted';
      if (result === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return readSyncNotificationPermission();
    }
  }

  if (key === 'camera') {
    if (
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return 'unsupported';
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return 'granted';
    } catch (error) {
      const errName =
        error && typeof error === 'object' && 'name' in error
          ? String((error as { name?: unknown }).name ?? '')
          : '';
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError'
      ) {
        return 'denied';
      }
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        return 'unsupported';
      }
      return 'prompt';
    }
  }

  if (!('geolocation' in navigator)) {
    return 'unsupported';
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => resolve('granted'),
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          resolve('denied');
          return;
        }
        resolve('prompt');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  });
}
