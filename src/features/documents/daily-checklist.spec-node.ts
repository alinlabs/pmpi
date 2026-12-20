import assert from 'node:assert/strict';
import test from 'node:test';
import submissionCatalog from '../../data/json/submission-types.json';
import {
  createSubmissionInputSchema,
  submissionRequestSchema,
  type SubmissionRequest,
} from '../../data/schemas/submission-request-schema';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import {
  buildCandidateDocumentPayload,
  buildInitialDocumentValues,
  buildUnsavedPreviewSubmissionRequest,
} from '../../pages/dokumen/document-form-helpers';
import { buildPreviewSections } from '../../pages/dokumen/document-preview-sections';
import { buildDailyChecklistPdf } from '../../pdf-generator/daily-checklist-pdf-builder';
import {
  addDailyChecklistTask,
  buildDefaultDailyChecklistTasks,
  calculateDailyChecklistSummary,
  calculateDailyChecklistSummaryByRange,
  formatDailyChecklistOrientationLabel,
  formatDailyChecklistRangeLabel,
  formatDailyChecklistSubtitle,
  formatPeriodMonthId,
  getDaysInDateRange,
  getDaysInMonthCalendar,
  getMonthDateBounds,
  getMonthDayCount,
  isValidPeriodMonth,
  mergeDailyChecklistTasks,
  mergeDailyChecklistTasksForRange,
  normalizeCheckedDays,
  normalizeDailyChecklistOrientation,
  removeDailyChecklistTask,
  resolveChecklistDateRange,
  resolveDailyChecklistPdfOrientation,
  resolveDefaultPeriodMonth,
  setDailyChecklistRowDates,
  setDailyChecklistRowDays,
  toggleDailyChecklistCell,
  toggleDailyChecklistColumn,
  toggleDailyChecklistDate,
  toggleDailyChecklistDateColumn,
  updateDailyChecklistTask,
} from './daily-checklist';

function getDailyChecklistCatalog(): SubmissionCategoryCatalogItem {
  const found = (submissionCatalog.items as SubmissionCategoryCatalogItem[]).find(
    (item) => item.category === 'checklist-daily',
  );
  assert.ok(found, 'Missing catalog entry for checklist-daily');
  return found;
}

test('getMonthDayCount and getDaysInMonthCalendar handle 28, 29, 30, 31-day months, workWeek, and holidays accurately', () => {
  assert.equal(getMonthDayCount('2025-02'), 28);
  assert.equal(getMonthDayCount('2024-02'), 29);
  assert.equal(getMonthDayCount('2026-11'), 30);
  assert.equal(getMonthDayCount('2026-12'), 31);
  assert.equal(isValidPeriodMonth('2026-12'), true);
  assert.equal(isValidPeriodMonth('2026-13'), false);
  assert.equal(formatPeriodMonthId('2026-12'), 'Desember 2026');
  assert.equal(resolveDefaultPeriodMonth('2026-08-19'), '2026-08');

  const decDays = getDaysInMonthCalendar('2026-12', [1, 2, 3, 4, 5, 6], ['2026-12-25']);
  assert.equal(decDays.length, 31);
  // 2026-12-06 is Sunday, 2026-12-25 is holiday (Friday)
  const dec6 = decDays.find((d) => d.day === 6);
  const dec25 = decDays.find((d) => d.day === 25);
  const dec26 = decDays.find((d) => d.day === 26);
  assert.equal(dec6?.isSunday, true);
  assert.equal(dec6?.isWorkingDay, false);
  assert.equal(dec25?.isHoliday, true);
  assert.equal(dec25?.isWorkingDay, false);
  assert.equal(dec26?.isWorkingDay, true);
});

test('daily checklist tasks include the 8 requested items in order and support cell, column, working-day row, custom add/update/remove, and normalization', () => {
  const defaults = buildDefaultDailyChecklistTasks();
  assert.deepEqual(
    defaults.map((item) => item.label),
    [
      'Cek Presensi Masuk',
      'Cek Ketidakhadiran',
      'Cek Keterlambatan',
      'Verifikasi Ketidaksesuaian',
      'Pembuatan Dokumen',
      'Rekap Notulensi',
      'Cek Presensi Pulang',
      'Tambahan',
      'Laporan Harian',
    ],
  );
  assert.equal(defaults[0].code, 'DLY_CEK_PRESENSI_MASUK');
  assert.equal(defaults[0].label, 'Cek Presensi Masuk');

  // Toggle cell on & off
  let tasks = toggleDailyChecklistCell(defaults, 'DLY_CEK_PRESENSI_MASUK', 5, 31);
  tasks = toggleDailyChecklistCell(tasks, 'DLY_CEK_PRESENSI_MASUK', 2, 31);
  assert.deepEqual(tasks[0].checkedDays, [2, 5]);
  tasks = toggleDailyChecklistCell(tasks, 'DLY_CEK_PRESENSI_MASUK', 2, 31);
  assert.deepEqual(tasks[0].checkedDays, [5]);

  // Toggle column for day 10 turns all on, then toggles all off
  tasks = toggleDailyChecklistColumn(tasks, 10, undefined, 31);
  assert.equal(
    tasks.every((item) => item.checkedDays.includes(10)),
    true,
  );
  tasks = toggleDailyChecklistColumn(tasks, 10, undefined, 31);
  assert.equal(
    tasks.every((item) => item.checkedDays.includes(10)),
    false,
  );

  // Set row working days
  tasks = setDailyChecklistRowDays(tasks, 'DLY_CEK_PRESENSI_MASUK', [1, 2, 3, 30], true, 31);
  assert.deepEqual(tasks[0].checkedDays, [1, 2, 3, 5, 30]);
  tasks = setDailyChecklistRowDays(tasks, 'DLY_CEK_PRESENSI_MASUK', [1, 2, 3, 30], false, 31);
  assert.deepEqual(tasks[0].checkedDays, [5]);

  // Custom task add, update, remove (preserving at least 1 task)
  tasks = addDailyChecklistTask(tasks, 'Audit Mesin Finger Cabang', 'Absensi & Kehadiran');
  const custom = tasks[tasks.length - 1];
  assert.equal(custom.label, 'Audit Mesin Finger Cabang');
  assert.match(custom.code, /^DLY_CUSTOM_/);

  tasks = updateDailyChecklistTask(tasks, custom.code, {
    note: 'Pastikan sinkron jam 08.30',
  });
  assert.equal(tasks[tasks.length - 1].note, 'Pastikan sinkron jam 08.30');

  tasks = removeDailyChecklistTask(tasks, custom.code);
  assert.equal(tasks.length, defaults.length);

  // Merge normalizes invalid days beyond month length
  assert.deepEqual(normalizeCheckedDays([0, 1, 29, 30, 31, 5], 28), [1, 5]);
  const merged = mergeDailyChecklistTasks(
    [
      {
        code: 'DLY_CEK_PRESENSI_MASUK',
        category: 'Absensi & Kehadiran',
        label: 'Cek Presensi Masuk',
        checkedDays: [1, 29, 31],
        note: '  Harian pagi  ',
      },
    ],
    28,
  );
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].checkedDays, [1]);
  assert.equal(merged[0].note, 'Harian pagi');
});

test('calculateDailyChecklistSummary and formatDailyChecklistSubtitle compute per-task, per-day, and completion KPIs', () => {
  const tasks = [
    {
      code: 'DLY_CEK_PRESENSI_MASUK',
      category: 'Absensi & Kehadiran',
      label: 'Cek Presensi Masuk',
      checkedDays: [1, 2, 3],
      note: '',
    },
    {
      code: 'DLY_CEK_KETERLAMBATAN',
      category: 'Absensi & Kehadiran',
      label: 'Cek Keterlambatan',
      checkedDays: [1, 6], // 2026-12-06 is Sunday (non-working)
      note: '',
    },
  ];
  const summary = calculateDailyChecklistSummary(tasks, '2026-12', [1, 2, 3, 4, 5, 6], ['2026-12-25']);
  assert.equal(summary.totalTasks, 2);
  assert.equal(summary.daysInMonth, 31);
  // Dec 2026 has 4 Sundays (6,13,20,27) + 1 holiday (25) = 26 working days
  assert.equal(summary.workingDaysCount, 26);
  assert.equal(summary.totalChecks, 5);
  assert.equal(summary.workingDayChecks, 4);
  assert.equal(summary.perTaskCount['DLY_CEK_PRESENSI_MASUK'], 3);
  assert.equal(summary.perDayCount[1], 2);
  assert.equal(summary.perDayCount[6], 1);
  assert.equal(formatDailyChecklistSubtitle('2026-12', '2026-12-17'), 'Periode Desember 2026 · Tanggal Dokumen 17 Desember 2026');
});

test('checklist-daily Zod schemas, form payload builder, hydration, and unsaved preview validate end-to-end', () => {
  const catalog = getDailyChecklistCatalog();
  const initial = buildInitialDocumentValues(catalog);
  assert.equal(initial.typeCode, 'CHECKLIST_DAILY_HRD');
  assert.equal(initial.dailyChecklistTasks.length, 9);
  assert.equal(initial.dailyChecklistTasks[0].label, 'Cek Presensi Masuk');
  assert.equal(initial.dailyChecklistTasks[7].label, 'Tambahan');
  assert.equal(initial.dailyChecklistTasks[8].label, 'Laporan Harian');

  const updatedTasks = toggleDailyChecklistCell(
    initial.dailyChecklistTasks,
    'DLY_CEK_PRESENSI_MASUK',
    17,
    31,
  );

  const payload = buildCandidateDocumentPayload(
    'checklist-daily',
    {
      ...initial,
      fullName: 'ANDI PRATAMA',
      employeeNumber: 'PMPI-008',
      position: 'HR Personnel Staff',
      department: 'HRGA',
      requestDate: '2026-12-17',
      dailyPeriodMonth: '2026-12',
      dailyChecklistTasks: updatedTasks,
      representativeName: 'MARIA DINI PRASETIO',
      representativeTitle: 'HRGA SPV',
      notes: 'Rekap rutin berjalan lancar.',
      ccList: 'HRGA Departemen\nArsip HRGA',
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;

  const parsedInput = createSubmissionInputSchema.safeParse(payload);
  assert.equal(parsedInput.success, true, parsedInput.success ? '' : JSON.stringify(parsedInput.error.issues));
  assert.equal(payload.category, 'checklist-daily');
  assert.equal(payload.employee.fullName, 'Andi Pratama');
  if (payload.category === 'checklist-daily') {
    assert.equal(payload.details.periodMonth, '2026-12');
    assert.equal(payload.details.tasks[0].label, 'Cek Presensi Masuk');
    assert.deepEqual(payload.details.tasks[0].checkedDays, [17]);
    assert.equal(payload.details.representativeName, 'Maria Dini Prasetio');
    assert.equal(payload.details.notes, 'Rekap rutin berjalan lancar.');
  }

  // Round-trip hydration
  const hydrated = buildInitialDocumentValues(catalog, payload);
  assert.equal(hydrated.dailyPeriodMonth, '2026-12');
  assert.deepEqual(hydrated.dailyChecklistTasks[0].checkedDays, [17]);
  assert.equal(hydrated.notes, 'Rekap rutin berjalan lancar.');

  // Invalid periodMonth / empty tasks rejected
  const badPeriod = createSubmissionInputSchema.safeParse({
    ...payload,
    details: {
      ...(payload.category === 'checklist-daily' ? payload.details : {}),
      periodMonth: '2026-99',
    },
  });
  assert.equal(badPeriod.success, false);

  const emptyTasks = createSubmissionInputSchema.safeParse({
    ...payload,
    details: {
      ...(payload.category === 'checklist-daily' ? payload.details : {}),
      tasks: [],
    },
  });
  assert.equal(emptyTasks.success, false);

  // Unsaved preview works even before selecting employee
  const unsavedPreview = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: catalog,
    values: initial,
    workingDays: 0,
  });
  assert.equal(unsavedPreview.category, 'checklist-daily');
  assert.equal(unsavedPreview.documentNumber, 'PMPI-CLD-PRATINJAU');
});

test('buildDailyChecklistPdf renders a valid A4 landscape PDF matrix with notes and tembusan', () => {
  const catalog = getDailyChecklistCatalog();
  const initial = buildInitialDocumentValues(catalog);
  let tasks = toggleDailyChecklistCell(initial.dailyChecklistTasks, 'DLY_CEK_PRESENSI_MASUK', 1, 31);
  tasks = toggleDailyChecklistCell(tasks, 'DLY_CEK_PRESENSI_MASUK', 17, 31);
  tasks = toggleDailyChecklistCell(tasks, 'DLY_CEK_KETERLAMBATAN', 17, 31);

  const payload = buildCandidateDocumentPayload(
    'checklist-daily',
    {
      ...initial,
      fullName: 'Andi Pratama',
      employeeNumber: 'PMPI-008',
      position: 'HR Personnel Staff',
      department: 'HRGA',
      requestDate: '2026-12-17',
      dailyPeriodMonth: '2026-12',
      dailyChecklistTasks: tasks,
      representativeName: 'Maria Dini Prasetio',
      representativeTitle: 'HRGA SPV',
      notes: 'Semua clock in tervalidasi tepat waktu.',
      ccList: 'HRGA Departemen',
    },
    'submitted-locally',
    0,
  );

  const record = submissionRequestSchema.parse({
    ...(payload as Record<string, unknown>),
    id: 'cld-test-1',
    documentNumber: 'PMPI-CLD-20261217-001',
    schemaVersion: 3,
    createdAt: '2026-12-17T08:00:00.000Z',
    updatedAt: '2026-12-17T08:00:00.000Z',
  });

  assert.equal(record.category, 'checklist-daily');
  if (record.category !== 'checklist-daily') return;

  const pdf = buildDailyChecklistPdf(record, 'PT Prima Multi Peralatan Indonesia', {
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: ['2026-12-25'],
    workWeekSummary: 'Senin – Sabtu',
  });

  assert.ok(pdf.bytes.length > 2000, 'Expected non-empty PDF output');
  const header = Buffer.from(pdf.bytes.slice(0, 5)).toString('ascii');
  assert.equal(header, '%PDF-');
  assert.ok(pdf.pageCount >= 1);
  assert.match(pdf.filename, /Checklist-Daily-HRD/);
});

test('weekdayInitial uses single letter per Indonesian day and getDaysInDateRange spans cross-month ranges accurately', () => {
  // 2026-12-13 (Minggu) .. 2026-12-19 (Sabtu)
  const weekDays = getDaysInDateRange('2026-12-13', '2026-12-19', [1, 2, 3, 4, 5, 6], []);
  assert.deepEqual(
    weekDays.map((d) => d.weekdayInitial),
    ['M', 'S', 'S', 'R', 'K', 'J', 'S'],
  );
  // Specifically Thursday 2026-12-17 -> 'K'
  const thu = weekDays.find((d) => d.dateIso === '2026-12-17');
  assert.equal(thu?.weekdayInitial, 'K');

  // Cross-month range 2026-11-26 .. 2026-12-05 (10 days)
  const crossDays = getDaysInDateRange('2026-11-26', '2026-12-05', [1, 2, 3, 4, 5, 6], []);
  assert.equal(crossDays.length, 10);
  assert.equal(crossDays[0].dateIso, '2026-11-26');
  assert.equal(crossDays[0].weekdayInitial, 'K');
  assert.equal(crossDays[9].dateIso, '2026-12-05');
  assert.equal(crossDays[9].weekdayInitial, 'S');
  assert.equal(formatDailyChecklistRangeLabel('2026-11-26', '2026-12-05'), '26 November – 5 Desember 2026');
  assert.equal(formatDailyChecklistRangeLabel('2026-12-10', '2026-12-20'), '10 – 20 Desember 2026');

  assert.deepEqual(getMonthDateBounds('2026-12'), {
    startDate: '2026-12-01',
    endDate: '2026-12-31',
  });
  assert.deepEqual(
    resolveChecklistDateRange({ startDate: '2026-12-10', endDate: '2026-12-20' }),
    { startDate: '2026-12-10', endDate: '2026-12-20', periodMonth: '2026-12' },
  );
});

test('date-keyed checklist toggles avoid day-of-month collisions across cross-month ranges', () => {
  const startDate = '2026-11-25';
  const endDate = '2026-12-26';
  const days = getDaysInDateRange(startDate, endDate, [1, 2, 3, 4, 5, 6], ['2026-12-25']);
  assert.equal(days.length, 32);

  let tasks = buildDefaultDailyChecklistTasks();
  // Toggle 2026-11-25 only — should not mark 2026-12-25
  tasks = toggleDailyChecklistDate(tasks, 'DLY_CEK_PRESENSI_MASUK', '2026-11-25', startDate, endDate);
  assert.deepEqual(tasks[0].checkedDates, ['2026-11-25']);

  // Toggle column 2026-12-01
  tasks = toggleDailyChecklistDateColumn(tasks, '2026-12-01', startDate, endDate);
  assert.equal(
    tasks.every((item) => item.checkedDates?.includes('2026-12-01')),
    true,
  );

  // Set working days for third task
  const workingDates = days.filter((d) => d.isWorkingDay).map((d) => d.dateIso);
  tasks = setDailyChecklistRowDates(tasks, 'DLY_CEK_KETERLAMBATAN', workingDates, true, startDate, endDate);
  const summary = calculateDailyChecklistSummaryByRange(
    tasks,
    startDate,
    endDate,
    [1, 2, 3, 4, 5, 6],
    ['2026-12-25'],
  );
  assert.equal(summary.totalDays, 32);
  assert.equal(summary.perDateCount['2026-11-25'], 2);
  assert.equal(summary.perDateCount['2026-12-25'], 0);

  // Merging preserves explicit checkedDates within range
  const merged = mergeDailyChecklistTasksForRange(tasks, '2026-12-01', '2026-12-20');
  assert.deepEqual(merged[0].checkedDates, ['2026-12-01']);
});

test('checklist-daily schema enforces startDate/endDate pairing, ordering, and 62-day max while generating custom-range PDF', () => {
  const catalog = getDailyChecklistCatalog();
  const initial = buildInitialDocumentValues(catalog);
  const tasks = toggleDailyChecklistDate(
    initial.dailyChecklistTasks,
    'DLY_CEK_PRESENSI_MASUK',
    '2026-12-17',
    '2026-12-10',
    '2026-12-20',
  );

  const payload = buildCandidateDocumentPayload(
    'checklist-daily',
    {
      ...initial,
      fullName: 'Andi Pratama',
      employeeNumber: 'PMPI-008',
      position: 'HR Personnel Staff',
      department: 'HRGA',
      requestDate: '2026-12-20',
      startDate: '2026-12-10',
      endDate: '2026-12-20',
      dailyPeriodMonth: '2026-12',
      dailyChecklistTasks: tasks,
      representativeName: 'Maria Dini Prasetio',
      representativeTitle: 'HRGA SPV',
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;

  const valid = createSubmissionInputSchema.safeParse(payload);
  assert.equal(valid.success, true, valid.success ? '' : JSON.stringify(valid.error.issues));
  assert.equal(payload.category, 'checklist-daily');
  if (payload.category !== 'checklist-daily') return;

  assert.equal(payload.details.startDate, '2026-12-10');
  assert.equal(payload.details.endDate, '2026-12-20');
  assert.deepEqual(payload.details.tasks[0].checkedDates, ['2026-12-17']);

  // Hydration preserves custom startDate & endDate
  const hydrated = buildInitialDocumentValues(catalog, payload);
  assert.equal(hydrated.startDate, '2026-12-10');
  assert.equal(hydrated.endDate, '2026-12-20');
  assert.deepEqual(hydrated.dailyChecklistTasks[0].checkedDates, ['2026-12-17']);

  // Reject endDate < startDate
  const reversed = createSubmissionInputSchema.safeParse({
    ...payload,
    details: { ...payload.details, startDate: '2026-12-20', endDate: '2026-12-10' },
  });
  assert.equal(reversed.success, false);

  // Reject single date without pair
  const missingEnd = createSubmissionInputSchema.safeParse({
    ...payload,
    details: { ...payload.details, startDate: '2026-12-10', endDate: undefined },
  });
  assert.equal(missingEnd.success, false);

  // Reject > 62 days
  const tooLong = createSubmissionInputSchema.safeParse({
    ...payload,
    details: { ...payload.details, startDate: '2026-10-01', endDate: '2026-12-15' },
  });
  assert.equal(tooLong.success, false);

  // Build PDF for 11-day custom range
  const record = submissionRequestSchema.parse({
    ...payload,
    id: 'cld-range-1',
    documentNumber: 'PMPI-CLD-20261220-001',
    schemaVersion: 3,
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-20T08:00:00.000Z',
  });
  if (record.category !== 'checklist-daily') return;
  const pdf = buildDailyChecklistPdf(record, 'PT Prima Multi Peralatan Indonesia', {
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: ['2026-12-25'],
    workWeekSummary: 'Senin – Sabtu',
  });
  assert.ok(pdf.bytes.length > 2000);
  assert.equal(Buffer.from(pdf.bytes.slice(0, 5)).toString('ascii'), '%PDF-');
  assert.match(pdf.title, /10 – 20 Desember 2026/);
});

test('includeSunday seekbar filters out Sundays only (preserving Saturdays) in range helper, form round-trip, and PDF generation', () => {
  // 2026-12-10 (Thu) .. 2026-12-20 (Sun): 11 calendar days, 2 Sundays (13, 20), 2 Saturdays (12, 19)
  const withoutSunday = getDaysInDateRange('2026-12-10', '2026-12-20', [1, 2, 3, 4, 5, 6], [], 62, false);
  assert.equal(withoutSunday.length, 9);
  assert.equal(withoutSunday.some((d) => d.dateIso === '2026-12-13' || d.dateIso === '2026-12-20'), false);
  assert.equal(withoutSunday.some((d) => d.dateIso === '2026-12-12'), true);
  assert.equal(withoutSunday.some((d) => d.dateIso === '2026-12-19'), true);

  const withSunday = getDaysInDateRange('2026-12-10', '2026-12-20', [1, 2, 3, 4, 5, 6], [], 62, true);
  assert.equal(withSunday.length, 11);
  assert.equal(withSunday.filter((d) => d.isSunday).length, 2);

  const catalog = getDailyChecklistCatalog();
  const initial = buildInitialDocumentValues(catalog);
  assert.equal(initial.dailyIncludeSunday, false);

  for (const includeSunday of [false, true] as const) {
    const payload = buildCandidateDocumentPayload(
      'checklist-daily',
      {
        ...initial,
        fullName: 'Andi Pratama',
        employeeNumber: 'PMPI-008',
        position: 'HR Personnel Staff',
        department: 'HRGA',
        requestDate: '2026-12-20',
        startDate: '2026-12-10',
        endDate: '2026-12-20',
        dailyPeriodMonth: '2026-12',
        dailyIncludeSunday: includeSunday,
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
      'submitted-locally',
      0,
    ) as SubmissionRequest;

    const valid = createSubmissionInputSchema.safeParse(payload);
    assert.equal(valid.success, true);
    assert.equal(payload.category, 'checklist-daily');
    if (payload.category !== 'checklist-daily') return;
    assert.equal(payload.details.includeSunday, includeSunday);

    const hydrated = buildInitialDocumentValues(catalog, payload);
    assert.equal(hydrated.dailyIncludeSunday, includeSunday);

    const record = submissionRequestSchema.parse({
      ...payload,
      id: `cld-sun-${String(includeSunday)}`,
      documentNumber: 'PMPI-CLD-20261220-002',
      schemaVersion: 3,
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-20T08:00:00.000Z',
    });
    if (record.category !== 'checklist-daily') return;

    const pdf = buildDailyChecklistPdf(record, 'PT Prima Multi Peralatan Indonesia', {
      workWeek: [1, 2, 3, 4, 5, 6],
      holidays: [],
    });
    assert.ok(pdf.bytes.length > 2000);
    assert.equal(Buffer.from(pdf.bytes.slice(0, 5)).toString('ascii'), '%PDF-');
    assert.equal(pdf.pageCount, 1);
  }
});

function readFirstPdfMediaBox(bytes: Uint8Array): { width: number; height: number } {
  const ascii = Buffer.from(bytes).toString('latin1');
  const match = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(ascii);
  assert.ok(match, 'Expected /MediaBox entry in generated PDF');
  return { width: Number(match[1]), height: Number(match[2]) };
}

test('resolveDailyChecklistPdfOrientation picks Portrait for short ranges, Landscape when dense or labels are wide, and honors manual overrides', () => {
  assert.equal(normalizeDailyChecklistOrientation(undefined), 'auto');
  assert.equal(normalizeDailyChecklistOrientation('invalid'), 'auto');
  assert.equal(normalizeDailyChecklistOrientation('portrait'), 'portrait');
  assert.equal(normalizeDailyChecklistOrientation('landscape'), 'landscape');
  assert.equal(formatDailyChecklistOrientationLabel('portrait'), 'A4 Portrait');
  assert.equal(formatDailyChecklistOrientationLabel('landscape'), 'A4 Landscape');

  const defaultTasks = buildDefaultDailyChecklistTasks();

  // 1..14 days with standard labels fit comfortably in A4 Portrait
  for (const dayCount of [0, 1, 6, 7, 12, 14]) {
    const decision = resolveDailyChecklistPdfOrientation({
      setting: 'auto',
      dayCount,
      tasks: defaultTasks,
    });
    assert.equal(decision.maxPortraitDays, 14);
    assert.equal(decision.recommended, 'portrait', `Expected portrait for ${dayCount} days`);
    assert.equal(decision.resolved, 'portrait');
    assert.equal(decision.isTooDenseForPortrait, false);
  }

  // 15+ days switch automatically to A4 Landscape
  for (const dayCount of [15, 26, 31, 45]) {
    const decision = resolveDailyChecklistPdfOrientation({
      setting: 'auto',
      dayCount,
      tasks: defaultTasks,
    });
    assert.equal(decision.recommended, 'landscape', `Expected landscape for ${dayCount} days`);
    assert.equal(decision.resolved, 'landscape');
    assert.equal(decision.isTooDenseForPortrait, true);
  }

  // Very long custom task label reduces maxPortraitDays from 14 to 10
  const longTasks = [
    ...defaultTasks,
    {
      label: 'Follow Up Verifikasi Jadwal Interview Kandidat Driver Area Surabaya Timur',
      note: '',
    },
  ];
  const long7 = resolveDailyChecklistPdfOrientation({
    setting: 'auto',
    dayCount: 7,
    tasks: longTasks,
  });
  assert.equal(long7.maxPortraitDays, 10);
  assert.equal(long7.resolved, 'portrait');

  const long12 = resolveDailyChecklistPdfOrientation({
    setting: 'auto',
    dayCount: 12,
    tasks: longTasks,
  });
  assert.equal(long12.resolved, 'landscape');
  assert.equal(long12.isTooDenseForPortrait, true);

  // Manual overrides
  const forcedPortrait = resolveDailyChecklistPdfOrientation({
    setting: 'portrait',
    dayCount: 31,
    tasks: defaultTasks,
  });
  assert.equal(forcedPortrait.resolved, 'portrait');
  assert.equal(forcedPortrait.recommended, 'landscape');
  assert.equal(forcedPortrait.isTooDenseForPortrait, true);

  const forcedLandscape = resolveDailyChecklistPdfOrientation({
    setting: 'landscape',
    dayCount: 6,
    tasks: defaultTasks,
  });
  assert.equal(forcedLandscape.resolved, 'landscape');
  assert.equal(forcedLandscape.recommended, 'portrait');
  assert.equal(forcedLandscape.isTooDenseForPortrait, false);
});

test('checklist-daily pdfOrientation persists through schema/hydration, preview summary, and actual PDF MediaBox dimensions', () => {
  const catalog = getDailyChecklistCatalog();
  const initial = buildInitialDocumentValues(catalog);
  assert.equal(initial.dailyPdfOrientation, 'auto');

  const cases = [
    { startDate: '2026-12-14', endDate: '2026-12-19', setting: 'auto' as const, expectLandscape: false, expectText: 'Otomatis (A4 Portrait)' },
    { startDate: '2026-12-01', endDate: '2026-12-31', setting: 'auto' as const, expectLandscape: true, expectText: 'Otomatis (A4 Landscape)' },
    { startDate: '2026-12-14', endDate: '2026-12-19', setting: 'landscape' as const, expectLandscape: true, expectText: 'A4 Landscape (Manual)' },
    { startDate: '2026-12-01', endDate: '2026-12-31', setting: 'portrait' as const, expectLandscape: false, expectText: 'A4 Portrait (Manual)' },
  ];

  for (const tc of cases) {
    const payload = buildCandidateDocumentPayload(
      'checklist-daily',
      {
        ...initial,
        fullName: 'Andi Pratama',
        employeeNumber: 'PMPI-008',
        position: 'HR Personnel Staff',
        department: 'HRGA',
        requestDate: tc.endDate,
        startDate: tc.startDate,
        endDate: tc.endDate,
        dailyPeriodMonth: '2026-12',
        dailyIncludeSunday: true,
        dailyPdfOrientation: tc.setting,
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
      'submitted-locally',
      0,
    ) as SubmissionRequest;

    const parsed = createSubmissionInputSchema.safeParse(payload);
    assert.equal(parsed.success, true);
    assert.equal(payload.category, 'checklist-daily');
    if (payload.category !== 'checklist-daily') return;
    assert.equal(payload.details.pdfOrientation, tc.setting);

    const hydrated = buildInitialDocumentValues(catalog, payload);
    assert.equal(hydrated.dailyPdfOrientation, tc.setting);

    const record = submissionRequestSchema.parse({
      ...payload,
      id: `cld-orient-${tc.setting}-${tc.startDate}`,
      documentNumber: 'PMPI-CLD-20261218-099',
      schemaVersion: 3,
      createdAt: '2026-12-18T08:00:00.000Z',
      updatedAt: '2026-12-18T08:00:00.000Z',
    });
    if (record.category !== 'checklist-daily') return;

    const preview = buildPreviewSections(record, 'Checklist Daily Operasional HRD', false, 'Senin – Sabtu');
    const orientRow = preview.rows.find((row) => row.label === 'Orientasi Cetak PDF');
    assert.equal(orientRow?.value, tc.expectText);

    const pdf = buildDailyChecklistPdf(record, 'PT Putra Mandiri Perkasa Indonesia', {
      workWeek: [1, 2, 3, 4, 5, 6],
      holidays: [],
    });
    assert.equal(pdf.pageCount, 1);
    const box = readFirstPdfMediaBox(pdf.bytes);
    if (tc.expectLandscape) {
      assert.ok(box.width > box.height, `Expected landscape MediaBox, got ${box.width}x${box.height}`);
    } else {
      assert.ok(box.height > box.width, `Expected portrait MediaBox, got ${box.width}x${box.height}`);
    }
  }

  // Legacy record without pdfOrientation hydrates to 'auto' and validates cleanly
  const legacyPayload = buildCandidateDocumentPayload(
    'checklist-daily',
    {
      ...initial,
      fullName: 'Andi Pratama',
      employeeNumber: 'PMPI-008',
      position: 'HR Personnel Staff',
      department: 'HRGA',
      requestDate: '2026-12-18',
      startDate: '2026-12-14',
      endDate: '2026-12-19',
      dailyPeriodMonth: '2026-12',
    },
    'submitted-locally',
    0,
  ) as Extract<SubmissionRequest, { category: 'checklist-daily' }>;
  const { pdfOrientation: _drop, ...legacyDetails } = legacyPayload.details;
  const legacyRecord = { ...legacyPayload, details: legacyDetails };
  assert.equal(createSubmissionInputSchema.safeParse(legacyRecord).success, true);
  assert.equal(buildInitialDocumentValues(catalog, legacyRecord).dailyPdfOrientation, 'auto');

  // Invalid pdfOrientation rejected
  assert.equal(
    createSubmissionInputSchema.safeParse({
      ...legacyPayload,
      details: { ...legacyDetails, pdfOrientation: 'square' },
    }).success,
    false,
  );
});



