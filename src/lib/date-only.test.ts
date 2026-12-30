import { describe, expect, it } from 'vitest';
import {
  addDaysToDateOnly,
  compareDateOnly,
  enumerateDateRange,
  formatDateOnlyId,
  formatDateOnlyIdShort,
  formatDateRangeIdShort,
  getDayOfWeek,
  getTodayDateOnly,
  isLeapYear,
  isValidDateOnly,
  parseDateOnly,
} from './date-only';

describe('date-only utilities', () => {
  it('memvalidasi tanggal kalender termasuk tahun kabisat', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);

    expect(isValidDateOnly('2024-02-29')).toBe(true);
    expect(isValidDateOnly('2026-02-29')).toBe(false);
    expect(isValidDateOnly('2026-13-01')).toBe(false);
    expect(isValidDateOnly('2026-04-31')).toBe(false);
    expect(isValidDateOnly('09-12-2026')).toBe(false);
    expect(parseDateOnly('2026-12-09')).toEqual({ year: 2026, month: 12, day: 9 });
  });

  it('menangani perbandingan, penambahan hari, dan batas bulan/tahun tanpa pergeseran UTC', () => {
    expect(compareDateOnly('2026-12-08', '2026-12-09')).toBe(-1);
    expect(compareDateOnly('2026-12-09', '2026-12-09')).toBe(0);
    expect(compareDateOnly('2026-12-10', '2026-12-09')).toBe(1);

    expect(addDaysToDateOnly('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToDateOnly('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysToDateOnly('2026-02-28', 1)).toBe('2026-03-01');

    // 2026-12-09 is Wednesday (3)
    expect(getDayOfWeek('2026-12-09')).toBe(3);
    expect(enumerateDateRange('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(enumerateDateRange('2026-12-10', '2026-12-09')).toEqual([]);
  });

  it('memformat tanggal Bahasa Indonesia dan membaca hari ini pada zona waktu Asia/Jakarta', () => {
    expect(formatDateOnlyId('2026-12-09')).toBe('9 Desember 2026');
    expect(formatDateOnlyId('2026-01-01')).toBe('1 Januari 2026');
    expect(formatDateOnlyIdShort('2026-12-09')).toBe('9 Des 2026');
    expect(formatDateOnlyIdShort('2026-08-15')).toBe('15 Agu 2026');
    expect(formatDateOnlyIdShort('2026-10-02')).toBe('2 Okt 2026');

    expect(formatDateRangeIdShort('2026-01-15', '2026-06-14')).toBe('15 Jan - 14 Jun 2026');
    expect(formatDateRangeIdShort('2026-06-15', '2027-01-16')).toBe('15 Jun 2026 - 16 Jan 2027');
    expect(formatDateRangeIdShort(undefined, '2027-01-01')).toBe('1 Jan 2027');
    expect(formatDateRangeIdShort('2026-06-15', undefined)).toBe('15 Jun 2026');
    expect(formatDateRangeIdShort(undefined, undefined)).toBe('');

    // 2026-12-08T18:00:00Z is already 2026-12-09 01:00 WIB (UTC+7)
    const utcEvening = new Date('2026-12-08T18:00:00.000Z');
    expect(getTodayDateOnly('Asia/Jakarta', utcEvening)).toBe('2026-12-09');
  });
});
