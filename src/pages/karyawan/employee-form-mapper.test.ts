import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  buildInitialFormDraft,
  collectCustomCategories,
  collectCustomDepartments,
  collectCustomPositions,
  isCatalogDepartment,
  isCatalogJobRole,
  validateEmployeeFormDraft,
} from './employee-form-mapper';
import type { Department } from '../../data/schemas/department-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';

const DEPARTMENTS: Department[] = [
  {
    code: 'HRGA',
    slug: 'hrga',
    name: 'HRGA',
    description: 'HRGA',
    displayOrder: 1,
  },
];

const JOB_ROLES: JobRole[] = [
  {
    code: 'HRGA-SPV',
    slug: 'hrga-spv',
    title: 'HRGA SPV',
    departmentCode: 'HRGA',
    department: 'HRGA',
    reportsToRoleCode: null,
    hierarchyOrder: 1,
    purpose: 'Menjaga HRGA.',
    responsibilities: ['Mengelola SDM'],
    recurringActivities: ['Review'],
    authority: ['Persetujuan'],
    coordination: { internal: ['Direktur'] },
    requirements: ['S1'],
    deliverables: ['Laporan'],
    contentStatus: 'proposed-draft',
  },
];

function createValidDraft() {
  const draft = buildInitialFormDraft(null, DEPARTMENTS, JOB_ROLES);
  draft.employeeCode = 'PMPI-099';
  draft.nationalId = '3273011205940099';
  draft.fullName = 'Budi Raharjo';
  draft.birthPlace = 'Bandung';
  draft.birthDate = '1994-05-12';
  draft.whatsappNumber = '081234567890';
  draft.email = 'budi.raharjo@pmpi.co.id';
  draft.department = 'HRGA';
  draft.position = 'HRGA SPV';
  draft.employmentStatus = 'kontrak';
  draft.employmentStartDate = '2026-01-01';
  draft.employmentEndDate = '2026-12-31';
  draft.referenceNumber = '099/HRGA-PKWT/I/2026';
  draft.ktpAddress = {
    provinceCode: '32',
    province: 'Jawa Barat',
    cityCode: '3273',
    city: 'Kota Bandung',
    districtCode: '327301',
    district: 'Sukasari',
    villageCode: '3273011001',
    village: 'Sukarasa',
    rt: '001',
    rw: '002',
    detail: 'Jl. Setiabudhi No. 12',
    postalCode: '40152',
    latitudeText: '',
    longitudeText: '',
  };
  draft.domicileAddress = {
    ...draft.ktpAddress,
    latitudeText: '-6.874227',
    longitudeText: '107.585396',
  };
  draft.emergencyContacts = [
    {
      relationship: 'Istri',
      fullName: 'Sari Raharjo',
      phoneNumber: '081311112222',
    },
    {
      relationship: 'Ibu Kandung',
      fullName: 'Wati Raharjo',
      phoneNumber: '081333334444',
    },
    {
      relationship: 'Kakak Kandung',
      fullName: 'Agus Raharjo',
      phoneNumber: '081355556666',
    },
  ];
  return draft;
}

test('buildInitialFormDraft menyediakan 3 slot kontak darurat kosong saat membuat karyawan baru', () => {
  const draft = buildInitialFormDraft(null, DEPARTMENTS, JOB_ROLES);
  assert.equal(draft.whatsappNumber, '');
  assert.equal(draft.email, '');
  assert.equal(draft.educationLevel, '');
  assert.equal(draft.educationScore, '');
  assert.equal(draft.maritalStatus, '');
  assert.equal(draft.hasDependents, '');
  assert.equal(draft.dependentsCount, '');
  assert.equal(draft.employmentStatus, '');
  assert.equal(draft.category, 'Organic');
  assert.equal(draft.employmentStartDate, '');
  assert.equal(draft.employmentEndDate, '');
  assert.equal(draft.referenceNumber, '');
  assert.equal(draft.emergencyContacts.length, 3);
  assert.deepEqual(draft.emergencyContacts[0], {
    relationship: '',
    fullName: '',
    phoneNumber: '',
  });
});

test('validateEmployeeFormDraft menerima status kontrak beserta tanggal mulai, berakhir, dan nomor referensi yang valid', () => {
  const draft = createValidDraft();
  const result = validateEmployeeFormDraft(draft);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.whatsappNumber, '6281234567890');
    assert.equal(result.data.email, 'budi.raharjo@pmpi.co.id');
    assert.equal(result.data.employmentStatus, 'kontrak');
    assert.equal(result.data.employmentStartDate, '2026-01-01');
    assert.equal(result.data.employmentEndDate, '2026-12-31');
    assert.equal(result.data.referenceNumber, '099/HRGA-PKWT/I/2026');
    assert.equal(result.data.emergencyContacts?.length, 3);
    assert.equal(result.data.emergencyContacts?.[0]?.phoneNumber, '6281311112222');
    assert.equal(result.data.emergencyContacts?.[1]?.relationship, 'Ibu Kandung');
  }
});

test('validateEmployeeFormDraft mengosongkan tanggal berakhir untuk karyawan tetap', () => {
  const draft = createValidDraft();
  draft.employmentStatus = 'tetap';
  draft.employmentStartDate = '2022-05-10';
  draft.employmentEndDate = '2026-12-31';
  draft.referenceNumber = '014/HRGA-PKWTT/V/2022';

  const result = validateEmployeeFormDraft(draft);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.employmentStatus, 'tetap');
    assert.equal(result.data.employmentStartDate, '2022-05-10');
    assert.equal(result.data.employmentEndDate, undefined);
    assert.equal(result.data.referenceNumber, '014/HRGA-PKWTT/V/2022');
  }
});

test('validateEmployeeFormDraft mengizinkan karyawan baru hanya dengan nama lengkap tanpa harus melengkapi kolom lain', () => {
  const draft = buildInitialFormDraft(null, DEPARTMENTS, JOB_ROLES);
  draft.fullName = 'Andi Saputra';

  const result = validateEmployeeFormDraft(draft);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.fullName, 'Andi Saputra');
    assert.equal(result.data.employeeCode, '');
    assert.equal(result.data.nationalId, '');
    assert.equal(result.data.department, '');
    assert.equal(result.data.position, '');
    assert.equal(result.data.ktpAddress, undefined);
    assert.equal(result.data.domicileAddress, undefined);
    assert.equal(result.data.emergencyContacts, undefined);
  }
});

test('buildInitialFormDraft mempertahankan nilai departemen dan jabatan kustom langsung pada satu kolom tunggal', () => {
  const emptyDraft = buildInitialFormDraft(
    {
      id: 'emp-partial',
      schemaVersion: 4,
      employeeCode: '',
      nationalId: '',
      fullName: 'Sari Dewi',
      department: '',
      position: '',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    DEPARTMENTS,
    JOB_ROLES,
  );

  assert.equal(emptyDraft.department, '');
  assert.equal(emptyDraft.position, '');

  const customDraft = buildInitialFormDraft(
    {
      id: 'emp-custom',
      schemaVersion: 4,
      employeeCode: 'PMPI-777',
      nationalId: '3273011205940777',
      fullName: 'Dimas Pratama',
      department: 'Riset & Pengembangan',
      position: 'QA Automation Engineer',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    DEPARTMENTS,
    JOB_ROLES,
  );

  assert.equal(customDraft.department, 'Riset & Pengembangan');
  assert.equal(customDraft.position, 'QA Automation Engineer');

  const validated = validateEmployeeFormDraft(customDraft);
  assert.equal(validated.success, true);
  if (validated.success) {
    assert.equal(validated.data.department, 'Riset & Pengembangan');
    assert.equal(validated.data.position, 'QA Automation Engineer');
  }
});

test('validateEmployeeFormDraft mengizinkan karyawan kontrak tanpa tanggal berakhir namun menolak tanggal berakhir lebih awal dari mulai', () => {
  const withoutEndDraft = createValidDraft();
  withoutEndDraft.employmentStatus = 'kontrak';
  withoutEndDraft.employmentEndDate = '';

  const withoutEndResult = validateEmployeeFormDraft(withoutEndDraft);
  assert.equal(withoutEndResult.success, true);

  const invertedDraft = createValidDraft();
  invertedDraft.employmentStatus = 'kontrak';
  invertedDraft.employmentStartDate = '2026-06-01';
  invertedDraft.employmentEndDate = '2026-05-01';

  const invertedResult = validateEmployeeFormDraft(invertedDraft);
  assert.equal(invertedResult.success, false);
  if (!invertedResult.success) {
    assert.ok(invertedResult.topErrors.employmentEndDate);
  }
});

test('validateEmployeeFormDraft memvalidasi format saat kolom opsional diisi serta memetakan error slot kontak darurat dengan akurat', () => {
  const draft = buildInitialFormDraft(null, DEPARTMENTS, JOB_ROLES);
  draft.fullName = 'Budi Raharjo';
  draft.whatsappNumber = '123';
  draft.email = 'bukan-email';
  draft.domicileAddress.latitudeText = '-6.874227';
  draft.emergencyContacts[1].relationship = 'X';
  draft.emergencyContacts[2].phoneNumber = 'abc';

  const result = validateEmployeeFormDraft(draft);
  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(result.topErrors.whatsappNumber);
    assert.ok(result.topErrors.email);
    assert.ok(result.domicileErrors.longitude);
    assert.ok(result.emergencyContactErrors[1].relationship);
    assert.ok(result.emergencyContactErrors[2].phoneNumber);
    assert.equal(result.emergencyContactErrors[0].relationship, undefined);
  }
});

test('validateEmployeeFormDraft memvalidasi pendidikan, nilai rata-rata/GPA, status pernikahan, dan jumlah tanggungan', () => {
  const validHigher = createValidDraft();
  validHigher.educationLevel = 'S1';
  validHigher.educationScore = '3,75';
  validHigher.maritalStatus = 'Menikah';
  validHigher.hasDependents = 'ada';
  validHigher.dependentsCount = '2';

  const higherResult = validateEmployeeFormDraft(validHigher);
  assert.equal(higherResult.success, true);
  if (higherResult.success) {
    assert.equal(higherResult.data.educationLevel, 'S1');
    assert.equal(higherResult.data.educationScore, '3.75');
    assert.equal(higherResult.data.maritalStatus, 'Menikah');
    assert.equal(higherResult.data.dependentsCount, 2);
  }

  const invalidGpa = createValidDraft();
  invalidGpa.educationLevel = 'S1';
  invalidGpa.educationScore = '4.50';
  const invalidGpaResult = validateEmployeeFormDraft(invalidGpa);
  assert.equal(invalidGpaResult.success, false);
  if (!invalidGpaResult.success) {
    assert.ok(invalidGpaResult.topErrors.educationScore);
  }

  const validHighSchool = createValidDraft();
  validHighSchool.educationLevel = 'SMA/SMK';
  validHighSchool.educationScore = '88.5';
  validHighSchool.maritalStatus = 'Belum Menikah';
  validHighSchool.hasDependents = 'tidak';

  const hsResult = validateEmployeeFormDraft(validHighSchool);
  assert.equal(hsResult.success, true);
  if (hsResult.success) {
    assert.equal(hsResult.data.educationLevel, 'SMA/SMK');
    assert.equal(hsResult.data.educationScore, '88.5');
    assert.equal(hsResult.data.maritalStatus, 'Belum Menikah');
    assert.equal(hsResult.data.dependentsCount, 0);
  }

  const missingDependents = createValidDraft();
  missingDependents.hasDependents = 'ada';
  missingDependents.dependentsCount = '';
  const missingDepResult = validateEmployeeFormDraft(missingDependents);
  assert.equal(missingDepResult.success, false);
  if (!missingDepResult.success) {
    assert.ok(missingDepResult.topErrors.dependentsCount);
  }
});

test('buildInitialFormDraft memetakan data pendidikan, status pernikahan, dan tanggungan (0 vs > 0) saat edit', () => {
  const withDependents = buildInitialFormDraft(
    {
      id: 'emp-fam-1',
      schemaVersion: 4,
      employeeCode: 'PMPI-050',
      nationalId: '',
      fullName: 'Dewi Lestari',
      department: 'HRGA',
      position: 'HRGA SPV',
      educationLevel: 'S1',
      educationScore: '3.80',
      maritalStatus: 'Menikah',
      dependentsCount: 3,
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    DEPARTMENTS,
    JOB_ROLES,
  );
  assert.equal(withDependents.educationLevel, 'S1');
  assert.equal(withDependents.educationScore, '3.80');
  assert.equal(withDependents.maritalStatus, 'Menikah');
  assert.equal(withDependents.hasDependents, 'ada');
  assert.equal(withDependents.dependentsCount, '3');

  const withoutDependents = buildInitialFormDraft(
    {
      id: 'emp-fam-2',
      schemaVersion: 4,
      employeeCode: 'PMPI-051',
      nationalId: '',
      fullName: 'Riko Pratama',
      department: 'HRGA',
      position: 'HRGA SPV',
      maritalStatus: 'Belum Menikah',
      dependentsCount: 0,
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    DEPARTMENTS,
    JOB_ROLES,
  );
  assert.equal(withoutDependents.hasDependents, 'tidak');
  assert.equal(withoutDependents.dependentsCount, '');
});

test('buildInitialFormDraft dan validateEmployeeFormDraft mempertahankan Finger ID, NPWP, Agama, dan Grade', () => {
  const draft = buildInitialFormDraft(
    {
      id: 'emp-151160004',
      schemaVersion: 4,
      employeeCode: '151160004',
      fingerId: '4',
      nationalId: '3172056711970002',
      taxId: '838512713044000',
      fullName: 'OLIVIA SELVARANY',
      religion: 'Buddha',
      grade: 'G03',
      department: 'HRGA',
      position: 'HRGA SPV',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    DEPARTMENTS,
    JOB_ROLES,
  );

  assert.equal(draft.fingerId, '4');
  assert.equal(draft.taxId, '83.851.271.3-044.000');
  assert.equal(draft.religion, 'Buddha');
  assert.equal(draft.grade, 'G03');

  draft.grade = 'G05';
  draft.religion = 'Katolik';
  const result = validateEmployeeFormDraft(draft);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.fingerId, '4');
    assert.equal(result.data.taxId, '838512713044000');
    assert.equal(result.data.grade, 'G05');
    assert.equal(result.data.religion, 'Katolik');
  }
});

test('buildInitialFormDraft dan validateEmployeeFormDraft memetakan Tanggal Mulai Bergabung, Kontrak berjalan, dan Status Keaktifan', () => {
  const newDraft = buildInitialFormDraft(null, DEPARTMENTS, JOB_ROLES);
  assert.equal(newDraft.isActive, true);
  assert.equal(newDraft.joinDate, '');

  const editDraft = buildInitialFormDraft(
    {
      id: 'emp-hist-1',
      schemaVersion: 4,
      employeeCode: 'PMPI-200',
      nationalId: '3174010101900200',
      fullName: 'Eko Wijaya',
      department: 'HRGA',
      position: 'HRGA SPV',
      employmentStatus: 'kontrak',
      isActive: false,
      joinDate: '2022-01-10',
      employmentStartDate: '2026-01-10',
      employmentEndDate: '2026-12-31',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    DEPARTMENTS,
    JOB_ROLES,
  );
  assert.equal(editDraft.isActive, false);
  assert.equal(editDraft.joinDate, '2022-01-10');
  assert.equal(editDraft.employmentStartDate, '2026-01-10');

  const validResult = validateEmployeeFormDraft(editDraft);
  assert.equal(validResult.success, true);
  if (validResult.success) {
    assert.equal(validResult.data.isActive, false);
    assert.equal(validResult.data.joinDate, '2022-01-10');
    assert.equal(validResult.data.employmentStartDate, '2026-01-10');
  }

  editDraft.employmentStartDate = '2021-12-01';
  const invalidOrder = validateEmployeeFormDraft(editDraft);
  assert.equal(invalidOrder.success, false);
  if (!invalidOrder.success) {
    assert.ok(invalidOrder.topErrors.employmentStartDate);
  }
});

test('buildInitialFormDraft dan validateEmployeeFormDraft menyederhanakan nama provinsi dan kota administrasi', () => {
  const draft = buildInitialFormDraft(
    {
      id: 'emp-region-1',
      schemaVersion: 4,
      employeeCode: 'PMPI-300',
      nationalId: '3171010101900300',
      fullName: 'Dewi Anggraini',
      department: 'HRGA',
      position: 'HRGA SPV',
      ktpAddress: {
        province: 'Daerah Khusus Ibukota Jakarta',
        city: 'Kota Administrasi Jakarta Pusat',
        district: 'Gambir',
        village: 'Gambir',
        rt: '001',
        rw: '002',
        detail: 'Jl. Medan Merdeka No. 1',
        postalCode: '10110',
      },
      domicileAddress: {
        province: 'Daerah Istimewa Yogyakarta',
        city: 'Kabupaten Administrasi Kepulauan Seribu',
        district: '',
        village: '',
        rt: '',
        rw: '',
        detail: '',
        postalCode: '',
      },
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    DEPARTMENTS,
    JOB_ROLES,
  );

  assert.equal(draft.ktpAddress.province, 'DKI Jakarta');
  assert.equal(draft.ktpAddress.city, 'Jakarta Pusat');
  assert.equal(draft.domicileAddress.province, 'DIY Yogyakarta');
  assert.equal(draft.domicileAddress.city, 'Kepulauan Seribu');

  draft.ktpAddress.province = 'Daerah Khusus Ibukota Jakarta';
  draft.ktpAddress.city = 'Kota Administrasi Jakarta Utara';
  const validated = validateEmployeeFormDraft(draft);
  assert.equal(validated.success, true);
  if (validated.success) {
    assert.equal(validated.data.ktpAddress?.province, 'DKI Jakarta');
    assert.equal(validated.data.ktpAddress?.city, 'Jakarta Utara');
    assert.equal(validated.data.domicileAddress?.province, 'DIY Yogyakarta');
    assert.equal(validated.data.domicileAddress?.city, 'Kepulauan Seribu');
  }
});

test('buildInitialFormDraft memformat nomor telepon ke 8xx-xxxx-xxxx-xxxx dan validateEmployeeFormDraft menyimpan sebagai 628xxxxx tanpa + atau -', () => {
  const draft = buildInitialFormDraft(
    {
      id: 'emp-phone-1',
      schemaVersion: 4,
      employeeCode: 'PMPI-400',
      nationalId: '3171010101900400',
      fullName: 'Rina Kusuma',
      department: 'HRGA',
      position: 'HRGA SPV',
      whatsappNumber: '62895636858881',
      emergencyContacts: [
        {
          relationship: 'Ibu',
          fullName: 'Siti Kusuma',
          phoneNumber: '0813-1111-2222',
        },
      ],
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    DEPARTMENTS,
    JOB_ROLES,
  );

  assert.equal(draft.whatsappNumber, '895-6368-5888-1');
  assert.equal(draft.emergencyContacts[0].phoneNumber, '813-1111-2222');

  draft.whatsappNumber = '812-3456-7890-1234';
  draft.emergencyContacts[0].phoneNumber = '813-9876-5432';
  const result = validateEmployeeFormDraft(draft);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.whatsappNumber, '62812345678901234');
    assert.equal(result.data.emergencyContacts?.[0]?.phoneNumber, '6281398765432');
  }
});

test('validateEmployeeFormDraft menolak NIK kurang atau lebih dari 16 karakter dan memvalidasi 16 digit tepat', () => {
  const shortNikDraft = createValidDraft();
  shortNikDraft.nationalId = '3273011205';
  const shortResult = validateEmployeeFormDraft(shortNikDraft);
  assert.equal(shortResult.success, false);
  if (!shortResult.success) {
    assert.ok(shortResult.topErrors.nationalId);
    assert.match(shortResult.topErrors.nationalId, /kurang dari 16/i);
  }

  const longNikDraft = createValidDraft();
  longNikDraft.nationalId = '32730112059400991';
  const longResult = validateEmployeeFormDraft(longNikDraft);
  assert.equal(longResult.success, false);
  if (!longResult.success) {
    assert.ok(longResult.topErrors.nationalId);
    assert.match(longResult.topErrors.nationalId, /lebih dari 16/i);
  }

  const nonDigitNikDraft = createValidDraft();
  nonDigitNikDraft.nationalId = '32730112059400AB';
  const nonDigitResult = validateEmployeeFormDraft(nonDigitNikDraft);
  assert.equal(nonDigitResult.success, false);
  if (!nonDigitResult.success) {
    assert.ok(nonDigitResult.topErrors.nationalId);
  }
});

test('buildInitialFormDraft dan validateEmployeeFormDraft mendukung NPWP 15 dan 16 digit dengan penyimpanan bersih tanpa tanda baca', () => {
  const draft16 = buildInitialFormDraft(
    {
      id: 'emp-npwp-16',
      schemaVersion: 4,
      employeeCode: 'PMPI-500',
      nationalId: '3171010101900500',
      taxId: '8385127130440001',
      fullName: 'Raka Pratama',
      department: 'HRGA',
      position: 'HRGA SPV',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    DEPARTMENTS,
    JOB_ROLES,
  );

  assert.equal(draft16.taxId, '8385 1271 3044 0001');

  const res16 = validateEmployeeFormDraft(draft16);
  assert.equal(res16.success, true);
  if (res16.success) {
    assert.equal(res16.data.taxId, '8385127130440001');
  }

  draft16.taxId = '83.851.271.3-044.000';
  const res15 = validateEmployeeFormDraft(draft16);
  assert.equal(res15.success, true);
  if (res15.success) {
    assert.equal(res15.data.taxId, '838512713044000');
  }
});

test('isCatalogDepartment, isCatalogJobRole, collectCustomDepartments, dan collectCustomPositions membedakan item katalog dan nilai baru', () => {
  assert.equal(isCatalogDepartment('hrga', DEPARTMENTS), true);
  assert.equal(isCatalogDepartment('Riset & Inovasi', DEPARTMENTS), false);
  assert.equal(isCatalogJobRole('hrga spv', JOB_ROLES), true);
  assert.equal(isCatalogJobRole('QA Engineer', JOB_ROLES), false);

  const sampleEmployees = [
    {
      id: '1',
      schemaVersion: 4 as const,
      employeeCode: '',
      nationalId: '',
      fullName: 'A',
      department: 'HRGA',
      position: 'HRGA SPV',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: '2',
      schemaVersion: 4 as const,
      employeeCode: '',
      nationalId: '',
      fullName: 'B',
      department: 'Riset & Inovasi',
      position: 'QA Automation Engineer',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: '3',
      schemaVersion: 4 as const,
      employeeCode: '',
      nationalId: '',
      fullName: 'C',
      department: 'riset & inovasi',
      position: 'Brand Strategist',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
  ];

  assert.deepEqual(collectCustomDepartments(sampleEmployees, DEPARTMENTS), [
    'Riset & Inovasi',
  ]);
  assert.deepEqual(collectCustomPositions(sampleEmployees, JOB_ROLES), [
    'Brand Strategist',
    'QA Automation Engineer',
  ]);
});

test('validateEmployeeFormDraft mewajibkan pemilihan SPV Sales spesifik untuk posisi Sales dan membersihkannya untuk non-Sales', () => {
  const salesDraft = buildInitialFormDraft(null, DEPARTMENTS, JOB_ROLES);
  salesDraft.fullName = 'Budi Santoso';
  salesDraft.department = 'Sales';
  salesDraft.position = 'Sales Cirebon Barat';

  const missingResult = validateEmployeeFormDraft(salesDraft, {
    roleCode: 'SLS-SPV',
    position: 'Sales Supervisor',
    requireSpecificEmployee: true,
  });
  assert.equal(missingResult.success, false);
  if (!missingResult.success) {
    assert.match(
      missingResult.topErrors.directSupervisorEmployeeId ?? '',
      /atasan langsung/i,
    );
  }

  salesDraft.directSupervisorEmployeeId = 'emp-151160003';
  salesDraft.directSupervisorEmployeeCode = '151160003';
  salesDraft.directSupervisorName = 'Katoni';

  const validResult = validateEmployeeFormDraft(salesDraft, {
    roleCode: 'SLS-SPV',
    position: 'Supervisor Area 01',
    requireSpecificEmployee: true,
  });
  assert.equal(validResult.success, true);
  if (validResult.success) {
    assert.equal(validResult.data.directSupervisorEmployeeId, 'emp-151160003');
    assert.equal(validResult.data.directSupervisorEmployeeCode, '151160003');
    assert.equal(validResult.data.directSupervisorName, 'Katoni');
    assert.equal(validResult.data.directSupervisorPosition, 'Supervisor Area 01');
  }

  const nonSalesResult = validateEmployeeFormDraft(salesDraft, {
    roleCode: 'HRGA-SPV',
    position: 'HRGA SPV',
    requireSpecificEmployee: false,
  });
  assert.equal(nonSalesResult.success, true);
  if (nonSalesResult.success) {
    assert.equal(nonSalesResult.data.directSupervisorEmployeeId, undefined);
    assert.equal(nonSalesResult.data.directSupervisorEmployeeCode, undefined);
    assert.equal(nonSalesResult.data.directSupervisorName, undefined);
  }
});

test('collectCustomCategories mengecualikan Organic dan membulatkan kategori kustom saat validasi', () => {
  const sampleEmployees = [
    {
      id: '1',
      schemaVersion: 4 as const,
      employeeCode: '',
      nationalId: '',
      fullName: 'A',
      department: 'HRGA',
      position: 'HRGA SPV',
      category: 'Organic',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: '2',
      schemaVersion: 4 as const,
      employeeCode: '',
      nationalId: '',
      fullName: 'B',
      department: 'HRGA',
      position: 'HRGA SPV',
      category: 'Outsource',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: '3',
      schemaVersion: 4 as const,
      employeeCode: '',
      nationalId: '',
      fullName: 'C',
      department: 'HRGA',
      position: 'HRGA SPV',
      category: 'outsource',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
  ];
  assert.deepEqual(collectCustomCategories(sampleEmployees), ['Outsource']);

  const draft = createValidDraft();
  assert.equal(draft.category, 'Organic');
  draft.category = 'Outsource';
  draft.taxIdCity = 'Kota Palembang';
  draft.bankAccountNumber = '1120-0280-05481';
  draft.basicSalary = '4.192.837';
  const res = validateEmployeeFormDraft(draft);
  assert.equal(res.success, true);
  if (res.success) {
    assert.equal(res.data.category, 'Outsource');
    assert.equal(res.data.taxIdCity, 'Kota Palembang');
    assert.equal(res.data.bankAccountNumber, '1120028005481');
    assert.equal(res.data.basicSalary, 4192837);
  }

  assert.deepEqual(
    collectCustomCategories([
      ...sampleEmployees,
      { ...sampleEmployees[0], id: '4', category: 'Outsourcing' },
    ]),
    ['Outsource'],
  );
});

