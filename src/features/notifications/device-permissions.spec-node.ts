import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canRequestDevicePermissionInSettings,
  getDeclaredMetadataPermissions,
  isPermissionDeclaredInMetadata,
  queryDevicePermissionStatus,
  requestDevicePermission,
} from './device-permissions.ts';

function withMockBrowser(
  mockWindow: Record<string, unknown>,
  mockNavigator: Record<string, unknown>,
  run: () => Promise<void>,
) {
  const prevWindow = globalThis.window;
  const prevNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, 'window', {
    value: mockWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: mockNavigator,
    configurable: true,
    writable: true,
  });
  return run().finally(() => {
    Object.defineProperty(globalThis, 'window', {
      value: prevWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: prevNavigator,
      configurable: true,
      writable: true,
    });
  });
}

test('metadata.json declares camera permission alongside notifications and geolocation', () => {
  const declared = getDeclaredMetadataPermissions();
  assert.ok(declared.includes('notifications'));
  assert.ok(declared.includes('geolocation'));
  assert.ok(declared.includes('camera'));
  assert.equal(isPermissionDeclaredInMetadata('camera'), true);
});

test('only notifications permission may be requested from Settings; camera and geolocation are strictly feature-on-demand', () => {
  assert.equal(canRequestDevicePermissionInSettings('notifications'), true);
  assert.equal(canRequestDevicePermissionInSettings('camera'), false);
  assert.equal(canRequestDevicePermissionInSettings('geolocation'), false);
});

test('queryDevicePermissionStatus handles camera states cleanly', async () => {
  await withMockBrowser(
    {},
    {
      mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) },
      permissions: { query: async () => ({ state: 'granted' }) },
    },
    async () => {
      assert.equal(await queryDevicePermissionStatus('camera'), 'granted');
    },
  );

  await withMockBrowser(
    {},
    {
      mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) },
      permissions: {
        query: async () => {
          throw new Error('unsupported');
        },
      },
    },
    async () => {
      assert.equal(await queryDevicePermissionStatus('camera'), 'prompt');
    },
  );

  await withMockBrowser({}, {}, async () => {
    assert.equal(await queryDevicePermissionStatus('camera'), 'unsupported');
  });
});

test('requestDevicePermission stops camera stream tracks when granted and maps errors', async () => {
  let stopped = false;
  await withMockBrowser(
    {},
    {
      mediaDevices: {
        getUserMedia: async () => ({
          getTracks: () => [{ stop: () => (stopped = true) }],
        }),
      },
    },
    async () => {
      const result = await requestDevicePermission('camera');
      assert.equal(result, 'granted');
      assert.equal(stopped, true);
    },
  );

  await withMockBrowser(
    {},
    {
      mediaDevices: {
        getUserMedia: async () => {
          const err = new Error('denied');
          err.name = 'NotAllowedError';
          throw err;
        },
      },
    },
    async () => {
      assert.equal(await requestDevicePermission('camera'), 'denied');
    },
  );

  await withMockBrowser(
    {},
    {
      mediaDevices: {
        getUserMedia: async () => {
          const err = new Error('missing');
          err.name = 'NotFoundError';
          throw err;
        },
      },
    },
    async () => {
      assert.equal(await requestDevicePermission('camera'), 'unsupported');
    },
  );
});
