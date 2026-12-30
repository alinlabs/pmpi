import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  DEFAULT_EMPLOYEE_CATEGORY,
  OUTSOURCING_EMPLOYEE_CATEGORY,
  employeeRecordV4Schema,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import {
  mergeOsSeedEmployees,
  normalizeOsEmail,
  normalizeOsNationalId,
  parseBankAccountNumber,
  parseBasicSalaryIdr,
  parseOsCsvDateToIso,
  parseOsEmployeesCsv,
  parseOsIndonesianAddress,
} from './os-employee-csv-parser';

describe('os-employee-csv-parser', () => {
  it('parses dates, salaries, bank accounts, emails, and NIK anomalies safely', () => {
    assert.equal(parseOsCsvDateToIso('12/08/2026'), '2026-08-12');
    assert.equal(parseOsCsvDateToIso('32/01/2026'), undefined);

    assert.equal(parseBasicSalaryIdr('4.192.837'), 4192837);
    assert.equal(parseBasicSalaryIdr(''), undefined);

    assert.equal(parseBankAccountNumber('1120028005481'), '1120028005481');
    assert.equal(parseBankAccountNumber('0'), undefined);
    assert.equal(parseBankAccountNumber(''), undefined);

    const sciNik = normalizeOsNationalId('3,27509E+15');
    assert.equal(sciNik.value, '');
    assert.ok(sciNik.anomaly);

    const shortNik = normalizeOsNationalId('137106030900004');
    assert.equal(shortNik.value, '137106030900004');
    assert.ok(shortNik.anomaly);

    const fixedEmail = normalizeOsEmail('ARYALESMANA123@GMAIL.CPM');
    assert.equal(fixedEmail.value, 'aryalesmana123@gmail.com');
    assert.ok(fixedEmail.anomaly);
  });

  it('parses structured Indonesian addresses and fixes known province typos', () => {
    const addr1 = parseOsIndonesianAddress({
      rawAddress:
        'JL TANAH MAS LR RAMBUTAN 2 RT 005 RW 002 KEL TANAH MAS KEC TALANG KELAPA KAB BANYUASIN PROV SUMATERA SELATAN',
      rawCity: 'BANYUASIN',
      rawDistrict: 'TALANG KELAPA',
      rawVillage: 'TANAH MAS',
    });
    assert.deepEqual(addr1, {
      province: 'Sumatera Selatan',
      city: 'Banyuasin',
      district: 'Talang Kelapa',
      village: 'Tanah Mas',
      rt: '005',
      rw: '002',
      detail: 'Jl. Tanah Mas Lr. Rambutan 2',
      postalCode: '',
    });

    const addrComma = parseOsIndonesianAddress({
      rawAddress:
        'KP. BARU RT. 001 RW, 003 KEL. JURUMUDI KEC. BENDA KAB. KOTA TANGERANG PROV. BANTEN',
      rawCity: 'KOTA TANGERANG',
      rawDistrict: 'BENDA',
      rawVillage: 'JURUMUDI',
    });
    assert.equal(addrComma?.rt, '001');
    assert.equal(addrComma?.rw, '003');
    assert.equal(addrComma?.province, 'Banten');
    assert.equal(addrComma?.city, 'Kota Tangerang');

    const addrTegal = parseOsIndonesianAddress({
      rawAddress:
        'LEBAKWANGI RT. 003 RW. 003 KEL. LEBAKWANGI KEC. JATINEGARA KAB. TEGAL PROV. JAWA BARAT',
      rawCity: 'TEGAL',
      rawDistrict: 'JATINEGARA',
      rawVillage: 'LEBAKWANGI',
    });
    assert.equal(addrTegal?.province, 'Jawa Tengah');

    const addrJateng = parseOsIndonesianAddress({
      rawAddress:
        'DK SLAWI RT. 004 RW. 001 KEL. MANGGIS KEC. SIRAMPOG KAB. BREBES PROV. JATENG',
      rawCity: 'BREBES',
      rawDistrict: 'SIRAMPOG',
      rawVillage: 'MANGGIS',
    });
    assert.equal(addrJateng?.province, 'Jawa Tengah');
  });

  it('parses all 43 rows of os-data.csv as valid Outsourcing records', () => {
    const csvText = fs.readFileSync('os-data.csv', 'utf8');
    const existingRaw = JSON.parse(fs.readFileSync('database-karyawan.json', 'utf8')) as {
      items: EmployeeRecord[];
    };
    const { records, anomalies } = parseOsEmployeesCsv(csvText, {
      existingEmployees: existingRaw.items,
    });

    assert.equal(records.length, 43);
    assert.ok(anomalies.length >= 6);
    assert.ok(records.every((r) => r.category === OUTSOURCING_EMPLOYEE_CATEGORY));
    assert.ok(records.every((r) => (r.basicSalary ?? 0) > 0));
    assert.ok(records.every((r) => Boolean(r.ktpAddress?.province)));

    const aldyRep = records.find((r) => r.employeeCode === '152260055');
    assert.equal(aldyRep?.directSupervisorEmployeeCode, '151250021');
    assert.equal(aldyRep?.directSupervisorName, 'Muhammad Aldy Purnama R');

    const gunawan = records.find((r) => r.employeeCode === '152260029');
    assert.equal(gunawan?.nationalId, '');

    const arya = records.find((r) => r.employeeCode === '152260046');
    assert.equal(arya?.email, 'aryalesmana123@gmail.com');

    const nurdin = records.find((r) => r.employeeCode === '152260026');
    assert.equal(nurdin?.ktpAddress?.province, 'Jawa Tengah');
  });

  it('transitions overlapping Organic records in-place and is idempotent', () => {
    const existingOrganic = employeeRecordV4Schema.parse({
      id: 'emp-151250006',
      schemaVersion: 4,
      employeeCode: '151250006',
      fingerId: '161',
      nationalId: '3302081610930003',
      fullName: 'Rizki Jomantri',
      position: 'Sales Purwokerto',
      department: 'Sales',
      employmentStatus: 'kontrak',
      category: DEFAULT_EMPLOYEE_CATEGORY,
      joinDate: '2025-06-02',
      employmentEndDate: '2026-12-02',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });

    const seedOs = employeeRecordV4Schema.parse({
      id: 'emp-152260058',
      schemaVersion: 4,
      employeeCode: '152260058',
      nationalId: '3302081610930003',
      fullName: 'Rizki Jomantri',
      position: 'Sales Area Haddy',
      department: 'Sales',
      grade: 'OA1',
      employmentStatus: 'kontrak',
      category: OUTSOURCING_EMPLOYEE_CATEGORY,
      joinDate: '2026-12-02',
      employmentStartDate: '2026-12-02',
      bankAccountNumber: '1200015271815',
      basicSalary: 5729876,
      createdAt: '2026-12-29T00:00:00.000Z',
      updatedAt: '2026-12-29T00:00:00.000Z',
    });

    const mergedOnce = mergeOsSeedEmployees([existingOrganic], [seedOs]);
    assert.equal(mergedOnce.length, 1);
    assert.equal(mergedOnce[0].id, 'emp-151250006');
    assert.equal(mergedOnce[0].employeeCode, '152260058');
    assert.equal(mergedOnce[0].fingerId, '161');
    assert.equal(mergedOnce[0].position, 'Sales Purwokerto');
    assert.equal(mergedOnce[0].joinDate, '2025-06-02');
    assert.equal(mergedOnce[0].employmentEndDate, undefined);
    assert.equal(mergedOnce[0].category, OUTSOURCING_EMPLOYEE_CATEGORY);
    assert.equal(mergedOnce[0].basicSalary, 5729876);

    const mergedTwice = mergeOsSeedEmployees(mergedOnce, [seedOs]);
    assert.deepEqual(mergedTwice, mergedOnce);
  });
});
