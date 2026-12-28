import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCompactLeaveDatesLabel,
  formatIndonesianWeekdayRange,
  formatLeaveExecutionDateText,
  formatLeaveExecutionWeekdayText,
  formatNominalTaliAsih,
  formatPersonNameOrDots,
  formatUmumCityDateLine,
  formatUmumDateOrDots,
  formatWorkingDaysWithWords,
  getOfficialUmumFormMeta,
  isPermohonanCutiPaidLeaveActive,
  resolveEffectiveLeaveDates,
  resolveIzinSakitApprovalMode,
  resolveIzinSakitFlags,
  resolveSpLevelNumber,
  resolveTaliAsihCheckedAttachments,
  UMUM_OFFICIAL_FORM_META,
} from './umum-form-helpers';

test('UMUM_OFFICIAL_FORM_META covers all 12 Dokumen Umum categories with official PMPI-HRD codes', () => {
  const categories = [
    'permohonan-cuti',
    'izin-masuk-terlambat',
    'izin-keluar',
    'izin-sakit',
    'izin-tidak-masuk-kerja',
    'pengajuan-tali-asih',
    'lupa-absen',
    'dispensasi-karyawan',
    'surat-perintah',
    'permohonan-tenaga-kerja',
    'mutasi-demosi',
    'surat-peringatan',
  ] as const;

  for (const cat of categories) {
    const meta = getOfficialUmumFormMeta(cat);
    assert.ok(meta, `Missing official form meta for ${cat}`);
    assert.match(meta.formCode, /^PMPI-HRD-FRM-01-0(?:0[1-9]|1[01])$/);
    assert.ok(meta.officialTitle.length > 5);
  }
  assert.equal(Object.keys(UMUM_OFFICIAL_FORM_META).length, 12);
});

test('date, weekday, and working-days formatters produce clean Indonesian official labels and dot fallbacks', () => {
  assert.equal(formatUmumDateOrDots('2026-12-07'), '07 Desember 2026');
  assert.equal(formatUmumDateOrDots(''), '..............................');

  assert.equal(formatUmumCityDateLine('Jakarta', '2026-12-07'), 'Jakarta, 07 Desember 2026');
  assert.equal(formatUmumCityDateLine('Jakarta', ''), 'Jakarta, ....................................');

  assert.equal(formatIndonesianWeekdayRange('2026-12-07', '2026-12-07'), 'Senin');
  assert.equal(formatIndonesianWeekdayRange('2026-12-07', '2026-12-09'), 'Senin s/d Rabu');
  assert.equal(formatIndonesianWeekdayRange('', ''), '..............................');

  assert.equal(formatWorkingDaysWithWords(3), '3 ( tiga )');
  assert.equal(formatWorkingDaysWithWords(0), '..... ( .............. )');

  assert.equal(formatPersonNameOrDots('BUDI SANTOSO'), 'Budi Santoso');
  assert.equal(formatPersonNameOrDots(''), '....................................');
});

test('formatNominalTaliAsih converts numeric strings to formatted Rupiah with terbilang and preserves prose', () => {
  assert.equal(
    formatNominalTaliAsih('500000'),
    'Rp 500.000,- (Lima Ratus Ribu Rupiah)',
  );
  assert.equal(
    formatNominalTaliAsih('Rp 750.000,- sesuai kebijakan'),
    'Rp 750.000,- sesuai kebijakan',
  );
  assert.equal(formatNominalTaliAsih(''), 'Mengikuti ketentuan perusahaan');
});

test('resolveTaliAsihCheckedAttachments infers checkboxes from explicit array, attachmentNote keywords, and subtype fallback', () => {
  const explicit = resolveTaliAsihCheckedAttachments({
    typeCode: 'TALI_ASIH_PERNIKAHAN',
    attachedDocs: ['KK', 'SURAT_NIKAH'],
  });
  assert.equal(explicit.has('KK'), true);
  assert.equal(explicit.has('SURAT_NIKAH'), true);
  assert.equal(explicit.has('AKTA_KELAHIRAN'), false);

  const byNote = resolveTaliAsihCheckedAttachments({
    attachmentNote: 'Fotokopi Kartu Keluarga dan Surat Kematian',
  });
  assert.equal(byNote.has('KK'), true);
  assert.equal(byNote.has('SURAT_KEMATIAN'), true);

  const fallbackBirth = resolveTaliAsihCheckedAttachments({
    typeCode: 'TALI_ASIH_KELAHIRAN',
  });
  assert.equal(fallbackBirth.has('KK'), true);
  assert.equal(fallbackBirth.has('AKTA_KELAHIRAN'), true);
});

test('resolveIzinSakitFlags and resolveSpLevelNumber resolve checkboxes and SP tingkat accurately', () => {
  assert.deepEqual(resolveIzinSakitFlags({ typeCode: 'SAKIT_SURAT_DOKTER' }), {
    hasDoctorNote: true,
    isInpatient: false,
  });
  assert.deepEqual(
    resolveIzinSakitFlags({
      typeCode: 'SAKIT_SURAT_DOKTER',
      hasDoctorNote: false,
      isInpatient: true,
    }),
    { hasDoctorNote: false, isInpatient: true },
  );

  assert.equal(resolveSpLevelNumber('SP_1'), '1 (Pertama)');
  assert.equal(resolveSpLevelNumber('SP_2'), '2 (Kedua)');
  assert.equal(resolveSpLevelNumber('SP_3'), '3 (Ketiga / Terakhir)');
  assert.equal(resolveSpLevelNumber('UNKNOWN'), '.....');
});

test('resolveIzinSakitApprovalMode defaults to with-supervisor and recognizes hr-only', () => {
  assert.equal(resolveIzinSakitApprovalMode(undefined), 'with-supervisor');
  assert.equal(resolveIzinSakitApprovalMode(null), 'with-supervisor');
  assert.equal(resolveIzinSakitApprovalMode('with-supervisor'), 'with-supervisor');
  assert.equal(resolveIzinSakitApprovalMode('hr-only'), 'hr-only');
});

test('formatLeaveExecutionDateText omits "dari tgl" for 1-day leave and keeps range for multi-day leave', () => {
  assert.equal(
    formatLeaveExecutionDateText('2026-12-21', '2026-12-21'),
    '21 Desember 2026',
  );
  assert.equal(
    formatLeaveExecutionDateText('2026-12-07', '2026-12-07', { format: 'display' }),
    '7 Desember 2026',
  );
  assert.equal(
    formatLeaveExecutionDateText('2026-12-21', ''),
    '21 Desember 2026',
  );
  assert.equal(
    formatLeaveExecutionDateText('2026-12-20', '2026-12-22'),
    'dari tgl 20 Desember 2026  s/d tgl. 22 Desember 2026',
  );
  assert.equal(
    formatLeaveExecutionDateText('', ''),
    'dari tgl. ...............  s/d tgl. ...............',
  );
});

test('isPermohonanCutiPaidLeaveActive only treats CUTI_PENTING as paid leave (distinct from CUTI_TAHUNAN)', () => {
  assert.equal(isPermohonanCutiPaidLeaveActive('CUTI_TAHUNAN'), false);
  assert.equal(isPermohonanCutiPaidLeaveActive('CUTI-TAHUNAN'), false);
  assert.equal(isPermohonanCutiPaidLeaveActive('CUTI_PENTING'), true);
  assert.equal(isPermohonanCutiPaidLeaveActive('CUTI_KHUSUS'), false);
  assert.equal(isPermohonanCutiPaidLeaveActive(''), false);
});

test('resolveEffectiveLeaveDates and formatLeaveExecutionDateText support single, consecutive, jumped, cross-month, and cross-year leaveDates', () => {
  assert.deepEqual(
    resolveEffectiveLeaveDates({
      startDate: '2026-12-20',
      endDate: '2026-12-22',
    }),
    ['2026-12-20', '2026-12-21', '2026-12-22'],
  );
  assert.deepEqual(
    resolveEffectiveLeaveDates({
      startDate: '2026-12-24',
      endDate: '2026-12-27',
      leaveDates: ['2026-12-27', '2026-12-24', '2026-12-25'],
    }),
    ['2026-12-24', '2026-12-25', '2026-12-27'],
  );

  // Single day via leaveDates
  assert.equal(
    formatLeaveExecutionDateText('2026-12-03', '2026-12-03', {
      leaveDates: ['2026-12-03'],
    }),
    '03 Desember 2026',
  );

  // Single consecutive range: official vs compact
  assert.equal(
    formatLeaveExecutionDateText('2026-12-24', '2026-12-25', {
      leaveDates: ['2026-12-24', '2026-12-25'],
    }),
    'dari tgl 24 Desember 2026  s/d tgl. 25 Desember 2026',
  );
  assert.equal(
    formatLeaveExecutionDateText('2026-12-24', '2026-12-25', {
      leaveDates: ['2026-12-24', '2026-12-25'],
      compactSingleRange: true,
    }),
    '24 s/d 25 Desember 2026',
  );

  // 24-25 & 27 (same month)
  assert.equal(
    formatLeaveExecutionDateText('2026-12-24', '2026-12-27', {
      leaveDates: ['2026-12-24', '2026-12-25', '2026-12-27'],
    }),
    '24 s/d 25 & 27 Desember 2026',
  );
  assert.equal(
    formatLeaveExecutionDateText('2026-12-03', '2026-12-07', {
      leaveDates: ['2026-12-03', '2026-12-04', '2026-12-07'],
      format: 'display',
    }),
    '3 s/d 4 & 7 Desember 2026',
  );

  // 3 segments same month
  assert.equal(
    formatLeaveExecutionDateText('2026-12-21', '2026-12-27', {
      leaveDates: ['2026-12-21', '2026-12-24', '2026-12-25', '2026-12-27'],
    }),
    '21, 24 s/d 25 & 27 Desember 2026',
  );

  // Cross-month same year
  assert.equal(
    formatLeaveExecutionDateText('2026-11-30', '2026-12-04', {
      leaveDates: ['2026-11-30', '2026-12-01', '2026-12-04'],
    }),
    '30 November s/d 01 Desember & 04 Desember 2026',
  );

  // Cross-year
  assert.equal(
    formatLeaveExecutionDateText('2026-12-30', '2027-01-02', {
      leaveDates: ['2026-12-30', '2026-12-31', '2027-01-02'],
    }),
    '30 s/d 31 Desember 2026 & 02 Januari 2027',
  );

  // Compact list label & weekday labels
  assert.equal(
    formatCompactLeaveDatesLabel({
      startDate: '2026-12-24',
      endDate: '2026-12-24',
      leaveDates: ['2026-12-24'],
    }),
    '24 Desember 2026',
  );
  assert.equal(
    formatCompactLeaveDatesLabel({
      startDate: '2026-12-24',
      endDate: '2026-12-27',
      leaveDates: ['2026-12-24', '2026-12-25', '2026-12-27'],
    }),
    '24 s/d 25 & 27 Desember 2026',
  );
  assert.equal(
    formatLeaveExecutionWeekdayText({
      startDate: '2026-12-24',
      endDate: '2026-12-27',
      leaveDates: ['2026-12-24', '2026-12-25', '2026-12-27'],
    }),
    'Kamis s/d Jumat & Minggu',
  );
});
