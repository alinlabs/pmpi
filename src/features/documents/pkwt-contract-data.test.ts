import { describe, expect, it } from 'vitest';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import {
  buildPkwtEmployeeSnapshot,
  buildPkwtLegalDocumentContent,
  calculatePkwtDurationSummary,
  generatePkwtLetterNumber,
  toRomanMonth,
} from './pkwt-contract-data';

const sampleEmployee: EmployeeRecord = {
  id: 'emp-1',
  schemaVersion: 2,
  employeeCode: 'PMPI-004',
  nationalId: '3374010807950004',
  fullName: 'Kevin Pebie Ali',
  birthPlace: 'Bandar Lampung',
  birthDate: '1995-09-19',
  gender: 'Laki-laki',
  whatsappNumber: '081367999390',
  position: 'IT Macro & Development Staff',
  department: 'IT',
  directSupervisorRoleCode: 'HRGA-SPV',
  directSupervisorPosition: 'HRGA SPV',
  ktpAddress: {
    province: 'Lampung',
    city: 'Kota Bandar Lampung',
    district: 'Kedamaian',
    village: 'Kedamaian',
    rt: '003',
    rw: '004',
    detail: 'Kedamaian Indah Blok I No.12 A',
    postalCode: '35122',
  },
  domicileAddress: {
    province: 'Lampung',
    city: 'Kota Bandar Lampung',
    district: 'Kedamaian',
    village: 'Kedamaian',
    rt: '003',
    rw: '004',
    detail: 'Kedamaian Indah Blok I No.12 A',
    postalCode: '35122',
    sameAsKtp: true,
    coordinates: { latitude: -5.42, longitude: 105.26 },
  },
  createdAt: '2026-12-07T00:00:00.000Z',
  updatedAt: '2026-12-07T00:00:00.000Z',
};

describe('pkwt-contract-data', () => {
  it('menghasilkan nomor surat PKWT resmi otomatis sesuai format XXX/PKWT-PMPI/BULAN/TAHUN', () => {
    expect(toRomanMonth(1)).toBe('I');
    expect(toRomanMonth(12)).toBe('XII');
    expect(generatePkwtLetterNumber('2026-12-07', 'PMPI-PKWT-20261207-099')).toBe(
      '099/PKWT-PMPI/XII/2026',
    );
    expect(generatePkwtLetterNumber('2027-03-05', 'PMPI-PKWT-20270305-014')).toBe(
      '014/PKWT-PMPI/III/2027',
    );
  });

  it('menghitung durasi kontrak PKWT secara akurat sesuai patokan tanggal berakhir 1 hari sebelum tanggal yang sama', () => {
    const oneYear = calculatePkwtDurationSummary('2027-01-01', '2027-12-31');
    expect(oneYear.valid).toBe(true);
    expect(oneYear.totalCalendarDays).toBe(365);
    expect(oneYear.label).toBe('12 bulan (365 hari kalender)');

    const oneMonthFifthToFourth = calculatePkwtDurationSummary('2026-03-05', '2026-04-04');
    expect(oneMonthFifthToFourth.valid).toBe(true);
    expect(oneMonthFifthToFourth.label).toBe('1 bulan (31 hari kalender)');

    const janEndToFebEnd = calculatePkwtDurationSummary('2026-01-31', '2026-02-28');
    expect(janEndToFebEnd.valid).toBe(true);
    expect(janEndToFebEnd.label).toBe('1 bulan (29 hari kalender)');

    const sixMonths = calculatePkwtDurationSummary('2026-12-07', '2027-06-06');
    expect(sixMonths.valid).toBe(true);
    expect(sixMonths.label).toContain('6 bulan');
  });

  it('menyusun dokumen hukum PKWT resmi PMPI dengan 8 Pasal dan identitas lengkap Pihak Kedua', () => {
    const request: Extract<SubmissionRequest, { category: 'surat-pkwt' }> = {
      id: 'pkwt-1',
      documentNumber: 'PMPI-PKWT-20261207-099',
      schemaVersion: 3,
      category: 'surat-pkwt',
      status: 'submitted-locally',
      requestDate: '2026-12-07',
      createdAt: '2026-12-07T08:00:00.000Z',
      updatedAt: '2026-12-07T08:00:00.000Z',
      employee: {
        fullName: sampleEmployee.fullName,
        employeeNumber: `${sampleEmployee.employeeCode} / ${sampleEmployee.nationalId}`,
        position: sampleEmployee.position,
        department: sampleEmployee.department,
      },
      details: {
        typeCode: 'PKWT_BARU',
        contractNumber: '099/PKWT-PMPI/XII/2026',
        startDate: '2026-12-07',
        endDate: '2027-06-06',
        employeeSnapshot: buildPkwtEmployeeSnapshot(sampleEmployee),
      },
    };

    const content = buildPkwtLegalDocumentContent({
      request,
      companyName: 'PT Putra Mandiri Perkasa Indonesia',
    });

    expect(content.contractNumber).toBe('099/PKWT-PMPI/XII/2026');
    expect(content.representativeName).toBe('Maria Dini Prasetio');
    expect(content.representativeTitle).toBe('HRGA SPV');
    expect(content.articles).toHaveLength(8);
    expect(content.articles.map((a) => a.articleNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    const secondPartyLabels = content.secondParty.fields.map((f) => f.label);
    expect(secondPartyLabels).toEqual([
      'Nama',
      'No. KTP',
      'Tempat/Tgl lahir',
      'Jenis Kelamin',
      'Alamat sesuai KTP',
      'Desa/Kelurahan',
      'Kecamatan',
      'Kabupaten/Kota',
      'No. Telp/HP',
    ]);

    expect(
      content.secondParty.fields.some((f) => f.value.includes('Bandar Lampung, 19 September 1995')),
    ).toBe(true);
    expect(
      content.secondParty.fields.some(
        (f) => f.label === 'Jenis Kelamin' && f.value === 'Laki-laki',
      ),
    ).toBe(true);
    expect(
      content.secondParty.fields.some(
        (f) => f.label === 'No. Telp/HP' && f.value === '081367999390',
      ),
    ).toBe(true);

    const serialized = JSON.stringify(content).toLowerCase();
    expect(serialized).toContain('07 desember 2026');
    expect(serialized).toContain('06 juni 2027');
    expect(serialized).toContain('pasal 8 - penyelesaian perselisihan dan domisili hukum');
  });

  it('menormalisasi nama Pihak Pertama dan Pihak Kedua menjadi Proper Case meskipun data kontrak/draf tersimpan uppercase', () => {
    const legacyUpperRequest: Extract<SubmissionRequest, { category: 'surat-pkwt' }> = {
      id: 'pkwt-upper-1',
      documentNumber: 'PMPI-PKWT-20261207-101',
      schemaVersion: 3,
      category: 'surat-pkwt',
      status: 'submitted-locally',
      requestDate: '2026-12-07',
      createdAt: '2026-12-07T08:00:00.000Z',
      updatedAt: '2026-12-07T08:00:00.000Z',
      employee: {
        fullName: 'KEVIN PEBIE ALI',
        employeeNumber: 'PMPI-004 / 3374010807950004',
        position: sampleEmployee.position,
        department: sampleEmployee.department,
      },
      details: {
        typeCode: 'PKWT_BARU',
        contractNumber: '101/PKWT-PMPI/XII/2026',
        representativeName: 'MARIA DINI PRASETIO, S.T.',
        representativeTitle: 'HRGA SPV',
        startDate: '2026-12-07',
        endDate: '2027-06-06',
        employeeSnapshot: buildPkwtEmployeeSnapshot(sampleEmployee),
      },
    };

    const content = buildPkwtLegalDocumentContent({
      request: legacyUpperRequest,
      companyName: 'PT Putra Mandiri Perkasa Indonesia',
    });

    expect(content.representativeName).toBe('Maria Dini Prasetio, S.T.');
    expect(
      content.firstParty.fields.find((f) => f.label === 'Nama')?.value,
    ).toBe('Maria Dini Prasetio, S.T.');
    expect(
      content.secondParty.fields.find((f) => f.label === 'Nama')?.value,
    ).toBe('Kevin Pebie Ali');
    expect(content.preamble).toContain('PT. PUTRA MANDIRI PERKASA INDONESIA');
  });

  it('menyusun dokumen hukum PKWTT (Waktu Tidak Tertentu) tanpa tanggal berakhir kontrak', () => {
    const pkwttRequest: Extract<SubmissionRequest, { category: 'surat-pkwt' }> = {
      id: 'pkwtt-1',
      documentNumber: 'PMPI-PKWT-20261207-102',
      schemaVersion: 3,
      category: 'surat-pkwt',
      status: 'submitted-locally',
      requestDate: '2026-12-07',
      createdAt: '2026-12-07T08:00:00.000Z',
      updatedAt: '2026-12-07T08:00:00.000Z',
      employee: {
        fullName: sampleEmployee.fullName,
        employeeNumber: `${sampleEmployee.employeeCode} / ${sampleEmployee.nationalId}`,
        position: sampleEmployee.position,
        department: sampleEmployee.department,
      },
      details: {
        typeCode: 'PKWT_BARU',
        contractType: 'PKWTT',
        contractNumber: '102/PKWTT-PMPI/XII/2026',
        startDate: '2026-12-07',
        employeeSnapshot: buildPkwtEmployeeSnapshot(sampleEmployee),
      },
    };

    const content = buildPkwtLegalDocumentContent({
      request: pkwttRequest,
      companyName: 'PT Putra Mandiri Perkasa Indonesia',
    });

    const serialized = JSON.stringify(content).toLowerCase();
    expect(content.contractNumber).toBe('102/PKWTT-PMPI/XII/2026');
    expect(serialized).toContain('waktu tidak tertentu');
    expect(serialized).toContain('karyawan tetap');
  });
});
