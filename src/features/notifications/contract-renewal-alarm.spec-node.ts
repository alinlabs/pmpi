import test from 'node:test';
import assert from 'node:assert/strict';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import {
  buildContractPushSnapshot,
  evaluateContractRenewalAlarmTargets,
  formatContractRenewalAlarmMessage,
  formatDailyReminderScheduleLabel,
  getNextDailyAlarmDescription,
  isDailyContractAlarmDue,
  loadContractAlarmState,
  markContractAlarmTriggered,
  snoozeContractAlarmState,
} from './contract-renewal-alarm';

type EmployeeV4Record = Extract<EmployeeRecord, { schemaVersion: 4 }>;

function makeEmployee(
  overrides: Partial<EmployeeV4Record> & { id: string; fullName: string },
): EmployeeRecord {
  const { id, fullName, ...rest } = overrides;
  return {
    schemaVersion: 4,
    id,
    employeeCode: `EMP-${id}`,
    fingerId: '',
    nationalId: '3201010101900001',
    taxId: '',
    fullName,
    gender: 'Laki-laki',
    birthPlace: 'Jakarta',
    birthDate: '1995-01-01',
    joinDate: '2025-01-01',
    employmentStartDate: '2025-12-15',
    employmentEndDate: '2026-12-20',
    whatsappNumber: '08123456789',
    email: `${id}@pmpi.local`,
    department: 'Operational',
    position: 'Staff',
    grade: 'G01',
    employmentStatus: 'kontrak',
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...rest,
  };
}

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

test('evaluateContractRenewalAlarmTargets dan buildContractPushSnapshot menyaring kontrak aktif sesuai batas hari', () => {
  const employees: EmployeeRecord[] = [
    makeEmployee({ id: 'exp', fullName: 'Budi Lewat', employmentEndDate: '2026-12-05' }),
    makeEmployee({ id: 'soon10', fullName: 'Sari Sepuluh', employmentEndDate: '2026-12-23' }),
    makeEmployee({ id: 'soon40', fullName: 'Dian Empatpuluh', employmentEndDate: '2027-01-22' }),
    makeEmployee({ id: 'renewed', fullName: 'Rina Diperpanjang', employmentEndDate: '2026-12-18' }),
    makeEmployee({ id: 'tetap', fullName: 'Andi Tetap', employmentStatus: 'tetap', employmentEndDate: undefined }),
  ];

  const submissions: SubmissionRequest[] = [
    {
      id: 'sub-pkwt-1',
      schemaVersion: 3,
      documentNumber: '001/HRD/PKWT/XII/2026',
      category: 'surat-pkwt',
      requestDate: '2026-12-10',
      status: 'submitted-locally',
      createdAt: '2026-12-10T09:00:00.000Z',
      updatedAt: '2026-12-10T09:00:00.000Z',
      employee: {
        employeeNumber: 'EMP-renewed',
        fullName: 'Rina Diperpanjang',
        department: 'Operational',
        position: 'Staff',
      },
      details: {
        typeCode: 'PKWT_BARU',
        startDate: '2026-12-19',
        endDate: '2027-12-18',
      },
    },
  ];

  const eval30 = evaluateContractRenewalAlarmTargets({
    employees,
    submissions,
    maxDays: 30,
    scope: 'expired_and_within_days',
    referenceDate: '2026-12-13',
  });
  assert.deepEqual(
    eval30.targets.map((t) => t.employee.id),
    ['exp', 'soon10'],
  );

  const pushSnapshot = buildContractPushSnapshot({
    employees,
    submissions,
    referenceDate: '2026-12-13',
  });
  assert.deepEqual(
    pushSnapshot.map((s) => s.employeeId),
    ['exp', 'soon10', 'soon40'],
  );

  const message = formatContractRenewalAlarmMessage(eval30, 'id');
  assert.ok(message);
  assert.match(message.title, /2 Karyawan/);
});

test('isDailyContractAlarmDue dan getNextDailyAlarmDescription bekerja sesuai jam harian (08:00 WIB)', () => {
  // 07:59 WIB = 00:59 UTC (before 08:00 WIB)
  const before8amWib = new Date('2026-12-13T00:59:00.000Z');
  assert.equal(
    isDailyContractAlarmDue({
      enabled: true,
      contractAlertsEnabled: true,
      dailyTime: '08:00',
      timeZone: 'Asia/Jakarta',
      lastTriggeredDate: null,
      now: before8amWib,
    }),
    false,
  );
  assert.equal(
    getNextDailyAlarmDescription({
      enabled: true,
      contractAlertsEnabled: true,
      dailyTime: '08:00',
      timeZone: 'Asia/Jakarta',
      lastTriggeredDate: null,
      now: before8amWib,
    }),
    'Hari ini pukul 08:00 WIB',
  );

  // 08:00 WIB = 01:00 UTC -> due!
  const at8amWib = new Date('2026-12-13T01:00:00.000Z');
  assert.equal(
    isDailyContractAlarmDue({
      enabled: true,
      contractAlertsEnabled: true,
      dailyTime: '08:00',
      timeZone: 'Asia/Jakarta',
      lastTriggeredDate: null,
      now: at8amWib,
    }),
    true,
  );

  // Already triggered on 2026-12-13 -> wait until tomorrow
  assert.equal(
    isDailyContractAlarmDue({
      enabled: true,
      contractAlertsEnabled: true,
      dailyTime: '08:00',
      timeZone: 'Asia/Jakarta',
      lastTriggeredDate: '2026-12-13',
      now: new Date('2026-12-13T03:00:00.000Z'),
    }),
    false,
  );
  assert.equal(
    getNextDailyAlarmDescription({
      enabled: true,
      contractAlertsEnabled: true,
      dailyTime: '08:00',
      timeZone: 'Asia/Jakarta',
      lastTriggeredDate: '2026-12-13',
      now: new Date('2026-12-13T03:00:00.000Z'),
    }),
    'Besok pukul 08:00 WIB',
  );

  assert.equal(
    formatDailyReminderScheduleLabel('08:00', 'id'),
    'Setiap hari pukul 08:00 WIB',
  );
});

test('markContractAlarmTriggered dan snooze menyimpan tanggal picu dan status tunda', () => {
  const storage = makeMemoryStorage();
  const state = markContractAlarmTriggered(4, {
    storage,
    now: () => new Date('2026-12-13T01:00:00.000Z'),
    timeZone: 'Asia/Jakarta',
  });
  assert.equal(state.lastTriggeredDate, '2026-12-13');
  assert.equal(state.lastTargetCount, 4);

  const snoozed = snoozeContractAlarmState(15, {
    storage,
    now: () => new Date('2026-12-13T01:05:00.000Z'),
  });
  assert.equal(
    loadContractAlarmState(storage).snoozedUntil,
    snoozed.snoozedUntil,
  );
  assert.equal(
    isDailyContractAlarmDue({
      enabled: true,
      contractAlertsEnabled: true,
      dailyTime: '08:00',
      lastTriggeredDate: '2026-12-12',
      snoozedUntil: snoozed.snoozedUntil,
      now: new Date('2026-12-13T01:10:00.000Z'),
    }),
    false,
  );
});
