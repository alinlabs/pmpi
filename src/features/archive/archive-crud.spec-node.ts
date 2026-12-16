import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deleteArchiveItemViaGas,
  getDefaultArchiveConfig,
  updateArchiveItemViaGas,
} from './archive-service';

test('updateArchiveItemViaGas sends editItem payload and parses updated ArchiveItem', async () => {
  const originalFetch = globalThis.fetch;
  let capturedBody: Record<string, unknown> | null = null;

  globalThis.fetch = (async (_input, init) => {
    capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        ok: true,
        data: {
          ok: true,
          item: {
            id: 'sheet-123',
            name: 'Rekap Absensi Desember',
            mimeType: 'application/vnd.google-apps.spreadsheet',
            isFolder: false,
            parentId: 'fld-hr',
            sizeBytes: null,
            modifiedTime: '2026-12-15T12:00:00.000Z',
            webViewLink: 'https://docs.google.com/spreadsheets/d/sheet-123/edit',
            downloadUrl: null,
            path: '',
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const updated = await updateArchiveItemViaGas(
      getDefaultArchiveConfig(),
      {
        itemId: 'sheet-123',
        isFolder: false,
        name: 'Rekap Absensi Desember',
        targetParentId: 'fld-hr',
      },
      { useServerSecret: true },
    );

    assert.equal(updated.id, 'sheet-123');
    assert.equal(updated.name, 'Rekap Absensi Desember');
    assert.equal(updated.kind, 'spreadsheet');
    const typedBody = capturedBody as unknown as {
      payload?: { action?: string; itemId?: string };
    } | null;
    assert.equal(typedBody?.payload?.action, 'editItem');
    assert.equal(typedBody?.payload?.itemId, 'sheet-123');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('deleteArchiveItemViaGas sends deleteItem payload and returns deletedId', async () => {
  const originalFetch = globalThis.fetch;
  let capturedBody: Record<string, unknown> | null = null;

  globalThis.fetch = (async (_input, init) => {
    capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        ok: true,
        data: {
          ok: true,
          deletedId: 'doc-999',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const result = await deleteArchiveItemViaGas(
      getDefaultArchiveConfig(),
      {
        itemId: 'doc-999',
        isFolder: false,
        rootFolderId: 'root-1',
      },
      { useServerSecret: true },
    );

    assert.equal(result.deletedId, 'doc-999');
    const typedBody = capturedBody as unknown as {
      payload?: { action?: string };
    } | null;
    assert.equal(typedBody?.payload?.action, 'deleteItem');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
