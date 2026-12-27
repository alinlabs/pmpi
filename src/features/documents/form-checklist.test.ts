import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  buildDefaultFormChecklistItems,
  countCheckedFormChecklistItems,
  FORM_CHECKLIST_ITEMS,
  mergeFormChecklistItems,
  summarizeFormChecklistItems,
} from './form-checklist';

test('FORM_CHECKLIST_ITEMS memiliki 13 dokumen wajib dalam urutan standar HRGA', () => {
  assert.equal(FORM_CHECKLIST_ITEMS.length, 13);
  assert.deepEqual(
    FORM_CHECKLIST_ITEMS.map((item) => item.label),
    [
      'Surat Lamaran Kerja',
      'CV (Curriculum Vitae)',
      'Ijazah Terakhir',
      'Transkrip Nilai',
      'KTP',
      'NPWP',
      'Kartu Keluarga',
      'Rekening Mandiri',
      'Kartu BPJS TK',
      'Kartu BPJS Kesehatan',
      'Sertifikasi Pelatihan',
      'Sertifikasi Keahlian',
      'Surat Pengalaman Kerja',
    ],
  );
});

test('buildDefaultFormChecklistItems membuat 13 item tidak tercentang dengan keterangan kosong', () => {
  const items = buildDefaultFormChecklistItems();
  assert.equal(items.length, 13);
  assert.equal(items.every((item) => item.checked === false), true);
  assert.equal(items.every((item) => item.note === ''), true);
});

test('mergeFormChecklistItems menjaga urutan kanonik dan mempertahankan status centang serta keterangan', () => {
  const merged = mergeFormChecklistItems([
    { code: 'ktp', checked: true, note: 'Fotokopi warna' },
    { code: 'npwp', checked: true, note: 'Ada' },
  ]);

  assert.equal(merged.length, 13);
  assert.equal(merged[0].code, 'surat_lamaran_kerja');
  assert.equal(merged[0].checked, false);
  assert.equal(merged[4].code, 'ktp');
  assert.equal(merged[4].checked, true);
  assert.equal(merged[4].note, 'Fotokopi warna');
  assert.equal(merged[5].code, 'npwp');
  assert.equal(merged[5].checked, true);
  assert.equal(merged[5].note, 'Ada');

  assert.deepEqual(countCheckedFormChecklistItems(merged), {
    checkedCount: 2,
    totalCount: 13,
  });
  assert.equal(summarizeFormChecklistItems(merged), '2 / 13 dokumen lengkap');
});
