import assert from 'node:assert/strict';
import { test } from 'vitest';
import submissionCatalog from '../data/json/submission-types.json';
import type { CreateKpiRecordInput } from '../data/schemas/kpi-record-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../data/schemas/submission-type-schema';
import {
  buildInitialDocumentValues,
  buildUnsavedPreviewSubmissionRequest,
} from '../pages/dokumen/document-form-helpers';
import {
  buildBatchPdfFilename,
  buildKpiPdfFilename,
  buildSubmissionPdfFilename,
  formatFilenameDateDdMmYyyy,
} from './pdf-filename';

function getCatalog(category: SubmissionCategory): SubmissionCategoryCatalogItem {
  const found = (submissionCatalog.items as SubmissionCategoryCatalogItem[]).find(
    (item) => item.category === category,
  );
  assert.ok(found, `Catalog item ${category} not found`);
  return found;
}

test('buildSubmissionPdfFilename memakai format <Nama-Dokumen>-<Nama-Pemohon>-dd-mm-yyyy.pdf dan tidak memakai nomor surat', () => {
  const catalog = getCatalog('dispensasi-karyawan');
  const values = buildInitialDocumentValues(catalog);
  values.fullName = 'ABDUL HAKIM';
  values.requestDate = '2026-12-16';
  values.reason = 'Menghadiri wisuda keluarga';

  const request = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: catalog,
    values,
    workingDays: 1,
  });

  const filename = buildSubmissionPdfFilename({
    request,
    categoryCatalog: catalog,
  });

  assert.equal(filename, 'Permohonan-Dispensasi-Abdul-Hakim-16-12-2026.pdf');
  assert.equal(filename.includes('PMPI-'), false);
});

test('buildSubmissionPdfFilename menghasilkan nama file bebas nomor surat untuk seluruh 24 kategori dokumen', () => {
  const categories = submissionCatalog.items as SubmissionCategoryCatalogItem[];
  assert.equal(categories.length, 24);

  for (const cat of categories) {
    const values = buildInitialDocumentValues(cat);
    values.fullName = 'Budi Santoso, S.Kom.';
    values.requestDate = '2026-12-15';
    values.startDate = '2026-12-15';
    values.endDate = '2026-12-15';
    values.effectiveDate = '2026-12-15';

    const request = buildUnsavedPreviewSubmissionRequest({
      categoryCatalog: cat,
      values,
      workingDays: 1,
    });

    const filename = buildSubmissionPdfFilename({
      request,
      categoryCatalog: cat,
    });

    assert.equal(
      filename.endsWith('-Budi-Santoso-S-Kom-15-12-2026.pdf'),
      true,
      `Unexpected filename for ${cat.category}: ${filename}`,
    );
    assert.equal(
      filename.includes(cat.documentPrefix),
      false,
      `Filename for ${cat.category} still contains document prefix: ${filename}`,
    );
  }
});

test('buildSubmissionPdfFilename menangani nama kosong, surat umum judul khusus, izin sakit HR-only, dan tanggal fallback', () => {
  const blankCuti = getCatalog('permohonan-cuti');
  const blankValues = buildInitialDocumentValues(blankCuti);
  blankValues.fullName = '';
  blankValues.requestDate = '';
  const blankReq: SubmissionRequest = {
    ...buildUnsavedPreviewSubmissionRequest({
      categoryCatalog: blankCuti,
      values: blankValues,
      workingDays: 0,
    }),
    requestDate: '',
    createdAt: '2026-11-05T09:00:00.000Z',
  };
  assert.equal(
    buildSubmissionPdfFilename({ request: blankReq, categoryCatalog: blankCuti }),
    'Permohonan-Cuti-Tanpa-Nama-05-11-2026.pdf',
  );

  const suratUmumCat = getCatalog('surat-umum');
  const umumValues = buildInitialDocumentValues(suratUmumCat);
  umumValues.fullName = '';
  umumValues.recipientName = 'Dinas Tenaga Kerja';
  umumValues.letterTitle = 'Surat Pengantar Magang';
  umumValues.requestDate = '2026-12-09';
  const umumReq = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: suratUmumCat,
    values: umumValues,
    workingDays: 0,
  });
  assert.equal(
    buildSubmissionPdfFilename({ request: umumReq, categoryCatalog: suratUmumCat }),
    'Surat-Pengantar-Magang-Dinas-Tenaga-Kerja-09-12-2026.pdf',
  );

  const izinSakitCat = getCatalog('izin-sakit');
  const sakitValues = buildInitialDocumentValues(izinSakitCat);
  sakitValues.izinSakitApprovalMode = 'hr-only';
  sakitValues.fullName = '';
  sakitValues.requestDate = '2026-12-13';
  const sakitReq = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: izinSakitCat,
    values: sakitValues,
    workingDays: 0,
  });
  assert.equal(
    buildSubmissionPdfFilename({ request: sakitReq, categoryCatalog: izinSakitCat }),
    'Permohonan-Izin-Sakit-Rekap-HRD-13-12-2026.pdf',
  );
});

test('buildBatchPdfFilename, buildKpiPdfFilename, dan formatFilenameDateDdMmYyyy konsisten memakai dd-mm-yyyy', () => {
  assert.equal(formatFilenameDateDdMmYyyy('2026-01-09'), '09-01-2026');

  assert.equal(
    buildBatchPdfFilename({
      category: 'dispensasi-karyawan',
      scopeLabel: 'Semua-Karyawan',
      dateIso: '2026-12-16',
    }),
    'Permohonan-Dispensasi-Semua-Karyawan-16-12-2026.pdf',
  );

  const kpiRecord: CreateKpiRecordInput = {
    status: 'finalized',
    inputMode: 'rating-scale',
    roleCode: 'OPS-01',
    roleSlug: 'staff-operasional',
    roleTitle: 'Staff Operasional',
    departmentCode: 'OPS',
    departmentName: 'Operasional',
    composition: { generalSharePercent: 40, roleSharePercent: 60 },
    employee: {
      fullName: 'SITI RAHMA',
      employeeNumber: 'PMPI-025',
      evaluatorName: 'Hendra Gunawan',
      evaluatorTitle: 'Manajer Operasional',
    },
    period: {
      periodType: 'monthly',
      periodLabel: 'Desember 2026',
      evaluationDate: '2026-12-10',
    },
    generalEntries: [
      {
        code: 'KPI-HRD-01',
        title: 'Kedisiplinan Kehadiran',
        unit: '%',
        direction: 'higher-is-better',
        frequency: 'monthly',
        weight: 40,
        dataSource: 'Absensi',
        targetValue: 100,
        actualValue: 98,
        ratingScore: 80,
        notes: 'Tepat waktu',
      },
    ],
    roleEntries: [
      {
        code: 'KPI-OPS-01',
        title: 'Ketepatan Jadwal',
        unit: '%',
        direction: 'higher-is-better',
        frequency: 'monthly',
        weight: 60,
        dataSource: 'Log',
        targetValue: 95,
        actualValue: 97,
        ratingScore: 100,
        notes: 'Baik',
      },
    ],
    summaryNotes: '',
  };

  assert.equal(
    buildKpiPdfFilename(kpiRecord),
    'Penilaian-KPI-Siti-Rahma-10-12-2026.pdf',
  );
});
