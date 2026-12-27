import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  calculateBilingualTenure,
  calculatePbCompensation,
  formatDateZeroPaddedId,
  formatLegalDateSentenceParts,
  formatLegalDateTitleCaseParts,
  formatRupiahWithTerbilang,
  generateHrgaOfficialLetterNumber,
  numberToEnglishWords,
  numberToIndonesianWords,
  parseRupiahAmount,
  translateReasonToEnglish,
} from './hrga-legal-helpers';

test('numberToIndonesianWords and numberToEnglishWords convert numbers cleanly', () => {
  assert.equal(numberToIndonesianWords(0), 'Nol');
  assert.equal(numberToIndonesianWords(16), 'Enam Belas');
  assert.equal(numberToIndonesianWords(2026), 'Dua Ribu Dua Puluh Enam');
  assert.equal(numberToIndonesianWords(100_000), 'Seratus Ribu');
  assert.equal(numberToEnglishWords(4), 'Four');
  assert.equal(numberToEnglishWords(12), 'Twelve');
  assert.equal(numberToEnglishWords(21), 'Twenty-One');
});

test('formatDateZeroPaddedId, formatLegalDateSentenceParts, and formatLegalDateTitleCaseParts format PMPI legal dates', () => {
  assert.equal(formatDateZeroPaddedId('2026-12-07'), '07 Desember 2026');
  const pbDate = formatLegalDateSentenceParts('2026-11-16');
  assert.deepEqual(pbDate, {
    dayUpper: 'SENIN',
    dateWordsUpper: 'ENAM BELAS',
    monthUpper: 'NOVEMBER',
    yearWordsUpper: 'DUA RIBU DUA PULUH ENAM',
  });

  const ndaDate = formatLegalDateTitleCaseParts('2026-11-18');
  assert.deepEqual(ndaDate, {
    dayTitle: 'Rabu',
    dateWordsTitle: 'Delapan Belas',
    monthTitle: 'November',
    yearWordsTitle: 'Dua Ribu Dua Puluh Enam',
  });
});

test('parseRupiahAmount and formatRupiahWithTerbilang format Indonesian currency with terbilang', () => {
  assert.equal(parseRupiahAmount('Rp 100.000'), 100_000);
  assert.equal(parseRupiahAmount('100000'), 100_000);
  assert.equal(parseRupiahAmount(''), null);
  assert.equal(
    formatRupiahWithTerbilang(100_000),
    'Rp. 100.000,- (Seratus Ribu Rupiah)',
  );
});

test('calculatePbCompensation computes Rp 100.000 per month from contract dates', () => {
  const sixMonths = calculatePbCompensation('2026-01-01', '2026-06-30');
  assert.equal(sixMonths.valid, true);
  assert.equal(sixMonths.months, 6);
  assert.equal(sixMonths.amount, 600_000);
  assert.equal(sixMonths.formattedInput, '600.000');
  assert.equal(
    sixMonths.formattedWithTerbilang,
    'Rp. 600.000,- (Enam Ratus Ribu Rupiah)',
  );

  const eighteenMonths = calculatePbCompensation('2025-07-01', '2026-12-31');
  assert.equal(eighteenMonths.valid, true);
  assert.equal(eighteenMonths.months, 18);
  assert.equal(eighteenMonths.amount, 1_800_000);
  assert.equal(eighteenMonths.formattedInput, '1.800.000');

  const partialMonth = calculatePbCompensation('2026-01-10', '2026-07-20');
  assert.equal(partialMonth.valid, true);
  assert.equal(partialMonth.months, 6);
  assert.ok(partialMonth.remainingDays > 0);
  assert.equal(partialMonth.amount, 600_000);

  const inverted = calculatePbCompensation('2026-06-30', '2026-01-01');
  assert.equal(inverted.valid, false);
  assert.equal(calculatePbCompensation('', '2026-06-30').valid, false);
});

test('generateHrgaOfficialLetterNumber matches official PMPI formats for each HRGA category', () => {
  assert.equal(
    generateHrgaOfficialLetterNumber('surat-pkwt', '2026-12-07', 'PMPI-PKWT-20261207-099'),
    '099/PKWT-PMPI/XII/2026',
  );
  assert.equal(
    generateHrgaOfficialLetterNumber('surat-offering', '2026-11-20', 'PMPI-OFF-20261120-033'),
    '033/PK/HGA.PMPI/20.11/2026',
  );
  assert.equal(
    generateHrgaOfficialLetterNumber('pb-kompensasi', '2026-11-16', 'PMPI-PBK-20261116-023'),
    '023/PK/HGA.PMPI/16.11/2026',
  );
  assert.equal(
    generateHrgaOfficialLetterNumber('surat-phk', '2026-12-23', 'PMPI-PHK-20261223-058'),
    '058/PK/HGA.PMPI/23.12/2026',
  );
  assert.equal(
    generateHrgaOfficialLetterNumber('surat-referensi', '2026-12-03', 'PMPI-REF-20261203-071'),
    '071/SK/HRGA.PMPI/03.12/2026',
  );
  assert.equal(
    generateHrgaOfficialLetterNumber('sk-kerja', '2026-12-04', 'PMPI-SKK-20261204-072'),
    '072/SK/HRGA.PMPI/04.12/2026',
  );
  assert.equal(
    generateHrgaOfficialLetterNumber('perjanjian-kerahasiaan', '2026-11-18', 'PMPI-NDA-20261118-025'),
    '025/PK/HGA.PMPI/18.11/2026',
  );
  assert.equal(
    generateHrgaOfficialLetterNumber('surat-teguran', '2026-12-09', 'PMPI-STG-20261209-004'),
    '004/ST/HRGA.PMPI/09.12/2026',
  );
  assert.equal(
    generateHrgaOfficialLetterNumber('surat-umum', '2026-12-10', 'PMPI-UM-20261210-019'),
    '019/IN/HGA.PMPI/10.12/2026',
  );
});

test('calculateBilingualTenure and translateReasonToEnglish compute bilingual HRGA values', () => {
  const fourMonths = calculateBilingualTenure('2026-08-03', '2026-12-03');
  assert.equal(fourMonths.valid, true);
  assert.equal(fourMonths.idLabel, '0 Tahun 4 Bulan');
  assert.equal(fourMonths.enLabel, 'No Year Four Months');

  const oneYearOneMonth = calculateBilingualTenure('2025-01-01', '2026-02-01');
  assert.equal(oneYearOneMonth.idLabel, '1 Tahun 1 Bulan');
  assert.equal(oneYearOneMonth.enLabel, 'One Year One Month');

  assert.equal(translateReasonToEnglish('Habis Kontrak'), 'End Contract');
  assert.equal(translateReasonToEnglish('Mengundurkan Diri'), 'Resignation');
  assert.equal(translateReasonToEnglish('Habis Kontrak', 'Mutual End'), 'Mutual End');
});

