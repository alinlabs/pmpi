import assert from 'node:assert/strict';
import test from 'node:test';
import gasProxyHandler from '../api/archive/gas-proxy.ts';
import statusHandler from '../api/archive/status.ts';
import {
  getServerArchiveConfigStatus,
  resolveGasProxyTarget,
} from './archive-proxy.ts';

test('getServerArchiveConfigStatus melaporkan status secret tanpa membocorkan nilai rahasia', () => {
  const unconfigured = getServerArchiveConfigStatus({});
  assert.deepEqual(unconfigured, {
    serverConfigured: false,
    hasScriptUrl: false,
    hasFolderId: false,
    scriptUrlValid: false,
    configError: null,
  });

  const valid = getServerArchiveConfigStatus({
    GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbSecret123/exec',
    GOOGLE_DRIVE_FOLDER_ID: 'https://drive.google.com/drive/folders/1FolderSecretXYZ?usp=sharing',
  });
  assert.equal(valid.serverConfigured, true);
  assert.equal(valid.hasScriptUrl, true);
  assert.equal(valid.hasFolderId, true);
  assert.equal(valid.scriptUrlValid, true);
  assert.equal(valid.configError, null);
  assert.equal(JSON.stringify(valid).includes('AKfycbSecret123'), false);
  assert.equal(JSON.stringify(valid).includes('1FolderSecretXYZ'), false);

  const invalid = getServerArchiveConfigStatus({
    GOOGLE_APPS_SCRIPT_URL: 'http://localhost:3000/steal',
  });
  assert.equal(invalid.serverConfigured, false);
  assert.equal(invalid.hasScriptUrl, true);
  assert.equal(invalid.scriptUrlValid, false);
  assert.ok(invalid.configError);
  assert.equal(invalid.configError.includes('localhost'), false);
});

test('resolveGasProxyTarget memakai Secret server saat client tidak mengirim scriptUrl & folderId', () => {
  const env = {
    GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbServerUrl/exec',
    GOOGLE_DRIVE_FOLDER_ID: '1DriveFolderRootId',
  };

  const getTarget = resolveGasProxyTarget(
    {
      method: 'GET',
      query: { action: 'list' },
    },
    env,
  );
  assert.equal(getTarget.ok, true);
  if (!getTarget.ok) return;
  assert.equal(
    getTarget.targetUrl.origin + getTarget.targetUrl.pathname,
    'https://script.google.com/macros/s/AKfycbServerUrl/exec',
  );
  assert.equal(getTarget.targetUrl.searchParams.get('action'), 'list');
  assert.equal(getTarget.targetUrl.searchParams.get('folderId'), '1DriveFolderRootId');

  const postTarget = resolveGasProxyTarget(
    {
      method: 'POST',
      payload: {
        action: 'createFolder',
        name: 'Kontrak Baru',
      },
    },
    env,
  );
  assert.equal(postTarget.ok, true);
  if (!postTarget.ok) return;
  const parsedBody = JSON.parse(postTarget.bodyJson ?? '{}') as Record<string, unknown>;
  assert.equal(parsedBody.parentId, '1DriveFolderRootId');
  assert.equal(parsedBody.folderId, '1DriveFolderRootId');
  assert.equal(parsedBody.name, 'Kontrak Baru');
});

test('resolveGasProxyTarget mengizinkan override lokal dan tetap menolak URL non-GAS (SSRF)', () => {
  const env = {
    GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbServerUrl/exec',
    GOOGLE_DRIVE_FOLDER_ID: '1DriveFolderRootId',
  };

  const overrideResult = resolveGasProxyTarget(
    {
      scriptUrl: 'https://script.google.com/macros/s/AKfycbLocalOverride/exec',
      method: 'GET',
      query: { action: 'list', folderId: '1LocalFolderId' },
    },
    env,
  );
  assert.equal(overrideResult.ok, true);
  if (!overrideResult.ok) return;
  assert.equal(
    overrideResult.targetUrl.pathname,
    '/macros/s/AKfycbLocalOverride/exec',
  );
  assert.equal(overrideResult.targetUrl.searchParams.get('folderId'), '1LocalFolderId');

  const ssrfBlocked = resolveGasProxyTarget(
    {
      scriptUrl: 'https://169.254.169.254/latest/meta-data',
      method: 'GET',
      query: { action: 'list' },
    },
    env,
  );
  assert.equal(ssrfBlocked.ok, false);
  if (ssrfBlocked.ok) return;
  assert.equal(ssrfBlocked.status, 400);

  const missingBoth = resolveGasProxyTarget(
    {
      method: 'GET',
      query: { action: 'list' },
    },
    {},
  );
  assert.equal(missingBoth.ok, false);
  if (missingBoth.ok) return;
  assert.equal(missingBoth.status, 400);
});

test('Vercel serverless handlers /api/archive/status & /api/archive/gas-proxy membaca process.env dengan aman', async () => {
  const createMockRes = () => {
    const headers = new Map<string, string>();
    let statusCode = 200;
    let jsonBody: unknown = null;
    const res = {
      setHeader(name: string, value: string) {
        headers.set(name.toLowerCase(), value);
      },
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(body: unknown) {
        jsonBody = body;
      },
      read() {
        return { headers, statusCode, jsonBody };
      },
    };
    return res;
  };

  const prevUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
  const prevFolder = process.env.GOOGLE_DRIVE_FOLDER_ID;
  try {
    process.env.GOOGLE_APPS_SCRIPT_URL =
      'https://script.google.com/macros/s/AKfycbVercelSecret/exec';
    process.env.GOOGLE_DRIVE_FOLDER_ID = '1VercelFolderId';

    const statusRes = createMockRes();
    statusHandler({ method: 'GET' }, statusRes);
    assert.equal(statusRes.read().statusCode, 200);
    assert.equal(statusRes.read().headers.get('cache-control'), 'no-store');
    assert.deepEqual(statusRes.read().jsonBody, {
      serverConfigured: true,
      hasScriptUrl: true,
      hasFolderId: true,
      scriptUrlValid: true,
      configError: null,
    });

    const wrongMethodRes = createMockRes();
    statusHandler({ method: 'POST' }, wrongMethodRes);
    assert.equal(wrongMethodRes.read().statusCode, 405);

    const proxyBadMethodRes = createMockRes();
    await gasProxyHandler({ method: 'GET' }, proxyBadMethodRes);
    assert.equal(proxyBadMethodRes.read().statusCode, 405);

    const proxyInvalidJsonRes = createMockRes();
    await gasProxyHandler({ method: 'POST', body: '{bad-json' }, proxyInvalidJsonRes);
    assert.equal(proxyInvalidJsonRes.read().statusCode, 400);
  } finally {
    if (prevUrl === undefined) delete process.env.GOOGLE_APPS_SCRIPT_URL;
    else process.env.GOOGLE_APPS_SCRIPT_URL = prevUrl;
    if (prevFolder === undefined) delete process.env.GOOGLE_DRIVE_FOLDER_ID;
    else process.env.GOOGLE_DRIVE_FOLDER_ID = prevFolder;
  }
});
