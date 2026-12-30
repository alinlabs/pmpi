import { describe, expect, it } from 'vitest';
import { parseCsvDateToIso, parseEmployeesCsv } from './csv-employee-parser';

const SAMPLE_HR_CSV = [
  'NO;ID KARYAWAN;ID FINGER;NAMA;JENIS KELAMIN;TGL LAHIR;TEMPAT LAHIR;NIK;NPWP;POSISI;GRADE;STATUS;TGL MASUK;TGL BERAKHIR;AGAMA;PENDIDIKAN;KOTA DOMISILI;KECAMATAN DOMISILI;KELURAHAN DOMISILI;ALAMAT DOMISILI;KOTA KTP;KECAMATAN KTP;KELURAHAN KTP;ALAMAT KTP;NO WA;EMAIL',
  '1;151160001;24;SUMIATI SULAIMAN;P;29/05/1969;JAKARTA;3175026905690004;;AR STAFF;G03;TETAP;11/01/2016;;KRISTEN;SMA/SMK;JAKARTA TIMUR;PULOGADUNG;KAYU PUTIH;JL BATU PANDAN SUTRA/ 12A;JAKARTA TIMUR;PULOGADUNG;KAYU PUTIH;JL BATU PANDAN SUTRA/ 12A;62818818293;MELINGDEXTONE@GMAIL.COM',
  '5;151160007;151160007;FERRY DWICAHYA KSATRIA;L;27/07/1991;JAKARTA;2;2;DIRECTOR;G18;TETAP;01/01/2016;;BUDDHA;;;;;;;;;;',
  '57;151260020;;MARIA DINI PRASETIO;P;12/10/1995;JAKARTA;3174011210950001;;SPV HRGA;G09;KONTRAK;12/10/2026;12/04/2027;KATOLIK;S1;;;;;;;;;;',
  '60;151260023;;ALVAREZA HILKA PRATAMA;L;07/12/2001;PURWAKARTA;3214010712010001;;IT DEVELOPMENT STAFF;G05;KONTRAK;07-DEC-26;07-DEC-26;ISLAM;S1;JAKARTA UTARA;KELAPA GADING;KELAPA GADING;JL BOULEVARD;PURWAKARTA;PURWAKARTA;NAGRI KIDUL;JL VETERAN;;',
  ';;;REZA - CATATAN FOOTER KOSONG;;;;;;;;;;;;;;;;;;;;;;',
  '',
].join('\n');

describe('csv-employee-parser', () => {
  it('mengonversi format tanggal DD/MM/YYYY, DD-MMM-YY, dan YYYY-MM-DD ke ISO YYYY-MM-DD', () => {
    expect(parseCsvDateToIso('29/05/1969')).toBe('1969-05-29');
    expect(parseCsvDateToIso('25-FEB-27')).toBe('2027-02-25');
    expect(parseCsvDateToIso('07-DEC-26')).toBe('2026-12-07');
    expect(parseCsvDateToIso('2026-12-10')).toBe('2026-12-10');
    expect(parseCsvDateToIso('')).toBeUndefined();
    expect(parseCsvDateToIso(undefined)).toBeUndefined();
  });

  it('mem-parse baris karyawan CSV dengan benar dan mengabaikan baris kosong/footer', () => {
    const employees = parseEmployeesCsv(SAMPLE_HR_CSV);

    expect(employees).toHaveLength(4);
    expect(employees.some((emp) => emp.fullName.includes('REZA -'))).toBe(false);

    const tetapCount = employees.filter((emp) => emp.employmentStatus === 'tetap').length;
    const kontrakCount = employees.filter((emp) => emp.employmentStatus === 'kontrak').length;
    expect(tetapCount).toBe(2);
    expect(kontrakCount).toBe(2);

    const row1 = employees.find((emp) => emp.employeeCode === '151160001');
    expect(row1).toBeDefined();
    expect(row1?.fullName).toBe('Sumiati Sulaiman');
    expect(row1?.fingerId).toBe('24');
    expect(row1?.gender).toBe('Perempuan');
    expect(row1?.birthDate).toBe('1969-05-29');
    expect(row1?.birthPlace).toBe('Jakarta');
    expect(row1?.nationalId).toBe('3175026905690004');
    expect(row1?.position).toBe('AR Staff');
    expect(row1?.grade).toBe('G03');
    expect(row1?.religion).toBe('Kristen');
    expect(row1?.educationLevel).toBe('SMA/SMK');
    expect(row1?.employmentStatus).toBe('tetap');
    expect(row1?.employmentStartDate).toBe('2016-01-11');
    expect(row1?.employmentEndDate).toBeUndefined();
    expect(row1?.department).toBe('Finance, Accounting & Tax');
    expect(row1?.directSupervisorPosition).toBe('Finance SPV');
    expect(row1?.email).toBe('melingdextone@gmail.com');

    const row5 = employees.find((emp) => emp.employeeCode === '151160007');
    expect(row5).toBeDefined();
    expect(row5?.fullName).toBe('Ferry Dwicahya Ksatria');
    expect(row5?.nationalId).toBe('2');
    expect(row5?.taxId).toBe('2');
    expect(row5?.grade).toBe('G18');
    expect(row5?.religion).toBe('Buddha');
    expect(row5?.department).toBe('Direksi');
    expect(row5?.directSupervisorRoleCode).toBeUndefined();

    const row57 = employees.find((emp) => emp.employeeCode === '151260020');
    expect(row57).toBeDefined();
    expect(row57?.fullName).toBe('Maria Dini Prasetio');
    expect(row57?.employmentStatus).toBe('kontrak');
    expect(row57?.employmentStartDate).toBe('2026-10-12');
    expect(row57?.employmentEndDate).toBe('2027-04-12');
    expect(row57?.department).toBe('HRGA');
    expect(row57?.directSupervisorPosition).toBe('Direktur');

    const row60 = employees.find((emp) => emp.employeeCode === '151260023');
    expect(row60).toBeDefined();
    expect(row60?.fullName).toBe('Alvareza Hilka Pratama');
    expect(row60?.domicileAddress?.city).toBe('Jakarta Utara');
    expect(row60?.ktpAddress?.city).toBe('Purwakarta');
    expect(row60?.domicileAddress?.sameAsKtp).toBe(false);
    expect(row60?.employmentStartDate).toBe('2026-12-07');
    expect(row60?.employmentEndDate).toBe('2026-12-07');
  });
});
