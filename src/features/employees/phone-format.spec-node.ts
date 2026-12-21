import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractLocalIndonesianPhoneDigits,
  formatIndonesianPhoneDisplay,
  formatLocalIndonesianPhoneInput,
  normalizeIndonesianPhoneToCanonical,
} from './phone-format.ts';

test('extractLocalIndonesianPhoneDigits normalizes +62, 62, 620, and 0 prefixes cleanly', () => {
  assert.equal(extractLocalIndonesianPhoneDigits('81234567890'), '81234567890');
  assert.equal(extractLocalIndonesianPhoneDigits('081234567890'), '81234567890');
  assert.equal(extractLocalIndonesianPhoneDigits('62818818293'), '818818293');
  assert.equal(extractLocalIndonesianPhoneDigits('+62 812-3456-7890'), '81234567890');
  assert.equal(extractLocalIndonesianPhoneDigits('62085882355647'), '85882355647');
  assert.equal(extractLocalIndonesianPhoneDigits(''), '');
  assert.equal(extractLocalIndonesianPhoneDigits('0'), '');
  assert.equal(extractLocalIndonesianPhoneDigits('+62'), '');
});

test('formatLocalIndonesianPhoneInput groups 3 first digits then chunks of 4 digits', () => {
  assert.equal(formatLocalIndonesianPhoneInput(''), '');
  assert.equal(formatLocalIndonesianPhoneInput('81'), '81');
  assert.equal(formatLocalIndonesianPhoneInput('812'), '812');
  assert.equal(formatLocalIndonesianPhoneInput('8123'), '812-3');
  assert.equal(formatLocalIndonesianPhoneInput('62818818293'), '818-8182-93');
  assert.equal(formatLocalIndonesianPhoneInput('081234567890'), '812-3456-7890');
  assert.equal(formatLocalIndonesianPhoneInput('62895636858881'), '895-6368-5888-1');
  assert.equal(
    formatLocalIndonesianPhoneInput('+62 812-3456-7890-1234'),
    '812-3456-7890-1234',
  );
  // Caps at 15 local digits (3 + 4 + 4 + 4)
  assert.equal(
    formatLocalIndonesianPhoneInput('812345678901234999'),
    '812-3456-7890-1234',
  );
});

test('normalizeIndonesianPhoneToCanonical produces 628xxxxx without + or - for CSV/Excel', () => {
  assert.equal(normalizeIndonesianPhoneToCanonical('812-3456-7890'), '6281234567890');
  assert.equal(normalizeIndonesianPhoneToCanonical('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeIndonesianPhoneToCanonical('+62 812-3456-7890'), '6281234567890');
  assert.equal(normalizeIndonesianPhoneToCanonical('62085882355647'), '6285882355647');
  assert.equal(normalizeIndonesianPhoneToCanonical('895-6368-5888-1234'), '62895636858881234');
  assert.equal(normalizeIndonesianPhoneToCanonical(''), '');
  assert.equal(normalizeIndonesianPhoneToCanonical(undefined), '');
  assert.equal(normalizeIndonesianPhoneToCanonical('abc'), 'abc');
});

test('formatIndonesianPhoneDisplay formats canonical and local numbers into +62 8xx-xxxx-xxxx for modal cards', () => {
  assert.equal(formatIndonesianPhoneDisplay('62818818293'), '+62 818-8182-93');
  assert.equal(formatIndonesianPhoneDisplay('6289652358716'), '+62 896-5235-8716');
  assert.equal(formatIndonesianPhoneDisplay('62085882355647'), '+62 858-8235-5647');
  assert.equal(formatIndonesianPhoneDisplay('081234567890'), '+62 812-3456-7890');
  assert.equal(formatIndonesianPhoneDisplay('812-3456-7890'), '+62 812-3456-7890');
  assert.equal(formatIndonesianPhoneDisplay(''), '');
  assert.equal(formatIndonesianPhoneDisplay(null), '');
});
