import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  buildCalendarGrid,
  clampViewMonth,
  formatDateInputDisplay,
  getYearPageRange,
  isDateDisabled,
  parseManualDateInput,
  resolveCalendarPreviewIso,
  resolveInitialViewMonth,
  shiftViewMonth,
} from './calendar-utils';

test('buildCalendarGrid builds 35 Monday-first cells (5 rows) for standard months and 42 when days spill to week 6', () => {
  // December 2026 starts on Tuesday (index 1 -> 1 leading day + 31 days = 32 -> 5 rows / 35 cells)
  const dec2026 = buildCalendarGrid(2026, 12);
  assert.equal(dec2026.length, 35);
  assert.equal(dec2026[0].iso, '2026-11-30');
  assert.equal(dec2026[0].inCurrentMonth, false);
  assert.equal(dec2026[1].iso, '2026-12-01');
  assert.equal(dec2026[1].inCurrentMonth, true);
  assert.equal(dec2026[31].iso, '2026-12-31');
  assert.equal(dec2026[31].inCurrentMonth, true);
  assert.equal(dec2026[32].iso, '2027-01-01');
  assert.equal(dec2026[32].inCurrentMonth, false);
  assert.equal(dec2026[34].iso, '2027-01-03');

  // November 2026 starts on Sunday (6 leading days + 30 days = 36 -> 6 rows / 42 cells)
  const nov2026 = buildCalendarGrid(2026, 11);
  assert.equal(nov2026.length, 42);
  assert.equal(nov2026[35].iso, '2026-11-30');
  assert.equal(nov2026[35].inCurrentMonth, true);
});

test('buildCalendarGrid handles leap-year February 2024 accurately', () => {
  const feb2024 = buildCalendarGrid(2024, 2);
  assert.equal(feb2024.length, 35);
  const inMonthDays = feb2024.filter((cell) => cell.inCurrentMonth);
  assert.equal(inMonthDays.length, 29);
  assert.equal(inMonthDays[28].iso, '2024-02-29');
});

test('shiftViewMonth and clampViewMonth wrap years cleanly', () => {
  assert.deepEqual(shiftViewMonth({ year: 2026, month: 1 }, -1), {
    year: 2025,
    month: 12,
  });
  assert.deepEqual(shiftViewMonth({ year: 2026, month: 12 }, 1), {
    year: 2027,
    month: 1,
  });
  assert.deepEqual(clampViewMonth(2026, 0), { year: 2025, month: 12 });
});

test('isDateDisabled respects min and max ISO boundaries', () => {
  assert.equal(isDateDisabled('2026-12-09', '2026-12-10', '2026-12-20'), true);
  assert.equal(isDateDisabled('2026-12-10', '2026-12-10', '2026-12-20'), false);
  assert.equal(isDateDisabled('2026-12-20', '2026-12-10', '2026-12-20'), false);
  assert.equal(isDateDisabled('2026-12-21', '2026-12-10', '2026-12-20'), true);
  assert.equal(isDateDisabled('invalid-date'), true);
});

test('getYearPageRange creates contiguous 12-year page containing anchor year', () => {
  const range = getYearPageRange(2026);
  assert.equal(range.years.length, 12);
  assert.equal(range.years.includes(2026), true);
  assert.equal(range.startYear, range.years[0]);
  assert.equal(range.endYear, range.years[11]);
});

test('resolveInitialViewMonth uses value, else min if today precedes min, else today', () => {
  assert.deepEqual(resolveInitialViewMonth('1994-05-12', '2026-12-10'), {
    year: 1994,
    month: 5,
  });
  assert.deepEqual(resolveInitialViewMonth('', '2026-12-10', '2027-02-01'), {
    year: 2027,
    month: 2,
  });
  assert.deepEqual(resolveInitialViewMonth('', '2026-12-10', '2026-11-01'), {
    year: 2026,
    month: 12,
  });
});

test('formatDateInputDisplay formats ISO dates with 2-digit day and full Indonesian month', () => {
  assert.equal(formatDateInputDisplay('2001-01-01'), '01 Januari 2001');
  assert.equal(formatDateInputDisplay('2026-12-09'), '09 Desember 2026');
  assert.equal(formatDateInputDisplay('2026-08-17'), '17 Agustus 2026');
  assert.equal(formatDateInputDisplay(''), '');
  assert.equal(formatDateInputDisplay('invalid'), '');
});

test('parseManualDateInput parses slash, dash, dot, 8-digit, ISO, and Indonesian text formats', () => {
  // Slash formats (6-8+ chars)
  assert.equal(parseManualDateInput('01/01/2001'), '2001-01-01');
  assert.equal(parseManualDateInput('1/1/2001'), '2001-01-01');
  assert.equal(parseManualDateInput('01/1/2001'), '2001-01-01');
  assert.equal(parseManualDateInput('1/01/2001'), '2001-01-01');

  // Dash/stripe formats
  assert.equal(parseManualDateInput('01-01-2001'), '2001-01-01');
  assert.equal(parseManualDateInput('1-1-2001'), '2001-01-01');
  assert.equal(parseManualDateInput('5-12-2026'), '2026-12-05');

  // Dot format
  assert.equal(parseManualDateInput('9.12.2026'), '2026-12-09');

  // 8-digit compact DDMMYYYY
  assert.equal(parseManualDateInput('01012001'), '2001-01-01');
  assert.equal(parseManualDateInput('15081995'), '1995-08-15');
  assert.equal(parseManualDateInput('29022024'), '2024-02-29');

  // Standard Indonesian text format (full & short, any case)
  assert.equal(parseManualDateInput('01 Januari 2001'), '2001-01-01');
  assert.equal(parseManualDateInput('1 januari 2001'), '2001-01-01');
  assert.equal(parseManualDateInput('09 Des 2026'), '2026-12-09');
  assert.equal(parseManualDateInput('17 ags 2026'), '2026-08-17');

  // ISO format
  assert.equal(parseManualDateInput('2001-01-01'), '2001-01-01');

  // Invalid inputs & non-existent calendar dates
  assert.equal(parseManualDateInput(''), null);
  assert.equal(parseManualDateInput('   '), null);
  assert.equal(parseManualDateInput('29/02/2023'), null);
  assert.equal(parseManualDateInput('31/04/2026'), null);
  assert.equal(parseManualDateInput('32/01/2001'), null);
  assert.equal(parseManualDateInput('01/13/2001'), null);
  assert.equal(parseManualDateInput('00012001'), null);
  assert.equal(parseManualDateInput('1899-12-31'), null);
  assert.equal(parseManualDateInput('abc'), null);
});

test('resolveCalendarPreviewIso prioritizes complete manual input, clears on empty, and falls back while typing', () => {
  assert.equal(resolveCalendarPreviewIso('2026-12-01', '15/08/1995'), '1995-08-15');
  assert.equal(resolveCalendarPreviewIso('2026-12-01', '01012001'), '2001-01-01');
  assert.equal(resolveCalendarPreviewIso('2026-12-01', ''), '');
  assert.equal(resolveCalendarPreviewIso('2026-12-01', '   '), '');
  assert.equal(resolveCalendarPreviewIso('2026-12-01', '15/08'), '2026-12-01');
  assert.equal(resolveCalendarPreviewIso('', '15/08'), '');
});


