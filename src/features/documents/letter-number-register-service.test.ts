import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import {
  DEFAULT_LETTER_NUMBER_REGISTER_CSVS,
  loadDefaultCsvLetterNumberRegisters,
} from '../../data/json/letter-number-register-seed';
import type {
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import {
  LETTER_NUMBER_BOOKS,
  resolveRegisterEntryBook,
} from './hrga-letter-number';
import {
  buildCombinedLetterNumberLog,
  buildNextLetterNumberSummaries,
  countItemsByBook,
  filterCombinedLogByCriteria,
  filterRegisterEntriesByCriteria,
  parseBulkLetterNumberInput,
} from './letter-number-register-service';

const SAMPLE_CATEGORIES: SubmissionCategoryCatalogItem[] = [
  {
    category: 'surat-pkwt',
    group: 'hrga',
    label: 'Surat PKWT',
    shortLabel: 'Surat PKWT',
    documentPrefix: 'PMPI-PKWT',
    printTitle: 'PKWT',
    description: 'PKWT',
    subtypes: [
      {
        code: 'PKWT_BARU',
        label: 'PKWT Baru',
        description: 'PKWT',
        active: true,
        requiresAttachment: false,
      },
    ],
  },
  {
    category: 'sk-kerja',
    group: 'hrga',
    label: 'SK Kerja',
    shortLabel: 'SK Kerja',
    documentPrefix: 'PMPI-SKK',
    printTitle: 'SK Kerja',
    description: 'SK Kerja',
    subtypes: [
      {
        code: 'SK_AKTIF_BEKERJA',
        label: 'SK Aktif',
        description: 'SK',
        active: true,
        requiresAttachment: false,
      },
    ],
  },
];

test('parseBulkLetterNumberInput parses Excel tabs, headers, index columns, and dates', () => {
  const raw = [
    'No\tNomor Surat\tTanggal\tNama Karyawan\tKeterangan',
    '1\t044/PKWT-PMPI/XI/2026\t12/11/2026\tBUDI SANTOSO\tArsip PKWT lama',
    '2\t045/PKWT-PMPI/XII/2026\t2026-12-05\tSITI AMINAH\tBatch Desember',
    '045/PKWT-PMPI/XII/2026\t2026-12-05\tSITI AMINAH',
    'Baris tanpa angka sama sekali',
    '018/SK/HRGA.PMPI/10.12/2026 | 10-Dec-2026 | ANDI WIJAYA',
  ].join('\n');

  const parsed = parseBulkLetterNumberInput(raw, { defaultBook: 'auto' });

  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.duplicateInPasteCount, 1);
  assert.equal(parsed.rejected.length, 1);
  assert.equal(parsed.rejected[0].lineNumber, 5);

  assert.equal(parsed.rows[0].letterBook, 'pkwt');
  assert.equal(parsed.rows[0].input.category, 'surat-pkwt');
  assert.equal(parsed.rows[0].input.letterNumber, '044/PKWT-PMPI/XI/2026');
  assert.equal(parsed.rows[0].input.letterDate, '2026-11-12');
  assert.equal(parsed.rows[0].input.recipientName, 'Budi Santoso');
  assert.equal(parsed.rows[0].input.notes, 'Arsip PKWT lama');
  assert.equal(parsed.rows[0].extractedSequence, 44);
  assert.equal(parsed.rows[0].extractedYear, 2026);

  assert.equal(parsed.rows[2].letterBook, 'paklaring');
  assert.equal(parsed.rows[2].input.category, 'sk-kerja');
  assert.equal(parsed.rows[2].input.letterNumber, '018/SK/HRGA.PMPI/10.12/2026');
  assert.equal(parsed.rows[2].input.letterDate, '2026-12-10');
  assert.equal(parsed.rows[2].input.recipientName, 'Andi Wijaya');
});

test('parseBulkLetterNumberInput detects all 7 books including SK/HGA.PMPI, SP/HRGA.PMPI, ST/HRGA.PMPI, and IN/HGA.PMPI', () => {
  const raw = '009/ARSIP/2026\n010/ARSIP/2026; 2026-09-01; Rina Putri';
  const parsed = parseBulkLetterNumberInput(raw, { defaultBook: 'paklaring' });

  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].letterBook, 'paklaring');
  assert.equal(parsed.rows[0].input.category, 'sk-kerja');
  assert.equal(parsed.rows[0].extractedSequence, 9);
  assert.equal(parsed.rows[1].input.letterDate, '2026-09-01');
  assert.equal(parsed.rows[1].input.recipientName, 'Rina Putri');

  const autoParsed = parseBulkLetterNumberInput(
    [
      '012/NDA/HGA.PMPI/05.12/2026\t2026-12-05\tBagus Pratama',
      '003/ST/HRGA.PMPI/06.12/2026\t2026-12-06\tDeni Saputra',
      '002/IN/HGA.PMPI/01.12/2026\t2026-12-01\tInternal Memo\tKetentuan Absensi',
      '061/SK/HGA.PMPI/18.11/2026\t2026-11-18\tWinda\tSK Promosi',
      '036/SP/HRGA.PMPI/04.12/2026\t2026-12-04\tYenni Kurniawati\tSP1',
    ].join('\n'),
    { defaultBook: 'auto' },
  );
  assert.equal(autoParsed.rows.length, 5);
  assert.equal(autoParsed.rows[0].letterBook, 'perjanjian-kerja');
  assert.equal(autoParsed.rows[0].input.category, 'perjanjian-kerahasiaan');
  assert.equal(autoParsed.rows[1].letterBook, 'st');
  assert.equal(autoParsed.rows[1].input.category, 'surat-teguran');
  assert.equal(autoParsed.rows[2].letterBook, 'umum');
  assert.equal(autoParsed.rows[2].input.category, 'surat-umum');
  assert.equal(autoParsed.rows[3].letterBook, 'sk');
  assert.equal(autoParsed.rows[3].input.category, 'mutasi-demosi');
  assert.equal(autoParsed.rows[4].letterBook, 'sp');
  assert.equal(autoParsed.rows[4].input.category, 'surat-peringatan');
});

test('buildNextLetterNumberSummaries returns exactly 7 official books and advances seeded CSV sequences accurately', () => {
  const registerEntries = loadDefaultCsvLetterNumberRegisters();
  const summaries = buildNextLetterNumberSummaries({
    categories: SAMPLE_CATEGORIES,
    existingDocuments: [],
    registerEntries,
    referenceDateIso: '2026-12-13',
  });

  assert.equal(summaries.length, 7);
  const byBook = new Map<LetterBookId, (typeof summaries)[number]>(
    summaries.map((item) => [item.bookId, item]),
  );

  assert.equal(byBook.get('pkwt')?.registerCount, 102);
  assert.equal(byBook.get('pkwt')?.latestRecordedNumber, '102/PKWT-PMPI/XII/2026');
  assert.equal(byBook.get('pkwt')?.nextAutoNumber, '103/PKWT-PMPI/XII/2026');

  assert.equal(byBook.get('perjanjian-kerja')?.registerCount, 59);
  assert.equal(byBook.get('perjanjian-kerja')?.latestRecordedNumber, '059/PK/HGA.PMPI/23.12/2026');
  assert.equal(byBook.get('perjanjian-kerja')?.nextAutoNumber, '060/PK/HGA.PMPI/13/12/2026');

  assert.equal(byBook.get('paklaring')?.registerCount, 72);
  assert.equal(byBook.get('paklaring')?.latestRecordedNumber, '072/SK/HRGA.PMPI/03.12/2026');
  assert.equal(byBook.get('paklaring')?.nextAutoNumber, '073/SK/HRGA.PMPI/13/12/2026');

  assert.equal(byBook.get('sk')?.registerCount, 3);
  assert.equal(byBook.get('sk')?.latestRecordedNumber, '061/SK/HGA.PMPI/18.11/2026');
  assert.equal(byBook.get('sk')?.nextAutoNumber, '062/SK/HGA.PMPI/13/12/2026');

  assert.equal(byBook.get('sp')?.registerCount, 36);
  assert.equal(byBook.get('sp')?.latestRecordedNumber, '036/SP/HRGA.PMPI/04.12/2026');
  assert.equal(byBook.get('sp')?.nextAutoNumber, '037/SP/HRGA.PMPI/13/12/2026');

  assert.equal(byBook.get('st')?.registerCount, 11);
  assert.equal(byBook.get('st')?.latestRecordedNumber, '011/ST/HRGA.PMPI/2026');
  assert.equal(byBook.get('st')?.nextAutoNumber, '012/ST/HRGA.PMPI/13/12/2026');

  assert.equal(byBook.get('umum')?.registerCount, 2);
  assert.equal(byBook.get('umum')?.latestRecordedNumber, '002/IN/HGA.PMPI/01.12/2026');
  assert.equal(byBook.get('umum')?.nextAutoNumber, '003/IN/HGA.PMPI/13/12/2026');

  assert.equal(registerEntries.length, 285);
});

test('bundled CSV seed stays 100% in sync with public/nomor-surat/*.csv files', () => {
  for (const book of LETTER_NUMBER_BOOKS) {
    const diskPath = path.resolve(process.cwd(), 'public', 'nomor-surat', book.csvFileName);
    const diskContent = fs.readFileSync(diskPath, 'utf8').trim().replace(/\r\n/g, '\n');
    const bundledContent = DEFAULT_LETTER_NUMBER_REGISTER_CSVS[book.id]
      .trim()
      .replace(/\r\n/g, '\n');
    assert.equal(bundledContent, diskContent, `Seed mismatch for ${book.csvFileName}`);
  }
});

test('buildNextLetterNumberSummaries and buildCombinedLetterNumberLog merge register and document entries accurately', () => {
  const registerEntries: LetterNumberRegisterEntry[] = [
    {
      id: 'reg-1',
      schemaVersion: 1,
      letterBook: 'pkwt',
      category: 'surat-pkwt',
      letterNumber: '045/PKWT-PMPI/XII/2026',
      sequenceNumber: 45,
      letterCode: 'PKWT-PMPI',
      monthToken: 'XII',
      year: 2026,
      letterDate: '2026-12-05',
      recipientName: 'Siti Aminah',
      createdAt: '2026-12-05T08:00:00.000Z',
      updatedAt: '2026-12-05T08:00:00.000Z',
    },
  ];

  const submissions: SubmissionRequest[] = [
    {
      id: 'doc-1',
      documentNumber: 'PMPI-PKWT-20261210-001',
      schemaVersion: 3,
      category: 'surat-pkwt',
      requestDate: '2026-12-10',
      status: 'submitted-locally',
      createdAt: '2026-12-10T08:00:00.000Z',
      updatedAt: '2026-12-10T08:00:00.000Z',
      employee: {
        fullName: 'Rina Kusuma',
        employeeNumber: '151260001',
        position: 'Admin',
        department: 'Operasional',
      },
      details: {
        typeCode: 'PKWT_BARU',
        contractNumber: '046/PKWT-PMPI/XII/2026',
        startDate: '2026-12-10',
        endDate: '2027-06-09',
      },
    },
  ];

  const summaries = buildNextLetterNumberSummaries({
    categories: SAMPLE_CATEGORIES,
    existingDocuments: submissions,
    registerEntries,
    referenceDateIso: '2026-12-11',
  });

  const pkwtSummary = summaries.find((item) => item.bookId === 'pkwt');
  assert.ok(pkwtSummary);
  assert.equal(pkwtSummary.highestSequence, 46);
  assert.equal(pkwtSummary.latestRecordedNumber, '046/PKWT-PMPI/XII/2026');
  assert.equal(pkwtSummary.nextAutoNumber, '047/PKWT-PMPI/XII/2026');
  assert.equal(pkwtSummary.registerCount, 1);
  assert.equal(pkwtSummary.documentCount, 1);

  const combined = buildCombinedLetterNumberLog({
    registerEntries,
    submissions,
    categoryLabelMap: new Map([
      ['surat-pkwt', 'Surat PKWT'],
      ['sk-kerja', 'SK Kerja'],
    ]),
  });

  assert.equal(combined.length, 2);
  assert.equal(combined[0].source, 'document');
  assert.equal(combined[0].letterNumber, '046/PKWT-PMPI/XII/2026');
  assert.equal(combined[1].source, 'register');
  assert.equal(combined[1].letterNumber, '045/PKWT-PMPI/XII/2026');
});

test('filterRegisterEntriesByCriteria, filterCombinedLogByCriteria, and countItemsByBook partition all 7 book tabs', () => {
  const entries = loadDefaultCsvLetterNumberRegisters();
  const categoryLabelMap = new Map(SAMPLE_CATEGORIES.map((c) => [c.category, c.label]));

  const allCounts = countItemsByBook(entries, resolveRegisterEntryBook);
  assert.deepEqual(allCounts, {
    pkwt: 102,
    'perjanjian-kerja': 59,
    paklaring: 72,
    sk: 3,
    sp: 36,
    st: 11,
    umum: 2,
  });

  const windaMatches = filterRegisterEntriesByCriteria({
    entries,
    categoryLabelMap,
    query: 'Winda',
  });
  const windaCounts = countItemsByBook(windaMatches, resolveRegisterEntryBook);
  assert.equal(windaCounts.sk, 1);
  assert.equal(windaCounts['perjanjian-kerja'], 0);

  const year2025Matches = filterRegisterEntriesByCriteria({
    entries,
    categoryLabelMap,
    yearFilter: '2025',
  });
  const year2025Counts = countItemsByBook(year2025Matches, resolveRegisterEntryBook);
  assert.equal(year2025Counts.paklaring, 7);
  assert.equal(year2025Counts.pkwt, 0);

  const combined = buildCombinedLetterNumberLog({
    registerEntries: entries,
    submissions: [],
    categoryLabelMap,
  });
  const filteredStCombined = filterCombinedLogByCriteria({
    items: combined,
    bookId: 'st',
  });
  assert.equal(filteredStCombined.length, 11);
});
