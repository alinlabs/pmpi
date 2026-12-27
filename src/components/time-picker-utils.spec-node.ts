import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_TIME_QUICK_PRESETS,
  TIME_HOURS_24,
  TIME_MINUTES_60,
  clampTimeToRange,
  formatTimeParts,
  getCurrentLocalTime24,
  isHourDisabled,
  isMinuteDisabledForHour,
  isTimeDisabled,
  parseManualTimeInput,
  parseTimeParts,
  resolveInitialTimePreview,
  stepWrappedValue,
} from './time-picker-utils';

test('TIME_HOURS_24 dan TIME_MINUTES_60 menyediakan rentang 24 jam penuh (00-23 & 00-59)', () => {
  assert.equal(TIME_HOURS_24.length, 24);
  assert.equal(TIME_HOURS_24[0], '00');
  assert.equal(TIME_HOURS_24[23], '23');
  assert.equal(TIME_MINUTES_60.length, 60);
  assert.equal(TIME_MINUTES_60[0], '00');
  assert.equal(TIME_MINUTES_60[59], '59');
  assert.deepEqual(DEFAULT_TIME_QUICK_PRESETS, ['08:00', '09:00', '12:00', '13:00', '17:00']);
});

test('parseTimeParts dan formatTimeParts memvalidasi format 24 jam HH:MM secara ketat', () => {
  assert.deepEqual(parseTimeParts('08:30'), {
    hour: 8,
    minute: 30,
    hourStr: '08',
    minuteStr: '30',
    formatted: '08:30',
  });
  assert.deepEqual(parseTimeParts('23:59'), {
    hour: 23,
    minute: 59,
    hourStr: '23',
    minuteStr: '59',
    formatted: '23:59',
  });
  assert.equal(parseTimeParts('24:00'), null);
  assert.equal(parseTimeParts('8:30'), null);
  assert.equal(formatTimeParts(0, 5), '00:05');
  assert.equal(formatTimeParts(24, 0), null);
});

test('parseManualTimeInput mendukung berbagai input 24 jam Indonesia dan menolak AM/PM atau jam tidak valid', () => {
  assert.equal(parseManualTimeInput('08:30'), '08:30');
  assert.equal(parseManualTimeInput('8:30'), '08:30');
  assert.equal(parseManualTimeInput('08.30'), '08:30');
  assert.equal(parseManualTimeInput('8.05'), '08:05');
  assert.equal(parseManualTimeInput('14 45'), '14:45');
  assert.equal(parseManualTimeInput('0830'), '08:30');
  assert.equal(parseManualTimeInput('830'), '08:30');
  assert.equal(parseManualTimeInput('17'), '17:00');
  assert.equal(parseManualTimeInput('0'), '00:00');
  assert.equal(parseManualTimeInput('19:15 WIB'), '19:15');

  // Invalid or 12h AM/PM inputs rejected
  assert.equal(parseManualTimeInput('08:30 AM'), null);
  assert.equal(parseManualTimeInput('02:30 PM'), null);
  assert.equal(parseManualTimeInput('24:00'), null);
  assert.equal(parseManualTimeInput('25:10'), null);
  assert.equal(parseManualTimeInput('08:60'), null);
  assert.equal(parseManualTimeInput('9999'), null);
  assert.equal(parseManualTimeInput('abc'), null);
  assert.equal(parseManualTimeInput(''), null);
});

test('isTimeDisabled, isHourDisabled, isMinuteDisabledForHour, dan clampTimeToRange menghormati batas min/max', () => {
  assert.equal(isTimeDisabled('07:59', '08:00', '17:00'), true);
  assert.equal(isTimeDisabled('08:00', '08:00', '17:00'), false);
  assert.equal(isTimeDisabled('17:00', '08:00', '17:00'), false);
  assert.equal(isTimeDisabled('17:01', '08:00', '17:00'), true);

  assert.equal(isHourDisabled(7, '08:30', '17:15'), true);
  assert.equal(isHourDisabled(8, '08:30', '17:15'), false);
  assert.equal(isHourDisabled(17, '08:30', '17:15'), false);
  assert.equal(isHourDisabled(18, '08:30', '17:15'), true);

  assert.equal(isMinuteDisabledForHour(8, 29, '08:30', '17:15'), true);
  assert.equal(isMinuteDisabledForHour(8, 30, '08:30', '17:15'), false);
  assert.equal(isMinuteDisabledForHour(17, 15, '08:30', '17:15'), false);
  assert.equal(isMinuteDisabledForHour(17, 16, '08:30', '17:15'), true);

  assert.equal(clampTimeToRange(7, 0, '08:30', '17:15').formatted, '08:30');
  assert.equal(clampTimeToRange(18, 0, '08:30', '17:15').formatted, '17:15');
});

test('resolveInitialTimePreview, getCurrentLocalTime24, dan stepWrappedValue bekerja deterministik', () => {
  assert.equal(resolveInitialTimePreview('14:25').formatted, '14:25');
  assert.equal(resolveInitialTimePreview('', '08:00').formatted, '08:00');
  assert.equal(resolveInitialTimePreview('', '08:00', '09:30', '17:00').formatted, '09:30');

  const sampleDate = new Date(2026, 11, 15, 21, 7, 0);
  assert.equal(getCurrentLocalTime24(sampleDate), '21:07');

  assert.equal(stepWrappedValue(23, 1, 24), 0);
  assert.equal(stepWrappedValue(0, -1, 24), 23);
  assert.equal(stepWrappedValue(59, 1, 60), 0);
  assert.equal(stepWrappedValue(0, -1, 60), 59);
});
