import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { notulensiDetailsSchema } from '../../data/schemas/document-detail-schemas';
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
import { NOTULENSI_FORM_CODE } from '../../pdf-generator/notulensi-pdf-builder';
import {
  buildDefaultNotulensiState,
  calculateNotulensiSummary,
  formatNotulensiTimeRange,
  getNotulensiLabels,
  isBeritaAcaraSubtype,
  parseNotulensiNoteBullets,
  sanitizeNotulensiActions,
  sanitizeNotulensiDiscussions,
  sanitizeNotulensiParticipants,
} from './notulensi';

const rawCatalog = JSON.parse(
  fs.readFileSync(
    path.resolve(import.meta.dirname, '../../data/json/submission-types.json'),
    'utf8',
  ),
);
const catalog = submissionTypeCatalogSchema.parse(rawCatalog).items;
const notulensiCatalog = catalog.find((item) => item.category === 'notulensi')!;

test('notulensi contextual labels switch cleanly between meeting and berita acara modes', () => {
  assert.ok(notulensiCatalog);
  assert.equal(isBeritaAcaraSubtype('NOTULENSI_RAPAT'), false);
  assert.equal(isBeritaAcaraSubtype('BERITA_ACARA_KEJADIAN'), true);
  assert.equal(isBeritaAcaraSubtype('BERITA_ACARA_KLARIFIKASI'), true);
  assert.equal(isBeritaAcaraSubtype('BERITA_ACARA_UMUM'), true);

  const rapat = getNotulensiLabels('NOTULENSI_RAPAT');
  assert.equal(rapat.pdfTitle, 'NOTULENSI RAPAT');
  assert.equal(rapat.isBeritaAcara, false);
  assert.match(rapat.discussionSectionTitle, /Pokok Bahasan/i);

  const kejadian = getNotulensiLabels('BERITA_ACARA_KEJADIAN');
  assert.equal(kejadian.pdfTitle, 'BERITA ACARA KEJADIAN');
  assert.equal(kejadian.isBeritaAcara, true);
  assert.match(kejadian.discussionSectionTitle, /Kronologi/i);
  assert.match(kejadian.participantsSectionTitle, /Saksi/i);
});

test('notulensi sanitization filters blanks, deduplicates IDs, and summarizes counts accurately', () => {
  const participants = sanitizeNotulensiParticipants([
    { id: 'p1', name: '  Andi Wijaya ', position: 'Staff', attendanceStatus: 'HADIR' },
    { id: 'p1', name: 'Budi Santoso', attendanceStatus: 'TERLAMBAT' },
    { id: 'p_empty', name: '   ', attendanceStatus: 'IZIN' },
  ]);
  assert.equal(participants.length, 2);
  assert.notEqual(participants[0].id, participants[1].id);
  assert.equal(participants[0].name, 'Andi Wijaya');

  const discussions = sanitizeNotulensiDiscussions([
    { id: 'd1', topic: 'Agenda 1', notes: 'Detail', decision: 'Disetujui' },
    { id: 'd2', topic: ' ', notes: ' ', decision: ' ' },
    { id: 'd3', topic: '', notes: 'Catatan saja' },
  ]);
  assert.equal(discussions.length, 2);
  assert.equal(discussions[1].topic, 'Poin 2');

  const actions = sanitizeNotulensiActions([
    { id: 'a1', task: 'Kirim memo', pic: 'Andi', status: 'SELESAI' },
    { id: 'a2', task: '', pic: '', status: 'BELUM' },
    { id: 'a3', task: 'Follow up vendor', pic: 'Budi', status: 'PROSES' },
  ]);
  assert.equal(actions.length, 2);

  const summary = calculateNotulensiSummary({
    participants,
    discussionItems: discussions,
    actionItems: actions,
  });
  assert.equal(summary.totalParticipants, 2);
  assert.equal(summary.hadirCount, 1);
  assert.equal(summary.terlambatCount, 1);
  assert.equal(summary.totalDiscussions, 2);
  assert.equal(summary.totalDecisions, 1);
  assert.equal(summary.totalActions, 2);
  assert.equal(summary.actionSelesaiCount, 1);
  assert.equal(summary.actionProsesCount, 1);

  assert.equal(formatNotulensiTimeRange('09:00', '10:30'), '09.00 – 10.30 WIB');
  assert.equal(formatNotulensiTimeRange('09:00', ''), '09.00 WIB – Selesai');
  assert.equal(formatNotulensiTimeRange('', ''), '—');
});

test('notulensi schema enforces time order and requires discussion or conclusion', () => {
  const missingContent = notulensiDetailsSchema.safeParse({
    typeCode: 'NOTULENSI_RAPAT',
    title: 'Rapat Kosong',
    eventDate: '2026-12-18',
    discussionItems: [],
  });
  assert.equal(missingContent.success, false);

  const conclusionOnly = notulensiDetailsSchema.safeParse({
    typeCode: 'NOTULENSI_RAPAT',
    title: 'Rapat Singkat',
    eventDate: '2026-12-18',
    discussionItems: [],
    conclusion: 'Disepakati jadwal evaluasi minggu depan.',
  });
  assert.equal(conclusionOnly.success, true);

  const reversedTime = notulensiDetailsSchema.safeParse({
    typeCode: 'BERITA_ACARA_KEJADIAN',
    title: 'Kejadian Gudang',
    eventDate: '2026-12-18',
    startTime: '14:00',
    endTime: '10:00',
    conclusion: 'Selesai diperiksa.',
  });
  assert.equal(reversedTime.success, false);
});

test('notulensi payload, hydration, preview sections, and PDF build cleanly', () => {
  const defaults = buildDefaultNotulensiState();
  assert.equal(defaults.discussionItems.length, 1);
  assert.equal(defaults.showParticipantSignatures, true);

  const initial = buildInitialDocumentValues(notulensiCatalog);
  assert.equal(initial.startTime, '');

  const values = {
    ...initial,
    fullName: 'Siti Rahma',
    employeeNumber: 'PMPI-010',
    position: 'HRGA Admin',
    department: 'HRGA',
    requestDate: '2026-12-18',
    typeCode: 'BERITA_ACARA_KEJADIAN',
    notulensiTitle: 'Kerusakan Forklift Area Gudang B',
    letterNumber: '001/BA/HGA.PMPI/XII/2026',
    eventDate: '2026-12-18',
    startTime: '09:15',
    endTime: '10:00',
    location: 'Gudang B',
    notulensiChairperson: 'Bambang H.',
    notulensiBackground: 'Laporan awal dari kepala regu shift pagi.',
    notulensiParticipants: [
      { id: 'p1', name: 'Bambang H.', position: 'SPV Ops', role: 'Pemeriksa', attendanceStatus: 'HADIR' as const },
      { id: 'p2', name: 'Dedi Kurniawan', position: 'Operator', role: 'Saksi', attendanceStatus: 'HADIR' as const },
    ],
    notulensiDiscussions: [
      {
        id: 'd1',
        topic: '09.15 WIB - Pemeriksaan Unit',
        speaker: 'Bambang H.',
        notes: 'Hidrolik mengalami kebocoran ringan saat pengangkatan palet.',
        decision: 'Unit dihentikan sementara dan dijadwalkan servis.',
      },
    ],
    notulensiActionItems: [
      {
        id: 'a1',
        task: 'Hubungi teknisi vendor forklift',
        pic: 'Bambang H.',
        dueDate: '2026-12-19',
        status: 'PROSES' as const,
      },
    ],
    notulensiConclusion: 'Tidak ada korban jiwa; operasional dialihkan ke unit cadangan.',
    attachmentNote: 'Foto kondisi selang hidrolik (2 lembar).',
    representativeName: 'Maria Dini Prasetio',
    representativeTitle: 'HRGA SPV',
  };

  const candidate = buildCandidateDocumentPayload(
    'notulensi',
    values,
    'submitted-locally',
    0,
  );
  const parsed = createSubmissionInputSchema.parse(candidate);
  const record: SubmissionRequest = submissionRequestSchema.parse({
    ...parsed,
    id: 'ntl-1',
    documentNumber: 'PMPI-NTL-20261218-001',
    schemaVersion: 3,
    status: 'submitted-locally',
    createdAt: '2026-12-18T03:00:00.000Z',
    updatedAt: '2026-12-18T03:00:00.000Z',
  });

  const hydrated = buildInitialDocumentValues(notulensiCatalog, record);
  assert.equal(hydrated.notulensiTitle, 'Kerusakan Forklift Area Gudang B');
  assert.equal(hydrated.notulensiParticipants.length, 2);
  assert.equal(hydrated.notulensiActionItems.length, 1);

  const meta = summarizeDocumentMeta(record);
  assert.match(meta.primary, /Kerusakan Forklift/);
  assert.match(meta.secondary ?? '', /2 peserta/);
  const preview = buildPreviewSections(record, 'Berita Acara Kejadian', false, 'Senin - Sabtu');
  assert.match(preview.sectionTitle, /Berita Acara Kejadian/);
  assert.ok(preview.rows.length >= 5);

  const pdf = generatePdfDocument({
    kind: 'submission-document',
    request: record,
    categoryCatalog: notulensiCatalog,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Berita Acara Kejadian',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(String.fromCharCode(...pdf.bytes.slice(0, 5)), '%PDF-');
  assert.ok(pdf.pageCount >= 1);
  assert.match(pdf.filename, /^Berita-Acara-Kerusakan-Forklift/);
  assert.equal(NOTULENSI_FORM_CODE, 'PMPI-HRD-FRM-01-015');

  const unsaved = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: notulensiCatalog,
    values: initial,
    workingDays: 0,
  });
  const unsavedPdf = generatePdfDocument({
    kind: 'submission-document',
    request: unsaved,
    categoryCatalog: notulensiCatalog,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Notulensi Rapat',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(String.fromCharCode(...unsavedPdf.bytes.slice(0, 5)), '%PDF-');
});

test('parseNotulensiNoteBullets strips duplicate bullet markers, preserves numbered sub-items, and Notulensi Rapat PDF renders multi-point discussions', () => {
  assert.deepEqual(parseNotulensiNoteBullets(undefined), []);
  assert.deepEqual(parseNotulensiNoteBullets('   \n\n  '), []);
  assert.deepEqual(
    parseNotulensiNoteBullets(
      '- Poin pertama\n* Poin kedua\n• Poin ketiga\n\n1. Langkah kesatu\na) Sub langkah\nParagraf biasa',
    ),
    [
      { text: 'Poin pertama', isNumbered: false },
      { text: 'Poin kedua', isNumbered: false },
      { text: 'Poin ketiga', isNumbered: false },
      { text: '1. Langkah kesatu', isNumbered: true },
      { text: 'a) Sub langkah', isNumbered: true },
      { text: 'Paragraf biasa', isNumbered: false },
    ],
  );

  const initial = buildInitialDocumentValues(notulensiCatalog);
  const candidate = buildCandidateDocumentPayload(
    'notulensi',
    {
      ...initial,
      fullName: 'Alvareza Hilka Pratama',
      employeeNumber: 'PMPI-021',
      position: 'HR Personnel Staff',
      department: 'HRGA',
      requestDate: '2026-12-18',
      typeCode: 'NOTULENSI_RAPAT',
      notulensiTitle: 'Penyelesaian Masalah Albertus',
      eventDate: '2026-12-18',
      startTime: '10:20',
      endTime: '11:03',
      notulensiMedia: 'Tatap Muka',
      location: 'Lantai 3 Ruang Sales',
      notulensiDepartmentUnit: 'HRGA',
      notulensiDiscussions: [
        {
          id: 'd1',
          topic: 'Klarifikasi Laporan Mingguan',
          speaker: 'Maria Dini Prasetio',
          notes: '- Belum menyerahkan laporan dua minggu berturut-turut.\n- Kendala sinkronisasi data cabang.',
          decision: 'Laporan wajib dikumpulkan setiap Jumat pukul 15.00 WIB.',
        },
        {
          id: 'd2',
          topic: 'Tindak Lanjut Pembinaan Internal',
          notes: 'HRGA melakukan monitoring selama 30 hari kalender.\n1. Evaluasi pekan ke-2.\n2. Evaluasi akhir bulan.',
          decision:
            'Apabila target belum terpenuhi dalam dua evaluasi berturut-turut, HRGA akan menerbitkan surat teguran tertulis sesuai ketentuan perusahaan.',
        },
        {
          id: 'd3',
          topic: 'Catatan Tambahan',
          notes: '',
        },
      ],
      notulensiConclusion: 'Semua pihak menyepakati jadwal evaluasi dan pelaporan baru.',
    },
    'submitted-locally',
    0,
  );
  const record = submissionRequestSchema.parse({
    ...createSubmissionInputSchema.parse(candidate),
    id: 'ntl-rapat-1',
    documentNumber: 'PMPI-NTL-20261218-002',
    schemaVersion: 3,
    status: 'submitted-locally',
    createdAt: '2026-12-18T04:00:00.000Z',
    updatedAt: '2026-12-18T04:00:00.000Z',
  });
  const pdf = generatePdfDocument({
    kind: 'submission-document',
    request: record,
    categoryCatalog: notulensiCatalog,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Notulensi Rapat / Meeting',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(String.fromCharCode(...pdf.bytes.slice(0, 5)), '%PDF-');
  assert.ok(pdf.pageCount >= 1);
  assert.match(pdf.filename, /^Notulensi-Rapat-Penyelesaian-Masalah-Albertus/);
});

