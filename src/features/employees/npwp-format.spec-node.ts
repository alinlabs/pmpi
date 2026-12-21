import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractNpwpDigits,
  formatNpwpDisplay,
  formatNpwpInput,
  normalizeNpwpToCanonical,
} from './npwp-format.ts';

test('formatNpwpInput memformat 15 digit menjadi XX.XXX.XXX.X-XXX.XXX dan 16 digit menjadi XXXX XXXX XXXX XXXX', () => {
  assert.equal(formatNpwpInput(''), '');
  assert.equal(formatNpwpInput('8'), '8');
  assert.equal(formatNpwpInput('838'), '83.8');
  assert.equal(formatNpwpInput('838512'), '83.851.2');
  assert.equal(formatNpwpInput('838512713'), '83.851.271.3');
  assert.equal(formatNpwpInput('838512713044'), '83.851.271.3-044');
  assert.equal(formatNpwpInput('838512713044000'), '83.851.271.3-044.000');

  // Tambah digit ke-16 -> beralih ke XXXX XXXX XXXX XXXX
  assert.equal(formatNpwpInput('8385127130440001'), '8385 1271 3044 0001');
  // Karakter ke-17 diabaikan
  assert.equal(extractNpwpDigits('838512713044000199'), '8385127130440001');
  assert.equal(formatNpwpInput('838512713044000199'), '8385 1271 3044 0001');
});

test('formatNpwpDisplay memformat NPWP 15 dan 16 digit serta menjaga nilai warisan non-standar', () => {
  assert.equal(formatNpwpDisplay('838512713044000'), '83.851.271.3-044.000');
  assert.equal(formatNpwpDisplay('8385127130440001'), '8385 1271 3044 0001');
  assert.equal(formatNpwpDisplay('06107261708600'), '06.107.261.7-086.00');
  assert.equal(formatNpwpDisplay('84.463.576.3-403.000'), '84.463.576.3-403.000');
  assert.equal(formatNpwpDisplay('2'), '2');
  assert.equal(formatNpwpDisplay(''), '');
});

test('normalizeNpwpToCanonical menghapus titik, strip, dan spasi untuk penyimpanan serta unduhan CSV/JSON/Excel', () => {
  assert.equal(normalizeNpwpToCanonical('83.851.271.3-044.000'), '838512713044000');
  assert.equal(normalizeNpwpToCanonical('8385 1271 3044 0001'), '8385127130440001');
  assert.equal(normalizeNpwpToCanonical(' 84.463.576.3–403.000 '), '844635763403000');
  assert.equal(normalizeNpwpToCanonical('2'), '2');
  assert.equal(normalizeNpwpToCanonical('   '), '');
  assert.equal(normalizeNpwpToCanonical(undefined), '');
});
