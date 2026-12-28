import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import { loadDefaultCsvLetterNumberRegisters } from '../../data/json/letter-number-register-seed';
import type { LetterNumberRegisterEntry } from '../../data/schemas/letter-number-register-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import { buildLetterRegisterPdf } from '../../pdf-generator/letter-register-pdf-builder';
import { buildCombinedLetterNumberLog } from './letter-number-register-service';
import {
  buildLetterRegisterJsonPayload,
  parseLetterRegisterImportFile,
  serializeLetterRegisterCsv,
} from './letter-register-transfer';

const SAMPLE_ENTRIES: LetterNumberRegisterEntry[] = [
  {
    id: 'reg-pkwt-101',
    schemaVersion: 1,
    letterBook: 'pkwt',
    category: 'surat-pkwt',
    letterNumber: '101/PKWT-PMPI/XII/2026',
    sequenceNumber: 101,
    letterCode: 'PKWT-PMPI',
    monthToken: 'XII',
    year: 2026,
    letterDate: '2026-12-01',
    recipientName: 'Siti Aminah',
    notes: 'Admin; "Operasional"',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'reg-sk-061',
    schemaVersion: 1,
    letterBook: 'sk',
    category: 'mutasi-demosi',
    letterNumber: '061/SK/HGA.PMPI/18.11/2026',
    sequenceNumber: 61,
    letterCode: 'SK/HGA.PMPI',
    monthToken: '18.11',
    year: 2026,
    letterDate: '2026-11-18',
    recipientName: 'Winda',
    notes: 'SK Promosi',
    createdAt: '2026-11-18T08:00:00.000Z',
    updatedAt: '2026-11-18T08:00:00.000Z',
  },
];

const CATEGORY_MAP = new Map<SubmissionCategory, string>([
  ['surat-pkwt', 'Surat PKWT'],
  ['mutasi-demosi', 'Surat Keputusan / Mutasi'],
]);

test('serializeLetterRegisterCsv exports active or all books and round-trips via parseLetterRegisterImportFile', () => {
  const activeCsv = serializeLetterRegisterCsv({
    entries: SAMPLE_ENTRIES,
    activeBook: 'pkwt',
    scope: 'active',
    categoryLabelMap: CATEGORY_MAP,
    dateTag: '2026-12-13',
  });

  assert.equal(activeCsv.filename, 'my-pmpi-register-pkwt-2026-12-13.csv');
  assert.equal(activeCsv.recordCount, 1);
  assert.ok(activeCsv.content.startsWith('\uFEFF'));
  assert.ok(activeCsv.content.includes('"Admin; ""Operasional"""'));

  const parsedActive = parseLetterRegisterImportFile(activeCsv.filename, activeCsv.content, {
    activeBook: 'pkwt',
    categoryLabelMap: CATEGORY_MAP,
  });

  assert.equal(parsedActive.kind, 'register-inputs');
  assert.equal(parsedActive.recordCount, 1);
  assert.equal(parsedActive.detectedBook, 'pkwt');
  assert.equal(parsedActive.registerInputs?.[0].letterNumber, '101/PKWT-PMPI/XII/2026');
  assert.equal(parsedActive.registerInputs?.[0].notes, 'Admin; "Operasional"');

  const allCsv = serializeLetterRegisterCsv({
    entries: SAMPLE_ENTRIES,
    activeBook: 'pkwt',
    scope: 'all',
    categoryLabelMap: CATEGORY_MAP,
    dateTag: '2026-12-13',
  });

  assert.equal(allCsv.filename, 'my-pmpi-register-semua-buku-2026-12-13.csv');
  assert.equal(allCsv.recordCount, 2);

  const parsedAll = parseLetterRegisterImportFile(allCsv.filename, allCsv.content, {
    activeBook: 'pkwt',
    categoryLabelMap: CATEGORY_MAP,
  });
  assert.equal(parsedAll.recordCount, 2);
  assert.equal(parsedAll.registerInputs?.[0].letterBook, 'pkwt');
  assert.equal(parsedAll.registerInputs?.[1].letterBook, 'sk');
});

test('buildLetterRegisterJsonPayload round-trips both empty and populated JSON bundles', () => {
  const bundle = buildLetterRegisterJsonPayload({
    entries: SAMPLE_ENTRIES,
    activeBook: 'sk',
    scope: 'active',
    exportedAt: '2026-12-13T10:00:00.000Z',
  });

  assert.equal(bundle.filename, 'my-pmpi-register-sk-2026-12-13.json');
  assert.equal(bundle.recordCount, 1);

  const parsed = parseLetterRegisterImportFile(bundle.filename, bundle.content, {
    activeBook: 'pkwt',
  });
  assert.equal(parsed.kind, 'database-bundle');
  assert.equal(parsed.recordCount, 1);
  assert.equal(parsed.detectedBook, 'sk');

  const emptyBundle = buildLetterRegisterJsonPayload({
    entries: [],
    activeBook: 'st',
    scope: 'active',
    exportedAt: '2026-12-13T10:00:00.000Z',
  });
  const parsedEmpty = parseLetterRegisterImportFile(emptyBundle.filename, emptyBundle.content, {
    activeBook: 'st',
  });
  assert.equal(parsedEmpty.kind, 'database-bundle');
  assert.equal(parsedEmpty.recordCount, 0);
});

test('parseLetterRegisterImportFile handles official book CSVs, comma CSV, and rejects unrelated JSON', () => {
  const spCsvPath = path.resolve(process.cwd(), 'public', 'nomor-surat', 'nomor-surat-sp.csv');
  const spCsvRaw = fs.readFileSync(spCsvPath, 'utf8');
  const parsedSp = parseLetterRegisterImportFile('nomor-surat-sp.csv', spCsvRaw, {
    activeBook: 'pkwt',
  });
  assert.equal(parsedSp.kind, 'register-inputs');
  assert.equal(parsedSp.detectedBook, 'sp');
  assert.equal(parsedSp.recordCount, 36);

  const genericCsv = [
    'Nomor Surat,Tanggal,Penerima,Keterangan',
    '"015/ST/HRGA.PMPI/12.12/2026","12/12/2026","Rizki Pratama","Teguran Absensi, Shift Pagi"',
  ].join('\n');
  const parsedGeneric = parseLetterRegisterImportFile('daftar-st.csv', genericCsv, {
    activeBook: 'st',
  });
  assert.equal(parsedGeneric.kind, 'register-inputs');
  assert.equal(parsedGeneric.recordCount, 1);
  assert.equal(parsedGeneric.detectedBook, 'st');
  assert.equal(parsedGeneric.registerInputs?.[0].letterDate, '2026-12-12');

  assert.throws(() => {
    parseLetterRegisterImportFile(
      'backup-no-register.json',
      JSON.stringify({
        format: 'my-pmpi-full-backup',
        schemaVersion: 1,
        exportedAt: '2026-12-13T00:00:00.000Z',
        stores: {
          employees: [],
          submissions: [],
          kpiRecords: [],
          leaveRequests: [],
        },
      }),
      { activeBook: 'pkwt' },
    );
  }, /tidak memuat tabel Register Nomor Surat/i);
});

test('buildLetterRegisterPdf generates valid A4 PDF bytes for active book, all 7 books, and empty state', () => {
  const seeded = loadDefaultCsvLetterNumberRegisters();

  const activePdf = buildLetterRegisterPdf({
    kind: 'letter-register',
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    scope: 'active',
    activeBook: 'pkwt',
    viewMode: 'register',
    registerEntries: seeded,
    categoryLabelMap: CATEGORY_MAP,
    printedDateIso: '2026-12-13',
  });

  assert.equal(activePdf.filename, 'register-nomor-pkwt-2026-12-13.pdf');
  assert.ok(activePdf.pageCount >= 2);
  assert.equal(new TextDecoder().decode(activePdf.bytes.slice(0, 5)), '%PDF-');

  const combined = buildCombinedLetterNumberLog({
    registerEntries: seeded,
    submissions: [],
    categoryLabelMap: CATEGORY_MAP,
  });

  const allBooksPdf = buildLetterRegisterPdf({
    kind: 'letter-register',
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    scope: 'all',
    activeBook: 'pkwt',
    viewMode: 'combined',
    combinedItems: combined,
    categoryLabelMap: CATEGORY_MAP,
    printedDateIso: '2026-12-13',
  });

  assert.equal(allBooksPdf.filename, 'register-nomor-semua-buku-2026-12-13.pdf');
  assert.ok(allBooksPdf.pageCount >= 4);
  assert.equal(new TextDecoder().decode(allBooksPdf.bytes.slice(0, 5)), '%PDF-');

  const emptyPdf = buildLetterRegisterPdf({
    kind: 'letter-register',
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    scope: 'active',
    activeBook: 'umum',
    viewMode: 'register',
    registerEntries: [],
    printedDateIso: '2026-12-13',
  });

  assert.equal(emptyPdf.pageCount, 1);
  assert.equal(new TextDecoder().decode(emptyPdf.bytes.slice(0, 5)), '%PDF-');
});
