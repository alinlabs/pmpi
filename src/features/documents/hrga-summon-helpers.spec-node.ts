import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSuratTeguranConfirmationParagraph,
  buildSuratTeguranValidityAndEscalationParagraph,
  DEFAULT_SURAT_TEGURAN_CONFIRMATION_DEADLINE,
  HRGA_SUMMON_TIMING_PRESETS,
  isSuratTeguranCutoffEvaluation,
  resolveHrgaSummonDeadlineText,
  resolveHrgaSummonStatusLabel,
  resolveSuratTeguranConfirmationDeadlineText,
  resolveSuratTeguranConfirmationStatusLabel,
  resolveSuratTeguranEscalationSummary,
  SURAT_TEGURAN_CONFIRMATION_DEADLINE_PRESETS,
  SURAT_TEGURAN_NEXT_CUTOFF_PRESET,
  SURAT_TEGURAN_VALIDITY_PRESETS,
} from './hrga-summon-helpers';

test('resolveHrgaSummonStatusLabel (Surat Peringatan) returns null when summonToHrga is falsy and formats deadline when active', () => {
  assert.equal(resolveHrgaSummonStatusLabel(false), null);
  assert.equal(resolveHrgaSummonStatusLabel(undefined, '1x48 jam dari tanggal terbit surat'), null);
  assert.equal(
    resolveHrgaSummonStatusLabel(true),
    'Wajib menghadap ke kantor bertemu HRGA (sesuai jadwal yang ditentukan HRGA)',
  );
  assert.equal(
    resolveHrgaSummonStatusLabel(true, '  1x48 jam dari tanggal terbit surat  '),
    'Wajib menghadap ke kantor bertemu HRGA (1x48 jam dari tanggal terbit surat)',
  );
  assert.equal(HRGA_SUMMON_TIMING_PRESETS.length, 3);
  assert.equal(resolveHrgaSummonDeadlineText(''), 'Sesuai jadwal yang ditentukan oleh HRGA');
  assert.equal(
    resolveHrgaSummonDeadlineText('Maksimal 2 (dua) hari sejak tanggal terbit surat'),
    'Maksimal 2 (dua) hari sejak tanggal terbit surat',
  );
});

test('Surat Teguran confirmation helpers enforce confirmation to Atasan Langsung & HRGA with deadline', () => {
  assert.ok(SURAT_TEGURAN_CONFIRMATION_DEADLINE_PRESETS.length >= 4);
  assert.equal(
    resolveSuratTeguranConfirmationDeadlineText('', ''),
    DEFAULT_SURAT_TEGURAN_CONFIRMATION_DEADLINE,
  );
  assert.equal(
    resolveSuratTeguranConfirmationDeadlineText('', 'Maksimal 2 hari kerja'),
    'Maksimal 2 hari kerja',
  );
  assert.equal(
    resolveSuratTeguranConfirmationDeadlineText('1x24 jam sejak surat diterima', 'Lama'),
    '1x24 jam sejak surat diterima',
  );

  const labelWithSupervisor = resolveSuratTeguranConfirmationStatusLabel(
    '1x24 jam sejak surat diterima',
    'Manager Logistik',
  );
  assert.equal(
    labelWithSupervisor,
    'Wajib konfirmasi ke Atasan Langsung (Manager Logistik) & HRGA · Tenggat: 1x24 jam sejak surat diterima',
  );

  const paragraphWithSupervisor = buildSuratTeguranConfirmationParagraph({
    confirmationDeadline: '1x24 jam sejak surat diterima',
    directSupervisor: 'Manager Logistik',
  });
  assert.equal(paragraphWithSupervisor.includes('Atasan Langsung (Manager Logistik) serta Bagian HRGA'), true);
  assert.equal(paragraphWithSupervisor.includes('**1x24 jam sejak surat diterima**'), true);

  const paragraphLegacyFallback = buildSuratTeguranConfirmationParagraph({
    confirmationDeadline: '',
    legacyScheduleNote: 'Maksimal Jumat, 18 Des 2026',
  });
  assert.equal(paragraphLegacyFallback.includes('Atasan Langsung serta Bagian HRGA'), true);
  assert.equal(paragraphLegacyFallback.includes('**Maksimal Jumat, 18 Des 2026**'), true);
});

test('buildSuratTeguranValidityAndEscalationParagraph encodes bertempo evaluation and prior-SP progression (SP1 -> SP2)', () => {
  const sp1ToSp2 = buildSuratTeguranValidityAndEscalationParagraph('30 (tiga puluh) hari', 'SP_1');
  assert.equal(sp1ToSp2.includes('bertempo'), true);
  assert.equal(sp1ToSp2.includes('**30 (tiga puluh) hari**'), true);
  assert.equal(sp1ToSp2.includes('Surat Peringatan Pertama (SP 1)'), true);
  assert.equal(sp1ToSp2.includes('Surat Peringatan Kedua (SP 2)'), true);

  const general = buildSuratTeguranValidityAndEscalationParagraph(undefined, '');
  assert.equal(
    general.includes('**periode evaluasi selanjutnya (mulai cutoff bulan depan)**'),
    true,
  );
  assert.equal(general.includes('sudah memiliki SP 1 ditingkatkan menjadi SP 2'), true);

  assert.equal(
    resolveSuratTeguranEscalationSummary('SP_1').includes('SP 2'),
    true,
  );
});

test('buildSuratTeguranValidityAndEscalationParagraph supports next-cutoff evaluation period without rigid day count', () => {
  assert.equal(
    SURAT_TEGURAN_VALIDITY_PRESETS.includes(SURAT_TEGURAN_NEXT_CUTOFF_PRESET),
    true,
  );
  assert.equal(
    isSuratTeguranCutoffEvaluation(SURAT_TEGURAN_NEXT_CUTOFF_PRESET),
    true,
  );
  assert.equal(isSuratTeguranCutoffEvaluation('30 (tiga puluh) hari'), false);

  const cutoffText = buildSuratTeguranValidityAndEscalationParagraph(
    SURAT_TEGURAN_NEXT_CUTOFF_PRESET,
    'NONE',
  );
  assert.equal(
    cutoffText.includes('**periode evaluasi selanjutnya (mulai cutoff bulan depan)**'),
    true,
  );
  assert.equal(cutoffText.includes('masa evaluasi selama'), false);
  assert.equal(cutoffText.includes('Surat Peringatan Pertama (SP 1)'), true);
});

