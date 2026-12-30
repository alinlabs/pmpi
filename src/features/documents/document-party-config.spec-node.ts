import assert from 'node:assert/strict';
import test from 'node:test';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import {
  buildOfficialComboboxOptions,
  getDocumentPartyConfig,
  resolveDefaultOfficialEmployee,
  resolveLegacyOfficialLabel,
  resolveMatchedOfficialEmployee,
  resolveOfficialPartySummary,
} from './document-party-config';

const sampleEmployees: EmployeeRecord[] = [
  {
    id: 'emp-maria',
    schemaVersion: 4,
    employeeCode: '151260020',
    fingerId: '1',
    nationalId: '3578015709970002',
    fullName: 'Maria Dini Prasetio',
    birthPlace: 'Surabaya',
    birthDate: '1997-09-17',
    gender: 'Perempuan',
    religion: 'Katolik',
    grade: 'G09',
    whatsappNumber: '081216503902',
    position: 'SPV HRGA',
    department: 'HRGA',
    employmentStatus: 'kontrak',
    joinDate: '2026-10-12',
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'emp-ferry',
    schemaVersion: 4,
    employeeCode: '151160007',
    fingerId: '151160007',
    nationalId: '2',
    fullName: 'Ferry Dwicahya Ksatria',
    birthPlace: 'Jakarta',
    birthDate: '1991-07-27',
    gender: 'Laki-laki',
    religion: 'Buddha',
    grade: 'G18',
    position: 'Director',
    department: 'Direksi',
    employmentStatus: 'tetap',
    joinDate: '2016-01-01',
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'emp-hendra',
    schemaVersion: 4,
    employeeCode: '151200011',
    fingerId: '11',
    nationalId: '3172000000000011',
    fullName: 'Hendra Gunawan',
    birthPlace: 'Jakarta',
    birthDate: '1990-01-10',
    gender: 'Laki-laki',
    religion: 'Islam',
    grade: 'G12',
    whatsappNumber: '081211112222',
    position: 'Manager Operasional',
    department: 'Operasional',
    employmentStatus: 'tetap',
    joinDate: '2020-01-10',
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const emptyOfficialFields = {
  representativeEmployeeNumber: '',
  representativeName: '',
  representativeTitle: '',
  signerName: '',
  signerTitle: '',
  issuerName: '',
  issuerTitle: '',
  requesterName: '',
};

test('getDocumentPartyConfig assigns Tertuju & Pengirim for surat-teguran and distinct official roles across categories', () => {
  const teguran = getDocumentPartyConfig('surat-teguran');
  assert.equal(teguran.mode, 'representative');
  assert.equal(teguran.cardTitle, 'Tertuju & Pengirim');
  assert.equal(teguran.targetLabel, 'Tertuju');
  assert.equal(teguran.officialLabel, 'Pembuat');
  assert.equal(teguran.officialRequired, false);

  const pkwt = getDocumentPartyConfig('surat-pkwt');
  assert.equal(pkwt.mode, 'representative');
  assert.equal(pkwt.cardTitle, 'Nama Pekerja / Kandidat');

  const offering = getDocumentPartyConfig('surat-offering');
  assert.equal(offering.mode, 'signer');
  assert.equal(offering.cardTitle, 'Identitas Kandidat');
  assert.equal(offering.targetLabel, 'Nama Lengkap Kandidat');
  assert.equal(offering.defaultOfficialName, 'Ferry Dwicahya Ksatria');

  const perintah = getDocumentPartyConfig('surat-perintah');
  assert.equal(perintah.mode, 'issuer');
  assert.equal(perintah.officialRequired, true);

  const peringatan = getDocumentPartyConfig('surat-peringatan');
  assert.equal(peringatan.mode, 'none');
  assert.equal(peringatan.cardTitle, 'Data Karyawan Tertuju');
  assert.equal(peringatan.officialRequired, false);

  const interview = getDocumentPartyConfig('checklist-interview');
  assert.equal(interview.mode, 'interview-dual');
  assert.equal(interview.cardTitle, 'Kandidat & Pejabat HR');

  const cuti = getDocumentPartyConfig('permohonan-cuti');
  assert.equal(cuti.mode, 'none');
});

test('resolveOfficialPartySummary resolves default and picked pejabat details without manual inputs', () => {
  const defaultTeguran = resolveOfficialPartySummary({
    category: 'surat-teguran',
    employees: sampleEmployees,
    selectedOfficialId: '',
    values: emptyOfficialFields,
  });
  assert.ok(defaultTeguran);
  assert.equal(defaultTeguran.isDefaultApplied, true);
  assert.equal(defaultTeguran.name, 'Maria Dini Prasetio');
  assert.equal(defaultTeguran.title, 'HRGA SPV');
  assert.equal(defaultTeguran.department, 'HRGA');
  assert.equal(defaultTeguran.employeeNumber, '151260020 / 3578015709970002');

  const pickedTeguran = resolveOfficialPartySummary({
    category: 'surat-teguran',
    employees: sampleEmployees,
    selectedOfficialId: 'emp-hendra',
    values: {
      ...emptyOfficialFields,
      representativeEmployeeNumber: '151200011',
      representativeName: 'Hendra Gunawan',
      representativeTitle: 'Manager Operasional',
    },
  });
  assert.ok(pickedTeguran);
  assert.equal(pickedTeguran.isDefaultApplied, false);
  assert.equal(pickedTeguran.name, 'Hendra Gunawan');
  assert.equal(pickedTeguran.title, 'Manager Operasional');
  assert.equal(pickedTeguran.department, 'Operasional');

  const defaultOffering = resolveOfficialPartySummary({
    category: 'surat-offering',
    employees: sampleEmployees,
    selectedOfficialId: '',
    values: emptyOfficialFields,
  });
  assert.ok(defaultOffering);
  assert.equal(defaultOffering.isDefaultApplied, true);
  assert.equal(defaultOffering.name, 'Ferry Dwicahya Ksatria');
  assert.equal(defaultOffering.title, 'Direktur – PT. PMPI');
  assert.equal(defaultOffering.department, 'Direksi');

  const pickedPerintah = resolveOfficialPartySummary({
    category: 'surat-perintah',
    employees: sampleEmployees,
    selectedOfficialId: 'emp-hendra',
    values: {
      ...emptyOfficialFields,
      issuerName: 'Hendra Gunawan',
      issuerTitle: 'Manager Operasional',
    },
  });
  assert.ok(pickedPerintah);
  assert.equal(pickedPerintah.department, 'Operasional');
  assert.equal(pickedPerintah.employeeNumber, '151200011 / 3172000000000011');
});

test('resolveMatchedOfficialEmployee and resolveLegacyOfficialLabel handle saved records with and without employee matches', () => {
  const sptRecord: SubmissionRequest = {
    id: 'spt-1',
    documentNumber: 'PMPI-SPT-001',
    schemaVersion: 3,
    category: 'surat-perintah',
    requestDate: '2026-12-15',
    status: 'draft',
    createdAt: '2026-12-15T00:00:00.000Z',
    updatedAt: '2026-12-15T00:00:00.000Z',
    employee: {
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff',
      department: 'Operasional',
    },
    details: {
      typeCode: 'PERINTAH_TUGAS_LUAR',
      issuerName: 'HENDRA GUNAWAN',
      issuerTitle: 'Manager Operasional',
      startDate: '2026-12-16',
      endDate: '2026-12-16',
      workingDays: 1,
      location: 'Gudang Sunter',
      reason: 'Inspeksi aset gudang.',
    },
  };

  const matched = resolveMatchedOfficialEmployee(sampleEmployees, sptRecord);
  assert.equal(matched?.id, 'emp-hendra');
  assert.equal(
    resolveLegacyOfficialLabel('surat-perintah', sptRecord, matched),
    undefined,
  );

  const legacySpt: SubmissionRequest = {
    ...sptRecord,
    details: {
      ...sptRecord.details,
      issuerName: 'PEJABAT LAMA',
    },
  };
  const unmatched = resolveMatchedOfficialEmployee(sampleEmployees, legacySpt);
  assert.equal(unmatched, null);
  assert.equal(
    resolveLegacyOfficialLabel('surat-perintah', legacySpt, unmatched),
    'Pejabat Lama',
  );

  const spRecord: SubmissionRequest = {
    id: 'sp-1',
    documentNumber: 'PMPI-SP-001',
    schemaVersion: 3,
    category: 'surat-peringatan',
    requestDate: '2026-12-15',
    status: 'draft',
    createdAt: '2026-12-15T00:00:00.000Z',
    updatedAt: '2026-12-15T00:00:00.000Z',
    employee: {
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff',
      department: 'Operasional',
    },
    details: {
      typeCode: 'SP_1',
      incidentDate: '2026-12-14',
      requesterName: 'ATASAN LAMA',
      reason: 'Terlambat berulang.',
    },
  };
  assert.equal(
    resolveLegacyOfficialLabel('surat-peringatan', spRecord, null),
    undefined,
  );
});

test('buildOfficialComboboxOptions exposes position as eyebrow, clean name as label, and employeeCode as trailingText', () => {
  const options = buildOfficialComboboxOptions([
    {
      id: 'emp-1',
      label: 'Budi Santoso (PMPI-001)',
      employee: { ...sampleEmployees[0], id: 'emp-1', fullName: 'BUDI SANTOSO', employeeCode: 'PMPI-001', position: 'SPV HRGA' },
    },
    {
      id: 'emp-2',
      label: 'Budi Santoso (PMPI-009)',
      employee: { ...sampleEmployees[1], id: 'emp-2', fullName: 'BUDI SANTOSO', employeeCode: 'PMPI-009', position: 'Director' },
    },
  ]);

  assert.deepEqual(
    options.map((item) => ({
      value: item.value,
      eyebrow: item.eyebrow,
      label: item.label,
      trailingText: item.trailingText,
    })),
    [
      { value: 'emp-1', eyebrow: 'SPV HRGA', label: 'Budi Santoso', trailingText: 'PMPI-001' },
      { value: 'emp-2', eyebrow: 'Director', label: 'Budi Santoso', trailingText: 'PMPI-009' },
    ],
  );
});

test('resolveDefaultOfficialEmployee matches real database employees and omits Bawaan placeholders', () => {
  assert.equal(resolveDefaultOfficialEmployee('surat-pkwt', sampleEmployees)?.id, 'emp-maria');
  assert.equal(resolveDefaultOfficialEmployee('surat-teguran', sampleEmployees)?.id, 'emp-maria');
  assert.equal(resolveDefaultOfficialEmployee('surat-offering', sampleEmployees)?.id, 'emp-ferry');
  assert.equal(resolveDefaultOfficialEmployee('surat-perintah', sampleEmployees), null);
  assert.equal(resolveDefaultOfficialEmployee('permohonan-cuti', sampleEmployees), null);

  assert.equal(getDocumentPartyConfig('surat-pkwt').officialPlaceholder.includes('Bawaan'), false);
  assert.equal(getDocumentPartyConfig('surat-offering').officialPlaceholder.includes('Bawaan'), false);
  assert.equal(getDocumentPartyConfig('surat-teguran').officialPlaceholder.includes('Bawaan'), false);
});
