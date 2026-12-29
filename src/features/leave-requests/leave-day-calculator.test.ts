import { describe, expect, it } from 'vitest';
import {
  calculateWorkingDays,
  calculateWorkingDaysForDates,
  formatWorkWeekSummary,
  groupConsecutiveDates,
  normalizeSelectedLeaveDates,
} from './leave-day-calculator';

const MON_FRI = [1, 2, 3, 4, 5];

describe('calculateWorkingDays', () => {
  it('menghitung tanggal yang sama pada hari kerja sebagai 1 hari kerja', () => {
    // 2026-12-09 adalah Rabu
    const result = calculateWorkingDays({
      startDate: '2026-12-09',
      endDate: '2026-12-09',
      workWeek: MON_FRI,
      holidays: [],
    });

    expect(result).toEqual({
      valid: true,
      totalCalendarDays: 1,
      workingDays: 1,
      weekendDays: 0,
      holidayDays: 0,
    });
  });

  it('menghitung tanggal yang sama pada akhir pekan sebagai 0 hari kerja', () => {
    // 2026-12-12 adalah Sabtu
    const result = calculateWorkingDays({
      startDate: '2026-12-12',
      endDate: '2026-12-12',
      workWeek: MON_FRI,
      holidays: [],
    });

    expect(result).toEqual({
      valid: true,
      totalCalendarDays: 1,
      workingDays: 0,
      weekendDays: 1,
      holidayDays: 0,
    });
  });

  it('menolak rentang tanggal terbalik dan format tanggal tidak valid', () => {
    const reversed = calculateWorkingDays({
      startDate: '2026-12-15',
      endDate: '2026-12-10',
      workWeek: MON_FRI,
      holidays: [],
    });
    expect(reversed.valid).toBe(false);
    expect(reversed.error).toBeTruthy();

    const invalid = calculateWorkingDays({
      startDate: '2026-02-30',
      endDate: '2026-03-02',
      workWeek: MON_FRI,
      holidays: [],
    });
    expect(invalid.valid).toBe(false);
  });

  it('mengecualikan akhir pekan dan hari libur perusahaan tanpa menghitung ganda libur di akhir pekan', () => {
    // 2026-12-11 (Jum) s.d. 2026-12-15 (Sel) = 5 hari kalender (2 akhir pekan: 12 & 13)
    const result = calculateWorkingDays({
      startDate: '2026-12-11',
      endDate: '2026-12-15',
      workWeek: MON_FRI,
      holidays: ['2026-12-14', '2026-12-13'], // Senin libur + Minggu libur
    });

    expect(result).toEqual({
      valid: true,
      totalCalendarDays: 5,
      workingDays: 2,
      weekendDays: 2,
      holidayDays: 1,
    });
  });

  it('menangani tahun kabisat dan pergantian tahun dengan akurat', () => {
    // 2024-02-28 (Rab) s.d. 2024-03-01 (Jum) -> 3 hari kerja termasuk 29 Feb
    const leap = calculateWorkingDays({
      startDate: '2024-02-28',
      endDate: '2024-03-01',
      workWeek: MON_FRI,
      holidays: [],
    });
    expect(leap.workingDays).toBe(3);
    expect(leap.totalCalendarDays).toBe(3);

    // 2026-12-30 (Rab) s.d. 2027-01-04 (Sen) -> 6 hari kalender (Rab, Kam, Jum, Sab, Min, Sen)
    const crossYear = calculateWorkingDays({
      startDate: '2026-12-30',
      endDate: '2027-01-04',
      workWeek: MON_FRI,
      holidays: ['2027-01-01'],
    });
    expect(crossYear).toEqual({
      valid: true,
      totalCalendarDays: 6,
      workingDays: 3,
      weekendDays: 2,
      holidayDays: 1,
    });
  });

  it('mendukung konfigurasi 6 hari kerja (Senin-Sabtu) dan memformat ringkasannya', () => {
    const monSat = [1, 2, 3, 4, 5, 6];
    const result = calculateWorkingDays({
      startDate: '2026-12-12', // Sabtu
      endDate: '2026-12-13',   // Minggu
      workWeek: monSat,
      holidays: [],
    });
    expect(result.workingDays).toBe(1);
    expect(result.weekendDays).toBe(1);

    expect(formatWorkWeekSummary(MON_FRI)).toBe('Senin–Jumat');
    expect(formatWorkWeekSummary(monSat)).toBe('Senin–Sabtu');
  });
});

describe('flexible leaveDates helpers', () => {
  it('menormalisasi, mengurutkan, dan menghapus duplikat tanggal valid', () => {
    expect(
      normalizeSelectedLeaveDates([
        '2026-12-27',
        '2026-12-24',
        '',
        '2026-12-25',
        '2026-12-24',
        '2026-02-30',
      ]),
    ).toEqual(['2026-12-24', '2026-12-25', '2026-12-27']);
  });

  it('mengelompokkan tanggal berurutan menjadi s/d dan memisahkan tanggal loncat', () => {
    expect(groupConsecutiveDates(['2026-12-24'])).toEqual([
      {
        startDate: '2026-12-24',
        endDate: '2026-12-24',
        days: 1,
        isSingleDay: true,
      },
    ]);

    expect(
      groupConsecutiveDates(['2026-12-27', '2026-12-24', '2026-12-25']),
    ).toEqual([
      {
        startDate: '2026-12-24',
        endDate: '2026-12-25',
        days: 2,
        isSingleDay: false,
      },
      {
        startDate: '2026-12-27',
        endDate: '2026-12-27',
        days: 1,
        isSingleDay: true,
      },
    ]);

    // Cross-month & cross-year consecutive grouping
    expect(groupConsecutiveDates(['2026-12-31', '2027-01-01', '2027-01-03'])).toEqual([
      {
        startDate: '2026-12-31',
        endDate: '2027-01-01',
        days: 2,
        isSingleDay: false,
      },
      {
        startDate: '2027-01-03',
        endDate: '2027-01-03',
        days: 1,
        isSingleDay: true,
      },
    ]);
  });

  it('calculateWorkingDaysForDates hanya menghitung tanggal terpilih tanpa ikut menghitung hari loncatan', () => {
    // 2026-12-24 (Kam), 2026-12-25 (Jum, libur), 2026-12-27 (Min), 2026-12-28 (Sen)
    // Hari 2026-12-26 (Sab) TIDAK dipilih sehingga tidak masuk hitungan
    const result = calculateWorkingDaysForDates(
      ['2026-12-24', '2026-12-25', '2026-12-27', '2026-12-28'],
      MON_FRI,
      ['2026-12-25'],
    );
    expect(result).toEqual({
      valid: true,
      totalCalendarDays: 4,
      workingDays: 2,
      weekendDays: 1,
      holidayDays: 1,
    });

    // Tanpa libur: 2026-12-24 (Kam), 2026-12-25 (Jum), 2026-12-28 (Sen) -> 3 hari kerja, 26 & 27 dilewati
    const jumpedWorking = calculateWorkingDaysForDates(
      ['2026-12-24', '2026-12-25', '2026-12-28'],
      MON_FRI,
      [],
    );
    expect(jumpedWorking).toEqual({
      valid: true,
      totalCalendarDays: 3,
      workingDays: 3,
      weekendDays: 0,
      holidayDays: 0,
    });
  });

  it('calculateWorkingDaysForDates mengembalikan invalid jika belum ada tanggal valid', () => {
    const empty = calculateWorkingDaysForDates([''], MON_FRI, []);
    expect(empty.valid).toBe(false);
    expect(empty.totalCalendarDays).toBe(0);
    expect(empty.workingDays).toBe(0);
  });
});
