import assert from 'node:assert/strict';
import test from 'node:test';
import rawSubmissionTypes from '../../data/json/submission-types.json';
import {
  submissionRequestSchema,
  type SubmissionRequest,
} from '../../data/schemas/submission-request-schema';
import { submissionTypeCatalogSchema } from '../../data/schemas/submission-type-schema';
import { generatePdfDocument } from '../../pdf-generator/generator';
import { resolveDocumentGroupForCategory } from './document-group-routing';
import { resolveLetterBookFromCategory } from './hrga-letter-number';

const catalog = submissionTypeCatalogSchema.parse(rawSubmissionTypes).items;

test('internal-memo dan surat-pemberitahuan terdaftar di Dokumen HRGA dan buku surat umum', () => {
  const memoCat = catalog.find((item) => item.category === 'internal-memo');
  const pbtCat = catalog.find((item) => item.category === 'surat-pemberitahuan');

  assert.ok(memoCat, 'Kategori internal-memo harus ada');
  assert.ok(pbtCat, 'Kategori surat-pemberitahuan harus ada');
  assert.equal(memoCat.group, 'hrga');
  assert.equal(pbtCat.group, 'hrga');
  assert.equal(resolveDocumentGroupForCategory('internal-memo'), 'hrga');
  assert.equal(resolveDocumentGroupForCategory('surat-pemberitahuan'), 'hrga');
  assert.equal(resolveLetterBookFromCategory('internal-memo'), 'umum');
  assert.equal(resolveLetterBookFromCategory('surat-pemberitahuan'), 'umum');

  assert.ok(
    pbtCat.subtypes.some((s) => s.code === 'PEMBERITAHUAN_HARI_LIBUR'),
    'Harus memiliki subtipe hari libur',
  );
  assert.ok(
    pbtCat.subtypes.every((s) => !s.code.includes('EKSTERNAL')),
    'Surat pemberitahuan harus khusus sebaran internal',
  );
});

test('internal-memo validasi skema dan menghasilkan PDF resmi dengan header memo', () => {
  const request: SubmissionRequest = submissionRequestSchema.parse({
    id: 'memo-test-1',
    documentNumber: 'PMPI-MEMO-20261220-001',
    schemaVersion: 3,
    category: 'internal-memo',
    employee: {
      fullName: 'Seluruh Kepala Cabang',
      employeeNumber: '',
      position: 'Kepala Cabang',
      department: 'Operasional',
    },
    details: {
      typeCode: 'INTERNAL_MEMO_UMUM',
      letterNumber: '021/IN/HGA.PMPI/20.12/2026',
      letterTitle: '',
      letterSubject: 'Penyesuaian Jadwal Briefing Mingguan',
      attachmentLabel: '1 Berkas',
      senderUnit: 'HRGA Department',
      recipientName: 'Seluruh Kepala Cabang',
      bodyContent:
        'Bersama ini kami informasikan penyesuaian jadwal briefing.\n\n1. Briefing dimulai pukul 08.30 WIB.\n2. Rekap kehadiran dikirim sebelum pukul 10.00 WIB.',
      closingContent: '',
      ccList: 'Director\nOperation Manager',
      representativeName: 'Maria Dini Prasetio',
      representativeTitle: 'HRGA Manager',
    },
    requestDate: '2026-12-20',
    issueCity: 'Tangerang',
    status: 'submitted-locally',
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
  });

  const pdf = generatePdfDocument({
    kind: 'submission-document',
    request,
    categoryCatalog: catalog.find((item) => item.category === 'internal-memo')!,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Internal Memo Umum',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(new TextDecoder().decode(pdf.bytes.slice(0, 5)), '%PDF-');
  assert.equal(pdf.pageCount, 1);
  assert.equal(pdf.filename, 'Internal-Memo-Seluruh-Kepala-Cabang-20-12-2026.pdf');
});

test('surat-pemberitahuan validasi skema dan menghasilkan PDF resmi', () => {
  const request: SubmissionRequest = submissionRequestSchema.parse({
    id: 'pbt-test-1',
    documentNumber: 'PMPI-PBT-20261220-001',
    schemaVersion: 3,
    category: 'surat-pemberitahuan',
    employee: {
      fullName: 'Seluruh Karyawan PT PMPI',
      employeeNumber: '',
      position: 'Karyawan',
      department: 'Semua Departemen',
    },
    details: {
      typeCode: 'PEMBERITAHUAN_HARI_LIBUR',
      letterNumber: '022/IN/HGA.PMPI/20.12/2026',
      letterTitle: '',
      letterSubject: 'Pemberitahuan Libur Operasional Akhir Tahun',
      attachmentLabel: '-',
      recipientName: 'Seluruh Karyawan PT PMPI',
      recipientAddress: 'Di Tempat',
      salutation: 'Dengan hormat,',
      bodyContent:
        'Dengan ini kami memberitahukan jadwal libur operasional akhir tahun.\n\n- Kantor tutup pada tanggal 31 Desember 2026.\n- Operasional kembali berjalan tanggal 2 Januari 2027.',
      closingContent: '',
      ccList: 'Director',
      representativeName: 'Maria Dini Prasetio',
      representativeTitle: 'HRGA Manager',
    },
    requestDate: '2026-12-20',
    issueCity: 'Tangerang',
    status: 'submitted-locally',
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
  });

  const pdf = generatePdfDocument({
    kind: 'submission-document',
    request,
    categoryCatalog: catalog.find((item) => item.category === 'surat-pemberitahuan')!,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Pemberitahuan Internal',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(new TextDecoder().decode(pdf.bytes.slice(0, 5)), '%PDF-');
  assert.equal(pdf.pageCount, 1);
  assert.equal(pdf.filename, 'Surat-Pemberitahuan-Seluruh-Karyawan-Pt-Pmpi-20-12-2026.pdf');
});

test('internal-memo dan surat-pemberitahuan mendukung mode semua karyawan (tanpa karyawan spesifik) dan wajib karyawan saat mode spesifik', () => {
  const baseBroadcastNotice = {
    id: 'pbt-all-1',
    documentNumber: 'PMPI-PBT-20261220-002',
    schemaVersion: 3 as const,
    category: 'surat-pemberitahuan' as const,
    employee: {
      fullName: '',
      employeeNumber: '',
      position: '',
      department: '',
    },
    details: {
      typeCode: 'PEMBERITAHUAN_HARI_LIBUR',
      targetScope: 'all-employees' as const,
      letterNumber: '023/IN/HGA.PMPI/20.12/2026',
      letterSubject: 'Pemberitahuan Libur Nasional',
      recipientName: 'Seluruh Karyawan PT PMPI',
      recipientAddress: 'Seluruh Kantor & Cabang',
      bodyContent: 'Dengan ini diberitahukan jadwal libur nasional bagi seluruh karyawan.',
    },
    requestDate: '2026-12-20',
    status: 'draft' as const,
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
  };

  const parsedBroadcast = submissionRequestSchema.parse(baseBroadcastNotice);
  const broadcastPdf = generatePdfDocument({
    kind: 'submission-document',
    request: parsedBroadcast,
    categoryCatalog: catalog.find((item) => item.category === 'surat-pemberitahuan')!,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Pemberitahuan Hari Libur / Cuti Bersama',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(new TextDecoder().decode(broadcastPdf.bytes.slice(0, 5)), '%PDF-');
  assert.equal(
    broadcastPdf.filename,
    'Surat-Pemberitahuan-Seluruh-Karyawan-Pt-Pmpi-20-12-2026.pdf',
  );

  const specificMissingEmployee = submissionRequestSchema.safeParse({
    ...baseBroadcastNotice,
    details: {
      ...baseBroadcastNotice.details,
      targetScope: 'specific-employee',
    },
  });
  assert.equal(specificMissingEmployee.success, false);

  const broadcastMemo = submissionRequestSchema.parse({
    id: 'memo-all-1',
    documentNumber: 'PMPI-MEMO-20261220-002',
    schemaVersion: 3,
    category: 'internal-memo',
    employee: {
      fullName: '',
      employeeNumber: '',
      position: '',
      department: '',
    },
    details: {
      typeCode: 'INTERNAL_MEMO_UMUM',
      targetScope: 'all-employees',
      letterNumber: '024/IN/HGA.PMPI/20.12/2026',
      letterSubject: 'Pengingat Absensi Seluruh Karyawan',
      senderUnit: 'HRGA Department',
      recipientName: 'Seluruh Karyawan PT PMPI',
      bodyContent: 'Harap seluruh karyawan melakukan absensi tepat waktu.',
    },
    requestDate: '2026-12-20',
    status: 'draft',
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
  });
  assert.equal(broadcastMemo.employee.fullName, '');

  const specificMemoMissingEmployee = submissionRequestSchema.safeParse({
    ...broadcastMemo,
    details: {
      ...broadcastMemo.details,
      targetScope: 'specific-employee',
    },
  });
  assert.equal(specificMemoMissingEmployee.success, false);
});

