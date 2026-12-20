import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSuratTeguranTemplateSummary,
  calculateLateMinutesFromTimes,
  createEmptyTeguranIncidentRow,
  formatSuratTeguranIncidentDateSpan,
  formatWeekdayShortId,
  resolveSuratTeguranPrimaryIncidentDate,
  sanitizeSuratTeguranIncidentEntries,
  summarizeSuratTeguranEntries,
} from './surat-teguran-helpers';

test('calculateLateMinutesFromTimes computes lateness duration in minutes accurately', () => {
  assert.equal(calculateLateMinutesFromTimes('08:00', '08:35'), 35);
  assert.equal(calculateLateMinutesFromTimes('08:00', '09:15'), 75);
  assert.equal(calculateLateMinutesFromTimes('08:00', '07:55'), 0);
  assert.equal(calculateLateMinutesFromTimes('08:00', '08:00'), 0);
  assert.equal(calculateLateMinutesFromTimes('08:00', ''), null);
  assert.equal(calculateLateMinutesFromTimes('invalid', '08:30'), null);
});

test('sanitizeSuratTeguranIncidentEntries filters empty dates, auto-computes minutes, and sorts chronologically', () => {
  const rows = [
    {
      ...createEmptyTeguranIncidentRow('r2', '08:00', '2026-12-10'),
      actualTime: '08:40',
      note: 'Tanpa kabar',
    },
    {
      ...createEmptyTeguranIncidentRow('r-empty', '08:00', ''),
      actualTime: '08:20',
    },
    {
      ...createEmptyTeguranIncidentRow('r1', '08:00', '2026-12-07'),
      actualTime: '08:25',
      lateMinutes: '25',
      note: 'Macet jalan',
    },
  ];

  const lateEntries = sanitizeSuratTeguranIncidentEntries(
    [
      {
        ...createEmptyTeguranIncidentRow('r2', '08:00', '2026-12-10'),
        actualTime: '08:40',
        lateMinutes: '999',
        note: 'Tanpa kabar',
      },
      {
        ...createEmptyTeguranIncidentRow('r-empty', '08:00', ''),
        actualTime: '08:20',
      },
      {
        ...createEmptyTeguranIncidentRow('r1', '08:00', '2026-12-07'),
        actualTime: '08:25',
        lateMinutes: '10',
        note: 'Macet jalan',
      },
    ],
    'KETERLAMBATAN',
  );
  assert.equal(lateEntries.length, 2);
  assert.equal(lateEntries[0].date, '2026-12-07');
  assert.equal(lateEntries[0].lateMinutes, 25);
  assert.equal(lateEntries[0].note, undefined);
  assert.equal(lateEntries[1].date, '2026-12-10');
  assert.equal(lateEntries[1].lateMinutes, 40);
  assert.equal(lateEntries[1].note, undefined);
  assert.equal(
    resolveSuratTeguranPrimaryIncidentDate(lateEntries, '2026-12-15'),
    '2026-12-07',
  );
  assert.equal(resolveSuratTeguranPrimaryIncidentDate([], '2026-12-15'), '2026-12-15');

  const absenceEntries = sanitizeSuratTeguranIncidentEntries(rows, 'TIDAK_MASUK');
  assert.equal(absenceEntries[0].note, 'Macet jalan');
  assert.equal(absenceEntries[1].note, 'Tanpa kabar');
});

test('summarizeSuratTeguranEntries, buildSuratTeguranTemplateSummary, and span formatting summarize multi-date lateness', () => {
  const entries = sanitizeSuratTeguranIncidentEntries(
    [
      { ...createEmptyTeguranIncidentRow('a', '08:00', '2026-12-07'), actualTime: '08:30' },
      { ...createEmptyTeguranIncidentRow('b', '08:00', '2026-12-09'), actualTime: '08:45' },
      { ...createEmptyTeguranIncidentRow('c', '08:00', '2026-12-12'), actualTime: '08:20' },
    ],
    'KETERLAMBATAN',
  );

  const stats = summarizeSuratTeguranEntries(entries);
  assert.equal(stats.count, 3);
  assert.equal(stats.totalLateMinutes, 95);
  assert.equal(stats.firstDate, '2026-12-07');
  assert.equal(stats.lastDate, '2026-12-12');

  const summaryText = buildSuratTeguranTemplateSummary(
    'KETERLAMBATAN',
    stats.count,
    stats.totalLateMinutes,
  );
  assert.equal(summaryText.includes('3 kali'), true);
  assert.equal(summaryText.includes('95 menit'), true);
  assert.equal(summaryText.includes('Lampiran Surat Teguran'), true);

  const span = formatSuratTeguranIncidentDateSpan(entries);
  assert.equal(span.includes('(3 tanggal)'), true);
  assert.equal(formatWeekdayShortId('2026-12-07'), 'Sen');
});
