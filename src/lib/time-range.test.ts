import { describe, expect, it } from 'vitest';
import {
  calculateTimeDurationMinutes,
  compareTimeStrings,
  formatDurationMinutesId,
  isValidTimeString,
  parseTimeMinutes,
} from './time-range';

describe('time-range utilities', () => {
  it('memvalidasi format jam HH:MM dengan ketat', () => {
    expect(isValidTimeString('00:00')).toBe(true);
    expect(isValidTimeString('08:30')).toBe(true);
    expect(isValidTimeString('23:59')).toBe(true);
    expect(parseTimeMinutes('09:15')).toBe(555);

    expect(isValidTimeString('24:00')).toBe(false);
    expect(isValidTimeString('25:00')).toBe(false);
    expect(isValidTimeString('12:60')).toBe(false);
    expect(isValidTimeString('9:30')).toBe(false);
    expect(isValidTimeString('')).toBe(false);
  });

  it('membandingkan jam mulai dan selesai secara akurat', () => {
    expect(compareTimeStrings('08:30', '10:00')).toBe(-1);
    expect(compareTimeStrings('10:00', '10:00')).toBe(0);
    expect(compareTimeStrings('14:15', '11:45')).toBe(1);
    expect(compareTimeStrings('25:00', '10:00')).toBeNull();
  });

  it('menghitung durasi menit untuk rentang valid dan menolak rentang terbalik atau sama', () => {
    expect(calculateTimeDurationMinutes('09:00', '11:30')).toEqual({
      valid: true,
      minutes: 150,
    });

    expect(calculateTimeDurationMinutes('13:00', '15:00')).toEqual({
      valid: true,
      minutes: 120,
    });

    const reversed = calculateTimeDurationMinutes('14:00', '12:00');
    expect(reversed.valid).toBe(false);
    expect(reversed.minutes).toBe(0);
    expect(reversed.error).toBeDefined();

    const same = calculateTimeDurationMinutes('10:00', '10:00');
    expect(same.valid).toBe(false);

    const badFormat = calculateTimeDurationMinutes('25:00', '10:00');
    expect(badFormat.valid).toBe(false);
  });

  it('memformat durasi menit ke Bahasa Indonesia yang ringkas', () => {
    expect(formatDurationMinutesId(150)).toBe('2 jam 30 menit');
    expect(formatDurationMinutesId(120)).toBe('2 jam');
    expect(formatDurationMinutesId(45)).toBe('45 menit');
    expect(formatDurationMinutesId(0)).toBe('0 menit');
  });
});
