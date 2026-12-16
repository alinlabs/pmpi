import assert from 'node:assert/strict';
import test from 'node:test';
import gasProxyHandler from '../api/archive/gas-proxy.ts';
import statusHandler from '../api/archive/status.ts';
import {
  executeGasProxy,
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

test('executeGasProxy mendeteksi respons HTML lowercase, retry GET 5xx, dan status 401/403', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(
        '<!doctype html><html><body><div>Script function not found: doGet</div></body></html>',
        { status: 200, headers: { 'content-type': 'text/html' } },
      )) as typeof fetch;

    const fnNotFound = await executeGasProxy(
      { method: 'GET' },
      { GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycb123/exec' },
    );
    assert.equal(fnNotFound.status, 422);
    assert.match(String(fnNotFound.body.error), /doGet atau doPost tidak ditemukan/);

    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls === 1) {
        return new Response('Transient error', { status: 503 });
      }
      return new Response(
        JSON.stringify({ ok: true, rootFolderId: 'fld-1', rootFolderName: 'Arsip', items: [] }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;

    const retried = await executeGasProxy(
      { method: 'GET' },
      { GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycb123/exec' },
    );
    assert.equal(calls, 2);
    assert.equal(retried.status, 200);

    globalThis.fetch = (async () => new Response('Unauthorized', { status: 401 })) as typeof fetch;
    const denied = await executeGasProxy(
      { method: 'POST', payload: { action: 'createFolder', name: 'Test' } },
      { GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycb123/exec' },
    );
    assert.equal(denied.status, 502);
    assert.match(String(denied.body.error), /401/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('public/Code.gs dan GOOGLE_APPS_SCRIPT_CODE_GS valid secara sintaks dan menangani doGet/doPost CRUD dengan aman', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const { GOOGLE_APPS_SCRIPT_CODE_GS } = await import('../src/features/archive/gas-template.ts');

  const publicCodeGs = fs.readFileSync(
    new URL('../public/Code.gs', import.meta.url),
    'utf8',
  );
  assert.ok(publicCodeGs.includes('LockService.getScriptLock'));
  assert.ok(GOOGLE_APPS_SCRIPT_CODE_GS.includes('LockService.getScriptLock'));

  const makeMockIterator = <T,>(arr: T[]) => {
    let idx = 0;
    return {
      hasNext: () => idx < arr.length,
      next: () => arr[idx++],
    };
  };

  let trashedCalled = false;
  let releasedLock = false;
  const mockFile = {
    getId: () => 'file-1',
    getName: () => 'kontrak.pdf',
    getMimeType: () => 'application/pdf',
    getSize: () => 1234,
    getLastUpdated: () => new Date('2026-12-16T00:00:00.000Z'),
    getUrl: () => 'https://drive.google.com/file/d/file-1/view',
    isTrashed: () => trashedCalled,
    setTrashed: (val: boolean) => {
      trashedCalled = val;
    },
    setName: () => {},
    moveTo: () => {},
    getParents: () => makeMockIterator([mockRootFolder]),
  };

  const mockRootFolder: Record<string, unknown> = {
    getId: () => '1d0ex3ivPFjgtTlzM0EwK7c-ocqoOKIPP',
    getName: () => 'Arsip HR PMPI',
    getLastUpdated: () => new Date('2026-12-16T00:00:00.000Z'),
    getUrl: () => 'https://drive.google.com/drive/folders/1d0ex3ivPFjgtTlzM0EwK7c-ocqoOKIPP',
    isTrashed: () => false,
    getFolders: () => makeMockIterator([]),
    getFiles: () => makeMockIterator([mockFile]),
    getParents: () => makeMockIterator([]),
    createFolder: (name: string) => ({
      getId: () => 'fld-new',
      getName: () => name,
      getLastUpdated: () => new Date('2026-12-16T00:00:00.000Z'),
      getUrl: () => 'https://drive.google.com/drive/folders/fld-new',
      isTrashed: () => false,
      getFolders: () => makeMockIterator([]),
      getFiles: () => makeMockIterator([]),
    }),
    createFile: (blob: { name: string; mimeType: string; bytes: Uint8Array }) => ({
      getId: () => 'file-new',
      getName: () => blob.name,
      getMimeType: () => blob.mimeType,
      getSize: () => blob.bytes.length,
      getLastUpdated: () => new Date('2026-12-16T00:00:00.000Z'),
      getUrl: () => 'https://drive.google.com/file/d/file-new/view',
    }),
  };

  const sandbox: Record<string, unknown> = {
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      getRootFolder: () => mockRootFolder,
      getFolderById: (id: string) => {
        if (id === '1d0ex3ivPFjgtTlzM0EwK7c-ocqoOKIPP') return mockRootFolder;
        throw new Error('No item with the given ID could be found.');
      },
      getFileById: (id: string) => {
        if (id === 'file-1') return mockFile;
        throw new Error('No item with the given ID could be found.');
      },
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {
          releasedLock = true;
        },
      }),
    },
    Utilities: {
      base64Decode: (b64: string) => Uint8Array.from(Buffer.from(b64, 'base64')),
      newBlob: (bytes: Uint8Array, mimeType: string, name: string) => ({
        bytes,
        mimeType,
        name,
      }),
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (text: string) => ({
        setMimeType: () => text,
      }),
    },
  };

  vm.runInNewContext(publicCodeGs, sandbox);
  const doGet = sandbox.doGet as (e: unknown) => string;
  const doPost = sandbox.doPost as (e: unknown) => string;

  const listJson = JSON.parse(
    doGet({ parameter: { folderId: '1d0ex3ivPFjgtTlzM0EwK7c-ocqoOKIPP' } }),
  );
  assert.equal(listJson.ok, true);
  assert.equal(listJson.rootFolderId, '1d0ex3ivPFjgtTlzM0EwK7c-ocqoOKIPP');
  assert.equal(listJson.items.length, 1);

  const createdFolderJson = JSON.parse(
    doPost({
      postData: {
        contents: JSON.stringify({
          action: 'createFolder',
          parentId: '1d0ex3ivPFjgtTlzM0EwK7c-ocqoOKIPP',
          name: 'Dokumen 2026',
        }),
      },
    }),
  );
  assert.equal(createdFolderJson.ok, true);
  assert.equal(createdFolderJson.item.name, 'Dokumen 2026');
  assert.equal(releasedLock, true);

  const uploadedFileJson = JSON.parse(
    doPost({
      postData: {
        contents: JSON.stringify({
          action: 'uploadFile',
          parentId: '1d0ex3ivPFjgtTlzM0EwK7c-ocqoOKIPP',
          name: 'surat.txt',
          mimeType: 'text/plain',
          base64Data: 'data:text/plain;base64,SGVsbG8=',
        }),
      },
    }),
  );
  assert.equal(uploadedFileJson.ok, true);
  assert.equal(uploadedFileJson.item.sizeBytes, 5);

  const deleteRootJson = JSON.parse(
    doPost({
      postData: {
        contents: JSON.stringify({
          action: 'deleteItem',
          itemId: '1d0ex3ivPFjgtTlzM0EwK7c-ocqoOKIPP',
          rootFolderId: '1d0ex3ivPFjgtTlzM0EwK7c-ocqoOKIPP',
          isFolder: true,
        }),
      },
    }),
  );
  assert.equal(deleteRootJson.ok, false);
  assert.match(deleteRootJson.error, /root arsip tidak dapat dihapus/);

  const deleteFileJson = JSON.parse(
    doPost({
      postData: {
        contents: JSON.stringify({
          action: 'deleteItem',
          itemId: 'file-1',
        }),
      },
    }),
  );
  assert.equal(deleteFileJson.ok, true);
  assert.equal(trashedCalled, true);
});
