import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { LetterNumberRegisterEntry } from '../../data/schemas/letter-number-register-schema';
import type { StorageLike } from '../../lib/storage';
import {
  computeAutoLetterNumberParts,
  formatOfficialLetterNumber,
  parseOfficialLetterNumber,
} from './hrga-letter-number';
import {
  buildLetterBookFormatPattern,
  countCustomizedBookFormats,
  getDefaultLetterNumberFormatSettings,
  LETTER_NUMBER_FORMATS_STORAGE_KEY,
  loadLetterNumberFormatSettings,
  resetAllLetterNumberFormatSettings,
  resetBookFormatSetting,
  resolveEffectiveBookFormat,
  updateAllBookFormatSettings,
  updateBookFormatSettings,
} from './letter-number-format-settings';
import { buildNextLetterNumberSummaries } from './letter-number-register-service';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('loadLetterNumberFormatSettings safely falls back to defaults and migrates legacy dd.mm / dateSeparator entries', () => {
  const storage = createMemoryStorage();
  const initial = loadLetterNumberFormatSettings(storage);
  assert.equal(countCustomizedBookFormats(initial), 0);
  assert.deepEqual(resolveEffectiveBookFormat('pkwt', initial), {
    code: 'PKWT-PMPI',
    includeDate: false,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'roman',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  });
  assert.deepEqual(resolveEffectiveBookFormat('perjanjian-kerja', initial), {
    code: 'PK/HGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  });

  // Legacy stored format with monthFormat: 'dd.mm' & obsolete minStartSequence migrates cleanly
  storage.setItem(
    LETTER_NUMBER_FORMATS_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      updatedAt: '2026-12-10T00:00:00.000Z',
      books: {
        pkwt: {
          code: 'PKWT-LEG',
          monthFormat: 'dd.mm',
          seqPadding: 4,
          minStartSequence: 10,
          resetYearly: true,
        },
      },
    }),
  );
  const migrated = loadLetterNumberFormatSettings(storage);
  assert.deepEqual(resolveEffectiveBookFormat('pkwt', migrated), {
    code: 'PKWT-LEG',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 4,
    resetYearly: true,
  });

  storage.setItem(LETTER_NUMBER_FORMATS_STORAGE_KEY, '{invalid-json');
  const malformed = loadLetterNumberFormatSettings(storage);
  assert.equal(countCustomizedBookFormats(malformed), 0);
});

test('updateBookFormatSettings, updateAllBookFormatSettings, and reset helpers persist dateFormat, separator & yearFormat overrides cleanly', () => {
  const storage = createMemoryStorage();
  const fixedNow = () => new Date('2026-12-13T04:00:00.000Z');

  const updated = updateBookFormatSettings(
    'pkwt',
    {
      code: 'PKWT-OPS',
      includeDate: true,
      dateFormat: 'roman',
      separator: '-',
      monthFormat: 'mm',
      yearFormat: 'YY',
      seqPadding: 4,
      resetYearly: false,
    },
    { storage, now: fixedNow },
  );

  assert.equal(countCustomizedBookFormats(updated), 1);
  assert.deepEqual(resolveEffectiveBookFormat('pkwt', updated), {
    code: 'PKWT-OPS',
    includeDate: true,
    dateFormat: 'roman',
    separator: '-',
    monthFormat: 'mm',
    yearFormat: 'YY',
    seqPadding: 4,
    resetYearly: false,
  });

  const reloaded = loadLetterNumberFormatSettings(storage);
  assert.equal(reloaded.books.pkwt?.code, 'PKWT-OPS');
  assert.equal(reloaded.books.pkwt?.includeDate, true);
  assert.equal(reloaded.books.pkwt?.dateFormat, 'roman');
  assert.equal(reloaded.books.pkwt?.separator, '-');
  assert.equal(reloaded.books.pkwt?.monthFormat, 'mm');
  assert.equal(reloaded.books.pkwt?.yearFormat, 'YY');
  assert.equal(reloaded.books.pkwt?.seqPadding, 4);
  assert.equal(reloaded.books.pkwt?.resetYearly, false);

  const afterSingleReset = resetBookFormatSetting('pkwt', { storage, now: fixedNow });
  assert.equal(countCustomizedBookFormats(afterSingleReset), 0);

  const defaults = getDefaultLetterNumberFormatSettings();
  const allUpdated = updateAllBookFormatSettings(
    {
      pkwt: { ...resolveEffectiveBookFormat('pkwt', defaults), code: 'PKWT-NEW' },
      'perjanjian-kerja': resolveEffectiveBookFormat('perjanjian-kerja', defaults),
      paklaring: resolveEffectiveBookFormat('paklaring', defaults),
      sk: { ...resolveEffectiveBookFormat('sk', defaults), separator: '.', yearFormat: 'YY' },
      sp: resolveEffectiveBookFormat('sp', defaults),
      st: resolveEffectiveBookFormat('st', defaults),
      umum: resolveEffectiveBookFormat('umum', defaults),
    },
    { storage, now: fixedNow },
  );
  assert.equal(countCustomizedBookFormats(allUpdated), 2);

  const resetAll = resetAllLetterNumberFormatSettings({ storage, now: fixedNow });
  assert.equal(countCustomizedBookFormats(resetAll), 0);
});

test('computeAutoLetterNumberParts and buildNextLetterNumberSummaries respect unified separator (- / .), yearFormat (YY / YYYY), and yearly reset parity', () => {
  const storage = createMemoryStorage();
  const settings = updateBookFormatSettings(
    'pkwt',
    {
      code: 'PKWT-CABANG',
      includeDate: false,
      dateFormat: 'dd',
      separator: '-',
      monthFormat: 'mm',
      yearFormat: 'YY',
      seqPadding: 4,
      resetYearly: false,
    },
    { storage },
  );

  const registerEntries: LetterNumberRegisterEntry[] = [
    {
      id: 'reg-2025-150',
      schemaVersion: 1,
      letterBook: 'pkwt',
      category: 'surat-pkwt',
      letterNumber: '150/PKWT-PMPI/XII/2025',
      sequenceNumber: 150,
      letterCode: 'PKWT-PMPI',
      monthToken: 'XII',
      year: 2025,
      createdAt: '2025-12-20T00:00:00.000Z',
      updatedAt: '2025-12-20T00:00:00.000Z',
    },
  ];

  const autoParts = computeAutoLetterNumberParts({
    category: 'surat-pkwt',
    dateIso: '2026-09-14',
    registerEntries,
    formatSettings: settings,
  });

  assert.deepEqual(autoParts, {
    seq: '0151',
    code: 'PKWT-CABANG',
    day: '14',
    includeDate: false,
    dateFormat: 'dd',
    month: '09',
    year: '26',
    separator: '-',
  });
  assert.equal(formatOfficialLetterNumber(autoParts), '0151-PKWT-CABANG-09-26');
  assert.deepEqual(parseOfficialLetterNumber('0151-PKWT-CABANG-09-26'), {
    seq: '0151',
    code: 'PKWT-CABANG',
    includeDate: false,
    month: '09',
    year: '26',
    separator: '-',
  });

  // Check dot separator + includeDate + Roman day & Roman month + 2-digit year
  const dotRomanSettings = updateBookFormatSettings(
    'umum',
    {
      code: 'IN/HGA.JKT',
      includeDate: true,
      dateFormat: 'roman',
      separator: '.',
      monthFormat: 'roman',
      yearFormat: 'YY',
      seqPadding: 2,
      resetYearly: true,
    },
    { storage },
  );
  // Check normal single-digit day format ('d') on SK book
  const skNormalDaySettings = updateBookFormatSettings(
    'sk',
    {
      code: 'SK/HGA.PMPI',
      includeDate: true,
      dateFormat: 'd',
      separator: '/',
      monthFormat: 'mm',
      yearFormat: 'YYYY',
      seqPadding: 3,
      resetYearly: true,
    },
    { storage },
  );
  const summaries = buildNextLetterNumberSummaries({
    existingDocuments: [],
    registerEntries: [
      ...registerEntries,
      {
        id: 'reg-umum-2026',
        schemaVersion: 1,
        letterBook: 'umum',
        category: 'surat-umum',
        letterNumber: '030/IN/HGA.JKT/10/IX/2026',
        sequenceNumber: 30,
        letterCode: 'IN/HGA.JKT',
        monthToken: '10/IX',
        year: 2026,
        createdAt: '2026-09-10T00:00:00.000Z',
        updatedAt: '2026-09-10T00:00:00.000Z',
      },
    ],
    referenceDateIso: '2026-09-04',
    formatSettings: skNormalDaySettings,
  });

  const pkwtSummary = summaries.find((s) => s.bookId === 'pkwt');
  const umumSummary = summaries.find((s) => s.bookId === 'umum');
  const skSummary = summaries.find((s) => s.bookId === 'sk');
  assert.equal(pkwtSummary?.nextAutoNumber, '0151-PKWT-CABANG-09-26');
  assert.equal(pkwtSummary?.isCustomized, true);
  // Day 4 in Roman is IV
  assert.equal(umumSummary?.nextAutoNumber, '31.IN/HGA.JKT.IV.IX.26');
  assert.equal(umumSummary?.dateFormat, 'roman');
  assert.equal(umumSummary?.highestSequence, 30);
  assert.equal(umumSummary?.defaultCode, 'IN/HGA.JKT');
  // Day 4 in Normal ('d') is '4' without leading zero
  assert.equal(skSummary?.nextAutoNumber, '001/SK/HGA.PMPI/4/09/2026');
  assert.equal(skSummary?.dateFormat, 'd');
  assert.equal(dotRomanSettings.books.umum?.dateFormat, 'roman');
});

test('buildLetterBookFormatPattern renders unified separator (/, ., -), dateFormat (XX / X / ROM), and 4/2 digit year patterns', () => {
  assert.equal(
    buildLetterBookFormatPattern({
      code: 'PKWT-PMPI',
      includeDate: false,
      dateFormat: 'roman',
      separator: '/',
      monthFormat: 'roman',
      yearFormat: 'YYYY',
    }),
    'XX/PKWT-PMPI/XX/XXXX',
  );
  assert.equal(
    buildLetterBookFormatPattern({
      code: 'PK/HGA.PMPI',
      includeDate: true,
      dateFormat: 'dd',
      separator: '.',
      monthFormat: 'mm',
      yearFormat: 'YYYY',
    }),
    'XX.PK/HGA.PMPI.XX.XX.XXXX',
  );
  assert.equal(
    buildLetterBookFormatPattern({
      code: 'PK/HGA.PMPI',
      includeDate: true,
      dateFormat: 'd',
      separator: '-',
      monthFormat: 'mm',
      yearFormat: 'YY',
    }),
    'XX-PK/HGA.PMPI-X-XX-XX',
  );
  assert.equal(
    buildLetterBookFormatPattern({
      code: 'PKWT-PMPI',
      includeDate: true,
      dateFormat: 'roman',
      separator: '/',
      monthFormat: 'roman',
      yearFormat: 'YYYY',
    }),
    'XX/PKWT-PMPI/ROM/XX/XXXX',
  );
  assert.equal(
    buildLetterBookFormatPattern({
      code: '  IN/HGA.PMPI  ',
      includeDate: false,
      separator: '-',
      monthFormat: 'mm',
      yearFormat: 'YY',
    }),
    'XX-IN/HGA.PMPI-XX-XX',
  );
});
