import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculatePkwtDurationSummary,
  calculatePkwtEndDateFromDurationMonths,
  detectPkwtExactDurationMonths,
  parsePkwtDurationMonthsInput,
  syncPkwtOnDurationChange,
  syncPkwtOnEmployeePrefill,
  syncPkwtOnEndDateChange,
  syncPkwtOnStartDateChange,
} from './pkwt-duration.ts';

test('calculatePkwtEndDateFromDurationMonths applies D-1 monthly boundary rule (5th -> 4th next month)', () => {
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-03-05', 1), '2026-04-04');
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-05-05', 3), '2026-08-04');
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-12-07', 6), '2027-06-06');
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-11-15', 3), '2027-02-14');
});

test('calculatePkwtEndDateFromDurationMonths handles 1st of month and month-end/leap-year edges cleanly', () => {
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-01-01', 1), '2026-01-31');
  assert.equal(calculatePkwtEndDateFromDurationMonths('2027-01-01', 12), '2027-12-31');
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-02-01', 1), '2026-02-28');
  assert.equal(calculatePkwtEndDateFromDurationMonths('2028-02-01', 1), '2028-02-29');

  // Month-end start dates clamp into shorter target months instead of overflowing
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(calculatePkwtEndDateFromDurationMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-03-31', 1), '2026-04-30');
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-03-31', 2), '2026-05-30');

  assert.equal(calculatePkwtEndDateFromDurationMonths('invalid', 1), null);
  assert.equal(calculatePkwtEndDateFromDurationMonths('2026-03-05', 0), null);
});

test('detectPkwtExactDurationMonths and calculatePkwtDurationSummary round-trip cleanly', () => {
  assert.equal(detectPkwtExactDurationMonths('2026-03-05', '2026-04-04'), 1);
  assert.equal(detectPkwtExactDurationMonths('2026-12-07', '2027-06-06'), 6);
  assert.equal(detectPkwtExactDurationMonths('2027-01-01', '2027-12-31'), 12);
  assert.equal(detectPkwtExactDurationMonths('2026-01-31', '2026-02-28'), 1);
  assert.equal(detectPkwtExactDurationMonths('2026-03-05', '2026-04-10'), null);
  assert.equal(detectPkwtExactDurationMonths('2026-03-05', '2026-03-20'), null);

  const exact = calculatePkwtDurationSummary('2026-03-05', '2026-04-04');
  assert.equal(exact.valid, true);
  assert.equal(exact.isExactMonths, true);
  assert.equal(exact.fullMonths, 1);
  assert.equal(exact.remainingDays, 0);
  assert.equal(exact.label, '1 bulan (31 hari kalender)');

  const custom = calculatePkwtDurationSummary('2026-03-05', '2026-04-10');
  assert.equal(custom.valid, true);
  assert.equal(custom.isExactMonths, false);
  assert.equal(custom.fullMonths, 1);
  assert.equal(custom.remainingDays, 6);
  assert.equal(custom.label, '1 bulan 6 hari (37 hari kalender)');
});

test('bidirectional PKWT state sync keeps startDate, durationMonths, and endDate synchronized', () => {
  // 1. User fills start date, then duration -> end date auto-updates
  const s1 = syncPkwtOnStartDateChange(
    { startDate: '', durationMonths: '', endDate: '' },
    '2026-05-05',
  );
  assert.deepEqual(s1, { startDate: '2026-05-05', durationMonths: '', endDate: '' });

  const s2 = syncPkwtOnDurationChange(s1, '1');
  assert.deepEqual(s2, {
    startDate: '2026-05-05',
    durationMonths: '1',
    endDate: '2026-06-04',
  });

  // 2. User changes duration to 6 -> end date auto-updates to Nov 4
  const s3 = syncPkwtOnDurationChange(s2, '6');
  assert.deepEqual(s3, {
    startDate: '2026-05-05',
    durationMonths: '6',
    endDate: '2026-11-04',
  });

  // 3. User changes start date to June 10 while duration is 6 -> end date shifts to Dec 9
  const s4 = syncPkwtOnStartDateChange(s3, '2026-06-10');
  assert.deepEqual(s4, {
    startDate: '2026-06-10',
    durationMonths: '6',
    endDate: '2026-12-09',
  });

  // 4. User changes end date manually to 2026-09-09 -> duration updates to 3
  const s5 = syncPkwtOnEndDateChange(s4, '2026-09-09');
  assert.deepEqual(s5, {
    startDate: '2026-06-10',
    durationMonths: '3',
    endDate: '2026-09-09',
  });

  // 5. User changes end date manually to a custom non-exact date -> duration clears
  const s6 = syncPkwtOnEndDateChange(s5, '2026-09-15');
  assert.deepEqual(s6, {
    startDate: '2026-06-10',
    durationMonths: '',
    endDate: '2026-09-15',
  });

  // 6. User enters duration first before start date, then sets start date -> end date auto-computes
  const dFirst = syncPkwtOnDurationChange(
    { startDate: '', durationMonths: '', endDate: '' },
    '3',
  );
  assert.deepEqual(dFirst, { startDate: '', durationMonths: '3', endDate: '' });
  const thenStart = syncPkwtOnStartDateChange(dFirst, '2026-08-05');
  assert.deepEqual(thenStart, {
    startDate: '2026-08-05',
    durationMonths: '3',
    endDate: '2026-11-04',
  });

  // 7. Picking an employee populates duration automatically from their dates
  const empPrefill = syncPkwtOnEmployeePrefill(
    { startDate: '', durationMonths: '', endDate: '' },
    '2026-12-07',
    '2027-06-06',
  );
  assert.deepEqual(empPrefill, {
    startDate: '2026-12-07',
    durationMonths: '6',
    endDate: '2027-06-06',
  });

  assert.equal(parsePkwtDurationMonthsInput('6'), 6);
  assert.equal(parsePkwtDurationMonthsInput('0'), null);
  assert.equal(parsePkwtDurationMonthsInput('-3'), null);
});
