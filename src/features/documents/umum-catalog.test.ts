import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { submissionTypeCatalogSchema } from '../../data/schemas/submission-type-schema';
import { buildUmumCatalogSections } from './umum-catalog';

const rawCatalog = JSON.parse(
  fs.readFileSync(
    path.resolve(import.meta.dirname, '../../data/json/submission-types.json'),
    'utf8',
  ),
);
const catalog = submissionTypeCatalogSchema.parse(rawCatalog).items;

test('buildUmumCatalogSections groups all Umum items into three ordered sections without duplicates', () => {
  const sections = buildUmumCatalogSections(catalog, '');

  assert.deepEqual(
    sections.map((section) => ({ id: section.id, title: section.title })),
    [
      { id: 'cuti-izin', title: 'Cuti & Izin' },
      { id: 'kehadiran-dispensasi', title: 'Kehadiran & Dispensasi' },
      { id: 'pengajuan-surat', title: 'Pengajuan & Surat Karyawan' },
    ],
  );

  const flatIds = sections.flatMap((section) =>
    section.categories.map((item) => item.category),
  );
  const expectedIds = catalog
    .filter((item) => item.group === 'umum')
    .map((item) => item.category);

  assert.equal(new Set(flatIds).size, flatIds.length);
  assert.deepEqual(new Set(flatIds), new Set(expectedIds));
  assert.equal(flatIds.includes('surat-pkwt'), false);
  assert.ok(sections[0].categories.some((item) => item.category === 'permohonan-cuti'));
  assert.ok(sections[1].categories.some((item) => item.category === 'dispensasi-karyawan'));
  assert.ok(sections[2].categories.some((item) => item.category === 'surat-perintah'));
});

test('buildUmumCatalogSections hides empty sections when filtering by search query', () => {
  const dispensasiSections = buildUmumCatalogSections(catalog, 'dispensasi');
  assert.deepEqual(
    dispensasiSections.map((section) => section.id),
    ['kehadiran-dispensasi'],
  );
  assert.deepEqual(
    dispensasiSections[0].categories.map((item) => item.category),
    ['dispensasi-karyawan'],
  );

  const cutiSections = buildUmumCatalogSections(catalog, 'permohonan cuti');
  assert.deepEqual(
    cutiSections.map((section) => section.id),
    ['cuti-izin'],
  );

  assert.deepEqual(buildUmumCatalogSections(catalog, 'zzzz-tidak-ada'), []);
});
