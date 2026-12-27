import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { submissionRequestSchema } from '../../data/schemas/submission-request-schema';
import {
  submissionCategorySchema,
  submissionTypeCatalogSchema,
} from '../../data/schemas/submission-type-schema';
import {
  filterDocumentCategoriesByGroup,
  filterDocumentsByGroup,
  filterDocumentsByStatusTab,
  HRGA_DOCUMENT_CATEGORIES,
  resolveDocumentDraftPath,
  resolveDocumentGroupBasePath,
  resolveDocumentGroupForCategory,
  resolveDocumentGroupLabel,
  resolveDocumentHistoryPath,
  resolveDocumentHistoryTab,
  resolveDokumenSectionFromPathname,
  UMUM_DOCUMENT_CATEGORIES,
} from './document-group-routing';

const rawCatalog = JSON.parse(
  fs.readFileSync(
    path.resolve(import.meta.dirname, '../../data/json/submission-types.json'),
    'utf8',
  ),
);
const catalog = submissionTypeCatalogSchema.parse(rawCatalog).items;

test('HRGA and Umum category lists partition all 30 submission categories accurately', () => {
  const allCategories = submissionCategorySchema.options;
  const combined = [...HRGA_DOCUMENT_CATEGORIES, ...UMUM_DOCUMENT_CATEGORIES];

  assert.equal(HRGA_DOCUMENT_CATEGORIES.length, 18);
  assert.equal(UMUM_DOCUMENT_CATEGORIES.length, 12);
  assert.equal(new Set(combined).size, allCategories.length);

  for (const item of catalog) {
    assert.equal(
      resolveDocumentGroupForCategory(item.category),
      item.group,
      `Expected ${item.category} to map to group ${item.group}`,
    );
  }
});

test('group route helpers build separated HRGA and Umum paths and labels', () => {
  assert.equal(resolveDocumentGroupLabel('hrga'), 'Dokumen HRGA');
  assert.equal(resolveDocumentGroupLabel('umum'), 'Dokumen Umum');
  assert.equal(resolveDocumentGroupBasePath('hrga'), '/dokumen/hrga');
  assert.equal(resolveDocumentGroupBasePath('umum'), '/dokumen/umum');
  assert.equal(resolveDocumentDraftPath('hrga'), '/dokumen/hrga/riwayat?tab=draft');
  assert.equal(resolveDocumentDraftPath('umum'), '/dokumen/umum/riwayat?tab=draft');
  assert.equal(resolveDocumentHistoryPath('hrga'), '/dokumen/hrga/riwayat');
  assert.equal(resolveDocumentHistoryPath('umum'), '/dokumen/umum/riwayat');
});

test('resolveDokumenSectionFromPathname maps sub-routes, categories, and register nomor', () => {
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/hrga'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/hrga/draft'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/hrga/riwayat'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/hrga/rekap-presensi'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/surat-pkwt/baru'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/perjanjian-kerja'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/offering-letter'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/pb-phk'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/pb-phk/doc-99/ubah'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/risalah-bipartit'), 'hrga');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/surat-teguran/abc/ubah'), 'hrga');

  assert.equal(resolveDokumenSectionFromPathname('/dokumen/umum'), 'umum');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/umum/draft'), 'umum');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/umum/riwayat'), 'umum');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/permohonan-cuti/baru'), 'umum');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/izin-sakit/doc-1'), 'umum');
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/izin-tidak-masuk-kerja/baru'), 'umum');

  assert.equal(resolveDokumenSectionFromPathname('/dokumen/register-nomor'), 'register-nomor');
  assert.equal(
    resolveDokumenSectionFromPathname('/dokumen/register-nomor/pengaturan'),
    'register-nomor',
  );
  assert.equal(resolveDokumenSectionFromPathname('/dokumen/template-kop'), 'template-kop');

  assert.equal(resolveDokumenSectionFromPathname('/dokumen'), null);
  assert.equal(resolveDokumenSectionFromPathname('/karyawan'), null);
});

test('filterDocumentCategoriesByGroup and filterDocumentsByGroup keep HRGA and Umum strictly isolated', () => {
  const hrgaCatalog = filterDocumentCategoriesByGroup(catalog, 'hrga');
  const umumCatalog = filterDocumentCategoriesByGroup(catalog, 'umum');

  assert.equal(hrgaCatalog.length, 18);
  assert.equal(umumCatalog.length, 12);
  assert.ok(hrgaCatalog.every((c) => c.group === 'hrga'));
  assert.ok(umumCatalog.every((c) => c.group === 'umum'));

  const hrgaDoc = submissionRequestSchema.parse({
    id: 'doc-hrga-1',
    documentNumber: 'PMPI-SKK-20261215-001',
    schemaVersion: 3,
    category: 'sk-kerja',
    employee: {
      fullName: 'Rina Kusuma',
      employeeNumber: 'EMP-010',
      position: 'Staff Finance',
      department: 'Finance',
    },
    details: {
      typeCode: 'SK_AKTIF_BEKERJA',
      joinDate: '2024-01-10',
      purpose: 'Administrasi perbankan',
    },
    requestDate: '2026-12-15',
    status: 'draft',
    createdAt: '2026-12-15T08:00:00.000Z',
    updatedAt: '2026-12-15T08:00:00.000Z',
  });

  const umumDoc = submissionRequestSchema.parse({
    id: 'doc-umum-1',
    documentNumber: 'PMPI-CUTI-20261215-001',
    schemaVersion: 3,
    category: 'permohonan-cuti',
    employee: {
      fullName: 'Andi Wijaya',
      employeeNumber: 'EMP-011',
      position: 'Driver',
      department: 'Logistik',
    },
    details: {
      typeCode: 'CUTI_TAHUNAN',
      startDate: '2026-12-20',
      endDate: '2026-12-21',
      workingDays: 2,
      reason: 'Acara keluarga',
    },
    requestDate: '2026-12-15',
    status: 'submitted-locally',
    createdAt: '2026-12-15T08:00:00.000Z',
    updatedAt: '2026-12-15T08:00:00.000Z',
  });

  const mixed = [hrgaDoc, umumDoc];
  assert.deepEqual(
    filterDocumentsByGroup(mixed, 'hrga').map((d) => d.id),
    ['doc-hrga-1'],
  );
  assert.deepEqual(
    filterDocumentsByGroup(mixed, 'umum').map((d) => d.id),
    ['doc-umum-1'],
  );

  assert.equal(resolveDocumentHistoryTab(null), 'dibuat');
  assert.equal(resolveDocumentHistoryTab('dibuat'), 'dibuat');
  assert.equal(resolveDocumentHistoryTab('unknown'), 'dibuat');
  assert.equal(resolveDocumentHistoryTab('draft'), 'draft');

  assert.deepEqual(
    filterDocumentsByStatusTab(mixed, 'dibuat').map((d) => d.id),
    ['doc-umum-1'],
  );
  assert.deepEqual(
    filterDocumentsByStatusTab(mixed, 'draft').map((d) => d.id),
    ['doc-hrga-1'],
  );
});
