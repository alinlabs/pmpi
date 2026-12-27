import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildJpgFilename,
  JPG_EXPORT_MIME,
  JPG_EXPORT_QUALITY,
  JPG_EXPORT_SCALE,
} from './jpg-export';

test('buildJpgFilename mengganti ekstensi pdf menjadi jpg untuk dokumen 1 halaman', () => {
  assert.equal(
    buildJpgFilename('Permohonan-Dispensasi-Budi-Santoso-15-12-2026.pdf', 1, 1),
    'Permohonan-Dispensasi-Budi-Santoso-15-12-2026.jpg',
  );
  assert.equal(
    buildJpgFilename('DOKUMEN.PDF', 1, 1),
    'DOKUMEN.jpg',
  );
  assert.equal(buildJpgFilename('   ', 1, 1), 'dokumen.jpg');
});

test('buildJpgFilename menambahkan akhiran nomor halaman untuk dokumen multi-halaman', () => {
  assert.equal(
    buildJpgFilename('Perjanjian-Kerja-PKWT-Budi-Santoso-15-12-2026.pdf', 1, 4),
    'Perjanjian-Kerja-PKWT-Budi-Santoso-15-12-2026-hal-1.jpg',
  );
  assert.equal(
    buildJpgFilename('Perjanjian-Kerja-PKWT-Budi-Santoso-15-12-2026.pdf', 3, 4),
    'Perjanjian-Kerja-PKWT-Budi-Santoso-15-12-2026-hal-3.jpg',
  );
});

test('konfigurasi ekspor JPG memakai kualitas dan skala standar yang terbaca jelas', () => {
  assert.equal(JPG_EXPORT_MIME, 'image/jpeg');
  assert.ok(JPG_EXPORT_SCALE >= 2 && JPG_EXPORT_SCALE <= 2.5);
  assert.ok(JPG_EXPORT_QUALITY >= 0.85 && JPG_EXPORT_QUALITY <= 0.95);
});
