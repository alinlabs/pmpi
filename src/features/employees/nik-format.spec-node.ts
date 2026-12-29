import assert from 'node:assert/strict';
import test from 'node:test';
import { validateNikInput } from './nik-format.ts';

test('validateNikInput mengizinkan string kosong atau 16 digit angka yang valid', () => {
  assert.equal(validateNikInput(''), undefined);
  assert.equal(validateNikInput('   '), undefined);
  assert.equal(validateNikInput(undefined), undefined);
  assert.equal(validateNikInput('3273011205940099'), undefined);
  assert.equal(validateNikInput(' 3273011205940099 '), undefined);
});

test('validateNikInput menolak NIK kurang dari 16 karakter, lebih dari 16 karakter, atau bukan angka', () => {
  const shortMsg = validateNikInput('3273011205');
  assert.ok(shortMsg);
  assert.match(shortMsg, /kurang dari 16 karakter/i);
  assert.match(shortMsg, /10 karakter/i);

  const longMsg = validateNikInput('32730112059400991');
  assert.ok(longMsg);
  assert.match(longMsg, /lebih dari 16 karakter/i);
  assert.match(longMsg, /17 karakter/i);

  const nonDigitMsg = validateNikInput('32730112059400AB');
  assert.ok(nonDigitMsg);
  assert.match(nonDigitMsg, /16 digit angka/i);
});
