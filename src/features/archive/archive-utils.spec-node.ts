import assert from 'node:assert/strict';
import test from 'node:test';
import type { ArchiveItem } from '../../data/schemas/archive-schema';
import {
  applyArchiveItemUpdateToList,
  buildArchiveViewerUrls,
  buildFolderBreadcrumbs,
  classifyArchiveItemKind,
  filterAndSortArchiveItems,
  formatArchiveFileSize,
  listMoveTargetFolders,
  normalizeGasPayload,
  normalizeGoogleDriveFolderId,
  removeArchiveItemFromList,
  sanitizeExternalDriveUrl,
  summarizeArchiveStats,
  validateGoogleAppsScriptUrl,
} from './archive-utils';

test('validateGoogleAppsScriptUrl accepts valid Google Apps Script deployment URLs and rejects unsafe hosts', () => {
  const validExec = validateGoogleAppsScriptUrl(
    'https://script.google.com/macros/s/AKfycbx123456/exec',
  );
  assert.equal(validExec.valid, true);
  assert.equal(
    validExec.normalizedUrl,
    'https://script.google.com/macros/s/AKfycbx123456/exec',
  );

  const empty = validateGoogleAppsScriptUrl('   ');
  assert.equal(empty.valid, false);

  const httpUrl = validateGoogleAppsScriptUrl(
    'http://script.google.com/macros/s/abc/exec',
  );
  assert.equal(httpUrl.valid, false);

  const ssrfUrl = validateGoogleAppsScriptUrl('https://localhost:3000/api/test');
  assert.equal(ssrfUrl.valid, false);

  const wrongPath = validateGoogleAppsScriptUrl('https://script.google.com/home');
  assert.equal(wrongPath.valid, false);
});

test('normalizeGoogleDriveFolderId extracts folder IDs from Drive URLs and trims plain IDs', () => {
  assert.equal(normalizeGoogleDriveFolderId('  1AbCdEfGhIjK999  '), '1AbCdEfGhIjK999');
  assert.equal(
    normalizeGoogleDriveFolderId(
      'https://drive.google.com/drive/folders/1XyZ12345_abc?usp=sharing',
    ),
    '1XyZ12345_abc',
  );
  assert.equal(
    normalizeGoogleDriveFolderId('https://drive.google.com/open?id=1OpenIdParam99'),
    '1OpenIdParam99',
  );
  assert.equal(normalizeGoogleDriveFolderId('   '), '');
});

test('sanitizeExternalDriveUrl blocks javascript and non-https schemes', () => {
  assert.equal(
    sanitizeExternalDriveUrl('https://drive.google.com/file/d/123/view'),
    'https://drive.google.com/file/d/123/view',
  );
  assert.equal(sanitizeExternalDriveUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalDriveUrl('http://drive.google.com/file/d/123'), null);
  assert.equal(sanitizeExternalDriveUrl(''), null);
});

test('classifyArchiveItemKind classifies Google Workspace MIME types and standard extensions', () => {
  assert.equal(
    classifyArchiveItemKind('application/vnd.google-apps.folder', true, 'HRGA'),
    'folder',
  );
  assert.equal(classifyArchiveItemKind('application/pdf', false, 'SK.pdf'), 'pdf');
  assert.equal(
    classifyArchiveItemKind('application/vnd.google-apps.spreadsheet', false, 'Rekap'),
    'spreadsheet',
  );
  assert.equal(
    classifyArchiveItemKind('application/vnd.google-apps.document', false, 'Memo'),
    'document',
  );
  assert.equal(classifyArchiveItemKind('image/png', false, 'scan.png'), 'image');
  assert.equal(
    classifyArchiveItemKind('application/zip', false, 'arsip-2026.zip'),
    'archive',
  );
});

test('formatArchiveFileSize renders folders as dash and formats bytes cleanly in Indonesian', () => {
  assert.equal(formatArchiveFileSize(1024, true), '—');
  assert.equal(formatArchiveFileSize(null, false), '—');
  assert.equal(formatArchiveFileSize(512, false), '512 B');
  assert.equal(formatArchiveFileSize(2048, false), '2,0 KB');
  assert.equal(formatArchiveFileSize(15 * 1024 * 1024, false), '15 MB');
});

test('normalizeGasPayload parses standard Apps Script JSON and rejects errors', () => {
  const normalized = normalizeGasPayload({
    ok: true,
    rootFolderId: 'root-1',
    rootFolderName: 'Arsip HR PMPI',
    syncedAt: '2026-12-13T10:00:00.000Z',
    items: [
      {
        id: 'fld-1',
        name: 'Kontrak PKWT',
        mimeType: 'application/vnd.google-apps.folder',
        isFolder: true,
        parentId: 'root-1',
        modifiedTime: '2026-12-12T08:00:00.000Z',
        webViewLink: 'https://drive.google.com/drive/folders/fld-1',
        path: 'Kontrak PKWT',
      },
      {
        id: 'file-1',
        name: 'PKWT-001.pdf',
        mimeType: 'application/pdf',
        isFolder: false,
        parentId: 'fld-1',
        sizeBytes: 245760,
        modifiedTime: '2026-12-12T09:00:00.000Z',
        webViewLink: 'https://drive.google.com/file/d/file-1/view',
        downloadUrl: 'https://drive.google.com/uc?export=download&id=file-1',
        path: 'Kontrak PKWT/PKWT-001.pdf',
      },
    ],
  });

  assert.equal(normalized.rootFolderId, 'root-1');
  assert.equal(normalized.rootFolderName, 'Arsip HR PMPI');
  assert.equal(normalized.items.length, 2);
  assert.equal(normalized.items[0].kind, 'folder');
  assert.equal(normalized.items[1].kind, 'pdf');

  assert.throws(
    () => normalizeGasPayload({ ok: false, error: 'Token tidak sesuai' }),
    /Token tidak sesuai/,
  );
});

test('buildFolderBreadcrumbs, filterAndSortArchiveItems, and summarizeArchiveStats work deterministically', () => {
  const items: ArchiveItem[] = [
    {
      id: 'fld-hr',
      name: 'Dokumen HRGA',
      mimeType: 'application/vnd.google-apps.folder',
      isFolder: true,
      kind: 'folder',
      parentId: 'root',
      sizeBytes: null,
      modifiedTime: '2026-12-10T08:00:00.000Z',
      webViewLink: 'https://drive.google.com/drive/folders/fld-hr',
      downloadUrl: null,
      path: 'Dokumen HRGA',
    },
    {
      id: 'fld-pkwt',
      name: 'PKWT 2026',
      mimeType: 'application/vnd.google-apps.folder',
      isFolder: true,
      kind: 'folder',
      parentId: 'fld-hr',
      sizeBytes: null,
      modifiedTime: '2026-12-11T08:00:00.000Z',
      webViewLink: 'https://drive.google.com/drive/folders/fld-pkwt',
      downloadUrl: null,
      path: 'Dokumen HRGA/PKWT 2026',
    },
    {
      id: 'doc-1',
      name: 'Rekap Karyawan.xlsx',
      mimeType: 'application/vnd.google-apps.spreadsheet',
      isFolder: false,
      kind: 'spreadsheet',
      parentId: 'root',
      sizeBytes: 51200,
      modifiedTime: '2026-12-12T08:00:00.000Z',
      webViewLink: 'https://drive.google.com/spreadsheets/d/doc-1/edit',
      downloadUrl: null,
      path: 'Rekap Karyawan.xlsx',
    },
    {
      id: 'doc-2',
      name: 'Kontrak Budi.pdf',
      mimeType: 'application/pdf',
      isFolder: false,
      kind: 'pdf',
      parentId: 'fld-pkwt',
      sizeBytes: 120000,
      modifiedTime: '2026-12-13T08:00:00.000Z',
      webViewLink: 'https://drive.google.com/file/d/doc-2/view',
      downloadUrl: null,
      path: 'Dokumen HRGA/PKWT 2026/Kontrak Budi.pdf',
    },
  ];

  const crumbs = buildFolderBreadcrumbs(items, 'fld-pkwt', 'Drive Perusahaan');
  assert.deepEqual(
    crumbs.map((c) => c.name),
    ['Drive Perusahaan', 'Dokumen HRGA', 'PKWT 2026'],
  );

  const rootView = filterAndSortArchiveItems(items, {
    currentFolderId: null,
    rootFolderId: 'root',
    query: '',
    kindFilter: '',
    sortBy: 'name-asc',
  });
  assert.deepEqual(
    rootView.map((i) => i.id),
    ['fld-hr', 'doc-1'],
  );

  const searchPdf = filterAndSortArchiveItems(items, {
    currentFolderId: null,
    rootFolderId: 'root',
    query: 'Budi',
    kindFilter: 'pdf',
    sortBy: 'name-asc',
  });
  assert.deepEqual(
    searchPdf.map((i) => i.id),
    ['doc-2'],
  );

  const stats = summarizeArchiveStats(items);
  assert.equal(stats.totalItems, 4);
  assert.equal(stats.folderCount, 2);
  assert.equal(stats.fileCount, 2);
  assert.equal(stats.totalSizeBytes, 171200);
});

test('buildArchiveViewerUrls produces embed preview and new-tab edit URLs for Docs, Sheets, Slides, and Drive files', () => {
  const sheet = buildArchiveViewerUrls({
    id: 'sheet-1',
    name: 'Rekap Absensi',
    mimeType: 'application/vnd.google-apps.spreadsheet',
    isFolder: false,
    kind: 'spreadsheet',
    parentId: 'root',
    sizeBytes: null,
    modifiedTime: null,
    webViewLink: 'https://docs.google.com/spreadsheets/d/sheet-1/view',
    downloadUrl: null,
    path: 'Rekap Absensi',
  });
  assert.equal(sheet.previewUrl, 'https://docs.google.com/spreadsheets/d/sheet-1/preview');
  assert.equal(sheet.editUrl, 'https://docs.google.com/spreadsheets/d/sheet-1/edit');
  assert.equal(sheet.supportsInlinePreview, true);

  const docs = buildArchiveViewerUrls({
    id: 'doc-1',
    name: 'SOP Onboarding',
    mimeType: 'application/vnd.google-apps.document',
    isFolder: false,
    kind: 'document',
    parentId: 'root',
    sizeBytes: null,
    modifiedTime: null,
    webViewLink: null,
    downloadUrl: null,
    path: 'SOP Onboarding',
  });
  assert.equal(docs.previewUrl, 'https://docs.google.com/document/d/doc-1/preview');
  assert.equal(docs.editUrl, 'https://docs.google.com/document/d/doc-1/edit');

  const slides = buildArchiveViewerUrls({
    id: 'ppt-1',
    name: 'Company Deck',
    mimeType: 'application/vnd.google-apps.presentation',
    isFolder: false,
    kind: 'presentation',
    parentId: 'root',
    sizeBytes: null,
    modifiedTime: null,
    webViewLink: null,
    downloadUrl: null,
    path: 'Company Deck',
  });
  assert.equal(slides.previewUrl, 'https://docs.google.com/presentation/d/ppt-1/preview');
  assert.equal(slides.editUrl, 'https://docs.google.com/presentation/d/ppt-1/edit');

  const pptx = buildArchiveViewerUrls({
    id: 'pptx-file-1',
    name: 'Orientasi.pptx',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    isFolder: false,
    kind: 'presentation',
    parentId: 'root',
    sizeBytes: 20480,
    modifiedTime: null,
    webViewLink: 'https://drive.google.com/file/d/pptx-file-1/view',
    downloadUrl: null,
    path: 'Orientasi.pptx',
  });
  assert.equal(pptx.previewUrl, 'https://drive.google.com/file/d/pptx-file-1/preview');
  assert.equal(pptx.editUrl, 'https://drive.google.com/file/d/pptx-file-1/view');
  assert.equal(pptx.isGoogleWorkspaceNative, false);
});

test('applyArchiveItemUpdateToList, removeArchiveItemFromList, and listMoveTargetFolders maintain consistent paths and hierarchy', () => {
  const baseItems: ArchiveItem[] = [
    {
      id: 'fld-1',
      name: 'HRGA',
      mimeType: 'application/vnd.google-apps.folder',
      isFolder: true,
      kind: 'folder',
      parentId: 'root',
      sizeBytes: null,
      modifiedTime: null,
      webViewLink: null,
      downloadUrl: null,
      path: 'HRGA',
    },
    {
      id: 'fld-2',
      name: 'Kontrak',
      mimeType: 'application/vnd.google-apps.folder',
      isFolder: true,
      kind: 'folder',
      parentId: 'fld-1',
      sizeBytes: null,
      modifiedTime: null,
      webViewLink: null,
      downloadUrl: null,
      path: 'HRGA/Kontrak',
    },
    {
      id: 'file-1',
      name: 'PKWT.pdf',
      mimeType: 'application/pdf',
      isFolder: false,
      kind: 'pdf',
      parentId: 'fld-2',
      sizeBytes: 1000,
      modifiedTime: null,
      webViewLink: null,
      downloadUrl: null,
      path: 'HRGA/Kontrak/PKWT.pdf',
    },
  ];

  // Rename parent folder -> descendant paths update automatically
  const renamed = applyArchiveItemUpdateToList(
    baseItems,
    { ...baseItems[0], name: 'HR & GA' },
    'root',
  );
  assert.equal(renamed.find((i) => i.id === 'file-1')?.path, 'HR & GA/Kontrak/PKWT.pdf');

  // Exclude folder + descendants from move targets
  const targets = listMoveTargetFolders(renamed, 'fld-1', 'root', 'Arsip Utama');
  assert.deepEqual(
    targets.map((t) => t.id),
    ['root'],
  );

  // Removing parent folder removes children too
  const afterDelete = removeArchiveItemFromList(renamed, 'fld-1');
  assert.equal(afterDelete.length, 0);
});

