import test from 'node:test';
import assert from 'node:assert/strict';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import {
  findMatchingEmployeeByCodeOrName,
  formatSuratTeguranQrText,
  isMariaDiniSignatureSigner,
  PMPI_OFFICIAL_ENTITY,
  resolveSuratTeguranQrSigner,
} from './hrga-legal-helpers';
import {
  computeQrCenterLogoWindow,
  createQrMatrix,
} from '../../pdf-generator/qr-code-helper';

const sampleEmployees: EmployeeRecord[] = [
  {
    id: 'emp-1',
    schemaVersion: 4,
    employeeCode: '123456',
    fingerId: '10',
    nationalId: '3175000000000001',
    fullName: 'Maria Dini Prasetio',
    birthPlace: 'Surabaya',
    birthDate: '1997-09-17',
    gender: 'Perempuan',
    religion: 'Katolik',
    grade: 'G09',
    educationLevel: 'S1',
    whatsappNumber: '081200000001',
    email: 'maria@pmpi.test',
    position: 'HRGA SPV',
    department: 'HRGA',
    employmentStatus: 'tetap',
    joinDate: '2024-01-02',
    directSupervisorRoleCode: 'DIR-DIR',
    directSupervisorPosition: 'Direktur',
    domicileAddress: {
      province: '',
      city: 'Jakarta Utara',
      district: '',
      village: '',
      rt: '',
      rw: '',
      detail: 'Jakarta Utara',
      postalCode: '',
      sameAsKtp: false,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

test('formatSuratTeguranQrText mengonversi ID karyawan, nama pejabat, dan jabatan menjadi format 3 baris', () => {
  assert.equal(
    formatSuratTeguranQrText({
      employeeNumber: '123456',
      name: 'MARIA DINI PRASETIO',
      title: 'HRGA SPV',
    }),
    '123456\nMaria Dini Prasetio\nHRGA SPV',
  );
  assert.equal(
    formatSuratTeguranQrText({
      employeeNumber: '  151260020 ',
      name: '  Maria Dini Prasetio ',
      title: ' SPV HRGA ',
    }),
    '151260020\nMaria Dini Prasetio\nSPV HRGA',
  );
  assert.equal(
    formatSuratTeguranQrText({
      employeeNumber: '',
      name: 'Maria Dini Prasetio',
      title: 'HRGA SPV',
    }),
    '-\nMaria Dini Prasetio\nHRGA SPV',
  );
});

test('findMatchingEmployeeByCodeOrName & resolveSuratTeguranQrSigner memilih TTD gambar untuk Maria Dini (HRGA SPV) dan QR 3 baris untuk pejabat lain', () => {
  const matched = findMatchingEmployeeByCodeOrName(sampleEmployees, {
    employeeNumber: '123456',
  });
  assert.ok(matched);
  assert.equal(matched?.fullName, 'Maria Dini Prasetio');

  const resolvedFromEmployee = resolveSuratTeguranQrSigner({
    representativeEmployeeNumber: matched?.employeeCode,
    representativeName: matched?.fullName,
    representativeTitle: matched?.position,
    representativeRecord: matched,
  });
  assert.equal(resolvedFromEmployee.employeeNumber, '123456');
  assert.equal(resolvedFromEmployee.name, 'Maria Dini Prasetio');
  assert.equal(resolvedFromEmployee.title, 'HRGA SPV');
  assert.equal(resolvedFromEmployee.qrText, '123456\nMaria Dini Prasetio\nHRGA SPV');
  assert.equal(resolvedFromEmployee.signatureType, 'image');

  const resolvedDefault = resolveSuratTeguranQrSigner({});
  assert.equal(
    resolvedDefault.employeeNumber,
    PMPI_OFFICIAL_ENTITY.defaultHrgaSignerEmployeeNumber,
  );
  assert.equal(resolvedDefault.name, PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName);
  assert.equal(resolvedDefault.title, PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle);
  assert.equal(resolvedDefault.signatureType, 'image');

  assert.equal(
    isMariaDiniSignatureSigner({
      name: 'Maria Dini Prasetyo',
      title: 'HRGA SPV',
    }),
    true,
  );

  const resolvedOtherOfficial = resolveSuratTeguranQrSigner({
    representativeEmployeeNumber: '150100002',
    representativeName: 'HENDRA GUNAWAN',
    representativeTitle: 'Manajer Operasional',
  });
  assert.equal(resolvedOtherOfficial.signatureType, 'qr');
  assert.equal(
    resolvedOtherOfficial.qrText,
    '150100002\nHendra Gunawan\nManajer Operasional',
  );
});

test('createQrMatrix & computeQrCenterLogoWindow menghasilkan matriks QR valid dengan ruang logo tengah lebih besar dan aman untuk Level H', () => {
  const matrix = createQrMatrix('123456\nMaria Dini Prasetio\nHRGA SPV');
  assert.ok(matrix.size >= 25);
  // Top-left finder pattern corner must always be dark
  assert.equal(matrix.get(0, 0), true);
  assert.equal(matrix.get(6, 6), true);

  const logoWindow = computeQrCenterLogoWindow(matrix.size);
  assert.ok(logoWindow.clearSpanModules >= 9);
  assert.ok(logoWindow.clearedAreaRatio <= 0.18);
});
