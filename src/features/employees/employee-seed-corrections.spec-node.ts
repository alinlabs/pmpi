import assert from 'node:assert/strict';
import test from 'node:test';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import {
  applyEmployeeSeedCorrections,
  ERY_DEPARTMENT,
  ERY_EMPLOYEE_CODE,
  ERY_POSITION,
  ERY_SEED_ID,
  FAT_MANAGER_POSITION,
  FAT_MANAGER_ROLE_CODE,
  JEREMI_DEPARTMENT,
  JEREMI_EMPLOYEE_CODE,
  JEREMI_FINGER_ID,
  JEREMI_FULL_NAME,
  JEREMI_POSITION,
  JEREMI_SEED_ID,
  JEREMI_SUPERVISOR_POSITION,
  JEREMI_SUPERVISOR_ROLE_CODE,
} from './employee-seed-corrections';

function buildBaseRecord(overrides: Partial<EmployeeRecord>): EmployeeRecord {
  return {
    id: 'emp-other',
    schemaVersion: 4,
    employeeCode: '151160001',
    nationalId: '3175026905690004',
    fullName: 'Sumiati Sulaiman',
    position: 'AR Staff',
    department: 'Finance, Accounting & Tax',
    category: 'Organic',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  } as EmployeeRecord;
}

test('applyEmployeeSeedCorrections updates Jeremy Khoe to Accounting Staff, 151260026, and fingerId 220', () => {
  const jeremi = buildBaseRecord({
    id: JEREMI_SEED_ID,
    employeeCode: '',
    fingerId: undefined,
    nationalId: '3172030603980009',
    fullName: 'Jeremi Khoe',
    position: 'Tax Staff',
    department: 'Finance, Accounting & Tax',
    directSupervisorRoleCode: 'FAT-TAX-SPV',
    directSupervisorPosition: 'Tax SPV',
  });
  const other = buildBaseRecord({});

  const result = applyEmployeeSeedCorrections([other, jeremi]);
  assert.equal(result[0], other);
  assert.equal(result[1].fullName, JEREMI_FULL_NAME);
  assert.equal(result[1].employeeCode, JEREMI_EMPLOYEE_CODE);
  assert.equal(result[1].fingerId, JEREMI_FINGER_ID);
  assert.equal(result[1].position, JEREMI_POSITION);
  assert.equal(result[1].department, JEREMI_DEPARTMENT);
  assert.equal(result[1].directSupervisorRoleCode, JEREMI_SUPERVISOR_ROLE_CODE);
  assert.equal(result[1].directSupervisorPosition, JEREMI_SUPERVISOR_POSITION);
});

test('applyEmployeeSeedCorrections avoids duplicate employeeCode if another record already uses 151260026', () => {
  const jeremi = buildBaseRecord({
    id: JEREMI_SEED_ID,
    employeeCode: '',
    fullName: 'Jeremi Khoe',
    position: 'Tax Staff',
  });
  const conflicting = buildBaseRecord({
    id: 'custom-emp-1',
    employeeCode: '151260026',
    fullName: 'Custom User',
  });

  const result = applyEmployeeSeedCorrections([conflicting, jeremi]);
  assert.equal(result[1].fullName, JEREMI_FULL_NAME);
  assert.equal(result[1].employeeCode, '');
  assert.equal(result[1].fingerId, JEREMI_FINGER_ID);
  assert.equal(result[1].position, JEREMI_POSITION);
});

test('applyEmployeeSeedCorrections updates Ery Rachmawati position and department', () => {
  const eryById = buildBaseRecord({
    id: ERY_SEED_ID,
    employeeCode: ERY_EMPLOYEE_CODE,
    nationalId: '332208454940001',
    fullName: 'Ery Rachmawati',
    position: 'Finance and Accounting Manager',
    department: 'Finance',
    directSupervisorRoleCode: 'DIR-DIR',
    directSupervisorPosition: 'Direktur',
  });
  const eryByCode = buildBaseRecord({
    id: 'imported-ery',
    employeeCode: ERY_EMPLOYEE_CODE,
    nationalId: '332208454940001',
    fullName: 'Ery Rachmawati',
    position: 'Finance and Accounting Manager',
    department: 'Finance, Accounting & Tax',
  });

  const result = applyEmployeeSeedCorrections([eryById, eryByCode]);
  for (const updated of result) {
    assert.equal(updated.position, ERY_POSITION);
    assert.equal(updated.department, ERY_DEPARTMENT);
  }
  assert.equal(result[0].directSupervisorRoleCode, 'DIR-DIR');
  assert.equal(result[0].directSupervisorPosition, 'Direktur');
});

test('applyEmployeeSeedCorrections reroutes Tax Staff to FAT-MGR and updates stale Finance Manager supervisor titles while keeping Jeremy Khoe under Accounting SPV', () => {
  const deysi = buildBaseRecord({
    id: 'emp-151250023',
    employeeCode: '151250023',
    fullName: 'Deysi Fahrasandi',
    position: 'Tax Staff',
    directSupervisorRoleCode: 'FAT-TAX-SPV',
    directSupervisorPosition: 'Tax SPV',
  });
  const robyEmptySup = buildBaseRecord({
    id: 'emp-151260018',
    employeeCode: '151260018',
    fullName: 'Roby Asit Effendi',
    position: 'Tax Staff',
    directSupervisorRoleCode: undefined,
    directSupervisorPosition: undefined,
  });
  const taxWithOldMgrTitle = buildBaseRecord({
    id: 'emp-tax-old-title',
    employeeCode: '151269990',
    fullName: 'Tax Lama',
    position: 'Tax Staff',
    directSupervisorRoleCode: 'FAT-MGR',
    directSupervisorPosition: 'Finance Manager',
  });
  const olivia = buildBaseRecord({
    id: 'emp-151160004',
    employeeCode: '151160004',
    fullName: 'Olivia Selvarany',
    position: 'Finance SPV',
    directSupervisorRoleCode: 'FAT-MGR',
    directSupervisorPosition: 'Finance Manager',
  });
  const legacyJeremi = buildBaseRecord({
    id: JEREMI_SEED_ID,
    employeeCode: '',
    fullName: 'Jeremi Khoe',
    position: 'Tax Staff',
    directSupervisorRoleCode: 'FAT-TAX-SPV',
    directSupervisorPosition: 'Tax SPV',
  });

  const [uDeysi, uRoby, uTaxOld, uOlivia, uJeremi] = applyEmployeeSeedCorrections([
    deysi,
    robyEmptySup,
    taxWithOldMgrTitle,
    olivia,
    legacyJeremi,
  ]);

  for (const updated of [uDeysi, uRoby, uTaxOld]) {
    assert.equal(updated.directSupervisorRoleCode, FAT_MANAGER_ROLE_CODE);
    assert.equal(updated.directSupervisorPosition, FAT_MANAGER_POSITION);
  }
  assert.equal(uOlivia.directSupervisorRoleCode, FAT_MANAGER_ROLE_CODE);
  assert.equal(uOlivia.directSupervisorPosition, FAT_MANAGER_POSITION);
  assert.equal(uJeremi.fullName, JEREMI_FULL_NAME);
  assert.equal(uJeremi.position, JEREMI_POSITION);
  assert.equal(uJeremi.directSupervisorRoleCode, JEREMI_SUPERVISOR_ROLE_CODE);
  assert.equal(uJeremi.directSupervisorPosition, JEREMI_SUPERVISOR_POSITION);
});

test('applyEmployeeSeedCorrections corrects fullName for coded v8 Jeremy Khoe records without altering unrelated names', () => {
  const codedLegacy = buildBaseRecord({
    id: 'emp-151260026',
    employeeCode: JEREMI_EMPLOYEE_CODE,
    fullName: 'Jeremi Khoe',
    position: JEREMI_POSITION,
    department: JEREMI_DEPARTMENT,
  });
  const unrelated = buildBaseRecord({
    id: 'emp-other-jeremi',
    employeeCode: '151260099',
    fullName: 'Jeremi Sihombing',
  });

  const [updatedCoded, untouched] = applyEmployeeSeedCorrections([codedLegacy, unrelated]);
  assert.equal(updatedCoded.fullName, JEREMI_FULL_NAME);
  assert.equal(untouched, unrelated);
});

test('applyEmployeeSeedCorrections backfills missing category to Organic and preserves custom category', () => {
  const missingCategory = buildBaseRecord({
    id: 'emp-no-cat',
    category: undefined,
  });
  const blankCategory = buildBaseRecord({
    id: 'emp-blank-cat',
    category: '   ',
  });
  const customCategory = buildBaseRecord({
    id: 'emp-custom-cat',
    category: 'Outsource',
  });

  const [uMissing, uBlank, uCustom] = applyEmployeeSeedCorrections([
    missingCategory,
    blankCategory,
    customCategory,
  ]);
  assert.equal(uMissing.category, 'Organic');
  assert.equal(uBlank.category, 'Organic');
  assert.equal(uCustom.category, 'Outsource');
  assert.equal(uCustom, customCategory);
});
