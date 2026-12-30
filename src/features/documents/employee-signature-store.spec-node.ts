import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SIGNATURE_LANDSCAPE_ASPECT_RATIO,
  buildDispensasiDetailTable,
  buildDispensasiReasonDisplayText,
  detectImageDataUrlFormat,
  fitCropIntoAspectBox,
  fitSignatureDimensions,
  formatDispensasiDurationMinutes,
  formatDispensasiTableDate,
  isSafeSignatureDataUrl,
  normalizeEmployeeSignatureKey,
  resolveDispensasiCheckboxState,
  resolveDispensasiIccCheckboxLabel,
  resolveDispensasiTypeHeading,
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

test('resolveDispensasiIccCheckboxLabel omits unused Masuk/Pulang and slash for specific types', () => {
  assert.equal(
    resolveDispensasiIccCheckboxLabel('DISPENSASI_LUPA_ABSEN_PULANG'),
    'Lupa Melakukan Absensi Pulang (ICC)',
  );
  assert.equal(
    resolveDispensasiIccCheckboxLabel('DISPENSASI_LUPA_ABSEN_MASUK'),
    'Lupa Melakukan Absensi Masuk (ICC)',
  );
  assert.equal(
    resolveDispensasiIccCheckboxLabel('DISPENSASI_LUPA_ABSEN'),
    'Lupa Melakukan Absensi Masuk/Pulang (ICC)',
  );
  assert.equal(
    resolveDispensasiIccCheckboxLabel('DISPENSASI_TIDAK_BISA_ABSEN'),
    'Lupa Melakukan Absensi Masuk/Pulang (ICC)',
  );
  assert.equal(
    resolveDispensasiIccCheckboxLabel('DISPENSASI_MANUAL'),
    'Lupa Melakukan Absensi Masuk/Pulang (ICC)',
  );
});

test('resolveDispensasiTypeHeading returns uppercase labels without checkbox text and null for manual', () => {
  assert.equal(
    resolveDispensasiTypeHeading('DISPENSASI_TERLAMBAT_DATANG'),
    'TERLAMBAT MASUK',
  );
  assert.equal(
    resolveDispensasiTypeHeading('DISPENSASI_PULANG_CEPAT'),
    'PULANG CEPAT',
  );
  assert.equal(
    resolveDispensasiTypeHeading('DISPENSASI_LUPA_ABSEN_MASUK'),
    'LUPA PRESENSI MASUK',
  );
  assert.equal(
    resolveDispensasiTypeHeading('DISPENSASI_LUPA_ABSEN_PULANG'),
    'LUPA PRESENSI PULANG',
  );
  assert.equal(
    resolveDispensasiTypeHeading('DISPENSASI_TIDAK_BISA_ABSEN_MASUK'),
    'TIDAK BISA PRESENSI MASUK',
  );
  assert.equal(
    resolveDispensasiTypeHeading('DISPENSASI_TIDAK_BISA_ABSEN_PULANG'),
    'TIDAK BISA PRESENSI PULANG',
  );
  assert.equal(
    resolveDispensasiTypeHeading('DISPENSASI_LUPA_ABSEN'),
    'LUPA ABSENSI MASUK/PULANG',
  );
  assert.equal(
    resolveDispensasiTypeHeading('DISPENSASI_TIDAK_BISA_ABSEN'),
    'TIDAK BISA ABSENSI',
  );
  assert.equal(resolveDispensasiTypeHeading('DISPENSASI_MANUAL'), null);
  assert.equal(resolveDispensasiTypeHeading(null), null);
});

test('formatDispensasiDurationMinutes formats durations cleanly in Indonesian', () => {
  assert.equal(formatDispensasiDurationMinutes(null), '');
  assert.equal(formatDispensasiDurationMinutes(0), '0 menit');
  assert.equal(formatDispensasiDurationMinutes(45), '45 menit');
  assert.equal(formatDispensasiDurationMinutes(60), '60 menit');
  assert.equal(formatDispensasiDurationMinutes(75), '75 menit');
  assert.equal(formatDispensasiDurationMinutes(120), '120 menit');
});

test('formatDispensasiTableDate formats YYYY-MM-DD dates as 01 Jan 2026', () => {
  assert.equal(formatDispensasiTableDate('2026-01-01'), '01 Jan 2026');
  assert.equal(formatDispensasiTableDate('2026-12-29'), '29 Des 2026');
  assert.equal(formatDispensasiTableDate(''), '');
  assert.equal(formatDispensasiTableDate(null), '');
});

test('buildDispensasiDetailTable builds appropriate columns and durations per typeCode', () => {
  const terlambatCols = buildDispensasiDetailTable({
    typeCode: 'DISPENSASI_TERLAMBAT_DATANG',
    date: '2026-01-01',
    actualInTime: '09:15',
    reason: 'Macet di jalan tol.',
    witnessName: 'RINA KURNIA',
  });
  assert.deepEqual(
    terlambatCols.map((c) => c.header),
    ['Tanggal', 'Masuk Tercatat', 'Keterlambatan', 'Keterangan'],
  );
  assert.equal(terlambatCols[0]?.value, '01 Jan 2026');
  assert.equal(terlambatCols[1]?.value, '09.15 WIB');
  assert.equal(terlambatCols[2]?.value, '75 menit');
  assert.equal(terlambatCols[3]?.value, 'Macet di jalan tol.');

  const pulangCepatCols = buildDispensasiDetailTable({
    typeCode: 'DISPENSASI_PULANG_CEPAT',
    date: '2026-12-29',
    actualOutTime: '15:30',
    reason: 'Kontrol dokter.',
  });
  assert.deepEqual(
    pulangCepatCols.map((c) => c.header),
    ['Tanggal', 'Pulang Tercatat', 'Sisa Waktu', 'Keterangan'],
  );
  assert.equal(pulangCepatCols[0]?.value, '29 Des 2026');
  assert.equal(pulangCepatCols[1]?.value, '15.30 WIB');
  assert.equal(pulangCepatCols[2]?.value, '90 menit');
  assert.equal(pulangCepatCols[3]?.value, 'Kontrol dokter.');

  const customScheduleLateCols = buildDispensasiDetailTable({
    typeCode: 'DISPENSASI_TERLAMBAT_DATANG',
    scheduledStartTime: '07:30',
    actualInTime: '09:00',
    reason: 'Shift pagi.',
  });
  assert.equal(customScheduleLateCols[2]?.value, '90 menit');

  const customScheduleEarlyCols = buildDispensasiDetailTable({
    typeCode: 'DISPENSASI_PULANG_CEPAT',
    scheduledEndTime: '16:00',
    actualOutTime: '15:15',
    reason: 'Shift pagi pulang cepat.',
  });
  assert.equal(customScheduleEarlyCols[2]?.value, '45 menit');

  const lupaCols = buildDispensasiDetailTable({
    typeCode: 'DISPENSASI_LUPA_ABSEN',
    date: '2026-05-09',
    actualInTime: '08:00',
    actualOutTime: '17:00',
    reason: 'Lupa tap mesin.',
  });
  assert.deepEqual(
    lupaCols.map((c) => c.header),
    ['Tanggal', 'Jam Masuk', 'Jam Pulang', 'Keterangan'],
  );
  assert.equal(lupaCols[0]?.value, '09 Mei 2026');
  assert.equal(lupaCols[1]?.value, '08.00 WIB');
  assert.equal(lupaCols[2]?.value, '17.00 WIB');

  const lupaMasukCols = buildDispensasiDetailTable({
    typeCode: 'DISPENSASI_LUPA_ABSEN_MASUK',
    date: '2026-02-04',
    actualInTime: '08:05',
    reason: 'Lupa tap masuk.',
  });
  assert.deepEqual(
    lupaMasukCols.map((c) => c.header),
    ['Tanggal', 'Masuk Tercatat', 'Keterangan'],
  );
  assert.equal(lupaMasukCols[0]?.value, '04 Feb 2026');
  assert.equal(lupaMasukCols[1]?.value, '08.05 WIB');

  const tidakBisaPulangCols = buildDispensasiDetailTable({
    typeCode: 'DISPENSASI_TIDAK_BISA_ABSEN_PULANG',
    date: '2026-08-17',
    actualOutTime: '17:02',
    reason: 'Mesin fingerprint error.',
  });
  assert.deepEqual(
    tidakBisaPulangCols.map((c) => c.header),
    ['Tanggal', 'Pulang Tercatat', 'Keterangan'],
  );
  assert.equal(tidakBisaPulangCols[0]?.value, '17 Agu 2026');
  assert.equal(tidakBisaPulangCols[1]?.value, '17.02 WIB');

  const manualCols = buildDispensasiDetailTable({
    typeCode: 'DISPENSASI_MANUAL',
  });
  assert.deepEqual(
    manualCols.map((c) => ({ header: c.header, value: c.value })),
    [
      { header: 'Tanggal', value: '' },
      { header: 'Jam Masuk', value: '' },
      { header: 'Jam Pulang', value: '' },
      { header: 'Keterangan', value: '' },
    ],
  );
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
