import assert from 'node:assert/strict';
import { test } from 'vitest';
import submissionCatalog from '../data/json/submission-types.json';
import type { EmployeeRecord } from '../data/schemas/employee-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../data/schemas/submission-type-schema';
import { FORM_CHECKLIST_ITEMS } from '../features/documents/form-checklist';
import {
  buildInitialDocumentValues,
  buildUnsavedPreviewSubmissionRequest,
} from '../pages/dokumen/document-form-helpers';
import {
  buildBatchEmployeesPdf,
  buildBatchRequestsPdf,
} from './batch-employees-pdf';
import { isPdfMagicHeader } from './cors-handler';

function getCatalog(category: SubmissionCategory): SubmissionCategoryCatalogItem {
  const found = (submissionCatalog.items as SubmissionCategoryCatalogItem[]).find(
    (item) => item.category === category,
  );
  assert.ok(found, `Catalog item ${category} not found`);
  return found;
}

type EmployeeV4 = Extract<EmployeeRecord, { schemaVersion: 4 }>;

function makeEmployee(idx: number, overrides: Partial<EmployeeV4> = {}): EmployeeRecord {
  return {
    id: `emp-${idx}`,
    schemaVersion: 4,
    employeeCode: `PMPI-00${idx}`,
    nationalId: `337401010190000${idx}`,
    fullName: `Karyawan Uji ${idx}`,
    position: `Staf Operasional ${idx}`,
    department: 'Operasional',
    employmentStatus: 'kontrak',
    isActive: true,
    joinDate: `2026-0${Math.min(idx, 9)}-10`,
    employmentStartDate: `2026-0${Math.min(idx, 9)}-10`,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('buildBatchEmployeesPdf menyusun Form Checklist 4 formulir per 1 lembar A4 untuk semua karyawan', async () => {
  const catalog = getCatalog('form-checklist');
  const employees = [
    makeEmployee(1, { fullName: 'Ahmad Fauzi' }),
    makeEmployee(2, { fullName: 'Budi Santoso' }),
    makeEmployee(3, { fullName: 'Citra Lestari' }),
    makeEmployee(4, { fullName: 'Dewi Anggraini' }),
    makeEmployee(5, { fullName: 'Eko Prasetyo' }),
  ];

  const baseValues = buildInitialDocumentValues(catalog);
  baseValues.checklistItems[0].checked = true;
  baseValues.checklistItems[0].note = 'Lengkap';

  const result = await buildBatchEmployeesPdf({
    categoryCatalog: catalog,
    employees,
    templateValues: baseValues,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
    workWeekSummary: 'Senin - Sabtu',
    todayIso: '2026-12-11',
  });

  assert.equal(isPdfMagicHeader(result.bytes), true);
  assert.equal(
    result.filename,
    'Form-Checklist-Dokumen-Semua-Karyawan-11-12-2026.pdf',
  );
  assert.equal(result.employeeCount, 5);
  assert.equal(result.pageCount, 2); // 5 employees -> 4 on page 1, 1 (+3 blank boxes) on page 2

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loaded = await pdfjs.getDocument({ data: new Uint8Array(result.bytes) }).promise;
  assert.equal(loaded.numPages, 2);

  let page1Text = '';
  const p1 = await loaded.getPage(1);
  const c1 = await p1.getTextContent();
  page1Text = c1.items
    .map((item) => ('str' in item ? item.str : ''))
    .join(' ')
    .replace(/\s+/g, ' ');

  assert.equal(page1Text.includes('Ahmad Fauzi'), true);
  assert.equal(page1Text.includes('Budi Santoso'), true);
  assert.equal(page1Text.includes('Citra Lestari'), true);
  assert.equal(page1Text.includes('Dewi Anggraini'), true);
  assert.equal(page1Text.includes('Bergabung Pada'), true);
  assert.equal(page1Text.includes('Lengkap'), true);
  assert.equal(page1Text.includes('Karyawan,'), false);
  assert.equal(page1Text.includes('Diverifikasi HRGA'), false);
  assert.equal(page1Text.includes('Jakarta,'), false);
  for (const item of FORM_CHECKLIST_ITEMS) {
    assert.equal(page1Text.includes(item.label), true, `Missing checklist item ${item.label}`);
  }

  const p2 = await loaded.getPage(2);
  const c2 = await p2.getTextContent();
  const page2Text = c2.items
    .map((item) => ('str' in item ? item.str : ''))
    .join(' ')
    .replace(/\s+/g, ' ');
  assert.equal(page2Text.includes('Eko Prasetyo'), true);
});

test('buildBatchEmployeesPdf menggabungkan dokumen semua karyawan dalam 1 PDF untuk kategori lain (misal Pakta Integritas)', async () => {
  const catalog = getCatalog('pakta-integritas');
  const employees = [
    makeEmployee(1, { fullName: 'Ahmad Fauzi' }),
    makeEmployee(2, { fullName: 'Budi Santoso' }),
  ];

  const result = await buildBatchEmployeesPdf({
    categoryCatalog: catalog,
    employees,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
    workWeekSummary: 'Senin - Sabtu',
    todayIso: '2026-12-11',
  });

  assert.equal(isPdfMagicHeader(result.bytes), true);
  assert.equal(result.filename, 'Pakta-Integritas-Semua-Karyawan-11-12-2026.pdf');
  assert.equal(result.employeeCount, 2);
  assert.equal(result.pageCount, 2);
});

test('buildBatchEmployeesPdf menyusun Form Izin Sakit HR-Only 6 formulir per 1 lembar A4 tanpa tanda tangan untuk semua karyawan', async () => {
  const catalog = getCatalog('izin-sakit');
  const employees = [
    makeEmployee(1, { fullName: 'Ahmad Fauzi' }),
    makeEmployee(2, { fullName: 'Budi Santoso' }),
    makeEmployee(3, { fullName: 'Citra Lestari' }),
    makeEmployee(4, { fullName: 'Dewi Anggraini' }),
    makeEmployee(5, { fullName: 'Eko Prasetyo' }),
    makeEmployee(6, { fullName: 'Fajar Nugroho' }),
    makeEmployee(7, { fullName: 'Gita Permata' }),
  ];

  const baseValues = buildInitialDocumentValues(catalog);
  baseValues.izinSakitApprovalMode = 'hr-only';

  const result = await buildBatchEmployeesPdf({
    categoryCatalog: catalog,
    employees,
    templateValues: baseValues,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    workWeek: [1, 2, 3, 4, 5, 6],
    holidays: [],
    workWeekSummary: 'Senin - Sabtu',
    todayIso: '2026-12-13',
  });

  assert.equal(isPdfMagicHeader(result.bytes), true);
  assert.equal(
    result.filename,
    'Permohonan-Izin-Sakit-Semua-Karyawan-13-12-2026.pdf',
  );
  assert.equal(result.employeeCount, 7);
  assert.equal(result.pageCount, 2);

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loaded = await pdfjs.getDocument({ data: new Uint8Array(result.bytes) }).promise;
  assert.equal(loaded.numPages, 2);

  const p1 = await loaded.getPage(1);
  const c1 = await p1.getTextContent();
  const page1Text = c1.items
    .map((item) => ('str' in item ? item.str : ''))
    .join(' ')
    .replace(/\s+/g, ' ');

  assert.equal(page1Text.includes('Ahmad Fauzi'), true);
  assert.equal(page1Text.includes('Budi Santoso'), true);
  assert.equal(page1Text.includes('Citra Lestari'), true);
  assert.equal(page1Text.includes('Dewi Anggraini'), true);
  assert.equal(page1Text.includes('Eko Prasetyo'), true);
  assert.equal(page1Text.includes('Fajar Nugroho'), true);
  assert.equal(page1Text.match(/FORM IZIN SAKIT/g)?.length, 6);
  assert.equal(page1Text.includes('Pemohon,'), false);
  assert.equal(page1Text.includes('Mengetahui,'), false);
  assert.equal(page1Text.includes('Atasan Langsung'), false);
  assert.equal(page1Text.includes('Menyetujui'), false);

  const p2 = await loaded.getPage(2);
  const c2 = await p2.getTextContent();
  const page2Text = c2.items
    .map((item) => ('str' in item ? item.str : ''))
    .join(' ')
    .replace(/\s+/g, ' ');
  assert.equal(page2Text.includes('Gita Permata'), true);
  assert.equal(page2Text.match(/FORM IZIN SAKIT/g)?.length, 6);
});

test('buildBatchRequestsPdf menggabungkan daftar dokumen pilihan termasuk Checklist Interview ke dalam 1 PDF', async () => {
  const catalog = getCatalog('checklist-interview');
  const cand1 = buildInitialDocumentValues(catalog);
  cand1.fullName = 'Andi Pratama';
  cand1.position = 'Staff Gudang';
  cand1.department = 'Operasional';
  cand1.requestDate = '2026-12-14';

  const cand2 = buildInitialDocumentValues(catalog);
  cand2.fullName = 'Rina Kusuma';
  cand2.position = 'Staff Finance';
  cand2.department = 'Finance';
  cand2.requestDate = '2026-12-14';

  const requests = [
    buildUnsavedPreviewSubmissionRequest({
      categoryCatalog: catalog,
      values: cand1,
      workingDays: 0,
    }),
    buildUnsavedPreviewSubmissionRequest({
      categoryCatalog: catalog,
      values: cand2,
      workingDays: 0,
    }),
  ];

  const result = await buildBatchRequestsPdf({
    requests,
    categoryCatalog: catalog,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(isPdfMagicHeader(result.bytes), true);
  assert.equal(
    result.filename,
    'Form-Checklist-Interview-Bulk-2-Dokumen-14-12-2026.pdf',
  );
  assert.equal(result.employeeCount, 2);
  assert.ok(result.pageCount >= 2);
});

