import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { dailyReportDetailsSchema } from '../../data/schemas/document-detail-schemas';
import {
  createSubmissionInputSchema,
  submissionRequestSchema,
  type SubmissionRequest,
} from '../../data/schemas/submission-request-schema';
import { submissionTypeCatalogSchema } from '../../data/schemas/submission-type-schema';
import {
  buildCandidateDocumentPayload,
  buildInitialDocumentValues,
  buildUnsavedPreviewSubmissionRequest,
} from '../../pages/dokumen/document-form-helpers';
import { summarizeDocumentMeta } from '../../pages/dokumen/document-list';
import { buildPreviewSections } from '../../pages/dokumen/document-preview-sections';
import { generatePdfDocument } from '../../pdf-generator/generator';
import { DAILY_REPORT_FORM_CODE } from '../../pdf-generator/daily-report-pdf-builder';
import { DEFAULT_DAILY_CHECKLIST_TASKS } from './daily-checklist';
import {
  addDailyReportEntry,
  buildDailyReportEntriesFromChecklist,
  buildDefaultDailyReportEntries,
  calculateDailyReportSummary,
  mergeDailyReportEntries,
  removeDailyReportEntry,
  type DailyChecklistSourceLike,
} from './daily-report';

const rawCatalog = JSON.parse(
  fs.readFileSync(
    path.resolve(import.meta.dirname, '../../data/json/submission-types.json'),
    'utf8',
  ),
);
const catalog = submissionTypeCatalogSchema.parse(rawCatalog).items;
const dailyReportCatalog = catalog.find((item) => item.category === 'daily-report')!;

function makeChecklistSource(overrides?: Partial<DailyChecklistSourceLike>): DailyChecklistSourceLike {
  return {
    id: 'chk-1',
    category: 'checklist-daily',
    documentNumber: 'PMPI-DCL-20261218-001',
    requestDate: '2026-12-18',
    updatedAt: '2026-12-18T08:00:00.000Z',
    employee: {
      fullName: 'ANDI PRATAMA',
      employeeNumber: 'PMPI-015',
      position: 'HR Personnel Staff',
      department: 'HRGA',
    },
    details: {
      typeCode: 'CHECKLIST_DAILY_HRD',
      startDate: '2026-12-16',
      endDate: '2026-12-18',
      includeSunday: false,
      tasks: [
        {
          ...DEFAULT_DAILY_CHECKLIST_TASKS[0],
          checkedDays: [16, 17, 18],
          checkedDates: ['2026-12-16', '2026-12-17', '2026-12-18'],
          note: 'Semua cabang tepat waktu',
        },
        {
          ...DEFAULT_DAILY_CHECKLIST_TASKS[1],
          checkedDays: [18],
          checkedDates: ['2026-12-18'],
        },
        {
          ...DEFAULT_DAILY_CHECKLIST_TASKS[2],
          checkedDays: [],
          checkedDates: [],
        },
      ],
      notes: 'Monitoring absensi lancar minggu ini.',
      representativeName: 'Maria Dini Prasetio',
      representativeTitle: 'HRGA SPV',
    },
    ...overrides,
  };
}

test('daily report defaults match DEFAULT_DAILY_CHECKLIST_TASKS and support add/remove/merge', () => {
  assert.ok(dailyReportCatalog);
  const defaults = buildDefaultDailyReportEntries();
  assert.equal(defaults.length, DEFAULT_DAILY_CHECKLIST_TASKS.length);
  assert.ok(defaults.every((item) => item.status === 'BELUM'));

  const added = addDailyReportEntry(defaults, 'Koordinasi audit BPJS', 'Operasional Khusus');
  assert.equal(added.length, defaults.length + 1);
  const custom = added[added.length - 1];
  assert.match(custom.code, /^DLR_CUSTOM_/);
  assert.equal(custom.status, 'PROSES');

  const removed = removeDailyReportEntry(added, custom.code);
  assert.equal(removed.length, defaults.length);

  // Never removes the last remaining item
  const single = removeDailyReportEntry([defaults[0]], defaults[0].code);
  assert.equal(single.length, 1);

  assert.equal(mergeDailyReportEntries([]).length, DEFAULT_DAILY_CHECKLIST_TASKS.length);
});

test('buildDailyReportEntriesFromChecklist derives statuses and preserves elaborations on re-sync', () => {
  const checklist = makeChecklistSource();

  // Period mode (3 working days: Wed 16, Thu 17, Fri 18)
  const importedPeriod = buildDailyReportEntriesFromChecklist({
    checklist,
    mode: 'DAILY_REPORT_PERIODE',
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
  });
  assert.equal(importedPeriod.sourceChecklistId, 'chk-1');
  assert.equal(importedPeriod.entries[0].status, 'SELESAI');
  assert.equal(importedPeriod.entries[0].checkedCount, 3);
  assert.equal(importedPeriod.entries[0].totalTargetDays, 3);
  assert.equal(importedPeriod.entries[0].detail, 'Semua cabang tepat waktu');
  assert.equal(importedPeriod.entries[1].status, 'PROSES');
  assert.equal(importedPeriod.entries[2].status, 'BELUM');

  // Add user elaboration + custom entry + TIDAK_RELEVAN override, then re-sync in harian mode
  const edited = [
    {
      ...importedPeriod.entries[0],
      detail: 'Penjabaran rinci sudah diverifikasi bersama admin cabang.',
      output: 'Rekap Excel 42 karyawan',
    },
    {
      ...importedPeriod.entries[1],
      status: 'TIDAK_RELEVAN' as const,
    },
    {
      code: 'DLR_CUSTOM_99',
      label: 'Tugas ad-hoc direksi',
      category: 'Operasional Khusus',
      status: 'SELESAI' as const,
      detail: 'Selesai dikirim via email.',
    },
  ];

  const resyncedHarian = buildDailyReportEntriesFromChecklist({
    checklist,
    mode: 'DAILY_REPORT_HARIAN',
    reportDate: '2026-12-18',
    existingEntries: edited,
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
  });
  assert.equal(
    resyncedHarian.entries[0].detail,
    'Penjabaran rinci sudah diverifikasi bersama admin cabang.',
  );
  assert.equal(resyncedHarian.entries[0].output, 'Rekap Excel 42 karyawan');
  assert.equal(resyncedHarian.entries[1].status, 'TIDAK_RELEVAN');
  assert.ok(resyncedHarian.entries.some((e) => e.code === 'DLR_CUSTOM_99'));

  const summary = calculateDailyReportSummary(resyncedHarian.entries);
  assert.equal(summary.tidakRelevan, 1);
  assert.equal(summary.activeTotal, resyncedHarian.entries.length - 1);
  assert.ok(summary.withDetailCount >= 2);
});

test('daily report schema validates period range and PDF builds cleanly', () => {
  const invalidPeriod = dailyReportDetailsSchema.safeParse({
    typeCode: 'DAILY_REPORT_PERIODE',
    reportDate: '2026-12-18',
    startDate: '2026-12-20',
    endDate: '2026-12-18',
    entries: buildDefaultDailyReportEntries(),
  });
  assert.equal(invalidPeriod.success, false);

  const initial = buildInitialDocumentValues(dailyReportCatalog);
  const checklist = makeChecklistSource();
  const imported = buildDailyReportEntriesFromChecklist({
    checklist,
    mode: 'DAILY_REPORT_HARIAN',
    reportDate: '2026-12-18',
  });
  imported.entries[0] = {
    ...imported.entries[0],
    detail: 'Cek presensi seluruh karyawan shift 1 selesai pukul 08.30 WIB.',
    output: '42/42 hadir',
    obstacle: '1 karyawan lupa absen masuk, sudah diajukan dispensasi.',
    followUp: 'Konfirmasi atasan langsung.',
    evidenceNote: 'Screenshot dashboard fingerspot.',
  };

  const values = {
    ...initial,
    fullName: 'Andi Pratama',
    employeeNumber: 'PMPI-015',
    position: 'HR Personnel Staff',
    department: 'HRGA',
    requestDate: '2026-12-18',
    typeCode: 'DAILY_REPORT_HARIAN',
    dailyReportDate: '2026-12-18',
    dailyReportSourceChecklistId: imported.sourceChecklistId,
    dailyReportSourceChecklistNumber: imported.sourceChecklistNumber,
    dailyReportSourceChecklistPeriod: imported.sourceChecklistPeriod,
    dailyReportEntries: imported.entries,
    dailyReportSummary: 'Operasional HRD hari ini berjalan lancar tanpa kendala kritikal.',
    dailyReportObstacles: 'Menunggu approval 1 form dispensasi.',
    dailyReportNextDayPlan: 'Finalisasi rekap lembur mingguan.',
    attachmentNote: 'Lampiran rekap presensi harian PDF.',
    representativeName: 'Maria Dini Prasetio',
    representativeTitle: 'HRGA SPV',
  };

  const candidate = buildCandidateDocumentPayload(
    'daily-report',
    values,
    'submitted-locally',
    0,
  );
  const parsed = createSubmissionInputSchema.parse(candidate);
  const record: SubmissionRequest = submissionRequestSchema.parse({
    ...parsed,
    id: 'dlr-1',
    documentNumber: 'PMPI-DLR-20261218-001',
    schemaVersion: 3,
    status: 'submitted-locally',
    createdAt: '2026-12-18T09:00:00.000Z',
    updatedAt: '2026-12-18T09:00:00.000Z',
  });

  const hydrated = buildInitialDocumentValues(dailyReportCatalog, record);
  assert.equal(hydrated.dailyReportSourceChecklistId, 'chk-1');
  assert.equal(hydrated.dailyReportEntries.length, imported.entries.length);

  const meta = summarizeDocumentMeta(record);
  assert.match(meta.secondary ?? '', /selesai/i);
  assert.match(meta.secondary ?? '', /PMPI-DCL-20261218-001/);
  const preview = buildPreviewSections(record, 'Laporan Harian', false, 'Senin - Sabtu');
  assert.match(preview.sectionTitle, /Daily Report/);
  assert.ok(preview.rows.length >= 5);

  const pdf = generatePdfDocument({
    kind: 'submission-document',
    request: record,
    categoryCatalog: dailyReportCatalog,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Laporan Harian',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(String.fromCharCode(...pdf.bytes.slice(0, 5)), '%PDF-');
  assert.ok(pdf.pageCount >= 1);
  assert.match(pdf.filename, /^Daily-Report-HRD-Andi-Pratama-18-12-2026\.pdf$/);
  assert.equal(DAILY_REPORT_FORM_CODE, 'PMPI-HRD-FRM-01-016');

  const unsaved = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: dailyReportCatalog,
    values: initial,
    workingDays: 0,
  });
  const unsavedPdf = generatePdfDocument({
    kind: 'submission-document',
    request: unsaved,
    categoryCatalog: dailyReportCatalog,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Laporan Harian',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(String.fromCharCode(...unsavedPdf.bytes.slice(0, 5)), '%PDF-');
});
