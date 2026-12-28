import assert from 'node:assert/strict';
import test from 'node:test';
import { MemoryStorage } from '../../lib/storage';
import {
  ARCHIVE_SERVER_CONNECTED_HINT_KEY,
  fetchArchiveServerStatus,
  loadArchiveServerConnectedHint,
} from './archive-service';

test('fetchArchiveServerStatus persists connected hint online and preserves cached connection state when offline or unreachable', async () => {
  const storage = new MemoryStorage();
  const originalFetch = globalThis.fetch;

  try {
    // 1. Online response sets persisted server-connected hint
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          serverConfigured: true,
          hasScriptUrl: true,
          hasFolderId: true,
          scriptUrlValid: true,
          configError: null,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      )) as typeof fetch;

    const onlineStatus = await fetchArchiveServerStatus(storage);
    assert.equal(onlineStatus.reachable, true);
    assert.equal(onlineStatus.serverConfigured, true);
    assert.equal(storage.getItem(ARCHIVE_SERVER_CONNECTED_HINT_KEY), '1');
    assert.equal(loadArchiveServerConnectedHint(storage), true);

    // 2. When offline / fetch throws, hint keeps serverConfigured: true while marking reachable: false
    globalThis.fetch = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;

    const offlineStatus = await fetchArchiveServerStatus(storage);
    assert.equal(offlineStatus.reachable, false);
    assert.equal(offlineStatus.serverConfigured, true);
    assert.equal(offlineStatus.hasScriptUrl, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
