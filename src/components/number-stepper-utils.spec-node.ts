import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canStepIntegerValue,
  parseIntegerStepperValue,
  sanitizeIntegerStepperInput,
  stepIntegerValue,
} from './number-stepper-utils.ts';

test('stepIntegerValue menaikkan dan menurunkan nilai satu per satu sesuai batas min/max', () => {
  const bounds = { min: 1, max: 60, step: 1 };

  assert.equal(stepIntegerValue('', 1, bounds), '1');
  assert.equal(stepIntegerValue('1', 1, bounds), '2');
  assert.equal(stepIntegerValue('6', 1, bounds), '7');
  assert.equal(stepIntegerValue('6', -1, bounds), '5');
  assert.equal(stepIntegerValue('1', -1, bounds), '1');
  assert.equal(stepIntegerValue('60', 1, bounds), '60');
  assert.equal(stepIntegerValue('65', -1, bounds), '60');
});

test('canStepIntegerValue menonaktifkan tombol minus saat kosong atau di batas minimum dan plus di batas maksimum', () => {
  const bounds = { min: 1, max: 60 };

  assert.equal(canStepIntegerValue('', 1, bounds), true);
  assert.equal(canStepIntegerValue('', -1, bounds), false);
  assert.equal(canStepIntegerValue('1', -1, bounds), false);
  assert.equal(canStepIntegerValue('1', 1, bounds), true);
  assert.equal(canStepIntegerValue('60', 1, bounds), false);
  assert.equal(canStepIntegerValue('60', -1, bounds), true);
});

test('parseIntegerStepperValue dan sanitizeIntegerStepperInput membersihkan karakter non-angka', () => {
  assert.equal(sanitizeIntegerStepperInput('12abc bulan'), '12');
  assert.equal(parseIntegerStepperValue(' 12 '), 12);
  assert.equal(parseIntegerStepperValue(''), null);
  assert.equal(parseIntegerStepperValue('abc'), null);
});
