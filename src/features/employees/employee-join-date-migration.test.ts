import { describe, expect, it } from 'vitest';
import {
  isContractYear2026OrLater,
  migrateEmployeeDataset,
  migrateEmployeeStartDateToJoinDate,
} from './employee-join-date-migration';

interface TestEmployeeDates {
  id: string;
  fullName: string;
  employmentStatus?: 'tetap' | 'kontrak';
  joinDate?: string;
  employmentStartDate?: string;
  employmentEndDate?: string;
}

describe('employee joinDate migration from employmentStartDate', () => {
  it('detects 2026 and later contract start dates accurately', () => {
    expect(isContractYear2026OrLater('2026-11-18')).toBe(true);
    expect(isContractYear2026OrLater('2026-01-01')).toBe(true);
    expect(isContractYear2026OrLater('2027-02-15')).toBe(true);
    expect(isContractYear2026OrLater('2025-12-31')).toBe(false);
    expect(isContractYear2026OrLater('2016-01-11')).toBe(false);
    expect(isContractYear2026OrLater(undefined)).toBe(false);
    expect(isContractYear2026OrLater('')).toBe(false);
  });

  it('moves employmentStartDate before 2026 to joinDate and clears employmentStartDate', () => {
    const legacy: TestEmployeeDates = {
      id: 'emp-151160001',
      fullName: 'Sumiati Sulaiman',
      employmentStatus: 'tetap',
      employmentStartDate: '2016-01-11',
    };

    const migrated = migrateEmployeeStartDateToJoinDate(legacy);
    expect(migrated.joinDate).toBe('2016-01-11');
    expect(migrated.employmentStartDate).toBeUndefined();
    expect('employmentStartDate' in migrated).toBe(false);

    const legacyPre2026Kontrak: TestEmployeeDates = {
      id: 'emp-151250016',
      fullName: 'Suhud',
      employmentStatus: 'kontrak',
      employmentStartDate: '2025-11-18',
      employmentEndDate: '2026-11-18',
    };

    const migratedKontrak = migrateEmployeeStartDateToJoinDate(legacyPre2026Kontrak);
    expect(migratedKontrak.joinDate).toBe('2025-11-18');
    expect(migratedKontrak.employmentStartDate).toBeUndefined();
    expect(migratedKontrak.employmentEndDate).toBe('2026-11-18');
  });

  it('copies 2026 employmentStartDate into joinDate while keeping employmentStartDate', () => {
    const anisa: TestEmployeeDates = {
      id: 'emp-151260021',
      fullName: 'Anisa Al-Mas',
      employmentStatus: 'kontrak',
      employmentStartDate: '2026-11-18',
      employmentEndDate: '2027-05-17',
    };

    const migrated = migrateEmployeeStartDateToJoinDate(anisa);
    expect(migrated.joinDate).toBe('2026-11-18');
    expect(migrated.employmentStartDate).toBe('2026-11-18');
    expect(migrated.employmentEndDate).toBe('2027-05-17');
  });

  it('is idempotent and preserves records that already have joinDate or lack employmentStartDate', () => {
    const alreadyMigrated: TestEmployeeDates = {
      id: 'emp-custom',
      fullName: 'Budi',
      joinDate: '2024-01-05',
      employmentStartDate: '2026-01-05',
    };
    const blank: TestEmployeeDates = {
      id: 'emp-jeremi',
      fullName: 'Jeremi Khoe',
    };

    const results = migrateEmployeeDataset([alreadyMigrated, blank]);
    expect(results[0]).toEqual(alreadyMigrated);
    expect(results[1]).toEqual(blank);
  });
});
