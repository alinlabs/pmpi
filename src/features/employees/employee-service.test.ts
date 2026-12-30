import { describe, expect, it } from 'vitest';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import {
  buildAddressMapsHref,
  buildDomicileMapsHref,
  buildMailtoHref,
  buildWhatsAppHref,
  filterEmployees,
  formatBankAccountDisplay,
  formatBasicSalaryIdr,
  formatDependentsLabel,
  formatEducationScoreLabel,
} from './employee-service';

const SAMPLE_EMPLOYEES: EmployeeRecord[] = [
  {
    id: 'emp-1',
    schemaVersion: 2,
    employeeCode: 'PMPI-001',
    nationalId: '3273011205940001',
    fullName: 'Budi Santoso',
    birthPlace: 'Bandung',
    birthDate: '1994-05-12',
    whatsappNumber: '081211110001',
    email: 'budi.santoso@pmpi.co.id',
    position: 'Staf Penjualan',
    department: 'Penjualan',
    employmentStatus: 'kontrak',
    employmentStartDate: '2026-01-10',
    employmentEndDate: '2027-01-09',
    referenceNumber: '001/HRGA-PKWT/I/2026',
    emergencyContacts: [
      { relationship: 'Istri', fullName: 'Ani Santoso', phoneNumber: '081311110001' },
      { relationship: 'Ibu', fullName: 'Sri Mulyani', phoneNumber: '081311110002' },
      { relationship: 'Kakak', fullName: 'Tono Santoso', phoneNumber: '081311110003' },
    ],
    ktpAddress: {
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
    },
    domicileAddress: {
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
      sameAsKtp: true,
      coordinates: {
        latitude: -6.874227,
        longitude: 107.585396,
      },
    },
    createdAt: '2026-12-10T01:00:00.000Z',
    updatedAt: '2026-12-10T01:00:00.000Z',
  },
  {
    id: 'emp-2',
    schemaVersion: 2,
    employeeCode: 'PMPI-002',
    nationalId: '3273012408960004',
    fullName: 'Siti Aminah',
    birthPlace: 'Surabaya',
    birthDate: '1996-08-24',
    position: 'Staf Keuangan & Akuntansi',
    department: 'Keuangan',
    employmentStatus: 'tetap',
    employmentStartDate: '2021-04-01',
    referenceNumber: '002/HRGA-PKWTT/IV/2021',
    ktpAddress: {
      provinceCode: '35',
      province: 'Jawa Timur',
      cityCode: '3578',
      city: 'Kota Surabaya',
      districtCode: '357801',
      district: 'Karangpilang',
      villageCode: '3578011001',
      village: 'Warugunung',
      rt: '003',
      rw: '004',
      detail: 'Gg. Melati No. 5',
      postalCode: '60221',
    },
    domicileAddress: {
      provinceCode: '31',
      province: 'DKI Jakarta',
      cityCode: '3174',
      city: 'Kota Administrasi Jakarta Selatan',
      districtCode: '317401',
      district: 'Tebet',
      villageCode: '3174011001',
      village: 'Tebet Barat',
      rt: '005',
      rw: '001',
      detail: 'Jl. Tebet Barat Dalam No. 9',
      postalCode: '12810',
      sameAsKtp: false,
      coordinates: {
        latitude: -6.2351,
        longitude: 106.8492,
      },
    },
    createdAt: '2026-12-10T01:05:00.000Z',
    updatedAt: '2026-12-10T01:05:00.000Z',
  },
  {
    id: 'emp-3',
    schemaVersion: 2,
    employeeCode: 'PMPI-010',
    nationalId: '3174011503920002',
    fullName: 'Andi Wijaya',
    birthPlace: 'Semarang',
    birthDate: '1992-03-15',
    position: 'Staf Gudang & Persediaan',
    department: 'Logistik & Gudang',
    employmentStatus: 'kontrak',
    employmentStartDate: '2026-06-01',
    employmentEndDate: '2026-11-30',
    referenceNumber: '010/HRGA-PKWT/VI/2026',
    ktpAddress: {
      province: 'Jawa Tengah',
      city: 'Kota Semarang',
      district: 'Tembalang',
      village: 'Bulusan',
      rt: '002',
      rw: '003',
      detail: 'Kp. Bulusan Tengah No. 8',
      postalCode: '50277',
    },
    domicileAddress: {
      province: 'Jawa Tengah',
      city: 'Kota Semarang',
      district: 'Tembalang',
      village: 'Bulusan',
      rt: '002',
      rw: '003',
      detail: 'Kp. Bulusan Tengah No. 8',
      postalCode: '50277',
      sameAsKtp: true,
      coordinates: {
        latitude: -7.0558,
        longitude: 110.4391,
      },
    },
    createdAt: '2026-12-10T01:10:00.000Z',
    updatedAt: '2026-12-10T01:10:00.000Z',
  },
];

describe('filterEmployees', () => {
  it('mengembalikan seluruh karyawan saat kata kunci dan filter departemen kosong', () => {
    expect(filterEmployees(SAMPLE_EMPLOYEES, {})).toHaveLength(3);
  });

  it('menyaring berdasarkan ID Karyawan, NIK, nama, jabatan, tempat lahir, maupun alamat', () => {
    expect(filterEmployees(SAMPLE_EMPLOYEES, { query: 'PMPI-002' }).map((e) => e.id)).toEqual([
      'emp-2',
    ]);
    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { query: '3174011503920002' }).map((e) => e.id),
    ).toEqual(['emp-3']);
    expect(filterEmployees(SAMPLE_EMPLOYEES, { query: 'budi' }).map((e) => e.id)).toEqual([
      'emp-1',
    ]);
    expect(filterEmployees(SAMPLE_EMPLOYEES, { query: 'surabaya' }).map((e) => e.id)).toEqual([
      'emp-2',
    ]);
    expect(filterEmployees(SAMPLE_EMPLOYEES, { query: 'tebet' }).map((e) => e.id)).toEqual([
      'emp-2',
    ]);
    expect(filterEmployees(SAMPLE_EMPLOYEES, { query: '50277' }).map((e) => e.id)).toEqual([
      'emp-3',
    ]);
    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { query: '081211110001' }).map((e) => e.id),
    ).toEqual(['emp-1']);
    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { query: '+62 812-1111-0001' }).map((e) => e.id),
    ).toEqual(['emp-1']);
    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { query: '+62 813-1111-0001' }).map((e) => e.id),
    ).toEqual(['emp-1']);
    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { query: 'budi.santoso@pmpi.co.id' }).map((e) => e.id),
    ).toEqual(['emp-1']);
    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { query: 'Ani Santoso' }).map((e) => e.id),
    ).toEqual(['emp-1']);
  });

  it('menggabungkan filter departemen dan kata kunci pencarian secara tepat', () => {
    expect(
      filterEmployees(SAMPLE_EMPLOYEES, {
        department: 'Penjualan',
        query: 'Santoso',
      }).map((e) => e.id),
    ).toEqual(['emp-1']);

    expect(
      filterEmployees(SAMPLE_EMPLOYEES, {
        department: 'Keuangan',
        query: 'Santoso',
      }),
    ).toEqual([]);
  });

  it('menyaring berdasarkan status karyawan (kontrak/tetap) dan nomor referensi perjanjian', () => {
    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { employmentStatus: 'tetap' }).map((e) => e.id),
    ).toEqual(['emp-2']);

    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { employmentStatus: 'kontrak' }).map((e) => e.id),
    ).toEqual(['emp-1', 'emp-3']);

    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { query: '010/HRGA-PKWT/VI/2026' }).map((e) => e.id),
    ).toEqual(['emp-3']);

    expect(
      filterEmployees(SAMPLE_EMPLOYEES, { query: 'Karyawan Tetap' }).map((e) => e.id),
    ).toEqual(['emp-2']);
  });
});

describe('employee contact & location href builders', () => {
  it('normalizes Indonesian WhatsApp numbers into wa.me links', () => {
    expect(buildWhatsAppHref('0812-1111-0001')).toBe('https://wa.me/6281211110001');
    expect(buildWhatsAppHref('+62 812 1111 0001')).toBe('https://wa.me/6281211110001');
    expect(buildWhatsAppHref('81211110001')).toBe('https://wa.me/6281211110001');
    expect(buildWhatsAppHref('')).toBeNull();
    expect(buildWhatsAppHref('123')).toBeNull();
  });

  it('builds mailto links only for valid non-empty emails', () => {
    expect(buildMailtoHref(' budi.santoso@pmpi.co.id ')).toBe(
      'mailto:budi.santoso@pmpi.co.id',
    );
    expect(buildMailtoHref(undefined)).toBeNull();
    expect(buildMailtoHref('bukan-email')).toBeNull();
  });

  it('prefers domicile coordinates for Google Maps links and falls back cleanly for KTP addresses', () => {
    expect(buildDomicileMapsHref(SAMPLE_EMPLOYEES[0].domicileAddress)).toBe(
      'https://www.google.com/maps/search/?api=1&query=-6.874227,107.585396',
    );
    expect(buildAddressMapsHref(SAMPLE_EMPLOYEES[0].ktpAddress)).toBe(
      'https://www.google.com/maps/search/?api=1&query=Jl.%20Setiabudhi%20No.%2012%2C%20Sukarasa%2C%20Sukasari%2C%20Kota%20Bandung%2C%20Jawa%20Barat%2C%2040152',
    );
    expect(buildDomicileMapsHref(undefined)).toBeNull();
  });

  it('formats education scores and dependents count labels and supports searching by them', () => {
    expect(formatEducationScoreLabel('S1', '3.75')).toBe('3.75 (GPA)');
    expect(formatEducationScoreLabel('SMA/SMK', '87.5')).toBe('87.5');
    expect(formatEducationScoreLabel('S1', '')).toBe('Belum dilengkapi');

    expect(formatDependentsLabel(undefined)).toBe('Belum dilengkapi');
    expect(formatDependentsLabel(0)).toBe('Tidak ada tanggungan');
    expect(formatDependentsLabel(3)).toBe('3 orang');

    const withFamily = [
      ...SAMPLE_EMPLOYEES,
      {
        ...SAMPLE_EMPLOYEES[0],
        id: 'emp-4',
        schemaVersion: 4 as const,
        employeeCode: 'PMPI-020',
        nationalId: '3174011503920020',
        fullName: 'Nadia Kusuma',
        educationLevel: 'S2' as const,
        educationScore: '3.90',
        maritalStatus: 'Menikah' as const,
        dependentsCount: 2,
      },
    ];

    expect(filterEmployees(withFamily, { query: 'S2' }).map((e) => e.id)).toEqual(['emp-4']);
    expect(filterEmployees(withFamily, { query: 'Menikah' }).map((e) => e.id)).toEqual([
      'emp-4',
    ]);
    expect(filterEmployees(withFamily, { query: '2 orang' }).map((e) => e.id)).toEqual([
      'emp-4',
    ]);
  });

  it('menyaring berdasarkan Finger ID, NPWP, Grade, dan Agama', () => {
    const csvSample = [
      ...SAMPLE_EMPLOYEES,
      {
        ...SAMPLE_EMPLOYEES[0],
        id: 'emp-csv-1',
        schemaVersion: 4 as const,
        employeeCode: '151160004',
        fingerId: '9042',
        nationalId: '3172056711970002',
        taxId: '838512713044000',
        fullName: 'Olivia Selvarany',
        grade: 'G09',
        religion: 'Buddha' as const,
      },
    ];

    expect(filterEmployees(csvSample, { query: '9042' }).map((e) => e.id)).toEqual(['emp-csv-1']);
    expect(filterEmployees(csvSample, { query: '838512713044000' }).map((e) => e.id)).toEqual([
      'emp-csv-1',
    ]);
    expect(filterEmployees(csvSample, { query: 'G09' }).map((e) => e.id)).toEqual(['emp-csv-1']);
    expect(filterEmployees(csvSample, { query: 'Buddha' }).map((e) => e.id)).toEqual(['emp-csv-1']);
  });

  it('menyaring berdasarkan status keaktifan (aktif / tidak aktif) serta Tanggal Mulai Bergabung', () => {
    const withActiveAndJoin: EmployeeRecord[] = [
      {
        ...SAMPLE_EMPLOYEES[0],
        id: 'emp-active',
        isActive: true,
        joinDate: '2022-01-10',
      },
      {
        ...SAMPLE_EMPLOYEES[1],
        id: 'emp-inactive',
        isActive: false,
        joinDate: '2020-03-15',
      },
    ];

    expect(
      filterEmployees(withActiveAndJoin, { activeStatus: 'aktif' }).map((e) => e.id),
    ).toEqual(['emp-active']);
    expect(
      filterEmployees(withActiveAndJoin, { activeStatus: 'nonaktif' }).map((e) => e.id),
    ).toEqual(['emp-inactive']);
    expect(
      filterEmployees(withActiveAndJoin, { query: '2022-01-10' }).map((e) => e.id),
    ).toEqual(['emp-active']);
    expect(
      filterEmployees(withActiveAndJoin, { query: 'Tidak Aktif' }).map((e) => e.id),
    ).toEqual(['emp-inactive']);
  });

  it('menyaring dan mencari berdasarkan kategori karyawan (Organic / kustom)', () => {
    const withCategories: EmployeeRecord[] = [
      { ...SAMPLE_EMPLOYEES[0], id: 'emp-org-default' },
      { ...SAMPLE_EMPLOYEES[1], id: 'emp-org-explicit', category: 'Organic' },
      { ...SAMPLE_EMPLOYEES[2], id: 'emp-outsource', category: 'Outsource' },
    ];

    expect(
      filterEmployees(withCategories, { category: 'Organic' }).map((e) => e.id),
    ).toEqual(['emp-org-default', 'emp-org-explicit']);
    expect(
      filterEmployees(withCategories, { category: 'outsource' }).map((e) => e.id),
    ).toEqual(['emp-outsource']);
    expect(
      filterEmployees(withCategories, { query: 'outsource' }).map((e) => e.id),
    ).toEqual(['emp-outsource']);
  });

  it('mendukung pencarian alias OS, nomor rekening, kota NPWP, serta format gaji pokok IDR', () => {
    const withOsPayroll: EmployeeRecord[] = [
      {
        id: 'emp-organic',
        schemaVersion: 4,
        employeeCode: 'PMPI-099',
        nationalId: '3174011503920099',
        fullName: 'Rina Wijaya',
        position: 'Admin',
        department: 'HRGA',
        category: 'Organic',
        createdAt: '2026-12-10T01:00:00.000Z',
        updatedAt: '2026-12-10T01:00:00.000Z',
      },
      {
        ...SAMPLE_EMPLOYEES[1],
        id: 'emp-os',
        category: 'Outsourcing',
        taxIdCity: 'Banyuasin',
        bankAccountNumber: '1120028005481',
        basicSalary: 4192837,
      },
    ];

    expect(filterEmployees(withOsPayroll, { query: 'OS' }).map((e) => e.id)).toEqual(['emp-os']);
    expect(
      filterEmployees(withOsPayroll, { query: '1120028005481' }).map((e) => e.id),
    ).toEqual(['emp-os']);
    expect(filterEmployees(withOsPayroll, { query: 'Banyuasin' }).map((e) => e.id)).toEqual([
      'emp-os',
    ]);
    expect(formatBasicSalaryIdr(4192837)).toBe('Rp 4.192.837');
    expect(formatBasicSalaryIdr(undefined)).toBe('Belum dilengkapi');
    expect(formatBankAccountDisplay('1120028005481')).toBe('1120028005481');
    expect(formatBankAccountDisplay(undefined)).toBe('Belum dilengkapi');
  });
});

