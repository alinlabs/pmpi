import assert from 'node:assert/strict';
import test from 'node:test';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import {
  LEGACY_EMPLOYEE_OPTION,
  MANUAL_EMPLOYEE_OPTION,
  resolveEmployeeSelection,
  resolveEmployeeValidationErrorMessage,
  shouldShowLiveManualEmployeeFields,
} from './manual-employee-entry';
import {
  buildCandidateDocumentPayload,
  buildInitialDocumentValues,
  buildUnsavedPreviewSubmissionRequest,
} from '../../pages/dokumen/document-form-helpers';
import { resolveDispensasiEmployeeId } from './dispensasi-pdf-helpers';

type EmployeeV3 = Extract<EmployeeRecord, { schemaVersion: 3 }>;

const sampleEmployees: EmployeeV3[] = [
  {
    id: 'emp-1',
    schemaVersion: 3,
    employeeCode: '151260001',
    nationalId: '3275011508920004',
    fullName: 'Jeremi Sihombing',
    birthPlace: 'Jakarta',
    birthDate: '1992-08-15',
    whatsappNumber: '081234567890',
    email: 'jeremi@pmpi.co.id',
    position: 'HRGA Manager',
    department: 'HRGA',
    employmentStatus: 'tetap',
    joinDate: '2022-01-10',
    employmentStartDate: '2022-01-10',
    ktpAddress: {
      province: 'DKI JAKARTA',
      city: 'JAKARTA SELATAN',
      district: 'TEBET',
      village: 'TEBET BARAT',
      rt: '001',
      rw: '002',
      detail: 'Jl. Contoh No. 1',
      postalCode: '12810',
    },
    domicileAddress: {
      province: 'DKI JAKARTA',
      city: 'JAKARTA SELATAN',
      district: 'TEBET',
      village: 'TEBET BARAT',
      rt: '001',
      rw: '002',
      detail: 'Jl. Contoh No. 1',
      postalCode: '12810',
    },
    emergencyContacts: [
      { relationship: 'Pasangan', fullName: 'Maria', phoneNumber: '081311112222' },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const dispensasiCatalog: SubmissionCategoryCatalogItem = {
  category: 'dispensasi-karyawan',
  group: 'umum',
  label: 'Dispensasi Karyawan',
  shortLabel: 'Dispensasi',
  documentPrefix: 'PMPI-DSP',
  printTitle: 'Surat Permohonan Dispensasi',
  description: 'Pengajuan dispensasi absensi.',
  subtypes: [
    {
      code: 'DISPENSASI_TERLAMBAT_DATANG',
      label: 'Terlambat Datang',
      description: 'Datang terlambat < 1 hari',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('resolveEmployeeSelection memilih karyawan database jika id atau nama sama persis', () => {
  const byId = resolveEmployeeSelection({
    pickedValue: 'emp-1',
    employees: sampleEmployees,
  });
  assert.equal(byId.mode, 'database');
  assert.equal(byId.selectedEmployeeId, 'emp-1');

  const byExactName = resolveEmployeeSelection({
    pickedValue: '  jeremi sihombing ',
    employees: sampleEmployees,
  });
  assert.equal(byExactName.mode, 'database');
  assert.equal(byExactName.selectedEmployeeId, 'emp-1');
  assert.equal(byExactName.fullName, 'Jeremi Sihombing');
});

test('resolveEmployeeSelection mengaktifkan mode manual saat nama baru tidak ada di database', () => {
  const res = resolveEmployeeSelection({
    pickedValue: '  budi santoso baru ',
    employees: sampleEmployees,
  });
  assert.equal(res.mode, 'manual');
  assert.equal(res.selectedEmployeeId, MANUAL_EMPLOYEE_OPTION);
  assert.equal(res.matchedEmployee, null);
  assert.equal(res.fullName, 'Budi Santoso Baru');
});

test('resolveEmployeeSelection memuat data draf lama ke mode manual saat diedit', () => {
  const draftRecord = {
    id: 'doc-1',
    documentNumber: 'PMPI-DSP-001',
    schemaVersion: 3,
    category: 'dispensasi-karyawan',
    requestDate: '2026-12-17',
    status: 'draft',
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    employee: {
      fullName: 'Raka Pratama',
      employeeNumber: 'PMPI-099',
      position: 'Staff Gudang',
      department: 'Distribution Logistic',
    },
    details: {
      typeCode: 'DISPENSASI_TERLAMBAT_DATANG',
      date: '2026-12-17',
      actualInTime: '09:30',
      actualOutTime: '',
      witnessName: '',
      attachmentNote: '',
      reason: 'Ban motor bocor di perjalanan',
    },
  } as SubmissionRequest;

  const res = resolveEmployeeSelection({
    pickedValue: LEGACY_EMPLOYEE_OPTION,
    employees: sampleEmployees,
    initialRecord: draftRecord,
  });
  assert.equal(res.mode, 'legacy-draft');
  assert.equal(res.selectedEmployeeId, MANUAL_EMPLOYEE_OPTION);
  if (res.mode === 'legacy-draft') {
    assert.equal(res.fullName, 'Raka Pratama');
    assert.equal(res.employeeNumber, 'PMPI-099');
    assert.equal(res.position, 'Staff Gudang');
    assert.equal(res.department, 'Distribution Logistic');
  }
});

test('shouldShowLiveManualEmployeeFields langsung tampil saat mengetik nama tanpa kecocokan', () => {
  assert.equal(
    shouldShowLiveManualEmployeeFields({
      selectedEmployeeId: '',
      searchState: { isOpen: true, query: 'Jer', matchedCount: 1 },
    }),
    false,
  );
  assert.equal(
    shouldShowLiveManualEmployeeFields({
      selectedEmployeeId: '',
      searchState: { isOpen: true, query: 'Raka Baru', matchedCount: 0 },
    }),
    true,
  );
  assert.equal(
    shouldShowLiveManualEmployeeFields({
      selectedEmployeeId: MANUAL_EMPLOYEE_OPTION,
      searchState: { isOpen: false, query: '', matchedCount: 1 },
    }),
    true,
  );
});

test('resolveEmployeeValidationErrorMessage memetakan error per kolom saat mode manual aktif', () => {
  const manualPosError = resolveEmployeeValidationErrorMessage({
    leafKey: 'position',
    issueMessage: 'Jabatan wajib diisi.',
    category: 'dispensasi-karyawan',
    selectedEmployeeId: MANUAL_EMPLOYEE_OPTION,
  });
  assert.deepEqual(manualPosError, {
    targetKey: 'position',
    message: 'Jabatan wajib diisi.',
  });

  const emptyPickerError = resolveEmployeeValidationErrorMessage({
    leafKey: 'department',
    issueMessage: 'Departemen / unit kerja wajib diisi.',
    category: 'dispensasi-karyawan',
    selectedEmployeeId: '',
  });
  assert.deepEqual(emptyPickerError, {
    targetKey: 'fullName',
    message: 'Pilih atau ketik nama karyawan terlebih dahulu.',
  });
});

test('data karyawan manual tersambung penuh ke payload dan pratinjau dispensasi-karyawan', () => {
  const values = {
    ...buildInitialDocumentValues(dispensasiCatalog),
    fullName: 'raka pratama',
    employeeNumber: 'PMPI-099',
    position: 'Staff Operasional',
    department: 'Operation',
    requestDate: '2026-12-17',
    date: '2026-12-17',
    actualInTime: '09:15',
    reason: 'Keterlambatan transportasi menuju gudang',
  };

  const payload = buildCandidateDocumentPayload(
    'dispensasi-karyawan',
    values,
    'submitted-locally',
    0,
  ) as SubmissionRequest;
  assert.equal(payload.employee.fullName, 'Raka Pratama');
  assert.equal(payload.employee.employeeNumber, 'PMPI-099');
  assert.equal(payload.employee.position, 'Staff Operasional');
  assert.equal(payload.employee.department, 'Operation');

  const preview = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: dispensasiCatalog,
    values,
    workingDays: 0,
  });
  assert.equal(preview.employee.fullName, 'Raka Pratama');
  assert.equal(resolveDispensasiEmployeeId(preview.employee.employeeNumber, null), 'PMPI-099');
});
