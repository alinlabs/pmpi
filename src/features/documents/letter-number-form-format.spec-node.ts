import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDefaultBookFormat,
  getDefaultLetterNumberFormatSettings,
  resolveEffectiveBookFormat,
} from './letter-number-format-settings';
import {
  applyBookFormatOverrideToSettings,
  clearFormatControlledSegmentOverrides,
  normalizeLocalBookFormatOverride,
} from './letter-number-form-format';

test('applyBookFormatOverrideToSettings replaces only the target book config without mutating base settings', () => {
  const base = getDefaultLetterNumberFormatSettings();
  const override = {
    ...getDefaultBookFormat('st'),
    code: 'ST-OPS/PMPI',
    separator: '-' as const,
    monthFormat: 'roman' as const,
  };

  const merged = applyBookFormatOverrideToSettings(base, 'st', override);

  assert.equal(merged.books.st?.code, 'ST-OPS/PMPI');
  assert.equal(merged.books.st?.separator, '-');
  assert.equal(merged.books.st?.monthFormat, 'roman');
  assert.equal(resolveEffectiveBookFormat('st', base).code, 'ST/HRGA.PMPI');
  assert.equal(resolveEffectiveBookFormat('st', base).separator, '/');
});

test('normalizeLocalBookFormatOverride returns null when candidate matches global book rule', () => {
  const base = getDefaultLetterNumberFormatSettings();
  const globalSt = getDefaultBookFormat('st');
  assert.equal(
    normalizeLocalBookFormatOverride('st', base, { ...globalSt }),
    null,
  );

  const customSt = { ...globalSt, separator: '.' as const };
  assert.deepEqual(
    normalizeLocalBookFormatOverride('st', base, customSt),
    customSt,
  );
});

test('clearFormatControlledSegmentOverrides resets segment format overrides while re-padding numeric sequence', () => {
  const nextConfig = {
    ...getDefaultBookFormat('st'),
    seqPadding: 4,
  };

  const clearedNumeric = clearFormatControlledSegmentOverrides(
    {
      letterNoSeq: '12',
      letterNoCode: 'ST/OLD',
      letterNoDay: '16',
      letterNoIncludeDate: true,
      letterNoDateFormat: 'dd' as const,
      letterNoSeparator: '/' as const,
      letterNoMonth: '12',
      letterNoYear: '2026',
    },
    nextConfig,
  );

  assert.equal(clearedNumeric.letterNoSeq, '0012');
  assert.equal(clearedNumeric.letterNoCode, '');
  assert.equal(clearedNumeric.letterNoDay, '');
  assert.equal(clearedNumeric.letterNoIncludeDate, null);
  assert.equal(clearedNumeric.letterNoDateFormat, '');
  assert.equal(clearedNumeric.letterNoSeparator, '');
  assert.equal(clearedNumeric.letterNoMonth, '');
  assert.equal(clearedNumeric.letterNoYear, '');

  const clearedEmpty = clearFormatControlledSegmentOverrides(
    {
      letterNoSeq: '',
      letterNoCode: 'ST/OLD',
      letterNoDay: '',
      letterNoIncludeDate: null,
      letterNoDateFormat: '',
      letterNoSeparator: '-',
      letterNoMonth: 'XII',
      letterNoYear: '26',
    },
    nextConfig,
  );

  assert.equal(clearedEmpty.letterNoSeq, '');
  assert.equal(clearedEmpty.letterNoCode, '');
  assert.equal(clearedEmpty.letterNoSeparator, '');
});
