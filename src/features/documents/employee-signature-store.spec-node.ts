import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SIGNATURE_LANDSCAPE_ASPECT_RATIO,
  buildDispensasiReasonDisplayText,
  detectImageDataUrlFormat,
  fitCropIntoAspectBox,
  fitSignatureDimensions,
  isSafeSignatureDataUrl,
  normalizeEmployeeSignatureKey,
  resolveDispensasiCheckboxState,
} from './employee-signature-store';

test('normalizeEmployeeSignatureKey prefers non-NIK employee code and falls back to normalized name', () => {
  assert.equal(
    normalizeEmployeeSignatureKey({ employeeCode: 'EMP-001', fullName: 'Budi Santoso' }),
    'code:emp-001',
  );
  assert.equal(
    normalizeEmployeeSignatureKey({ employeeCode: '3201234567890123', fullName: '  Rina   Wijaya ' }),
    'name:rina wijaya',
  );
  assert.equal(
    normalizeEmployeeSignatureKey({ employeeCode: '', fullName: '   ' }),
    null,
  );
});

test('isSafeSignatureDataUrl validates png/jpeg/webp base64 URLs and rejects invalid input', () => {
  assert.equal(isSafeSignatureDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeSignatureDataUrl('data:image/jpeg;base64,/9j/4AAQ='), true);
  assert.equal(isSafeSignatureDataUrl('data:image/webp;base64,UklGRg=='), true);
  assert.equal(isSafeSignatureDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeSignatureDataUrl('https://evil.example/sig.png'), false);
  assert.equal(isSafeSignatureDataUrl(''), false);
});

test('fitSignatureDimensions preserves exact aspect ratio within bounds', () => {
  const wide = fitSignatureDimensions(600, 150, 42, 19);
  assert.equal(Math.round(wide.width * 10) / 10, 42);
  assert.equal(Math.round(wide.height * 10) / 10, 10.5);

  const tall = fitSignatureDimensions(100, 200, 42, 18);
  assert.equal(Math.round(tall.height * 10) / 10, 18);
  assert.equal(Math.round(tall.width * 10) / 10, 9);

  assert.equal(detectImageDataUrlFormat('data:image/png;base64,AAAA'), 'PNG');
  assert.equal(detectImageDataUrlFormat('data:image/jpeg;base64,AAAA'), 'JPEG');
  assert.equal(detectImageDataUrlFormat('data:image/webp;base64,AAAA'), 'WEBP');
});

test('resolveDispensasiCheckboxState maps all dispensasi typeCodes accurately to ICC/LT/LE', () => {
  assert.deepEqual(resolveDispensasiCheckboxState('DISPENSASI_LUPA_ABSEN'), {
    icc: true,
    lt: false,
    le: false,
  });
  assert.deepEqual(resolveDispensasiCheckboxState('DISPENSASI_LUPA_ABSEN_MASUK'), {
    icc: true,
    lt: false,
    le: false,
  });
  assert.deepEqual(resolveDispensasiCheckboxState('DISPENSASI_LUPA_ABSEN_PULANG'), {
    icc: true,
    lt: false,
    le: false,
  });
  assert.deepEqual(resolveDispensasiCheckboxState('DISPENSASI_TIDAK_BISA_ABSEN'), {
    icc: true,
    lt: false,
    le: false,
  });
  assert.deepEqual(resolveDispensasiCheckboxState('DISPENSASI_TERLAMBAT_DATANG'), {
    icc: false,
    lt: true,
    le: false,
  });
  assert.deepEqual(resolveDispensasiCheckboxState('DISPENSASI_PULANG_CEPAT'), {
    icc: false,
    lt: false,
    le: true,
  });
  assert.deepEqual(resolveDispensasiCheckboxState('DISPENSASI_MANUAL'), {
    icc: false,
    lt: false,
    le: false,
  });
});

test('buildDispensasiReasonDisplayText formats reason and compact metadata cleanly', () => {
  assert.equal(
    buildDispensasiReasonDisplayText({
      reason: 'Macet total di tol',
      actualInTime: '08:45',
      actualOutTime: '',
      witnessName: '',
      attachmentNote: '',
    }),
    'Macet total di tol (Jam masuk 08.45 WIB)',
  );
  assert.equal(
    buildDispensasiReasonDisplayText({
      reason: '',
      actualInTime: '',
      actualOutTime: '',
    }),
    '',
  );
});

test('fitCropIntoAspectBox auto-crops wide, square, and tall signatures into centered 4:3 landscape PNG bounds', () => {
  const wide = fitCropIntoAspectBox({
    cropWidth: 600,
    cropHeight: 120,
    maxWidth: 640,
    maxHeight: 480,
    aspectRatio: SIGNATURE_LANDSCAPE_ASPECT_RATIO,
  });
  assert.equal(wide.outWidth, 640);
  assert.equal(wide.outHeight, 480);
  assert.ok(wide.drawWidth <= wide.outWidth);
  assert.ok(wide.drawHeight <= wide.outHeight);
  assert.ok(wide.drawX >= 0 && wide.drawY >= 0);

  const tall = fitCropIntoAspectBox({
    cropWidth: 100,
    cropHeight: 300,
    maxWidth: 640,
    maxHeight: 480,
    aspectRatio: SIGNATURE_LANDSCAPE_ASPECT_RATIO,
  });
  assert.equal(tall.outWidth, 640);
  assert.equal(tall.outHeight, 480);
  assert.ok(tall.drawWidth < tall.drawHeight);
  assert.ok(tall.drawX > 0);
  assert.equal(tall.drawX, Math.round((640 - tall.drawWidth) / 2));

  const smallerBound = fitCropIntoAspectBox({
    cropWidth: 200,
    cropHeight: 200,
    maxWidth: 500,
    maxHeight: 300,
    aspectRatio: SIGNATURE_LANDSCAPE_ASPECT_RATIO,
  });
  assert.equal(smallerBound.outWidth, 400);
  assert.equal(smallerBound.outHeight, 300);
});
