import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  createSubmissionInputSchema,
  type SubmissionRequest,
} from '../../data/schemas/submission-request-schema';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import {
  buildCandidateDocumentPayload,
  buildInitialDocumentValues,
  buildUnsavedPreviewSubmissionRequest,
} from './document-form-helpers';
import { buildPreviewSections } from './document-preview-sections';
import { appendTembusanRecipient } from '../../features/documents/document-tembusan';

const pkwtCatalog: SubmissionCategoryCatalogItem = {
  category: 'surat-pkwt',
  group: 'hrga',
  label: 'Surat PKWT',
  shortLabel: 'PKWT',
  documentPrefix: 'PMPI-PKWT',
  printTitle: 'Perjanjian Kerja Waktu Tertentu',
  description: 'Kontrak PKWT resmi.',
  subtypes: [
    {
      code: 'PKWT_BARU',
      label: 'PKWT Baru',
      description: 'Kontrak kerja baru',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('buildInitialDocumentValues mengosongkan seluruh kolom tanggal dan segmen nomor saat membuat PKWT baru', () => {
  const values = buildInitialDocumentValues(pkwtCatalog);

  assert.equal(values.requestDate, '');
  assert.equal(values.startDate, '');
  assert.equal(values.pkwtDurationMonths, '');
  assert.equal(values.endDate, '');
  assert.equal(values.date, '');
  assert.equal(values.effectiveDate, '');
  assert.equal(values.joinDate, '');
  assert.equal(values.eventDate, '');
  assert.equal(values.targetJoinDate, '');
  assert.equal(values.incidentDate, '');
  assert.equal(values.pkwtDate, '');
  assert.equal(values.responseDeadline, '');
  assert.equal(values.fullName, '');
  assert.equal(values.contractNumber, '');
  assert.equal(values.letterNoSeq, '');
  assert.equal(values.letterNoCode, '');
  assert.equal(values.letterNoDay, '');
  assert.equal(values.letterNoIncludeDate, null);
  assert.equal(values.letterNoDateFormat, '');
  assert.equal(values.letterNoMonth, '');
  assert.equal(values.letterNoYear, '');
});

test('buildCandidateDocumentPayload menyamakan tanggal perjanjian PKWT dengan tanggal mulai kontrak dan menggabungkan segmen nomor surat', () => {
  const values = {
    ...buildInitialDocumentValues(pkwtCatalog),
    fullName: 'Dimas Prasetyo Nugroho',
    employeeNumber: 'PMPI-004 / 3374010807950004',
    position: 'HR Personnel Staff',
    department: 'HRGA',
    startDate: '2027-02-01',
    endDate: '2027-07-31',
    representativeName: 'Ratna Dewi Puspitasari',
    representativeTitle: 'HRGA SPV',
    letterNoCode: 'PKWT-OPS',
  };

  const payload = buildCandidateDocumentPayload(
    'surat-pkwt',
    values,
    'submitted-locally',
    0,
    undefined,
    { seq: '003', code: 'PKWT-PMPI', day: '01', includeDate: false, month: 'II', year: '2027', separator: '/' },
  ) as {
    requestDate: string;
    details: {
      contractNumber?: string;
      representativeName?: string;
      representativeTitle?: string;
    };
  };

  assert.equal(payload.requestDate, '2027-02-01');
  assert.equal(payload.details.contractNumber, '003/PKWT-OPS/II/2027');
  assert.equal(payload.details.representativeName, 'Ratna Dewi Puspitasari');
  assert.equal(payload.details.representativeTitle, 'HRGA SPV');

  const withAddedDatePayload = buildCandidateDocumentPayload(
    'surat-pkwt',
    {
      ...values,
      letterNoCode: '',
      letterNoIncludeDate: true,
      letterNoDay: '18',
    },
    'submitted-locally',
    0,
    undefined,
    { seq: '003', code: 'PKWT-PMPI', day: '01', includeDate: false, month: 'II', year: '27', separator: '-' },
  ) as {
    details: { contractNumber?: string };
  };
  assert.equal(withAddedDatePayload.details.contractNumber, '003-PKWT-PMPI-18-II-27');

  const romanDatePayload = buildCandidateDocumentPayload(
    'surat-pkwt',
    {
      ...values,
      letterNoCode: '',
      letterNoIncludeDate: true,
      letterNoDateFormat: 'roman',
    },
    'submitted-locally',
    0,
    undefined,
    { seq: '003', code: 'PKWT-PMPI', day: '05', includeDate: false, month: 'II', year: '2027', separator: '/' },
  ) as {
    details: { contractNumber?: string };
  };
  assert.equal(romanDatePayload.details.contractNumber, '003/PKWT-PMPI/V/II/2027');

  const normalDatePayload = buildCandidateDocumentPayload(
    'surat-pkwt',
    {
      ...values,
      letterNoCode: '',
      letterNoIncludeDate: true,
      letterNoDateFormat: 'd',
    },
    'submitted-locally',
    0,
    undefined,
    { seq: '003', code: 'PKWT-PMPI', day: '05', includeDate: false, month: 'II', year: '2027', separator: '/' },
  ) as {
    details: { contractNumber?: string };
  };
  assert.equal(normalDatePayload.details.contractNumber, '003/PKWT-PMPI/5/II/2027');
});

test('buildInitialDocumentValues memecah nomor surat draf PKWT menjadi 4 segmen, menyinkronkan requestDate, dan mendeteksi durasi bulan otomatis', () => {
  const draft: SubmissionRequest = {
    id: 'pkwt-draft-1',
    documentNumber: 'PMPI-PKWT-20261210-001',
    schemaVersion: 3,
    category: 'surat-pkwt',
    requestDate: '2026-12-01',
    status: 'draft',
    createdAt: '2026-12-10T01:00:00.000Z',
    updatedAt: '2026-12-10T01:00:00.000Z',
    employee: {
      fullName: 'Dimas Prasetyo Nugroho',
      employeeNumber: 'PMPI-004',
      position: 'HR Personnel Staff',
      department: 'HRGA',
    },
    details: {
      typeCode: 'PKWT_BARU',
      contractNumber: '007/PKWT-JKT/XII/2026',
      representativeName: 'Hendra Kusuma Wijaya',
      representativeTitle: 'Direktur',
      startDate: '2026-12-15',
      endDate: '2027-06-14',
    },
  };

  const values = buildInitialDocumentValues(pkwtCatalog, draft);
  assert.equal(values.requestDate, '2026-12-15');
  assert.equal(values.pkwtDurationMonths, '6');
  assert.equal(values.letterNoSeq, '007');
  assert.equal(values.letterNoCode, 'PKWT-JKT');
  assert.equal(values.letterNoMonth, 'XII');
  assert.equal(values.letterNoYear, '2026');

  const customDraft: SubmissionRequest = {
    ...draft,
    details: {
      ...draft.details,
      startDate: '2026-12-05',
      endDate: '2027-01-10',
    },
  };
  const customValues = buildInitialDocumentValues(pkwtCatalog, customDraft);
  assert.equal(customValues.pkwtDurationMonths, '');

  const romanDraft: SubmissionRequest = {
    ...draft,
    details: {
      ...draft.details,
      contractNumber: '007/PKWT-JKT/V/XII/2026',
    },
  };
  const romanValues = buildInitialDocumentValues(pkwtCatalog, romanDraft);
  assert.equal(romanValues.letterNoIncludeDate, true);
  assert.equal(romanValues.letterNoDay, 'V');
  assert.equal(romanValues.letterNoDateFormat, 'roman');
});

const paktaCatalog: SubmissionCategoryCatalogItem = {
  category: 'pakta-integritas',
  group: 'hrga',
  label: 'Pakta Integritas',
  shortLabel: 'Pakta Integritas',
  documentPrefix: 'PMPI-PAKTA',
  printTitle: 'Pakta Integritas Karyawan',
  description: 'Pakta integritas karyawan.',
  subtypes: [
    {
      code: 'PAKTA_KARYAWAN',
      label: 'Pakta Integritas',
      description: 'Etika Usaha dan Pedoman Perilaku',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('buildCandidateDocumentPayload menyamakan tanggal terbit Pakta Integritas dengan Tanggal Tanda Tangan dan tidak menyertakan catatan tambahan', () => {
  const values = {
    ...buildInitialDocumentValues(paktaCatalog),
    fullName: 'Ayu Wulandari',
    employeeNumber: 'PMPI-020',
    position: 'Recruitment',
    department: 'HRGA',
    effectiveDate: '2026-12-12',
    statementScope: 'catatan lama yang tidak dipakai',
    reason: 'catatan alasan yang tidak dipakai',
  };

  const payload = buildCandidateDocumentPayload(
    'pakta-integritas',
    values,
    'submitted-locally',
    0,
  ) as {
    requestDate: string;
    details: {
      typeCode: string;
      effectiveDate: string;
      statementScope?: string;
      reason?: string;
    };
  };

  assert.equal(payload.requestDate, '2026-12-12');
  assert.equal(payload.details.typeCode, 'PAKTA_KARYAWAN');
  assert.equal(payload.details.effectiveDate, '2026-12-12');
  assert.equal(payload.details.statementScope, undefined);
  assert.equal(payload.details.reason, undefined);

  const sampleSig =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const signedPayload = buildCandidateDocumentPayload(
    'pakta-integritas',
    {
      ...values,
      employeeSignatureDataUrl: sampleSig,
      employeeSignatureWidth: 240,
      employeeSignatureHeight: 96,
    },
    'submitted-locally',
    0,
  ) as {
    details: {
      employeeSignatureDataUrl?: string;
      employeeSignatureWidth?: number;
      employeeSignatureHeight?: number;
    };
  };
  assert.equal(signedPayload.details.employeeSignatureDataUrl, sampleSig);
  assert.equal(signedPayload.details.employeeSignatureWidth, 240);
  assert.equal(signedPayload.details.employeeSignatureHeight, 96);

  const rehydrated = buildInitialDocumentValues(paktaCatalog, {
    id: 'pakta-draft-sig',
    documentNumber: 'PMPI-PAKTA-20261212-001',
    schemaVersion: 3,
    category: 'pakta-integritas',
    requestDate: '2026-12-12',
    status: 'draft',
    createdAt: '2026-12-12T01:00:00.000Z',
    updatedAt: '2026-12-12T01:00:00.000Z',
    employee: {
      fullName: 'Ayu Wulandari',
      employeeNumber: 'PMPI-020',
      position: 'Recruitment',
      department: 'HRGA',
    },
    details: {
      typeCode: 'PAKTA_KARYAWAN',
      effectiveDate: '2026-12-12',
      employeeSignatureDataUrl: sampleSig,
      employeeSignatureWidth: 240,
      employeeSignatureHeight: 96,
    },
  });
  assert.equal(rehydrated.employeeSignatureDataUrl, sampleSig);
  assert.equal(rehydrated.employeeSignatureWidth, 240);
  assert.equal(rehydrated.employeeSignatureHeight, 96);
});

test('buildInitialDocumentValues dan buildCandidateDocumentPayload menormalkan nama karyawan dan penandatangan dari uppercase ke Proper Case', () => {
  const upperDraft: SubmissionRequest = {
    id: 'pkwt-draft-upper',
    documentNumber: 'PMPI-PKWT-20261210-009',
    schemaVersion: 3,
    category: 'surat-pkwt',
    requestDate: '2026-12-15',
    status: 'draft',
    createdAt: '2026-12-10T01:00:00.000Z',
    updatedAt: '2026-12-10T01:00:00.000Z',
    employee: {
      fullName: 'KEVIN PEBIE ALI',
      employeeNumber: 'PMPI-004',
      position: 'HR Personnel Staff',
      department: 'HRGA',
    },
    details: {
      typeCode: 'PKWT_BARU',
      contractNumber: '009/PKWT-PMPI/XII/2026',
      representativeName: 'MARIA DINI PRASETIO',
      representativeTitle: 'HRGA SPV',
      startDate: '2026-12-15',
      endDate: '2027-06-14',
    },
  };

  const initial = buildInitialDocumentValues(pkwtCatalog, upperDraft);
  assert.equal(initial.fullName, 'Kevin Pebie Ali');
  assert.equal(initial.representativeName, 'Maria Dini Prasetio');

  const payload = buildCandidateDocumentPayload(
    'surat-pkwt',
    {
      ...initial,
      fullName: 'DIMAS PRASETYO NUGROHO',
      representativeName: 'RATNA DEWI PUSPITASARI',
    },
    'submitted-locally',
    0,
  ) as {
    employee: { fullName: string };
    details: { representativeName?: string };
  };

  assert.equal(payload.employee.fullName, 'Dimas Prasetyo Nugroho');
  assert.equal(payload.details.representativeName, 'Ratna Dewi Puspitasari');
});

const offeringCatalog: SubmissionCategoryCatalogItem = {
  category: 'surat-offering',
  group: 'hrga',
  label: 'Surat Offering',
  shortLabel: 'Offering',
  documentPrefix: 'PMPI-OFF',
  printTitle: 'Surat Penawaran Kerja (Offering Letter)',
  description: 'Offering Letter PKWT.',
  subtypes: [
    {
      code: 'OFFERING_PKWT',
      label: 'Offering Karyawan Kontrak (PKWT)',
      description: 'Penawaran kerja resmi dengan status PKWT.',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('surat-offering selalu memakai typeCode OFFERING_PKWT tanpa kolom Jenis Dokumen meski nilai awal kosong atau draf lama', () => {
  const initialNew = buildInitialDocumentValues(offeringCatalog);
  assert.equal(initialNew.typeCode, 'OFFERING_PKWT');

  const payload = buildCandidateDocumentPayload(
    'surat-offering',
    {
      ...initialNew,
      typeCode: '',
      fullName: 'Surya Hazidin',
      employeeNumber: '151260019',
      position: 'Distribution Logistic Staff',
      department: 'Distribution Logistic',
      requestDate: '2026-12-12',
      targetJoinDate: '2026-12-22',
      letterNoCode: 'PK/HGA.PMPI',
    },
    'submitted-locally',
    0,
    undefined,
    { seq: '001', code: 'PK/HGA.PMPI', month: '12.12', year: '2026' },
  ) as {
    requestDate: string;
    details: { typeCode: string; letterNumber?: string; targetJoinDate: string };
  };

  assert.equal(payload.requestDate, '2026-12-12');
  assert.equal(payload.details.typeCode, 'OFFERING_PKWT');
  assert.equal(payload.details.letterNumber, '001/PK/HGA.PMPI/12.12/2026');
  assert.equal(payload.details.targetJoinDate, '2026-12-22');
});

test('buildUnsavedPreviewSubmissionRequest membuat pratinjau non-tersimpan dari form kosong maupun sebagian terisi', () => {
  const pkwtEmpty = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: pkwtCatalog,
    values: buildInitialDocumentValues(pkwtCatalog),
    workingDays: 0,
    autoLetterParts: {
      seq: '004',
      code: 'PKWT-PMPI',
      month: 'XII',
      year: '2026',
    },
  });

  assert.equal(pkwtEmpty.id, 'preview-unsaved');
  assert.equal(pkwtEmpty.documentNumber, 'PMPI-PKWT-PRATINJAU');
  assert.equal(pkwtEmpty.status, 'draft');
  assert.equal(pkwtEmpty.employee.fullName, '');
  assert.equal((pkwtEmpty.details as { contractNumber?: string }).contractNumber, '004/PKWT-PMPI/XII/2026');
  assert.equal((pkwtEmpty.details as { typeCode: string }).typeCode, 'PKWT_BARU');

  const offeringPartial = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: offeringCatalog,
    values: {
      ...buildInitialDocumentValues(offeringCatalog),
      typeCode: '',
      fullName: 'SURYA HAZIDIN',
      letterNoCode: 'PK/HGA.CUSTOM',
    },
    workingDays: 0,
    autoLetterParts: {
      seq: '002',
      code: 'PK/HGA.PMPI',
      month: '12.12',
      year: '2026',
    },
  });

  assert.equal(offeringPartial.employee.fullName, 'Surya Hazidin');
  assert.equal((offeringPartial.details as { typeCode: string }).typeCode, 'OFFERING_PKWT');
  assert.equal(
    (offeringPartial.details as { letterNumber?: string }).letterNumber,
    '002/PK/HGA.CUSTOM/12.12/2026',
  );
});

const suratUmumCatalog: SubmissionCategoryCatalogItem = {
  category: 'surat-umum',
  group: 'hrga',
  label: 'Surat Umum',
  shortLabel: 'Surat Umum',
  documentPrefix: 'PMPI-UM',
  printTitle: 'Surat Resmi Umum HRGA',
  description: 'Surat resmi umum HRGA fleksibel sesuai kebutuhan.',
  subtypes: [
    {
      code: 'SURAT_UMUM_INTERNAL',
      label: 'Surat Umum Internal',
      description: 'Pemberitahuan internal.',
      active: true,
      requiresAttachment: false,
    },
    {
      code: 'SURAT_UMUM_EKSTERNAL',
      label: 'Surat Umum Eksternal',
      description: 'Korespondensi eksternal.',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('surat-umum mengisi payload surat manual dengan nomor resmi, perihal, penerima, isi surat, dan tembusan', () => {
  const initial = buildInitialDocumentValues(suratUmumCatalog);
  assert.equal(initial.typeCode, 'SURAT_UMUM_INTERNAL');
  assert.equal(initial.salutation, '');
  assert.equal(initial.letterSubject, '');
  assert.equal(initial.bodyContent, '');

  const payload = buildCandidateDocumentPayload(
    'surat-umum',
    {
      ...initial,
      fullName: 'MARIA DINI PRASETIO',
      employeeNumber: 'PMPI-002',
      position: 'HRGA SPV',
      department: 'HRGA',
      requestDate: '2026-12-11',
      typeCode: 'SURAT_UMUM_EKSTERNAL',
      letterTitle: 'SURAT PENGANTAR DOKUMEN',
      letterSubject: 'Pengiriman Dokumen Kepesertaan BPJS Ketenagakerjaan',
      attachmentLabel: '1 (satu) Berkas',
      recipientName: 'Kepala Kantor Cabang BPJS Ketenagakerjaan Sunter',
      recipientAddress: 'Jl. Danau Sunter Utara Blok A No. 12\nJakarta Utara',
      salutation: 'Dengan hormat,',
      bodyContent: 'Bersama surat ini kami sampaikan berkas kepesertaan.\n\n1. Daftar karyawan baru\n2. Salinan KTP terlampir',
      closingContent: 'Demikian surat pengantar ini kami sampaikan.',
      ccList: 'Direktur PT PMPI\nArsip HRGA',
    },
    'submitted-locally',
    0,
    undefined,
    { seq: '012', code: 'IN/HGA.PMPI', month: '11.12', year: '2026' },
  ) as {
    category: string;
    requestDate: string;
    details: {
      typeCode: string;
      letterNumber?: string;
      letterTitle?: string;
      letterSubject: string;
      attachmentLabel?: string;
      recipientName: string;
      recipientAddress?: string;
      salutation?: string;
      bodyContent: string;
      closingContent?: string;
      ccList?: string;
    };
  };

  assert.equal(payload.category, 'surat-umum');
  assert.equal(payload.requestDate, '2026-12-11');
  assert.equal(payload.details.typeCode, 'SURAT_UMUM_EKSTERNAL');
  assert.equal(payload.details.letterNumber, '');
  assert.equal(payload.details.letterTitle, 'SURAT PENGANTAR DOKUMEN');
  assert.equal(payload.details.letterSubject, 'Pengiriman Dokumen Kepesertaan BPJS Ketenagakerjaan');
  assert.equal(payload.details.attachmentLabel, '1 (satu) Berkas');
  assert.equal(payload.details.recipientName, 'Kepala Kantor Cabang BPJS Ketenagakerjaan Sunter');
  assert.equal(payload.details.ccList, 'Direktur PT PMPI\nArsip HRGA');

  const customNumberPayload = buildCandidateDocumentPayload(
    'surat-umum',
    {
      ...initial,
      fullName: 'Maria Dini Prasetio',
      employeeNumber: 'PMPI-002',
      position: 'HRGA SPV',
      department: 'HRGA',
      requestDate: '2026-12-11',
      letterNoSeq: '020',
      letterSubject: 'Pengumuman Operasional',
      recipientName: 'Seluruh Karyawan',
      bodyContent: 'Informasi resmi perusahaan.',
    },
    'submitted-locally',
    0,
    undefined,
    { seq: '012', code: 'IN/HGA.PMPI', month: '11.12', year: '2026' },
  ) as { details: { letterNumber?: string } };
  assert.equal(customNumberPayload.details.letterNumber, '020/IN/HGA.PMPI/11.12/2026');

  const emptyPreview = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: suratUmumCatalog,
    values: initial,
    workingDays: 0,
    autoLetterParts: { seq: '012', code: 'IN/HGA.PMPI', month: '11.12', year: '2026' },
  });
  assert.equal(emptyPreview.category, 'surat-umum');
  assert.equal((emptyPreview.details as { letterNumber?: string }).letterNumber, '012/IN/HGA.PMPI/11.12/2026');
});

const formChecklistCatalog: SubmissionCategoryCatalogItem = {
  category: 'form-checklist',
  group: 'hrga',
  label: 'Form Checklist',
  shortLabel: 'Form Checklist',
  documentPrefix: 'PMPI-FCL',
  printTitle: 'Form Checklist Kelengkapan Dokumen Karyawan',
  description: 'Daftar periksa kelengkapan berkas administrasi karyawan.',
  subtypes: [
    {
      code: 'FORM_CHECKLIST',
      label: 'Form Checklist Kelengkapan Dokumen',
      description: 'Daftar periksa 13 dokumen.',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('form-checklist menginisialisasi 13 item checklist standar dan membangun payload simpan dengan tanggal Bergabung Pada serta keterangan', () => {
  const initial = buildInitialDocumentValues(formChecklistCatalog);
  assert.equal(initial.typeCode, 'FORM_CHECKLIST');
  assert.equal(initial.checklistItems.length, 13);
  assert.equal(initial.checklistItems[0].label, 'Surat Lamaran Kerja');
  assert.equal(initial.checklistItems[12].label, 'Surat Pengalaman Kerja');

  const updatedChecklist = initial.checklistItems.map((item) =>
    item.code === 'ktp' || item.code === 'npwp'
      ? { ...item, checked: true, note: 'Fotokopi jelas' }
      : item,
  );

  const payload = buildCandidateDocumentPayload(
    'form-checklist',
    {
      ...initial,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-11',
      joinDate: '2026-01-15',
      checklistItems: updatedChecklist,
    },
    'submitted-locally',
    0,
  ) as {
    category: string;
    requestDate: string;
    details: {
      joinDate: string;
      checklistItems: Array<{ code: string; checked: boolean; note?: string }>;
    };
  };

  assert.equal(payload.category, 'form-checklist');
  assert.equal(payload.requestDate, '2026-12-11');
  assert.equal(payload.details.joinDate, '2026-01-15');
  assert.equal(payload.details.checklistItems.length, 13);
  assert.equal(payload.details.checklistItems[4].checked, true);
  assert.equal(payload.details.checklistItems[4].note, 'Fotokopi jelas');
  assert.equal(payload.details.checklistItems[5].checked, true);
  assert.equal(payload.details.checklistItems[0].checked, false);
});

const ptkCatalog: SubmissionCategoryCatalogItem = {
  category: 'permohonan-tenaga-kerja',
  group: 'umum',
  label: 'Permohonan Tenaga Kerja',
  shortLabel: 'PTK',
  documentPrefix: 'PMPI-PTK',
  printTitle: 'Form Permohonan Tenaga Kerja',
  description: 'Pengajuan rekrutmen tenaga kerja.',
  subtypes: [
    {
      code: 'PTK_PENAMBAHAN',
      label: 'Penambahan Karyawan',
      description: 'Penambahan formasi baru.',
      active: true,
      requiresAttachment: false,
    },
    {
      code: 'PTK_PENGGANTIAN',
      label: 'Penggantian Karyawan',
      description: 'Penggantian karyawan keluar.',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('Dokumen Umum (PTK & Mutasi/Demosi) membangun payload field resmi lengkap dan tetap kompatibel membaca draf lama tanpa field opsional', () => {
  const initialPtk = buildInitialDocumentValues(ptkCatalog);
  assert.equal(initialPtk.isMpp, true);
  assert.equal(initialPtk.headcount, '1');

  const ptkPayload = buildCandidateDocumentPayload(
    'permohonan-tenaga-kerja',
    {
      ...initialPtk,
      fullName: 'HENDRA GUNAWAN',
      employeeNumber: 'PMPI-005',
      position: 'Manajer Operasional',
      department: 'Operasional',
      requestDate: '2026-12-12',
      typeCode: 'PTK_PENGGANTIAN',
      requestedPosition: 'Staff Gudang',
      targetDepartment: 'Operasional',
      division: 'Gudang Sunter',
      grade: 'G02',
      headcount: '2',
      targetJoinDate: '2027-01-05',
      workLocation: 'Gudang Sunter',
      employmentType: 'KONTRAK',
      replacedEmployeeName: 'JOKO SUSANTO',
      replacedEmployeeResignDate: '2026-12-20',
      isMpp: false,
      mppNote: 'Ekspansi rute pengiriman Q1',
      education: 'Min. SMA/SMK',
      experience: '1 tahun di gudang',
      skills: 'Inventori & forklift',
      reason: 'Menggantikan staf yang mengundurkan diri.',
    },
    'submitted-locally',
    0,
  ) as {
    employee: { fullName: string };
    details: {
      division?: string;
      grade?: string;
      employmentType?: string;
      replacedEmployeeName?: string;
      isMpp?: boolean;
      mppNote?: string;
      education?: string;
    };
  };

  assert.equal(ptkPayload.employee.fullName, 'Hendra Gunawan');
  assert.equal(ptkPayload.details.division, 'Gudang Sunter');
  assert.equal(ptkPayload.details.grade, 'G02');
  assert.equal(ptkPayload.details.employmentType, 'KONTRAK');
  assert.equal(ptkPayload.details.replacedEmployeeName, 'Joko Susanto');
  assert.equal(ptkPayload.details.isMpp, false);
  assert.equal(ptkPayload.details.mppNote, 'Ekspansi rute pengiriman Q1');
  assert.equal(ptkPayload.details.education, 'Min. SMA/SMK');

  const legacyPtkDraft: SubmissionRequest = {
    id: 'legacy-ptk-1',
    documentNumber: 'PMPI-PTK-20261101-001',
    schemaVersion: 3,
    category: 'permohonan-tenaga-kerja',
    requestDate: '2026-11-01',
    status: 'submitted-locally',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
    employee: {
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Supervisor',
      department: 'Logistik',
    },
    details: {
      typeCode: 'PTK_PENAMBAHAN',
      requestedPosition: 'Driver',
      targetDepartment: 'Logistik',
      headcount: 1,
      targetJoinDate: '2026-12-01',
      reason: 'Kebutuhan armada.',
    },
  };

  const hydratedLegacy = buildInitialDocumentValues(ptkCatalog, legacyPtkDraft);
  assert.equal(hydratedLegacy.requestedPosition, 'Driver');
  assert.equal(hydratedLegacy.isMpp, true);
  assert.equal(hydratedLegacy.division, '');
  assert.equal(hydratedLegacy.employmentType, '');
});

const izinSakitCatalog: SubmissionCategoryCatalogItem = {
  category: 'izin-sakit',
  group: 'umum',
  label: 'Izin Sakit',
  shortLabel: 'Sakit',
  documentPrefix: 'PMPI-SAKIT',
  printTitle: 'Form Izin Sakit',
  description: 'Pengajuan izin tidak masuk kerja karena sakit.',
  subtypes: [
    {
      code: 'SAKIT_SURAT_DOKTER',
      label: 'Sakit dengan Surat Dokter',
      description: 'Melampirkan surat dokter.',
      active: true,
      requiresAttachment: true,
    },
  ],
};

test('izin-sakit hr-only mengosongkan nama karyawan serta checklist untuk cetak 6/A4, lolos validasi tanpa nama, dan mempertahankan with-supervisor pada draf lama', () => {
  const initial = buildInitialDocumentValues(izinSakitCatalog);
  assert.equal(initial.izinSakitApprovalMode, 'with-supervisor');

  const payloadHrOnly = buildCandidateDocumentPayload(
    'izin-sakit',
    {
      ...initial,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '',
      startDate: '2026-12-13',
      endDate: '2026-12-13',
      reason: 'Demam tinggi.',
      hasDoctorNote: true,
      isInpatient: true,
      izinSakitApprovalMode: 'hr-only',
    },
    'submitted-locally',
    1,
  ) as {
    employee: { fullName: string; position: string; department: string };
    details: {
      approvalMode?: string;
      startDate: string;
      endDate: string;
      workingDays: number;
      hasDoctorNote?: boolean;
      isInpatient?: boolean;
      reason: string;
    };
  };

  assert.equal(payloadHrOnly.details.approvalMode, 'hr-only');
  assert.equal(payloadHrOnly.employee.fullName, '');
  assert.equal(payloadHrOnly.employee.position, '');
  assert.equal(payloadHrOnly.employee.department, '');
  assert.equal(payloadHrOnly.details.startDate, '');
  assert.equal(payloadHrOnly.details.endDate, '');
  assert.equal(payloadHrOnly.details.workingDays, 0);
  assert.equal(payloadHrOnly.details.hasDoctorNote, false);
  assert.equal(payloadHrOnly.details.isInpatient, false);
  assert.equal(payloadHrOnly.details.reason, '');
  assert.equal(createSubmissionInputSchema.safeParse(payloadHrOnly).success, true);

  const invalidSupervisorPayload = buildCandidateDocumentPayload(
    'izin-sakit',
    {
      ...initial,
      izinSakitApprovalMode: 'with-supervisor',
      requestDate: '2026-12-13',
      startDate: '2026-12-13',
      endDate: '2026-12-13',
      reason: 'Demam tinggi.',
    },
    'submitted-locally',
    1,
  );
  assert.equal(
    createSubmissionInputSchema.safeParse(invalidSupervisorPayload).success,
    false,
  );

  const legacySakitDraft: SubmissionRequest = {
    id: 'legacy-sakit-1',
    documentNumber: 'PMPI-SAKIT-20261101-001',
    schemaVersion: 3,
    category: 'izin-sakit',
    requestDate: '2026-11-01',
    status: 'submitted-locally',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
    employee: {
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
    },
    details: {
      typeCode: 'SAKIT_SURAT_DOKTER',
      startDate: '2026-11-01',
      endDate: '2026-11-01',
      workingDays: 1,
      reason: 'Flu.',
    },
  };

  const hydratedLegacy = buildInitialDocumentValues(izinSakitCatalog, legacySakitDraft);
  assert.equal(hydratedLegacy.izinSakitApprovalMode, 'with-supervisor');

  const hydratedHrOnly = buildInitialDocumentValues(izinSakitCatalog, {
    ...legacySakitDraft,
    details: { ...legacySakitDraft.details, approvalMode: 'hr-only' },
  });
  assert.equal(hydratedHrOnly.izinSakitApprovalMode, 'hr-only');
});

const teguranCatalog: SubmissionCategoryCatalogItem = {
  category: 'surat-teguran',
  group: 'hrga',
  label: 'Surat Teguran',
  shortLabel: 'Surat Teguran',
  documentPrefix: 'PMPI-STG',
  printTitle: 'Surat Teguran Karyawan',
  description: 'Surat teguran bertempo HRGA sebelum SP.',
  subtypes: [
    {
      code: 'SURAT_TEGURAN',
      label: 'Surat Teguran (Bertempo)',
      description: 'Surat teguran bertempo sebelum SP.',
      active: true,
      requiresAttachment: false,
    },
  ],
};

const spCatalog: SubmissionCategoryCatalogItem = {
  category: 'surat-peringatan',
  group: 'umum',
  label: 'Permintaan Surat Peringatan',
  shortLabel: 'Surat Peringatan',
  documentPrefix: 'PMPI-SP',
  printTitle: 'Formulir Permintaan Penerbitan Surat Peringatan',
  description: 'Permintaan SP resmi.',
  subtypes: [
    {
      code: 'SP_1',
      label: 'Surat Peringatan Pertama (SP 1)',
      description: 'SP 1.',
      active: true,
      requiresAttachment: true,
    },
  ],
};

test('surat-teguran mewajibkan konfirmasi atasan langsung & HRGA dengan tenggat waktu, sedangkan surat-peringatan tetap mendukung seekbar pemanggilan HRGA', () => {
  const initialTeguran = buildInitialDocumentValues(teguranCatalog);
  assert.equal(initialTeguran.typeCode, 'SURAT_TEGURAN');
  assert.equal(
    initialTeguran.validityPeriod,
    'Periode evaluasi selanjutnya (mulai cutoff bulan depan)',
  );
  assert.equal(initialTeguran.confirmationDeadline, '1x48 jam dari tanggal terbit surat');
  assert.equal(initialTeguran.directSupervisor, '');
  assert.equal(initialTeguran.priorSpLevel, '');

  const teguranPayload = buildCandidateDocumentPayload(
    'surat-teguran',
    {
      ...initialTeguran,
      fullName: 'Deni Saputra',
      employeeNumber: 'PMPI-088',
      position: 'Staff Gudang',
      department: 'Logistik',
      requestDate: '2026-12-13',
      incidentDate: '2026-12-12',
      validityPeriod: '30 (tiga puluh) hari',
      priorSpLevel: 'SP_1',
      violationSummary: 'Terlambat hadir kerja tanpa konfirmasi.',
      directSupervisor: 'Manager Logistik',
      confirmationDeadline: '1x24 jam sejak surat diterima',
    },
    'submitted-locally',
    0,
  ) as {
    details: {
      typeCode?: string;
      priorSpLevel?: string;
      directSupervisor?: string;
      confirmationDeadline?: string;
      summonToHrga?: boolean;
      summonScheduleNote?: string;
    };
  };
  assert.equal(createSubmissionInputSchema.safeParse(teguranPayload).success, true);
  assert.equal(teguranPayload.details.typeCode, 'SURAT_TEGURAN');
  assert.equal(teguranPayload.details.priorSpLevel, 'SP_1');
  assert.equal(teguranPayload.details.directSupervisor, 'Manager Logistik');
  assert.equal(
    teguranPayload.details.confirmationDeadline,
    '1x24 jam sejak surat diterima',
  );
  assert.equal(teguranPayload.details.summonToHrga, undefined);
  assert.equal(teguranPayload.details.summonScheduleNote, undefined);

  // Legacy Surat Teguran draft without confirmationDeadline falls back to summonScheduleNote
  const legacyTeguran: SubmissionRequest = {
    id: 'stg-legacy-1',
    documentNumber: 'PMPI-STG-20261210-001',
    schemaVersion: 3,
    category: 'surat-teguran',
    requestDate: '2026-12-10',
    status: 'draft',
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-10T08:00:00.000Z',
    employee: {
      fullName: 'Deni Saputra',
      employeeNumber: 'PMPI-088',
      position: 'Staff Gudang',
      department: 'Logistik',
    },
    details: {
      typeCode: 'SURAT_TEGURAN',
      incidentDate: '2026-12-09',
      violationSummary: 'Terlambat hadir kerja.',
      summonToHrga: true,
      summonScheduleNote: 'Maksimal 2 (dua) hari kerja sejak tanggal terbit surat',
    },
  };
  const hydratedLegacyTeguran = buildInitialDocumentValues(teguranCatalog, legacyTeguran);
  assert.equal(
    hydratedLegacyTeguran.confirmationDeadline,
    'Maksimal 2 (dua) hari kerja sejak tanggal terbit surat',
  );

  // Surat Peringatan
  const initialSp = buildInitialDocumentValues(spCatalog);
  assert.equal(initialSp.summonToHrga, false);
  assert.equal(initialSp.summonScheduleNote, '');

  const spOnPayload = buildCandidateDocumentPayload(
    'surat-peringatan',
    {
      ...initialSp,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-13',
      incidentDate: '2026-12-12',
      requesterName: 'Hendra Gunawan',
      reason: 'Mangkir kerja tanpa keterangan.',
      summonToHrga: true,
      summonScheduleNote: 'Selasa, 15 Des 2026 pukul 09.00 WIB',
    },
    'submitted-locally',
    0,
  );
  const parsedSpOn = createSubmissionInputSchema.parse(spOnPayload);
  assert.equal(parsedSpOn.category, 'surat-peringatan');
  if (parsedSpOn.category === 'surat-peringatan') {
    assert.equal(parsedSpOn.details.summonToHrga, true);
    assert.equal(
      parsedSpOn.details.summonScheduleNote,
      'Selasa, 15 Des 2026 pukul 09.00 WIB',
    );
  }

  // Hydrate saved draft back into form values
  const savedSp: SubmissionRequest = {
    id: 'sp-draft-1',
    documentNumber: 'PMPI-SP-20261213-001',
    schemaVersion: 3,
    category: 'surat-peringatan',
    requestDate: '2026-12-13',
    status: 'draft',
    createdAt: '2026-12-13T08:00:00.000Z',
    updatedAt: '2026-12-13T08:00:00.000Z',
    employee: {
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
    },
    details: {
      typeCode: 'SP_1',
      incidentDate: '2026-12-12',
      requesterName: 'Hendra Gunawan',
      reason: 'Mangkir kerja tanpa keterangan.',
      summonToHrga: true,
      summonScheduleNote: 'Selasa, 15 Des 2026 pukul 09.00 WIB',
    },
  };
  const hydratedSp = buildInitialDocumentValues(spCatalog, savedSp);
  assert.equal(hydratedSp.summonToHrga, true);
  assert.equal(hydratedSp.summonScheduleNote, 'Selasa, 15 Des 2026 pukul 09.00 WIB');
});

const interviewChecklistCatalog: SubmissionCategoryCatalogItem = {
  category: 'checklist-interview',
  group: 'hrga',
  label: 'Form Checklist Hasil Interview',
  shortLabel: 'Checklist Interview',
  documentPrefix: 'PMPI-INT',
  printTitle: 'Form Checklist Hasil Interview HR',
  description: 'Evaluasi interview kandidat tahap HR dan poin handover User.',
  subtypes: [
    {
      code: 'INTERVIEW_HR_STAFF',
      label: 'Interview HR - Staff / Admin',
      description: 'Evaluasi interview tahap HR posisi staf/operasional.',
      active: true,
      requiresAttachment: false,
    },
    {
      code: 'INTERVIEW_HR_SUPERVISOR',
      label: 'Interview HR - Koordinator / Supervisor',
      description: 'Evaluasi interview tahap HR posisi pemimpin unit.',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('checklist-interview menginisialisasi 25 kriteria HR, kompensasi, handover User, dan mendukung payload serta pratinjau kosong', () => {
  const initial = buildInitialDocumentValues(interviewChecklistCatalog);
  assert.equal(initial.typeCode, 'INTERVIEW_HR_STAFF');
  assert.equal(initial.interviewMethod, 'Tatap Muka');
  assert.equal(initial.interviewCriteriaItems.length, 25);
  assert.equal(initial.interviewCompensationItems.length, 6);
  assert.equal(initial.interviewHandoverItems.length, 6);

  const scoredCriteria = initial.interviewCriteriaItems.map((item, idx) =>
    idx < 4
      ? { ...item, score: 'A' as const, note: 'Komunikatif & jelas' }
      : idx === 4
        ? { ...item, score: 'B' as const, note: 'Perlu pendalaman' }
        : item,
  );
  const updatedComp = initial.interviewCompensationItems.map((item) =>
    item.code === 'comp_expected_salary'
      ? { ...item, expectedValue: 'Rp 6.500.000', status: 'SESUAI' as const, note: 'Masuk budget' }
      : item,
  );
  const updatedHandover = [
    ...initial.interviewHandoverItems,
    {
      code: 'custom_1',
      label: 'Konfirmasi kesiapan lembur tutup buku bulanan',
      checked: true,
      note: 'Prioritas ditanyakan oleh Manager Accounting',
    },
  ];

  const payload = buildCandidateDocumentPayload(
    'checklist-interview',
    {
      ...initial,
      fullName: 'RINA KARTIKA PUTRI',
      employeeNumber: '081290001122',
      position: 'Admin Finance & AR',
      department: 'Finance & Accounting',
      requestDate: '2026-12-13',
      typeCode: 'INTERVIEW_HR_SUPERVISOR',
      interviewMethod: 'Hybrid',
      lastCompany: 'PT Maju Logistik Nusantara',
      lastPosition: 'Senior Finance Admin',
      candidateEducation: 'S1 Akuntansi · Sunter',
      interviewerName: 'RATNA DEWI PUSPITASARI',
      interviewerTitle: 'HR Recruitment',
      representativeName: 'MARIA DINI PRASETIO',
      representativeTitle: 'HRGA SPV',
      interviewCriteriaItems: scoredCriteria,
      interviewCompensationItems: updatedComp,
      interviewHandoverItems: updatedHandover,
      hrRecommendation: 'RECOMMENDED',
      strengthsSummary: 'Komunikasi rapi, jujur menjelaskan kronologi kerja.',
      clarificationNotes: 'User perlu menggali ketelitian rekonsiliasi harian.',
      followUpNote: 'Jadwalkan Interview User minggu ini.',
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;

  assert.equal(createSubmissionInputSchema.safeParse(payload).success, true);
  assert.equal(payload.category, 'checklist-interview');
  assert.equal(payload.employee.fullName, 'Rina Kartika Putri');
  if (payload.category === 'checklist-interview') {
    assert.equal(payload.details.typeCode, 'INTERVIEW_HR_SUPERVISOR');
    assert.equal(payload.details.interviewMethod, 'Hybrid');
    assert.equal(payload.details.interviewerName, 'Ratna Dewi Puspitasari');
    assert.equal(payload.details.representativeName, 'Maria Dini Prasetio');
    assert.equal(payload.details.hrRecommendation, 'RECOMMENDED');
    assert.equal(payload.details.handoverItems.length, 7);
  }

  const hydrated = buildInitialDocumentValues(interviewChecklistCatalog, payload);
  assert.equal(hydrated.lastCompany, 'PT Maju Logistik Nusantara');
  assert.equal(hydrated.interviewHandoverItems.length, 7);
  assert.equal(hydrated.hrRecommendation, 'RECOMMENDED');

  const emptyPreview = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: interviewChecklistCatalog,
    values: initial,
    workingDays: 0,
  });
  assert.equal(emptyPreview.category, 'checklist-interview');
  assert.equal(emptyPreview.documentNumber, 'PMPI-INT-PRATINJAU');
});

test('surat-teguran mendukung template keterlambatan multi-tanggal, lampiran otomatis, dan masa evaluasi cutoff bulan depan', () => {
  const initial = buildInitialDocumentValues(teguranCatalog);
  assert.equal(initial.teguranTemplate, 'KETERLAMBATAN');
  assert.equal(initial.teguranIncludeAttachment, true);
  assert.equal(initial.teguranIncidentEntries.length, 1);

  const payload = buildCandidateDocumentPayload(
    'surat-teguran',
    {
      ...initial,
      fullName: 'DENI SAPUTRA',
      employeeNumber: 'PMPI-088',
      position: 'Staff Gudang',
      department: 'Logistik',
      requestDate: '2026-12-15',
      validityPeriod: 'Periode evaluasi selanjutnya (mulai cutoff bulan depan)',
      teguranTemplate: 'KETERLAMBATAN',
      teguranIncludeAttachment: true,
      teguranIncidentEntries: [
        {
          id: 'r2',
          date: '2026-12-10',
          scheduledTime: '08:00',
          actualTime: '08:40',
          lateMinutes: '999',
          note: 'Terlambat tanpa konfirmasi',
        },
        {
          id: 'r1',
          date: '2026-12-07',
          scheduledTime: '08:00',
          actualTime: '08:25',
          lateMinutes: '',
          note: 'Macet tol',
        },
      ],
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;

  assert.equal(createSubmissionInputSchema.safeParse(payload).success, true);
  assert.equal(payload.category, 'surat-teguran');
  if (payload.category === 'surat-teguran') {
    assert.equal(payload.details.teguranTemplate, 'KETERLAMBATAN');
    assert.equal(payload.details.includeAttachment, true);
    assert.equal(payload.details.incidentDate, '2026-12-07');
    assert.equal(payload.details.incidentEntries?.length, 2);
    assert.equal(payload.details.incidentEntries?.[0].date, '2026-12-07');
    assert.equal(payload.details.incidentEntries?.[0].lateMinutes, 25);
    assert.equal(payload.details.incidentEntries?.[0].note, undefined);
    assert.equal(payload.details.incidentEntries?.[1].lateMinutes, 40);
    assert.equal(payload.details.incidentEntries?.[1].note, undefined);
  }

  const hydrated = buildInitialDocumentValues(teguranCatalog, payload);
  assert.equal(hydrated.teguranTemplate, 'KETERLAMBATAN');
  assert.equal(hydrated.teguranIncludeAttachment, true);
  assert.equal(hydrated.teguranIncidentEntries.length, 2);
  assert.equal(hydrated.teguranIncidentEntries[0].date, '2026-12-07');
  assert.equal(hydrated.teguranIncidentEntries[0].note, '');
  assert.equal(hydrated.teguranIncidentEntries[1].actualTime, '08:40');
});

test('buildCandidateDocumentPayload menyertakan nomor surat terformat saat forceSubmitAutoLetterNumber aktif meski segmen kosong', () => {
  const initial = buildInitialDocumentValues(teguranCatalog);
  const baseValues = {
    ...initial,
    fullName: 'Budi Santoso',
    employeeNumber: 'PMPI-101',
    position: 'Operator',
    department: 'Operasional',
    requestDate: '2026-12-16',
  };
  const customAutoParts = {
    seq: '012',
    code: 'ST-KHUSUS/PMPI',
    day: '16',
    includeDate: true,
    dateFormat: 'dd' as const,
    month: 'XII',
    year: '2026',
    separator: '-' as const,
  };

  const withoutForce = buildCandidateDocumentPayload(
    'surat-teguran',
    baseValues,
    'draft',
    0,
    undefined,
    customAutoParts,
  ) as { details: { letterNumber?: string } };
  assert.equal(withoutForce.details.letterNumber, '');

  const withForce = buildCandidateDocumentPayload(
    'surat-teguran',
    baseValues,
    'draft',
    0,
    undefined,
    customAutoParts,
    { forceSubmitAutoLetterNumber: true },
  ) as { details: { letterNumber?: string } };
  assert.equal(withForce.details.letterNumber, '012-ST-KHUSUS/PMPI-16-XII-2026');
});

const izinTidakMasukKerjaCatalog: SubmissionCategoryCatalogItem = {
  category: 'izin-tidak-masuk-kerja',
  group: 'umum',
  label: 'Izin Tidak Masuk Kerja',
  shortLabel: 'Tidak Masuk',
  documentPrefix: 'PMPI-ITMK',
  printTitle: 'Form Izin Tidak Masuk Kerja',
  description: 'Pengajuan izin tidak masuk kerja dengan alasan manual.',
  subtypes: [
    {
      code: 'IZIN_TIDAK_MASUK_MANUAL',
      label: 'Alasan Manual (Isi Sendiri)',
      description: 'Isi sendiri alasan tidak masuk kerja secara bebas.',
      active: true,
      requiresAttachment: false,
    },
    {
      code: 'IZIN_TIDAK_MASUK_LAINNYA',
      label: 'Alasan Lainnya',
      description: 'Alasan tidak masuk kerja lainnya.',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('izin-tidak-masuk-kerja mendukung alasan manual bebas, 1 hari bersamaan dengan tanggal dokumen, hidrasi draf, dan pratinjau kosong', () => {
  const initial = buildInitialDocumentValues(izinTidakMasukKerjaCatalog);
  assert.equal(initial.typeCode, 'IZIN_TIDAK_MASUK_MANUAL');
  assert.equal(initial.customReasonLabel, '');
  assert.equal(initial.reason, '');
  assert.equal(initial.date, '');
  assert.equal(initial.requestDate, '');

  const payload = buildCandidateDocumentPayload(
    'izin-tidak-masuk-kerja',
    {
      ...initial,
      fullName: 'BUDI SANTOSO',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      date: '2026-12-18',
      customReasonLabel: 'Urusan Administrasi Keluarga',
      reason: 'Mengurus akta kelahiran anak dan perpanjangan paspor di kantor layanan.',
      attachmentNote: 'Jadwal antrean layanan',
      contactDuringAbsence: '081234567890',
      handoverTo: 'ANDI WIJAYA',
      handoverNotes: 'Koordinasi shift pagi ke Andi.',
      supervisorName: 'HENDRA GUNAWAN',
    },
    'submitted-locally',
    1,
  ) as SubmissionRequest;

  assert.equal(createSubmissionInputSchema.safeParse(payload).success, true);
  assert.equal(payload.category, 'izin-tidak-masuk-kerja');
  assert.equal(payload.requestDate, '2026-12-16');
  assert.equal(payload.employee.fullName, 'Budi Santoso');
  if (payload.category === 'izin-tidak-masuk-kerja') {
    assert.equal(payload.details.typeCode, 'IZIN_TIDAK_MASUK_MANUAL');
    assert.equal(payload.details.customReasonLabel, 'Urusan Administrasi Keluarga');
    assert.equal(payload.details.date, '2026-12-18');
    assert.equal(
      payload.details.reason,
      'Mengurus akta kelahiran anak dan perpanjangan paspor di kantor layanan.',
    );
    assert.equal(payload.details.handoverTo, 'Andi Wijaya');
    assert.equal(payload.details.supervisorName, 'Hendra Gunawan');
  }

  const missingReasonPayload = buildCandidateDocumentPayload(
    'izin-tidak-masuk-kerja',
    {
      ...initial,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      reason: '   ',
    },
    'submitted-locally',
    1,
  );
  assert.equal(createSubmissionInputSchema.safeParse(missingReasonPayload).success, false);

  const missingDatePayload = buildCandidateDocumentPayload(
    'izin-tidak-masuk-kerja',
    {
      ...initial,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '',
      date: '',
      reason: 'Keperluan mendadak keluarga.',
    },
    'submitted-locally',
    0,
  );
  assert.equal(createSubmissionInputSchema.safeParse(missingDatePayload).success, false);

  const hydrated = buildInitialDocumentValues(izinTidakMasukKerjaCatalog, payload);
  assert.equal(hydrated.requestDate, '2026-12-16');
  assert.equal(hydrated.date, '2026-12-18');
  assert.equal(hydrated.customReasonLabel, 'Urusan Administrasi Keluarga');
  assert.equal(
    hydrated.reason,
    'Mengurus akta kelahiran anak dan perpanjangan paspor di kantor layanan.',
  );
  assert.equal(hydrated.attachmentNote, 'Jadwal antrean layanan');
  assert.equal(hydrated.handoverTo, 'Andi Wijaya');
  assert.equal(hydrated.supervisorName, 'Hendra Gunawan');

  const emptyPreview = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: izinTidakMasukKerjaCatalog,
    values: initial,
    workingDays: 0,
  });
  assert.equal(emptyPreview.category, 'izin-tidak-masuk-kerja');
  assert.equal(emptyPreview.documentNumber, 'PMPI-ITMK-PRATINJAU');
  assert.equal(emptyPreview.status, 'draft');
});

test('issueCity default kosong di form dan tersimpan serta diteruskan ke pratinjau ketika diisi', () => {
  const initial = buildInitialDocumentValues(izinTidakMasukKerjaCatalog);
  assert.equal(initial.issueCity, '');

  const payloadWithCity = buildCandidateDocumentPayload(
    'izin-tidak-masuk-kerja',
    {
      ...initial,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      date: '2026-12-16',
      issueCity: '  Surabaya  ',
      reason: 'Urusan keluarga mendesak.',
    },
    'submitted-locally',
    1,
  ) as SubmissionRequest;

  assert.equal(createSubmissionInputSchema.safeParse(payloadWithCity).success, true);
  assert.equal(payloadWithCity.issueCity, 'Surabaya');

  const hydrated = buildInitialDocumentValues(izinTidakMasukKerjaCatalog, payloadWithCity);
  assert.equal(hydrated.issueCity, 'Surabaya');

  const previewWithCity = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: izinTidakMasukKerjaCatalog,
    values: {
      ...initial,
      issueCity: 'Bandung',
    },
    workingDays: 0,
  });
  assert.equal(previewWithCity.issueCity, 'Bandung');
});

test('signatureConfig seekbar TTD atasan & custom Menyetujui/Mengetahui terhidrasi, tervalidasi, dan ikut dalam payload serta pratinjau', () => {
  const cutiCatalog: SubmissionCategoryCatalogItem = {
    category: 'permohonan-cuti',
    group: 'umum',
    label: 'Permohonan Cuti',
    shortLabel: 'Cuti',
    documentPrefix: 'PMPI-CT',
    printTitle: 'Form Permohonan Cuti',
    description: 'Permohonan cuti karyawan.',
    subtypes: [
      {
        code: 'CUTI_TAHUNAN',
        label: 'Cuti Tahunan',
        description: 'Cuti tahunan reguler.',
        active: true,
        requiresAttachment: false,
      },
    ],
  };

  // Default permohonan-cuti: approver aktif, ack nonaktif, untouched payload omits signatureConfig
  const initialCuti = buildInitialDocumentValues(cutiCatalog);
  assert.equal(initialCuti.sigIncludeApprover, true);
  assert.equal(initialCuti.sigIncludeAck, false);

  const untouchedPayload = buildCandidateDocumentPayload(
    'permohonan-cuti',
    {
      ...initialCuti,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      startDate: '2026-12-21',
      endDate: '2026-12-22',
      reason: 'Keperluan keluarga.',
    },
    'submitted-locally',
    2,
  ) as SubmissionRequest;
  assert.equal(untouchedPayload.signatureConfig, undefined);

  // Toggle OFF TTD Atasan -> tersimpan sebagai includeApproverSignature: false
  const singleSignerPayload = buildCandidateDocumentPayload(
    'permohonan-cuti',
    {
      ...initialCuti,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      startDate: '2026-12-21',
      endDate: '2026-12-22',
      reason: 'Keperluan keluarga.',
      sigIncludeApprover: false,
      sigIncludeAck: false,
    },
    'submitted-locally',
    2,
  ) as SubmissionRequest;
  assert.equal(createSubmissionInputSchema.safeParse(singleSignerPayload).success, true);
  assert.equal(singleSignerPayload.signatureConfig?.includeApproverSignature, false);
  assert.equal(singleSignerPayload.signatureConfig?.includeAckSignature, false);

  // Custom Menyetujui + Mengetahui -> terformat & tersimpan di payload + terhidrasi kembali + preview
  const customPayload = buildCandidateDocumentPayload(
    'permohonan-cuti',
    {
      ...initialCuti,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      startDate: '2026-12-21',
      endDate: '2026-12-22',
      reason: 'Keperluan keluarga.',
      sigIncludeApprover: true,
      sigApproverLabel: 'Disetujui,',
      sigApproverTitle: 'Operations Manager',
      sigApproverName: 'hendra gunawan',
      sigIncludeAck: true,
      sigAckLabel: 'Mengetahui,',
      sigAckTitle: 'HRGA Manager',
      sigAckName: 'MARIA DINI PRASETIO',
    },
    'submitted-locally',
    2,
  ) as SubmissionRequest;
  assert.equal(createSubmissionInputSchema.safeParse(customPayload).success, true);
  assert.equal(customPayload.signatureConfig?.approverName, 'Hendra Gunawan');
  assert.equal(customPayload.signatureConfig?.approverTitle, 'Operations Manager');
  assert.equal(customPayload.signatureConfig?.ackName, 'Maria Dini Prasetio');
  assert.equal(customPayload.signatureConfig?.includeAckSignature, true);

  const rehydrated = buildInitialDocumentValues(cutiCatalog, customPayload);
  assert.equal(rehydrated.sigIncludeApprover, true);
  assert.equal(rehydrated.sigIncludeAck, true);
  assert.equal(rehydrated.sigApproverName, 'Hendra Gunawan');
  assert.equal(rehydrated.sigAckName, 'Maria Dini Prasetio');

  const previewCustom = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: cutiCatalog,
    values: rehydrated,
    workingDays: 2,
  });
  assert.equal(previewCustom.signatureConfig?.approverName, 'Hendra Gunawan');
  assert.equal(previewCustom.signatureConfig?.ackName, 'Maria Dini Prasetio');

  // Default surat-umum: kedua toggle false secara bawaan
  const initialUmum = buildInitialDocumentValues(suratUmumCatalog);
  assert.equal(initialUmum.sigIncludeApprover, false);
  assert.equal(initialUmum.sigIncludeAck, false);
  assert.equal(initialUmum.sigAlignment, '');

  // Explicit alignment only (tanpa mengubah toggle/teks) tetap tersimpan di signatureConfig & preview
  const alignedPayload = buildCandidateDocumentPayload(
    'surat-umum',
    {
      ...initialUmum,
      requestDate: '2026-12-20',
      fullName: 'Maria Dini Prasetio',
      letterSubject: 'Pemberitahuan',
      bodyContent: 'Isi surat.',
      sigAlignment: 'right',
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;
  assert.equal(alignedPayload.signatureConfig?.signatureAlignment, 'right');

  const rehydratedAligned = buildInitialDocumentValues(suratUmumCatalog, alignedPayload);
  assert.equal(rehydratedAligned.sigAlignment, 'right');

  const previewAligned = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: suratUmumCatalog,
    values: rehydratedAligned,
    workingDays: 0,
  });
  assert.equal(previewAligned.signatureConfig?.signatureAlignment, 'right');
});

test('surat-pkwt menyimpan dan memulihkan signatureAlignment serta representativeSignatureDataUrl meskipun tanpa penandatangan tambahan', () => {
  const sampleSig =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const initialPkwt = buildInitialDocumentValues(pkwtCatalog);
  const pkwtPayload = buildCandidateDocumentPayload(
    'surat-pkwt',
    {
      ...initialPkwt,
      requestDate: '2026-12-20',
      startDate: '2026-12-20',
      endDate: '2027-06-19',
      pkwtDurationMonths: '6',
      fullName: 'Budi Santoso',
      position: 'Staff Operasional',
      department: 'Operasional',
      sigAlignment: 'left',
      sigRepresentativeSignatureDataUrl: sampleSig,
      sigRepresentativeSignatureWidth: 240,
      sigRepresentativeSignatureHeight: 96,
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;

  assert.equal(pkwtPayload.signatureConfig?.signatureAlignment, 'left');
  assert.equal(pkwtPayload.signatureConfig?.representativeSignatureDataUrl, sampleSig);
  assert.equal(pkwtPayload.signatureConfig?.representativeSignatureWidth, 240);
  assert.equal(pkwtPayload.signatureConfig?.representativeSignatureHeight, 96);

  const rehydratedPkwt = buildInitialDocumentValues(pkwtCatalog, pkwtPayload);
  assert.equal(rehydratedPkwt.sigAlignment, 'left');
  assert.equal(rehydratedPkwt.sigRepresentativeSignatureDataUrl, sampleSig);
  assert.equal(rehydratedPkwt.sigRepresentativeSignatureWidth, 240);
  assert.equal(rehydratedPkwt.sigRepresentativeSignatureHeight, 96);

  const previewPkwt = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: pkwtCatalog,
    values: rehydratedPkwt,
    workingDays: 0,
  });
  assert.equal(previewPkwt.signatureConfig?.signatureAlignment, 'left');
  assert.equal(previewPkwt.signatureConfig?.representativeSignatureDataUrl, sampleSig);
});

test('ccList multi-baris terhidrasi, tersimpan di payload valid, ikut pratinjau, dan dikecualikan pada form-checklist serta izin-sakit hr-only', () => {
  const cutiCatalog: SubmissionCategoryCatalogItem = {
    category: 'permohonan-cuti',
    group: 'umum',
    label: 'Permohonan Cuti',
    shortLabel: 'Cuti',
    documentPrefix: 'PMPI-CT',
    printTitle: 'Form Permohonan Cuti',
    description: 'Permohonan cuti karyawan.',
    subtypes: [
      {
        code: 'CUTI_TAHUNAN',
        label: 'Cuti Tahunan',
        description: 'Cuti tahunan reguler.',
        active: true,
        requiresAttachment: false,
      },
    ],
  };

  const suratPerintahCatalog: SubmissionCategoryCatalogItem = {
    category: 'surat-perintah',
    group: 'umum',
    label: 'Surat Perintah',
    shortLabel: 'Surat Perintah',
    documentPrefix: 'PMPI-SPT',
    printTitle: 'Surat Perintah Tugas',
    description: 'Surat perintah kerja atau tugas luar.',
    subtypes: [
      {
        code: 'PERINTAH_TUGAS_LUAR',
        label: 'Surat Perintah Tugas Luar',
        description: 'Tugas luar kantor.',
        active: true,
        requiresAttachment: false,
      },
    ],
  };

  // 1. permohonan-cuti: default kosong (tidak lagi HRGA Departemen) dan tidak disimpan ke payload bila belum diisi
  const initialCuti = buildInitialDocumentValues(cutiCatalog);
  assert.equal(initialCuti.ccList, '');

  const untouchedCutiPayload = buildCandidateDocumentPayload(
    'permohonan-cuti',
    {
      ...initialCuti,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      startDate: '2026-12-21',
      endDate: '2026-12-22',
      reason: 'Keperluan keluarga.',
    },
    'submitted-locally',
    2,
  ) as SubmissionRequest;
  assert.equal(untouchedCutiPayload.ccList, undefined);

  // Tambah jabatan SPV+ dan Direksi -> tersimpan multi-baris dan tampil di pratinjau
  const singleCutiCc = appendTembusanRecipient(initialCuti.ccList, 'HRGA SPV Dept. HRGA');
  const multiCutiCc = appendTembusanRecipient(singleCutiCc, 'Direksi');
  assert.equal(multiCutiCc, 'HRGA SPV Dept. HRGA\nDireksi');

  const customCutiPayload = buildCandidateDocumentPayload(
    'permohonan-cuti',
    {
      ...initialCuti,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      startDate: '2026-12-21',
      endDate: '2026-12-22',
      reason: 'Keperluan keluarga.',
      ccList: multiCutiCc,
    },
    'submitted-locally',
    2,
  ) as SubmissionRequest;
  assert.equal(createSubmissionInputSchema.safeParse(customCutiPayload).success, true);
  assert.equal(customCutiPayload.ccList, 'HRGA SPV Dept. HRGA\nDireksi');

  const rehydratedCuti = buildInitialDocumentValues(cutiCatalog, customCutiPayload);
  assert.equal(rehydratedCuti.ccList, 'HRGA SPV Dept. HRGA\nDireksi');

  const previewCutiModel = buildPreviewSections(customCutiPayload, 'Cuti Tahunan', false, 'Senin - Sabtu');
  const previewCutiCcRow = previewCutiModel.rows.find((row) => row.label === 'Tembusan');
  assert.deepEqual(previewCutiCcRow, {
    label: 'Tembusan',
    value: 'HRGA SPV Dept. HRGA\nDireksi',
    multiline: true,
  });

  // 2. surat-perintah & surat-teguran: default kosong, bila diisi beberapa tujuan ke bawah tersimpan & terhidrasi
  const initialSpt = buildInitialDocumentValues(suratPerintahCatalog);
  assert.equal(initialSpt.ccList, '');
  const sptPayload = buildCandidateDocumentPayload(
    'surat-perintah',
    {
      ...initialSpt,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      startDate: '2026-12-17',
      endDate: '2026-12-17',
      startTime: '08:00',
      endTime: '17:00',
      location: 'Gudang Cikarang',
      issuerName: 'Hendra Gunawan',
      issuerTitle: 'Manajer Operasional',
      reason: 'Koordinasi lapangan.',
      ccList: 'Direksi\nHRGA Departemen\nArsip HRGA',
    },
    'submitted-locally',
    1,
  ) as SubmissionRequest;
  assert.equal(createSubmissionInputSchema.safeParse(sptPayload).success, true);
  assert.equal(sptPayload.ccList, 'Direksi\nHRGA Departemen\nArsip HRGA');
  assert.equal(
    buildInitialDocumentValues(suratPerintahCatalog, sptPayload).ccList,
    'Direksi\nHRGA Departemen\nArsip HRGA',
  );

  const initialStg = buildInitialDocumentValues(teguranCatalog);
  assert.equal(initialStg.ccList, '');
  const stgPayload = buildCandidateDocumentPayload(
    'surat-teguran',
    {
      ...initialStg,
      fullName: 'Deni Saputra',
      employeeNumber: 'PMPI-088',
      position: 'Staff Gudang',
      department: 'Logistik',
      requestDate: '2026-12-16',
      incidentDate: '2026-12-15',
      violationSummary: 'Terlambat hadir tanpa konfirmasi.',
      directSupervisor: 'Manager Logistik',
      ccList: 'Direksi\nHRGA Departemen\nArsip HRGA',
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;
  assert.equal(createSubmissionInputSchema.safeParse(stgPayload).success, true);
  assert.equal(stgPayload.ccList, 'Direksi\nHRGA Departemen\nArsip HRGA');

  // 3. form-checklist & izin-sakit hr-only: ccList top-level diabaikan
  const initialChecklist = buildInitialDocumentValues(formChecklistCatalog);
  const checklistPayload = buildCandidateDocumentPayload(
    'form-checklist',
    {
      ...initialChecklist,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-16',
      joinDate: '2026-01-15',
      ccList: 'Direksi\nHRGA Departemen',
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;
  assert.equal(checklistPayload.ccList, undefined);

  const initialIzinSakit = buildInitialDocumentValues(izinSakitCatalog);
  const izinSakitHrOnlyPayload = buildCandidateDocumentPayload(
    'izin-sakit',
    {
      ...initialIzinSakit,
      izinSakitApprovalMode: 'hr-only',
      ccList: 'Direksi\nHRGA Departemen',
    },
    'submitted-locally',
    1,
  ) as SubmissionRequest;
  assert.equal(izinSakitHrOnlyPayload.ccList, undefined);
});

test('surat-peringatan-hrga mendukung default resmi PMPI, penyesuaian seluruh field, dan hidrasi draf', () => {
  const spHrgaCatalog: SubmissionCategoryCatalogItem = {
    category: 'surat-peringatan-hrga',
    group: 'hrga',
    label: 'Surat Peringatan',
    shortLabel: 'Surat Peringatan',
    documentPrefix: 'PMPI-SPH',
    printTitle: 'Surat Peringatan',
    description: 'Surat Peringatan resmi HRGA (SP 1, SP 2, SP 3).',
    subtypes: [
      {
        code: 'SP_1',
        label: 'Surat Peringatan Satu (SP 1)',
        description: 'Surat Peringatan Pertama',
        active: true,
        requiresAttachment: false,
      },
      {
        code: 'SP_2',
        label: 'Surat Peringatan Kedua (SP 2)',
        description: 'Surat Peringatan Kedua',
        active: true,
        requiresAttachment: false,
      },
      {
        code: 'SP_3',
        label: 'Surat Peringatan Ketiga (SP 3)',
        description: 'Surat Peringatan Ketiga',
        active: true,
        requiresAttachment: false,
      },
    ],
  };
  const initial = buildInitialDocumentValues(spHrgaCatalog);

  assert.equal(initial.typeCode, 'SP_1');
  assert.equal(initial.rulePreset, 'PP_26_1U');
  assert.equal(initial.ruleReference, 'Pasal 26 ayat 1U');
  assert.equal(initial.validityPeriod, '6 (enam) bulan');
  assert.equal(initial.ccList, 'Atasan terkait');
  assert.ok(initial.guidanceText.includes('memperbaiki perilaku dan kinerja'));

  const payload = buildCandidateDocumentPayload(
    'surat-peringatan-hrga',
    {
      ...initial,
      typeCode: 'SP_2',
      fullName: 'Chandra Liauw',
      employeeNumber: '151230003',
      position: 'Sales Executive',
      department: 'Sales & Marketing',
      requestDate: '2026-11-26',
      issueCity: 'Jakarta',
      letterNoSeq: '034',
      letterNoCode: 'SP/HGA.PMPI',
      letterNoDay: '26',
      letterNoMonth: '11',
      letterNoYear: '2026',
      recipientNameOverride: 'CHANDRA LIAUW',
      recipientNik: '151230003',
      recipientSection: 'SALES & MARKETING',
      chronology:
        'Ybs tidak melakukan target kunjungan toko yang ditentukan oleh perusahaan.',
      violationBasis: 'ketidakcapaian target kunjungan toko per harinya',
      ruleReference: 'Pasal 26 ayat 1U',
      issuerName: 'Sakiya Tiratana',
      issuerTitle: 'Sales Manager',
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;

  const parsed = createSubmissionInputSchema.safeParse(payload);
  assert.equal(parsed.success, true);
  assert.equal(payload.category, 'surat-peringatan-hrga');
  if (payload.category === 'surat-peringatan-hrga') {
    assert.equal(payload.details.letterNumber, '034/SP/HGA.PMPI/26/11/2026');
    assert.equal(payload.details.issuerName, 'Sakiya Tiratana');
    assert.equal(payload.details.issuerTitle, 'Sales Manager');
    assert.equal(payload.ccList, 'Atasan terkait');
  }

  const rehydrated = buildInitialDocumentValues(spHrgaCatalog, payload);
  assert.equal(rehydrated.letterNoSeq, '034');
  assert.equal(rehydrated.letterNoCode, 'SP/HGA.PMPI');
  assert.equal(rehydrated.recipientNameOverride, 'CHANDRA LIAUW');
  assert.equal(rehydrated.issuerName, 'Sakiya Tiratana');
  assert.equal(rehydrated.issuerTitle, 'Sales Manager');
  assert.equal(rehydrated.ccList, 'Atasan terkait');

  const preview = buildPreviewSections(
    payload,
    'Surat Peringatan Kedua (SP 2)',
    false,
    'Senin - Sabtu',
  );
  assert.equal(preview.sectionTitle, 'II. Rincian Surat Peringatan (HRGA)');
  assert.ok(preview.rows.some((r) => r.label === 'Dibuat oleh' && r.value.includes('Sakiya Tiratana')));
});

test('dispensasi-karyawan DISPENSASI_MANUAL mengizinkan form kosong untuk cetak manual dan sinkronisasi jam Masuk & Pulang', () => {
  const dispensasiCatalog: SubmissionCategoryCatalogItem = {
    category: 'dispensasi-karyawan',
    group: 'umum',
    label: 'Permohonan Dispensasi',
    shortLabel: 'Dispensasi',
    documentPrefix: 'PMPI-DSP',
    printTitle: 'Surat Permohonan Dispensasi',
    description: 'Formulir dispensasi presensi dan versi manual.',
    subtypes: [
      {
        code: 'DISPENSASI_TERLAMBAT_DATANG',
        label: 'Terlambat Datang',
        description: 'Keterlambatan masuk kerja.',
        active: true,
        requiresAttachment: false,
      },
      {
        code: 'DISPENSASI_MANUAL',
        label: 'Versi Manual (Print Kosong — Masuk & Pulang)',
        description: 'Cetak kosong atau sinkronisasi jam masuk & pulang.',
        active: true,
        requiresAttachment: false,
      },
    ],
  };

  const initial = buildInitialDocumentValues(dispensasiCatalog);
  const blankManualValues = {
    ...initial,
    typeCode: 'DISPENSASI_MANUAL',
    requestDate: '',
  };

  const blankPayload = buildCandidateDocumentPayload(
    'dispensasi-karyawan',
    blankManualValues,
    'submitted-locally',
    0,
  ) as SubmissionRequest;

  assert.equal(createSubmissionInputSchema.safeParse(blankPayload).success, true);
  assert.equal(blankPayload.employee.fullName, '');
  if (blankPayload.category === 'dispensasi-karyawan') {
    assert.equal(blankPayload.details.typeCode, 'DISPENSASI_MANUAL');
    assert.equal(blankPayload.details.blankDocumentDate, true);
  }

  const rehydratedBlank = buildInitialDocumentValues(dispensasiCatalog, blankPayload);
  assert.equal(rehydratedBlank.typeCode, 'DISPENSASI_MANUAL');
  assert.equal(rehydratedBlank.requestDate, '');
  assert.equal(rehydratedBlank.date, '');

  const blankPreview = buildUnsavedPreviewSubmissionRequest({
    categoryCatalog: dispensasiCatalog,
    values: blankManualValues,
    workingDays: 0,
  });
  assert.match(blankPreview.requestDate, /^\d{4}-\d{2}-\d{2}$/);
  if (blankPreview.category === 'dispensasi-karyawan') {
    assert.equal(blankPreview.details.typeCode, 'DISPENSASI_MANUAL');
    assert.equal(blankPreview.details.blankDocumentDate, true);
  }

  const syncedPayload = buildCandidateDocumentPayload(
    'dispensasi-karyawan',
    {
      ...blankManualValues,
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
      requestDate: '2026-12-17',
      manualPresensiType: 'Masuk dan Pulang',
      date: '2026-12-17',
      actualInTime: '08:00',
      actualOutTime: '17:00',
      reason: 'Sinkronisasi absensi manual.',
    },
    'submitted-locally',
    0,
  ) as SubmissionRequest;

  assert.equal(createSubmissionInputSchema.safeParse(syncedPayload).success, true);
  if (syncedPayload.category === 'dispensasi-karyawan') {
    assert.equal(syncedPayload.details.manualPresensiType, 'Masuk dan Pulang');
    assert.equal(syncedPayload.details.actualInTime, '08:00');
    assert.equal(syncedPayload.details.actualOutTime, '17:00');
    assert.equal(syncedPayload.details.blankDocumentDate, undefined);
  }

  const rehydratedSynced = buildInitialDocumentValues(dispensasiCatalog, syncedPayload);
  assert.equal(rehydratedSynced.manualPresensiType, 'Masuk dan Pulang');
  assert.equal(rehydratedSynced.actualInTime, '08:00');
  assert.equal(rehydratedSynced.actualOutTime, '17:00');
});

test('surat-pkwt mendukung contractType PKWTT tanpa endDate serta mempertahankan validasi endDate untuk PKWT', () => {
  const initial = buildInitialDocumentValues(pkwtCatalog);
  assert.equal(initial.pkwtContractType, 'PKWT');

  const pkwttPayload = buildCandidateDocumentPayload(
    'surat-pkwt',
    {
      ...initial,
      pkwtContractType: 'PKWTT',
      fullName: 'Dimas Prasetyo Nugroho',
      employeeNumber: 'PMPI-004 / 3374010807950004',
      position: 'HR Personnel Staff',
      department: 'HRGA',
      startDate: '2027-02-01',
      endDate: '2027-07-31',
      representativeName: 'Maria Dini Prasetio',
      representativeTitle: 'HRGA SPV',
      letterNoCode: 'PKWTT-PMPI',
    },
    'submitted-locally',
    0,
    undefined,
    { seq: '015', code: 'PKWT-PMPI', month: 'II', year: '2027', separator: '/' },
  ) as SubmissionRequest;

  assert.equal(createSubmissionInputSchema.safeParse(pkwttPayload).success, true);
  if (pkwttPayload.category === 'surat-pkwt') {
    assert.equal(pkwttPayload.details.contractType, 'PKWTT');
    assert.equal(pkwttPayload.details.endDate, '');
    assert.equal(pkwttPayload.details.contractNumber, '015/PKWTT-PMPI/II/2027');
  }

  const rehydrated = buildInitialDocumentValues(pkwtCatalog, pkwttPayload);
  assert.equal(rehydrated.pkwtContractType, 'PKWTT');
  assert.equal(rehydrated.endDate, '');

  const preview = buildPreviewSections(pkwttPayload, 'PKWT Baru', false, '');
  assert.match(preview.sectionTitle, /PKWTT/);
  assert.equal(
    preview.rows.some((r) => r.label === 'Tanggal Berakhir Kontrak'),
    false,
  );
  assert.equal(
    preview.rows.some((r) => r.label === 'Nomor Surat PKWTT'),
    true,
  );
});

const permohonanCutiCatalog: SubmissionCategoryCatalogItem = {
  category: 'permohonan-cuti',
  group: 'umum',
  label: 'Permohonan Cuti',
  shortLabel: 'Cuti',
  documentPrefix: 'PMPI-CUTI',
  printTitle: 'Form Permohonan Cuti Tahunan dan Izin Tidak Masuk Kerja',
  description: 'Pengajuan cuti tahunan atau izin.',
  subtypes: [
    {
      code: 'CUTI_TAHUNAN',
      label: 'Cuti Tahunan',
      description: 'Hak cuti tahunan karyawan.',
      active: true,
      requiresAttachment: false,
    },
  ],
};

test('permohonan-cuti mendukung 1 tanggal tunggal, berurutan, tanggal loncat (24-25 & 27), hidrasi legacy, dan pratinjau terkelompok', () => {
  const initial = buildInitialDocumentValues(permohonanCutiCatalog);
  assert.deepEqual(initial.leaveDates, ['']);

  // Single day payload
  const singlePayload = buildCandidateDocumentPayload(
    'permohonan-cuti',
    {
      ...initial,
      fullName: 'Dewi Anggraini',
      employeeNumber: '151260042',
      position: 'Finance Admin',
      department: 'Finance, Accounting & Tax',
      requestDate: '2026-12-20',
      leaveDates: ['2026-12-24'],
      reason: 'Keperluan pribadi sehari.',
    },
    'submitted-locally',
    1,
  ) as SubmissionRequest;
  assert.equal(createSubmissionInputSchema.safeParse(singlePayload).success, true);
  if (singlePayload.category === 'permohonan-cuti') {
    assert.equal(singlePayload.details.startDate, '2026-12-24');
    assert.equal(singlePayload.details.endDate, '2026-12-24');
    assert.deepEqual(singlePayload.details.leaveDates, ['2026-12-24']);
    assert.equal(singlePayload.details.calendarDays, 1);
  }
  const singlePreview = buildPreviewSections(singlePayload, 'Cuti Tahunan', false, 'Senin–Jumat');
  assert.equal(
    singlePreview.rows.some(
      (r) => r.label === 'Pelaksanaan cuti tahunan' && r.value === '24 Desember 2026',
    ),
    true,
  );
  assert.equal(
    singlePreview.rows.some((r) => r.label.includes('s/d Tanggal')),
    false,
  );

  // Non-consecutive unsorted payload: 27, 24, 25 -> sorted ['2026-12-24', '2026-12-25', '2026-12-27']
  const jumpedPayload = buildCandidateDocumentPayload(
    'permohonan-cuti',
    {
      ...initial,
      fullName: 'Dewi Anggraini',
      employeeNumber: '151260042',
      position: 'Finance Admin',
      department: 'Finance, Accounting & Tax',
      requestDate: '2026-12-20',
      leaveDates: ['2026-12-27', '2026-12-24', '2026-12-25'],
      reason: 'Keperluan keluarga terpisah.',
    },
    'submitted-locally',
    2,
  ) as SubmissionRequest;
  assert.equal(createSubmissionInputSchema.safeParse(jumpedPayload).success, true);
  if (jumpedPayload.category === 'permohonan-cuti') {
    assert.equal(jumpedPayload.details.startDate, '2026-12-24');
    assert.equal(jumpedPayload.details.endDate, '2026-12-27');
    assert.deepEqual(jumpedPayload.details.leaveDates, [
      '2026-12-24',
      '2026-12-25',
      '2026-12-27',
    ]);
    assert.equal(jumpedPayload.details.calendarDays, 3);
  }
  const jumpedPreview = buildPreviewSections(jumpedPayload, 'Cuti Tahunan', false, 'Senin–Jumat');
  assert.equal(
    jumpedPreview.rows.some(
      (r) =>
        r.label === 'Pelaksanaan cuti tahunan' && r.value === '24 s/d 25 & 27 Desember 2026',
    ),
    true,
  );
  assert.equal(
    jumpedPreview.rows.some(
      (r) =>
        r.label === 'Rincian Tanggal Terpilih' &&
        r.value.includes('24 Desember 2026 s/d 25 Desember 2026 (2 hari)') &&
        r.value.includes('27 Desember 2026 (1 hari — tunggal)'),
    ),
    true,
  );

  // Rehydrate legacy record without leaveDates
  const legacyRecord: SubmissionRequest = {
    ...(singlePayload as Extract<SubmissionRequest, { category: 'permohonan-cuti' }>),
    details: {
      typeCode: 'CUTI_TAHUNAN',
      startDate: '2026-12-20',
      endDate: '2026-12-22',
      workingDays: 2,
      reason: 'Data lama tanpa leaveDates.',
    },
  };
  const hydratedLegacy = buildInitialDocumentValues(permohonanCutiCatalog, legacyRecord);
  assert.deepEqual(hydratedLegacy.leaveDates, ['2026-12-20', '2026-12-21', '2026-12-22']);
});

test('permohonan-cuti dan izin-tidak-masuk-kerja menyimpan serta menghidrasi TTD Pemohon dan TTD Menyetujui dengan validasi skema', () => {
  const sampleEmployeeSig =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const sampleApproverSig =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  const cutiCatalog = permohonanCutiCatalog;
  const itmkCatalog: SubmissionCategoryCatalogItem = {
    category: 'izin-tidak-masuk-kerja',
    group: 'umum',
    label: 'Izin Tidak Masuk Kerja',
    shortLabel: 'Izin',
    documentPrefix: 'PMPI-ITMK',
    printTitle: 'Form Permohonan Izin Tidak Masuk Kerja',
    description: 'Pengajuan izin tidak masuk kerja.',
    subtypes: [
      {
        code: 'IZIN_TIDAK_MASUK_MANUAL',
        label: 'Alasan Manual',
        description: 'Izin dengan alasan manual.',
        active: true,
        requiresAttachment: false,
      },
    ],
  };
  assert.ok(cutiCatalog);
  assert.ok(itmkCatalog);

  const cases: Array<{
    label: string;
    cat: 'permohonan-cuti' | 'izin-tidak-masuk-kerja';
    catalog: SubmissionCategoryCatalogItem;
    baseOverrides: Partial<ReturnType<typeof buildInitialDocumentValues>>;
  }> = [
    {
      label: 'permohonan-cuti',
      cat: 'permohonan-cuti',
      catalog: cutiCatalog,
      baseOverrides: {
        startDate: '2026-12-28',
        endDate: '2026-12-29',
        leaveDates: ['2026-12-28', '2026-12-29'],
        reason: 'Acara keluarga.',
      },
    },
    {
      label: 'izin-tidak-masuk-kerja',
      cat: 'izin-tidak-masuk-kerja',
      catalog: itmkCatalog,
      baseOverrides: {
        date: '2026-12-28',
        startDate: '2026-12-28',
        endDate: '2026-12-28',
        leaveDates: ['2026-12-28'],
        reason: 'Keperluan keluarga mendadak.',
      },
    },
  ];

  for (const { label, cat, catalog, baseOverrides } of cases) {
    const initial = buildInitialDocumentValues(catalog);
    const payload = buildCandidateDocumentPayload(
      cat,
      {
        ...initial,
        fullName: 'Dewi Anggraini',
        employeeNumber: '151260042',
        position: 'Finance Admin',
        department: 'Finance, Accounting & Tax',
        requestDate: '2026-12-20',
        sigAlignment: 'left',
        sigIncludeApprover: true,
        sigApproverName: 'Ery Rachmawati',
        sigApproverTitle: 'F.A.T Manager',
        employeeSignatureDataUrl: sampleEmployeeSig,
        employeeSignatureWidth: 320,
        employeeSignatureHeight: 160,
        sigApproverSignatureDataUrl: sampleApproverSig,
        sigApproverSignatureWidth: 280,
        sigApproverSignatureHeight: 140,
        ...baseOverrides,
      },
      'submitted-locally',
      cat === 'permohonan-cuti' ? 2 : 1,
    ) as SubmissionRequest;

    const parsed = createSubmissionInputSchema.safeParse(payload);
    assert.equal(parsed.success, true, `${label} payload harus valid saat membawa TTD Pemohon & Menyetujui`);

    assert.equal(
      (payload.details as { employeeSignatureDataUrl?: string }).employeeSignatureDataUrl,
      sampleEmployeeSig,
    );
    assert.equal(payload.signatureConfig?.approverSignatureDataUrl, sampleApproverSig);
    assert.equal(payload.signatureConfig?.signatureAlignment, 'left');

    const rehydrated = buildInitialDocumentValues(catalog, payload);
    assert.equal(rehydrated.employeeSignatureDataUrl, sampleEmployeeSig);
    assert.equal(rehydrated.employeeSignatureWidth, 320);
    assert.equal(rehydrated.employeeSignatureHeight, 160);
    assert.equal(rehydrated.sigApproverSignatureDataUrl, sampleApproverSig);
    assert.equal(rehydrated.sigApproverSignatureWidth, 280);
    assert.equal(rehydrated.sigApproverSignatureHeight, 140);

    const preview = buildPreviewSections(payload, 'Uji', false, 'Senin-Sabtu');
    assert.equal(
      preview.rows.some((r) => r.label === 'TTD Pemohon' && r.value.includes('Terpasang')),
      true,
    );
    assert.equal(
      preview.rows.some((r) => r.label === 'TTD Menyetujui' && r.value.includes('Terpasang')),
      true,
    );
  }
});

