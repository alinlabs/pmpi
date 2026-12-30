import assert from 'node:assert/strict';
import test from 'node:test';
import jobRolesJson from '../../data/json/job-roles.json';
import submissionCatalog from '../../data/json/submission-types.json';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { SubmissionCategory, SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import { buildInitialDocumentValues } from '../../pages/dokumen/document-form-helpers';
import {
  buildBulkCandidatePayloads,
  buildBulkEmployeeFormValues,
  buildBulkSequentialValues,
  createEmptyBulkCandidateEntry,
  formatBulkStartingLetterPreview,
  supportsBulkEmployeeSelection,
} from './bulk-document-builder';
import { getDefaultLetterNumberFormatSettings } from './letter-number-format-settings';

function getCatalog(category: SubmissionCategory): SubmissionCategoryCatalogItem {
  const found = (submissionCatalog.items as SubmissionCategoryCatalogItem[]).find(
    (item) => item.category === category,
  );
  assert.ok(found, `Missing catalog item for ${category}`);
  return found;
}

type EmployeeV4 = Extract<EmployeeRecord, { schemaVersion: 4 }>;

function makeEmployee(idx: number, overrides: Partial<EmployeeV4> = {}): EmployeeRecord {
  return {
    id: `emp-${idx}`,
    schemaVersion: 4,
    employeeCode: `PMPI-00${idx}`,
    nationalId: `337401010190000${idx}`,
    fullName: `KARYAWAN UJI ${idx}`,
    position: `Staff Operasional ${idx}`,
    department: 'Operasional',
    employmentStatus: 'kontrak',
    isActive: true,
    joinDate: `2026-0${Math.min(idx, 9)}-10`,
    employmentStartDate: '2026-12-01',
    employmentEndDate: '2027-05-31',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('supportsBulkEmployeeSelection covers all 28 employee categories and routes checklist-interview to candidates', () => {
  const all = submissionCatalog.items as SubmissionCategoryCatalogItem[];
  assert.equal(all.length, 28);
  for (const cat of all) {
    assert.equal(
      supportsBulkEmployeeSelection(cat.category),
      cat.category !== 'checklist-interview',
    );
  }
});

test('buildBulkSequentialValues increments both automatic and custom starting sequences without collisions', () => {
  const catalog = getCatalog('surat-pkwt');
  const baseValues = buildInitialDocumentValues(catalog);
  const autoParts = {
    seq: '004',
    code: 'PKWT/HGA.PMPI',
    day: '14',
    includeDate: true,
    dateFormat: 'dd' as const,
    month: '12',
    year: '2026',
    separator: '/' as const,
  };

  const autoFirst = buildBulkSequentialValues({
    category: 'surat-pkwt',
    itemValues: baseValues,
    baseValues,
    baseAutoParts: autoParts,
    itemAutoParts: autoParts,
    index: 0,
  });
  const autoThird = buildBulkSequentialValues({
    category: 'surat-pkwt',
    itemValues: baseValues,
    baseValues,
    baseAutoParts: autoParts,
    itemAutoParts: autoParts,
    index: 2,
  });

  assert.equal(autoFirst.values.letterNoSeq, '004');
  assert.equal(autoThird.values.letterNoSeq, '006');

  const customValues = {
    ...baseValues,
    letterNoSeq: '050',
    letterNoCode: 'PKWT/HRGA-PMPI',
  };
  const preview = formatBulkStartingLetterPreview({
    category: 'surat-pkwt',
    baseValues: customValues,
    autoLetterParts: autoParts,
    count: 3,
  });

  assert.deepEqual(preview, {
    first: '050/PKWT/HRGA-PMPI/14/12/2026',
    last: '052/PKWT/HRGA-PMPI/14/12/2026',
  });
});

test('buildBulkCandidatePayloads builds sequential PKWT documents and per-employee dates from database', () => {
  const catalog = getCatalog('surat-pkwt');
  const baseValues = buildInitialDocumentValues(catalog);
  const employees = [
    makeEmployee(1, {
      fullName: 'AHMAD FAUZI',
      employmentStartDate: '2026-12-05',
      employmentEndDate: '2027-06-04',
    }),
    makeEmployee(2, {
      fullName: 'BUDI SANTOSO',
      employmentStartDate: '2026-12-10',
      employmentEndDate: '2027-03-09',
    }),
  ];

  const result = buildBulkCandidatePayloads({
    categoryCatalog: catalog,
    baseValues,
    employees,
    targetStatus: 'submitted-locally',
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
    todayIso: '2026-12-14',
    formatSettings: getDefaultLetterNumberFormatSettings(),
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].payload.employee.fullName, 'Ahmad Fauzi');
  assert.equal(result.items[1].payload.employee.fullName, 'Budi Santoso');
  assert.equal(result.items[0].payload.category, 'surat-pkwt');
  assert.equal(result.items[1].payload.category, 'surat-pkwt');

  const d0 = result.items[0].payload.details as { contractNumber?: string; startDate: string; endDate: string };
  const d1 = result.items[1].payload.details as { contractNumber?: string; startDate: string; endDate: string };

  assert.equal(d0.startDate, '2026-12-05');
  assert.equal(d0.endDate, '2027-06-04');
  assert.equal(d1.startDate, '2026-12-10');
  assert.equal(d1.endDate, '2027-03-09');
  assert.match(d0.contractNumber ?? '', /^001\//);
  assert.match(d1.contractNumber ?? '', /^002\//);
});

test('buildBulkCandidatePayloads preserves employee identity in izin-sakit hr-only bulk mode', () => {
  const catalog = getCatalog('izin-sakit');
  const baseValues = buildInitialDocumentValues(catalog);
  baseValues.izinSakitApprovalMode = 'hr-only';
  baseValues.requestDate = '2026-12-14';

  const employees = [
    makeEmployee(1, { fullName: 'CITRA LESTARI' }),
    makeEmployee(2, { fullName: 'DEWI ANGGRAINI' }),
  ];

  const result = buildBulkCandidatePayloads({
    categoryCatalog: catalog,
    baseValues,
    employees,
    targetStatus: 'submitted-locally',
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
    todayIso: '2026-12-14',
    formatSettings: getDefaultLetterNumberFormatSettings(),
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].payload.employee.fullName, 'Citra Lestari');
  assert.equal(result.items[1].payload.employee.fullName, 'Dewi Anggraini');
  assert.equal((result.items[0].payload.details as { approvalMode?: string }).approvalMode, 'hr-only');
});

test('buildBulkCandidatePayloads validates and generates multiple candidate records for checklist-interview', () => {
  const catalog = getCatalog('checklist-interview');
  const baseValues = buildInitialDocumentValues(catalog);
  baseValues.requestDate = '2026-12-14';

  const invalidResult = buildBulkCandidatePayloads({
    categoryCatalog: catalog,
    baseValues,
    employees: [],
    candidateEntries: [createEmptyBulkCandidateEntry('row-1')],
    targetStatus: 'submitted-locally',
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
    todayIso: '2026-12-14',
  });

  assert.equal(invalidResult.ok, false);
  if (!invalidResult.ok) {
    assert.ok(invalidResult.candidateErrors['row-1']?.fullName);
    assert.ok(invalidResult.candidateErrors['row-1']?.position);
    assert.ok(invalidResult.candidateErrors['row-1']?.department);
  }

  const validResult = buildBulkCandidatePayloads({
    categoryCatalog: catalog,
    baseValues,
    employees: [],
    candidateEntries: [
      {
        id: 'row-1',
        fullName: 'ANDI PRATAMA',
        position: 'Admin Gudang',
        department: 'Operasional',
        employeeNumber: '081234567890',
      },
      {
        id: 'row-2',
        fullName: 'RINA KUSUMA',
        position: 'Finance Staff',
        department: 'Finance',
        employeeNumber: '081298765432',
      },
    ],
    targetStatus: 'submitted-locally',
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
    todayIso: '2026-12-14',
  });

  assert.equal(validResult.ok, true);
  if (!validResult.ok) return;

  assert.equal(validResult.items.length, 2);
  assert.equal(validResult.items[0].payload.employee.fullName, 'Andi Pratama');
  assert.equal(validResult.items[1].payload.employee.fullName, 'Rina Kusuma');
});

test('buildBulkEmployeeFormValues calculates PB Kompensasi per employee when not custom-overridden', () => {
  const catalog = getCatalog('pb-kompensasi');
  const baseValues = buildInitialDocumentValues(catalog);
  const emp = makeEmployee(1, {
    employmentStartDate: '2026-01-01',
    employmentEndDate: '2026-12-31',
  });

  const populated = buildBulkEmployeeFormValues({
    categoryCatalog: catalog,
    baseValues,
    employee: emp,
    todayIso: '2026-12-14',
    preserveCustomCompensation: false,
  });

  assert.equal(populated.joinDate, '2026-01-01');
  assert.equal(populated.effectiveDate, '2026-12-31');
  assert.equal(populated.compensationAmount, '1.200.000');
});

test('buildBulkCandidatePayloads creates draft-status payloads when Buat Draft is triggered', () => {
  const catalog = getCatalog('pakta-integritas');
  const baseValues = buildInitialDocumentValues(catalog);
  baseValues.effectiveDate = '2026-12-14';
  const employees = [
    makeEmployee(1, { fullName: 'AHMAD FAUZI' }),
    makeEmployee(2, { fullName: 'BUDI SANTOSO' }),
  ];

  const result = buildBulkCandidatePayloads({
    categoryCatalog: catalog,
    baseValues,
    employees,
    targetStatus: 'draft',
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
    todayIso: '2026-12-14',
    formatSettings: getDefaultLetterNumberFormatSettings(),
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].payload.status, 'draft');
  assert.equal(result.items[1].payload.status, 'draft');
});

test('buildBulkEmployeeFormValues resolves direct supervisor automatically for teguran, offering, attendance forms, and surat peringatan without leaking across employees', () => {
  const jobRoles = jobRolesJson.items as JobRole[];
  const spvHrga = makeEmployee(1, {
    id: 'emp-spv-hrga',
    fullName: 'MARIA DINI PRASETIO',
    position: 'SPV HRGA',
    department: 'HRGA',
  });
  const hrStaff = makeEmployee(2, {
    id: 'emp-hr-staff',
    fullName: 'ANDI PRATAMA',
    position: 'HR Personnel Staff',
    department: 'HRGA',
  });
  const director = makeEmployee(3, {
    id: 'emp-director',
    fullName: 'FERRY DWICAHYA KSATRIA',
    position: 'Director',
    department: 'Direksi',
  });
  const allEmployees = [spvHrga, hrStaff, director];

  const teguranCatalog = getCatalog('surat-teguran');
  const teguranForStaff = buildBulkEmployeeFormValues({
    categoryCatalog: teguranCatalog,
    baseValues: {
      ...buildInitialDocumentValues(teguranCatalog),
      directSupervisor: 'Sisa Lama',
    },
    employee: hrStaff,
    todayIso: '2026-12-15',
    allEmployees,
    jobRoles,
  });
  assert.equal(teguranForStaff.directSupervisor, 'HRGA SPV');

  const teguranForDirector = buildBulkEmployeeFormValues({
    categoryCatalog: teguranCatalog,
    baseValues: {
      ...buildInitialDocumentValues(teguranCatalog),
      directSupervisor: 'HRGA SPV',
    },
    employee: director,
    todayIso: '2026-12-15',
    allEmployees,
    jobRoles,
  });
  assert.equal(teguranForDirector.directSupervisor, '');

  const offeringCatalog = getCatalog('surat-offering');
  const offeringForStaff = buildBulkEmployeeFormValues({
    categoryCatalog: offeringCatalog,
    baseValues: buildInitialDocumentValues(offeringCatalog),
    employee: hrStaff,
    todayIso: '2026-12-15',
    allEmployees,
    jobRoles,
  });
  assert.equal(offeringForStaff.directSupervisor, 'HRGA SPV');

  for (const cat of ['permohonan-cuti', 'izin-masuk-terlambat', 'izin-keluar'] as const) {
    const catalog = getCatalog(cat);
    const populated = buildBulkEmployeeFormValues({
      categoryCatalog: catalog,
      baseValues: buildInitialDocumentValues(catalog),
      employee: hrStaff,
      todayIso: '2026-12-15',
      allEmployees,
      jobRoles,
    });
    assert.equal(populated.supervisorName, 'Maria Dini Prasetio');
  }

  const spCatalog = getCatalog('surat-peringatan');
  const spForStaff = buildBulkEmployeeFormValues({
    categoryCatalog: spCatalog,
    baseValues: buildInitialDocumentValues(spCatalog),
    employee: hrStaff,
    todayIso: '2026-12-15',
    allEmployees,
    jobRoles,
  });
  assert.equal(spForStaff.requesterName, 'Maria Dini Prasetio');
});

