import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { submissionTypeCatalogSchema } from '../../data/schemas/submission-type-schema';
import {
  buildHrgaCatalogEntries,
  buildHrgaCatalogSections,
  REKAP_PRESENSI_PATH,
} from './hrga-catalog';

const rawCatalog = JSON.parse(
  fs.readFileSync(
    path.resolve(import.meta.dirname, '../../data/json/submission-types.json'),
    'utf8',
  ),
);
const catalog = submissionTypeCatalogSchema.parse(rawCatalog).items;

test('buildHrgaCatalogEntries includes Rekap Presensi inside Dokumen HRGA', () => {
  const entries = buildHrgaCatalogEntries(catalog, '');
  const rekap = entries.find((item) => item.id === 'rekap-presensi');

  assert.ok(rekap);
  assert.equal(rekap.label, 'Rekap Presensi');
  assert.equal(rekap.to, REKAP_PRESENSI_PATH);
  assert.equal(entries[0].id, 'rekap-presensi');
  assert.ok(entries.some((item) => item.id === 'daily-report'));
  assert.equal(
    entries.some((item) => item.id === 'permohonan-cuti'),
    false,
  );
});

test('buildHrgaCatalogEntries filters Rekap Presensi by search query', () => {
  const presensiMatches = buildHrgaCatalogEntries(catalog, 'presensi');
  assert.equal(presensiMatches[0]?.id, 'rekap-presensi');
  assert.ok(presensiMatches.some((item) => item.id === 'checklist-daily'));

  const rekapMatches = buildHrgaCatalogEntries(catalog, 'rekap presensi');
  assert.deepEqual(
    rekapMatches.map((item) => item.id),
    ['rekap-presensi'],
  );

  const pkwtMatches = buildHrgaCatalogEntries(catalog, 'PKWT');
  assert.equal(
    pkwtMatches.some((item) => item.id === 'rekap-presensi'),
    false,
  );
  const pkwtEntry = pkwtMatches.find((item) => item.id === 'surat-pkwt');
  assert.ok(pkwtEntry);
  assert.equal(pkwtEntry.label, 'Perjanjian Kerja');
});

test('buildHrgaCatalogSections groups all HRGA items into three ordered sections without duplicates', () => {
  const sections = buildHrgaCatalogSections(catalog, '');

  assert.deepEqual(
    sections.map((section) => ({ id: section.id, title: section.title })),
    [
      { id: 'kontrak-perjanjian', title: 'Kontrak & Perjanjian' },
      { id: 'administrasi-surat', title: 'Administrasi Surat' },
      { id: 'formulir-operasional', title: 'Formulir & Operasional' },
    ],
  );

  const flatIds = sections.flatMap((section) => section.entries.map((item) => item.id));
  const expectedIds = buildHrgaCatalogEntries(catalog, '').map((item) => item.id);

  assert.equal(new Set(flatIds).size, flatIds.length);
  assert.deepEqual(new Set(flatIds), new Set(expectedIds));
  assert.equal(flatIds.includes('permohonan-cuti'), false);
  assert.ok(sections[0].entries.some((item) => item.id === 'surat-pkwt'));
  assert.equal(sections[0].entries[0].id, 'surat-offering');
  assert.equal(sections[0].entries[0].label, 'Offering Letter');
  assert.equal(sections[0].entries[0].to, '/dokumen/offering-letter');
  assert.equal(sections[0].entries[1].id, 'surat-pkwt');
  assert.equal(sections[0].entries[1].label, 'Perjanjian Kerja');
  assert.equal(sections[0].entries[1].to, '/dokumen/perjanjian-kerja');
  const phkEntry = sections[0].entries.find((item) => item.id === 'surat-phk');
  assert.equal(phkEntry?.label, 'PB PHK');
  assert.equal(phkEntry?.to, '/dokumen/pb-phk');
  const risalahEntry = sections[0].entries.find((item) => item.id === 'risalah-bipartite');
  assert.equal(risalahEntry?.to, '/dokumen/risalah-bipartit');
  assert.ok(sections[1].entries.some((item) => item.id === 'internal-memo'));
  assert.ok(sections[2].entries.some((item) => item.id === 'rekap-presensi'));
});

test('buildHrgaCatalogSections hides empty sections when filtering by search query', () => {
  const rekapSections = buildHrgaCatalogSections(catalog, 'rekap presensi');
  assert.deepEqual(
    rekapSections.map((section) => section.id),
    ['formulir-operasional'],
  );
  assert.deepEqual(
    rekapSections[0].entries.map((item) => item.id),
    ['rekap-presensi'],
  );

  const memoSections = buildHrgaCatalogSections(catalog, 'internal memo');
  assert.deepEqual(
    memoSections.map((section) => section.id),
    ['administrasi-surat'],
  );
  assert.deepEqual(
    memoSections[0].entries.map((item) => item.id),
    ['internal-memo'],
  );

  assert.deepEqual(buildHrgaCatalogSections(catalog, 'zzzz-tidak-ada'), []);
});
