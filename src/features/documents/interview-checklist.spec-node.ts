import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTERVIEW_CRITERIA_DEFINITIONS,
  INTERVIEW_SECTIONS,
  buildDefaultInterviewCompensationItems,
  buildDefaultInterviewCriteriaItems,
  buildDefaultInterviewHandoverItems,
  calculateInterviewScoreSummary,
  formatInterviewCompensationStatusLabel,
  formatInterviewRecommendationLabel,
  mergeInterviewCompensationItems,
  mergeInterviewCriteriaItems,
  mergeInterviewHandoverItems,
} from './interview-checklist';

test('default interview criteria cover all 4 HR sections cleanly (25 items total)', () => {
  const items = buildDefaultInterviewCriteriaItems();
  assert.equal(items.length, INTERVIEW_CRITERIA_DEFINITIONS.length);
  assert.equal(items.length, 25);

  const bySection = new Map<string, number>();
  for (const item of items) {
    bySection.set(item.section, (bySection.get(item.section) ?? 0) + 1);
    assert.equal(item.score, '');
    assert.equal(item.note, '');
  }

  assert.equal(INTERVIEW_SECTIONS.length, 4);
  assert.equal(bySection.get('A'), 7);
  assert.equal(bySection.get('B'), 5);
  assert.equal(bySection.get('C'), 7);
  assert.equal(bySection.get('D'), 6);
});

test('mergeInterviewCriteriaItems preserves A/B/C scores, upgrades legacy 3/2/1, and clears NA/invalid tokens', () => {
  const merged = mergeInterviewCriteriaItems([
    { code: 'a_career_flow', score: 'A', note: 'Kronologi rapi dan runtut' },
    { code: 'b_motivation_fit', score: '2' as unknown as 'B', note: 'Perlu konfirmasi target 1 tahun' },
    { code: 'c_problem_solving', score: 'NA' as unknown as 'C', note: 'Belum ada studi kasus' },
    { code: 'd_integrity_resilience', score: '9' as unknown as 'A', note: 'Invalid score test' },
  ]);

  assert.equal(merged.find((item) => item.code === 'a_career_flow')?.score, 'A');
  assert.equal(
    merged.find((item) => item.code === 'a_career_flow')?.note,
    'Kronologi rapi dan runtut',
  );
  assert.equal(merged.find((item) => item.code === 'b_motivation_fit')?.score, 'B');
  assert.equal(merged.find((item) => item.code === 'c_problem_solving')?.score, '');
  assert.equal(
    merged.find((item) => item.code === 'd_integrity_resilience')?.score,
    '',
  );
});

test('calculateInterviewScoreSummary computes exact A/B/C counts without N/A', () => {
  const summary = calculateInterviewScoreSummary([
    { score: 'A' },
    { score: 'A' },
    { score: 'B' },
    { score: 'C' },
    { score: '' },
  ]);

  assert.equal(summary.totalCount, 5);
  assert.equal(summary.answeredCount, 4);
  assert.equal(summary.countA, 2);
  assert.equal(summary.countB, 1);
  assert.equal(summary.countC, 1);

  const emptySummary = calculateInterviewScoreSummary([{ score: '' }]);
  assert.equal(emptySummary.answeredCount, 0);
  assert.equal(emptySummary.countA, 0);
});

test('compensation & handover helpers normalize defaults, custom rows, and labels', () => {
  const compDefaults = buildDefaultInterviewCompensationItems();
  assert.equal(compDefaults.length, 6);
  const compMerged = mergeInterviewCompensationItems([
    {
      code: 'comp_expected_salary',
      expectedValue: 'Rp 7.000.000',
      status: 'SESUAI',
      note: 'Masih dalam rentang posisi',
    },
  ]);
  assert.equal(
    compMerged.find((c) => c.code === 'comp_expected_salary')?.expectedValue,
    'Rp 7.000.000',
  );
  assert.equal(
    compMerged.find((c) => c.code === 'comp_expected_salary')?.status,
    'SESUAI',
  );
  assert.equal(formatInterviewCompensationStatusLabel('KLARIFIKASI'), 'Perlu Klarifikasi / Negosiasi');

  const handoverDefaults = buildDefaultInterviewHandoverItems();
  assert.equal(handoverDefaults.length, 6);
  assert.equal(handoverDefaults.every((h) => h.checked), true);

  const customHandover = mergeInterviewHandoverItems([
    { code: 'custom_1', label: 'Konfirmasi kesiapan shift akhir pekan', checked: true, note: 'Penting' },
    { code: 'custom_1', label: 'Duplicate ignored', checked: false },
  ]);
  assert.equal(customHandover.length, 1);
  assert.equal(customHandover[0].note, 'Penting');

  assert.equal(
    formatInterviewRecommendationLabel('RECOMMENDED', true),
    'Direkomendasikan Lanjut',
  );
  assert.equal(formatInterviewRecommendationLabel('', false), 'Belum ditentukan');
});

test('buildInterviewPejabatOptions prioritizes HR/leadership staff, includes active employees only, and matches by name', async () => {
  const { buildInterviewPejabatOptions, findMatchingPejabatOptionId } = await import(
    './interview-checklist'
  );

  const sampleBase = {
    schemaVersion: 4 as const,
    employeeCode: '151250001',
    fingerId: '100',
    nationalId: '3172000000000001',
    birthPlace: 'Jakarta',
    birthDate: '1995-01-01',
    gender: 'Laki-laki' as const,
    religion: 'Islam' as const,
    grade: 'G03',
    whatsappNumber: '081200000000',
    email: 'test@pmpi.local',
    employmentStatus: 'kontrak' as const,
    joinDate: '2026-01-01',
    employmentStartDate: '2026-01-01',
    employmentEndDate: '2026-12-31',
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const options = buildInterviewPejabatOptions([
    {
      ...sampleBase,
      id: 'emp-ops',
      fullName: 'ANDI WIJAYA',
      position: 'Distribution Logistic Staff',
      department: 'Logistic',
    },
    {
      ...sampleBase,
      id: 'emp-hr-staff',
      fullName: 'SITI AMINAH',
      position: 'HR Personnel Staff',
      department: 'HRGA',
    },
    {
      ...sampleBase,
      id: 'emp-inactive',
      fullName: 'BUDI NONAKTIF',
      position: 'GA Staff',
      department: 'HRGA',
      isActive: false,
    },
  ]);

  assert.equal(options.length, 2);
  assert.equal(options[0].id, 'emp-hr-staff');
  assert.equal(options[0].name, 'Siti Aminah');
  assert.equal(options[0].employeeCode, '151250001');
  assert.equal(options[0].position, 'HR Personnel Staff');
  assert.equal(options[0].label.includes('HR Personnel Staff'), true);
  assert.equal(options[1].id, 'emp-ops');
  assert.equal(findMatchingPejabatOptionId(options, 'SITI AMINAH'), 'emp-hr-staff');
  assert.equal(findMatchingPejabatOptionId(options, 'Tidak Ada'), '');
});
