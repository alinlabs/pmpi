import { z } from 'zod';
import {
  isSafeLeaveAttachmentDataUrl,
  MAX_LEAVE_ATTACHMENTS,
} from '../../features/documents/leave-attachment-helpers';
import { compareDateOnly, isValidDateOnly } from '../../lib/date-only';
import { compareTimeStrings, isValidTimeString } from '../../lib/time-range';
import { isSafeSignatureDataUrl } from '../../features/documents/employee-signature-store';
import { isSafeAttachmentImageDataUrl } from '../../features/documents/dispensasi-attachment-helpers';

export const nonEmptyTrimmed = (message: string) => z.string().trim().min(1, message);

export const optionalTrimmed = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .optional();

export const documentSignatureAlignmentSchema = z.enum(['left', 'center', 'right']);

export const DOCUMENT_FONT_FAMILIES = [
  'times',
  'cambria',
  'plus-jakarta-sans',
  'inter',
  'arial',
  'helvetica',
  'sans-narrow',
  'courier',
] as const;

export const documentFontFamilySchema = z.enum(DOCUMENT_FONT_FAMILIES);

export type DocumentFontFamily = z.infer<typeof documentFontFamilySchema>;

export const DEFAULT_DOCUMENT_FONT_FAMILY: DocumentFontFamily = 'times';

export const DOCUMENT_FONT_OPTIONS: ReadonlyArray<{
  value: DocumentFontFamily;
  label: string;
  description: string;
}> = [
  { value: 'times', label: 'Times New Roman', description: 'Default resmi (serif klasik)' },
  { value: 'cambria', label: 'Cambria', description: 'Serif modern untuk dokumen formal' },
  { value: 'plus-jakarta-sans', label: 'Plus Jakarta Sans', description: 'Font UI aplikasi (sans-serif geometris)' },
  { value: 'inter', label: 'Inter', description: 'Sans-serif netral untuk keterbacaan tinggi' },
  { value: 'arial', label: 'Arial', description: 'Sans-serif humanis (TTF tersemat, beda dari Helvetica)' },
  { value: 'helvetica', label: 'Helvetica', description: 'Sans-serif Neo-Grotesque standar PDF' },
  { value: 'sans-narrow', label: 'Arial Narrow', description: 'Sans-serif ringkas untuk tabel & surat' },
  { value: 'courier', label: 'Courier New', description: 'Monospace mesin ketik' },
];

export const documentSignatureConfigSchema = z
  .object({
    signatureAlignment: documentSignatureAlignmentSchema.optional(),
    includeApproverSignature: z.boolean().optional(),
    approverLabel: optionalTrimmed,
    approverTitle: optionalTrimmed,
    approverName: optionalTrimmed,
    includeAckSignature: z.boolean().optional(),
    ackLabel: optionalTrimmed,
    ackTitle: optionalTrimmed,
    ackName: optionalTrimmed,
    representativeSignatureDataUrl: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? undefined : value))
      .optional()
      .refine((value) => value === undefined || isSafeSignatureDataUrl(value), {
        message: 'Gambar tanda tangan pejabat tidak valid atau terlalu besar.',
      }),
    representativeSignatureWidth: z.number().positive().max(4000).optional(),
    representativeSignatureHeight: z.number().positive().max(4000).optional(),
    approverSignatureDataUrl: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? undefined : value))
      .optional()
      .refine((value) => value === undefined || isSafeSignatureDataUrl(value), {
        message: 'Gambar tanda tangan menyetujui tidak valid atau terlalu besar.',
      }),
    approverSignatureWidth: z.number().positive().max(4000).optional(),
    approverSignatureHeight: z.number().positive().max(4000).optional(),
  })
  .optional();

export type DocumentSignatureConfig = z.infer<typeof documentSignatureConfigSchema>;

export const dateOnlyField = (label: string) =>
  z.string().refine(isValidDateOnly, {
    message: `${label} harus berupa tanggal yang valid (YYYY-MM-DD).`,
  });

const optionalDateOnlyField = (label: string) =>
  z
    .string()
    .trim()
    .transform((value) => (value.length === 0 ? undefined : value))
    .optional()
    .refine((value) => value === undefined || isValidDateOnly(value), {
      message: `${label} harus berupa tanggal yang valid (YYYY-MM-DD).`,
    });

export const timeOnlyField = (label: string) =>
  z
    .string()
    .trim()
    .refine(isValidTimeString, {
      message: `${label} harus berupa jam yang valid (HH:MM, 00:00–23:59).`,
    });

const optionalTimeOnlyField = (label: string) =>
  z
    .string()
    .trim()
    .transform((value) => (value.length === 0 ? undefined : value))
    .optional()
    .refine((value) => value === undefined || isValidTimeString(value), {
      message: `${label} harus berupa jam yang valid (HH:MM, 00:00–23:59).`,
    });

// --- Dokumen HRGA ---

export const hrgaEmployeeSnapshotSchema = z.object({
  employeeCode: optionalTrimmed,
  nationalId: optionalTrimmed,
  birthPlace: optionalTrimmed,
  birthDate: optionalTrimmed,
  gender: z.enum(['Laki-laki', 'Perempuan']).optional(),
  phoneNumber: optionalTrimmed,
  ktpAddress: optionalTrimmed,
  ktpStreet: optionalTrimmed,
  ktpVillage: optionalTrimmed,
  ktpDistrict: optionalTrimmed,
  ktpCity: optionalTrimmed,
  ktpProvince: optionalTrimmed,
  directSupervisorPosition: optionalTrimmed,
  employmentStartDate: optionalTrimmed,
  employmentEndDate: optionalTrimmed,
  referenceNumber: optionalTrimmed,
});

export const pkwtEmployeeSnapshotSchema = hrgaEmployeeSnapshotSchema;

export const suratPkwtDetailsSchema = z
  .object({
    typeCode: z.literal('PKWT_BARU').default('PKWT_BARU'),
    contractType: z.enum(['PKWT', 'PKWTT']).optional(),
    contractNumber: optionalTrimmed,
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    startDate: dateOnlyField('Tanggal mulai kontrak'),
    endDate: optionalDateOnlyField('Tanggal berakhir kontrak'),
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const isPermanent = data.contractType === 'PKWTT';
    if (!isPermanent && !data.endDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Tanggal berakhir kontrak wajib diisi untuk Waktu Tertentu (PKWT).',
      });
      return;
    }
    if (data.endDate && compareDateOnly(data.startDate, data.endDate) > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Tanggal berakhir kontrak tidak boleh lebih awal dari tanggal mulai.',
      });
    }
  });

export const suratOfferingDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis offering wajib dipilih.').default('OFFERING_PKWT'),
  letterNumber: optionalTrimmed,
  targetJoinDate: dateOnlyField('Tanggal mulai bergabung'),
  responseDeadline: optionalDateOnlyField('Batas konfirmasi penerimaan'),
  recipientAddress: optionalTrimmed,
  employmentStatusText: optionalTrimmed,
  grade: optionalTrimmed,
  directSupervisor: optionalTrimmed,
  workingDaysSchedule: optionalTrimmed,
  resignationNoticeDays: optionalTrimmed,
  baseSalary: optionalTrimmed,
  incentive: optionalTrimmed,
  thrNote: optionalTrimmed,
  healthBenefit: optionalTrimmed,
  pph21Note: optionalTrimmed,
  jhtNote: optionalTrimmed,
  jpNote: optionalTrimmed,
  bpjsHealthDeductionNote: optionalTrimmed,
  socialSecurityNote: optionalTrimmed,
  signerName: optionalTrimmed,
  signerTitle: optionalTrimmed,
  workLocation: optionalTrimmed,
  compensationSummary: optionalTrimmed,
  reason: optionalTrimmed,
  employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
});

export const paktaIntegritasDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis Pakta Integritas wajib dipilih.').default('PAKTA_KARYAWAN'),
  letterNumber: optionalTrimmed,
  effectiveDate: dateOnlyField('Tanggal tanda tangan'),
  statementScope: optionalTrimmed,
  reason: optionalTrimmed,
  employeeSignatureDataUrl: z
    .string()
    .trim()
    .transform((value) => (value.length === 0 ? undefined : value))
    .optional()
    .refine((value) => value === undefined || isSafeSignatureDataUrl(value), {
      message: 'Gambar tanda tangan karyawan tidak valid atau terlalu besar.',
    }),
  employeeSignatureWidth: z.number().positive().max(4000).optional(),
  employeeSignatureHeight: z.number().positive().max(4000).optional(),
  employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
});

export const pbKompensasiDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis PB Kompensasi wajib dipilih.'),
    letterNumber: optionalTrimmed,
    effectiveDate: dateOnlyField('Tanggal efektif berakhirnya PKWT / perjanjian'),
    joinDate: optionalDateOnlyField('Tanggal mulai bekerja'),
    pkwtNumber: optionalTrimmed,
    pkwtDate: optionalDateOnlyField('Tanggal perjanjian PKWT'),
    compensationAmount: optionalTrimmed,
    compensationSummary: optionalTrimmed,
    handoverNote: optionalTrimmed,
    reason: optionalTrimmed,
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.joinDate && compareDateOnly(data.joinDate, data.effectiveDate) > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveDate'],
        message: 'Tanggal berakhir PKWT tidak boleh lebih awal dari tanggal mulai bekerja.',
      });
    }
  });

export const suratPhkDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis PHK wajib dipilih.'),
    letterNumber: optionalTrimmed,
    effectiveDate: dateOnlyField('Tanggal efektif PHK'),
    joinDate: optionalDateOnlyField('Tanggal mulai bekerja'),
    pkwtNumber: optionalTrimmed,
    pkwtDate: optionalDateOnlyField('Tanggal PKWT sebelumnya'),
    compensationSummary: optionalTrimmed,
    handoverNote: optionalTrimmed,
    reason: optionalTrimmed,
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.joinDate && compareDateOnly(data.joinDate, data.effectiveDate) > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveDate'],
        message: 'Tanggal efektif PHK tidak boleh lebih awal dari tanggal mulai bekerja.',
      });
    }
  });

export const pbPengakhiranDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Alasan pengakhiran wajib dipilih.').default(
      'PB_PENGAKHIRAN_HABIS_KONTRAK',
    ),
    letterNumber: optionalTrimmed,
    effectiveDate: dateOnlyField('Tanggal efektif PHK'),
    joinDate: optionalDateOnlyField('Tanggal mulai bekerja'),
    terminationReasonText: optionalTrimmed,
    compensationNote: optionalTrimmed,
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.joinDate && compareDateOnly(data.joinDate, data.effectiveDate) > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveDate'],
        message: 'Tanggal efektif PHK tidak boleh lebih awal dari tanggal mulai bekerja.',
      });
    }
  });

export const risalahBipartiteDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Alasan perundingan bipartit wajib dipilih.').default(
      'BIPARTITE_HABIS_KONTRAK',
    ),
    letterNumber: optionalTrimmed,
    effectiveDate: dateOnlyField('Tanggal efektif PHK'),
    joinDate: optionalDateOnlyField('Tanggal mulai bekerja'),
    terminationReasonText: optionalTrimmed,
    meetingTime: optionalTrimmed,
    meetingPlace: optionalTrimmed,
    meetingAgenda: optionalTrimmed,
    companyOpinionNote: optionalTrimmed,
    workerOpinionNote: optionalTrimmed,
    finalAgreementNote: optionalTrimmed,
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.joinDate && compareDateOnly(data.joinDate, data.effectiveDate) > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveDate'],
        message: 'Tanggal efektif PHK tidak boleh lebih awal dari tanggal mulai bekerja.',
      });
    }
  });

export const suratPengunduranDiriDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis pengunduran diri wajib dipilih.').default(
    'RESIGN_ATAS_KEMAUAN_SENDIRI',
  ),
  recipientTitle: optionalTrimmed,
  effectiveDate: dateOnlyField('Tanggal efektif / hari terakhir bekerja'),
  reason: optionalTrimmed,
  handoverNote: optionalTrimmed,
  gratitudeNote: optionalTrimmed,
});

export const skKerjaDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis SK Kerja wajib dipilih.'),
    letterNumber: optionalTrimmed,
    joinDate: dateOnlyField('Tanggal mulai bekerja'),
    endDate: optionalDateOnlyField('Tanggal berakhir bekerja'),
    reasonForLeaving: optionalTrimmed,
    reasonForLeavingEn: optionalTrimmed,
    purpose: nonEmptyTrimmed('Keperluan surat keterangan wajib diisi.'),
    reason: optionalTrimmed,
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.endDate && compareDateOnly(data.joinDate, data.endDate) > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Tanggal berakhir bekerja tidak boleh lebih awal dari tanggal mulai bekerja.',
      });
    }
  });

export const suratReferensiDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis surat referensi wajib dipilih.'),
    letterNumber: optionalTrimmed,
    joinDate: dateOnlyField('Tanggal mulai bekerja'),
    endDate: dateOnlyField('Tanggal berakhir bekerja'),
    purpose: optionalTrimmed,
    reasonForLeavingEn: optionalTrimmed,
    reason: nonEmptyTrimmed('Alasan berhenti wajib diisi.'),
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (compareDateOnly(data.joinDate, data.endDate) > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Tanggal berakhir bekerja tidak boleh lebih awal dari tanggal mulai bekerja.',
      });
    }
  });

export const perjanjianKerahasiaanDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis perjanjian kerahasiaan wajib dipilih.').default('NDA_KARYAWAN'),
  letterNumber: optionalTrimmed,
  effectiveDate: dateOnlyField('Tanggal mulai berlaku perjanjian'),
  confidentialityScope: optionalTrimmed,
  postEmploymentYears: optionalTrimmed,
  representativeName: optionalTrimmed,
  representativeTitle: optionalTrimmed,
  employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
});

export const suratTeguranTemplateSchema = z.enum([
  'KETERLAMBATAN',
  'TIDAK_MASUK',
  'PELANGGARAN_SOP',
  'UMUM',
]);

export const suratTeguranIncidentEntrySchema = z.object({
  date: dateOnlyField('Tanggal kejadian'),
  scheduledTime: optionalTrimmed,
  actualTime: optionalTrimmed,
  lateMinutes: z.number().int().min(0).max(1440).optional(),
  note: optionalTrimmed,
});

export const suratTeguranDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis surat teguran wajib dipilih.').default('SURAT_TEGURAN'),
  letterNumber: optionalTrimmed,
  teguranTemplate: suratTeguranTemplateSchema.optional(),
  incidentDate: dateOnlyField('Tanggal kejadian / pelanggaran'),
  incidentEntries: z.array(suratTeguranIncidentEntrySchema).optional(),
  includeAttachment: z.boolean().optional(),
  violationSummary: nonEmptyTrimmed('Uraian pelanggaran / hal yang ditegur wajib diisi.'),
  ruleReference: optionalTrimmed,
  correctiveExpectation: optionalTrimmed,
  validityPeriod: optionalTrimmed,
  priorSpLevel: z.enum(['NONE', 'SP_1', 'SP_2', '']).optional(),
  confirmationDeadline: optionalTrimmed,
  directSupervisor: optionalTrimmed,
  summonToHrga: z.boolean().optional(),
  summonScheduleNote: optionalTrimmed,
  representativeEmployeeNumber: optionalTrimmed,
  representativeName: optionalTrimmed,
  representativeTitle: optionalTrimmed,
  employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
});

export const suratPeringatanHrgaDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Tingkat surat peringatan wajib dipilih.').default('SP_1'),
  letterNumber: optionalTrimmed,
  recipientNameOverride: optionalTrimmed,
  recipientNik: optionalTrimmed,
  recipientSection: optionalTrimmed,
  spLabelOverride: optionalTrimmed,
  chronology: nonEmptyTrimmed('Kronologi kesalahan wajib diisi.'),
  violationBasis: nonEmptyTrimmed('Dasar penerbitan SP (atas ...) wajib diisi.'),
  rulePreset: z.enum(['PP_26_1U', 'PP_26_1O', 'CUSTOM']).optional(),
  ruleReference: nonEmptyTrimmed('Referensi pasal Peraturan Perusahaan wajib diisi.'),
  ruleQuote: optionalTrimmed,
  guidanceText: optionalTrimmed,
  validityPeriod: optionalTrimmed,
  issuerName: optionalTrimmed,
  issuerTitle: optionalTrimmed,
  employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
});

export const suratUmumDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis surat umum wajib dipilih.').default('SURAT_UMUM_INTERNAL'),
  letterNumber: optionalTrimmed,
  letterTitle: optionalTrimmed,
  letterSubject: nonEmptyTrimmed('Perihal / pokok surat wajib diisi.'),
  attachmentLabel: optionalTrimmed,
  recipientName: nonEmptyTrimmed('Nama penerima / pihak tujuan wajib diisi.'),
  recipientAddress: optionalTrimmed,
  salutation: optionalTrimmed,
  bodyContent: nonEmptyTrimmed('Isi surat wajib diisi.'),
  closingContent: optionalTrimmed,
  ccList: optionalTrimmed,
  representativeName: optionalTrimmed,
  representativeTitle: optionalTrimmed,
  employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
});

export const internalBroadcastTargetScopeSchema = z.enum([
  'all-employees',
  'specific-employee',
]);
export type InternalBroadcastTargetScope = z.infer<
  typeof internalBroadcastTargetScopeSchema
>;

export const internalMemoDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis internal memo wajib dipilih.').default('INTERNAL_MEMO_UMUM'),
  targetScope: internalBroadcastTargetScopeSchema.optional(),
  letterNumber: optionalTrimmed,
  letterTitle: optionalTrimmed,
  letterSubject: nonEmptyTrimmed('Perihal memo wajib diisi.'),
  attachmentLabel: optionalTrimmed,
  senderUnit: optionalTrimmed,
  recipientName: nonEmptyTrimmed('Kepada (penerima memo) wajib diisi.'),
  bodyContent: nonEmptyTrimmed('Isi memo wajib diisi.'),
  closingContent: optionalTrimmed,
  ccList: optionalTrimmed,
  representativeName: optionalTrimmed,
  representativeTitle: optionalTrimmed,
  employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
});

export const suratPemberitahuanDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis surat pemberitahuan wajib dipilih.').default(
    'PEMBERITAHUAN_HARI_LIBUR',
  ),
  targetScope: internalBroadcastTargetScopeSchema.optional(),
  letterNumber: optionalTrimmed,
  letterTitle: optionalTrimmed,
  letterSubject: nonEmptyTrimmed('Perihal surat pemberitahuan wajib diisi.'),
  attachmentLabel: optionalTrimmed,
  recipientName: nonEmptyTrimmed('Nama penerima / pihak tujuan wajib diisi.'),
  recipientAddress: optionalTrimmed,
  salutation: optionalTrimmed,
  bodyContent: nonEmptyTrimmed('Isi surat pemberitahuan wajib diisi.'),
  closingContent: optionalTrimmed,
  ccList: optionalTrimmed,
  representativeName: optionalTrimmed,
  representativeTitle: optionalTrimmed,
  employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
});

export const formChecklistItemSchema = z.object({
  code: nonEmptyTrimmed('Kode item checklist wajib ada.'),
  label: nonEmptyTrimmed('Nama dokumen checklist wajib ada.'),
  checked: z.boolean().default(false),
  note: optionalTrimmed,
});

export const formChecklistDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis Form Checklist wajib dipilih.').default('FORM_CHECKLIST'),
  joinDate: dateOnlyField('Tanggal bergabung (Bergabung Pada)'),
  checklistItems: z
    .array(formChecklistItemSchema)
    .min(1, 'Daftar kelengkapan dokumen wajib tersedia.'),
  notes: optionalTrimmed,
  representativeName: optionalTrimmed,
  representativeTitle: optionalTrimmed,
  employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
});

export const interviewScoreValueSchema = z.enum(['A', 'B', 'C', '']).default('');

export const interviewSectionKeySchema = z.enum(['A', 'B', 'C', 'D']);

export const interviewCompensationStatusSchema = z
  .enum(['SESUAI', 'KLARIFIKASI', 'BELUM_SESUAI', ''])
  .default('');

export const interviewHrRecommendationSchema = z
  .enum(['RECOMMENDED', 'CONSIDERED', 'NOT_RECOMMENDED', ''])
  .default('');

export const interviewCriterionItemSchema = z.object({
  code: nonEmptyTrimmed('Kode aspek penilaian wajib ada.'),
  section: interviewSectionKeySchema,
  label: nonEmptyTrimmed('Nama aspek penilaian wajib ada.'),
  score: interviewScoreValueSchema,
  note: optionalTrimmed,
});

export const interviewCompensationItemSchema = z.object({
  code: nonEmptyTrimmed('Kode komponen kompensasi wajib ada.'),
  label: nonEmptyTrimmed('Nama komponen kompensasi wajib ada.'),
  expectedValue: optionalTrimmed,
  status: interviewCompensationStatusSchema,
  note: optionalTrimmed,
});

export const interviewHandoverItemSchema = z.object({
  code: nonEmptyTrimmed('Kode poin handover wajib ada.'),
  label: nonEmptyTrimmed('Uraian poin handover wajib ada.'),
  checked: z.boolean().default(true),
  note: optionalTrimmed,
});

export const checklistInterviewDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Kategori interview HR wajib dipilih.').default(
    'INTERVIEW_HR_STAFF',
  ),
  interviewMethod: z.enum(['Tatap Muka', 'Online', 'Hybrid']).default('Tatap Muka'),
  lastCompany: optionalTrimmed,
  lastPosition: optionalTrimmed,
  candidateEducation: optionalTrimmed,
  interviewerName: optionalTrimmed,
  interviewerTitle: optionalTrimmed,
  representativeName: optionalTrimmed,
  representativeTitle: optionalTrimmed,
  criteriaItems: z
    .array(interviewCriterionItemSchema)
    .min(1, 'Daftar poin penilaian interview wajib tersedia.'),
  compensationItems: z.array(interviewCompensationItemSchema).default([]),
  handoverItems: z.array(interviewHandoverItemSchema).default([]),
  hrRecommendation: interviewHrRecommendationSchema,
  strengthsSummary: optionalTrimmed,
  clarificationNotes: optionalTrimmed,
  followUpNote: optionalTrimmed,
});

export const dailyChecklistTaskItemSchema = z.object({
  code: nonEmptyTrimmed('Kode aktivitas harian wajib ada.'),
  category: optionalTrimmed,
  label: nonEmptyTrimmed('Nama aktivitas harian HRD wajib diisi.'),
  checkedDays: z
    .array(
      z
        .number()
        .int('Tanggal centang harus berupa angka bulat.')
        .min(1, 'Tanggal minimal adalah 1.')
        .max(31, 'Tanggal maksimal adalah 31.'),
    )
    .default([]),
  checkedDates: z
    .array(dateOnlyField('Tanggal centang'))
    .optional(),
  note: optionalTrimmed,
});

function countDailyChecklistSpanDays(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

export const checklistDailyDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis Checklist Daily wajib dipilih.').default('CHECKLIST_DAILY_HRD'),
    periodMonth: z
      .string()
      .trim()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Periode bulan checklist harus berformat YYYY-MM.'),
    startDate: optionalDateOnlyField('Tanggal awal checklist'),
    endDate: optionalDateOnlyField('Tanggal akhir checklist'),
    includeSunday: z.boolean().optional(),
    pdfOrientation: z.enum(['auto', 'portrait', 'landscape']).optional(),
    tasks: z
      .array(dailyChecklistTaskItemSchema)
      .min(1, 'Daftar aktivitas harian HRD minimal berisi 1 item.'),
    notes: optionalTrimmed,
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && !data.endDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Tanggal akhir checklist wajib diisi.',
      });
      return;
    }
    if (!data.startDate && data.endDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['startDate'],
        message: 'Tanggal awal checklist wajib diisi.',
      });
      return;
    }
    if (data.startDate && data.endDate) {
      if (compareDateOnly(data.startDate, data.endDate) > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'Tanggal akhir tidak boleh lebih awal dari tanggal awal.',
        });
        return;
      }
      if (countDailyChecklistSpanDays(data.startDate, data.endDate) > 62) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'Rentang tanggal checklist maksimal 62 hari.',
        });
      }
    }
  });

export const notulensiAttendanceStatusSchema = z.enum([
  'HADIR',
  'TERLAMBAT',
  'IZIN',
  'TIDAK_HADIR',
]);

export const notulensiActionStatusSchema = z.enum(['BELUM', 'PROSES', 'SELESAI']);

export const notulensiMeetingMediaSchema = z.enum([
  'Tatap Muka',
  'Online',
  'Hybrid',
  'Lapangan',
]);

export const notulensiParticipantSchema = z.object({
  id: nonEmptyTrimmed('ID peserta wajib ada.'),
  name: nonEmptyTrimmed('Nama peserta wajib diisi.'),
  position: optionalTrimmed,
  department: optionalTrimmed,
  role: optionalTrimmed,
  attendanceStatus: notulensiAttendanceStatusSchema.default('HADIR'),
});

export const notulensiDiscussionItemSchema = z.object({
  id: nonEmptyTrimmed('ID poin pembahasan wajib ada.'),
  topic: nonEmptyTrimmed('Topik / tahap pembahasan wajib diisi.'),
  notes: z.string().trim().default(''),
  decision: optionalTrimmed,
  speaker: optionalTrimmed,
});

export const notulensiActionItemSchema = z.object({
  id: nonEmptyTrimmed('ID tindak lanjut wajib ada.'),
  task: nonEmptyTrimmed('Uraian tindak lanjut wajib diisi.'),
  pic: z.string().trim().default(''),
  dueDate: optionalDateOnlyField('Target tanggal tindak lanjut'),
  status: notulensiActionStatusSchema.default('BELUM'),
  note: optionalTrimmed,
});

export const notulensiDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis notulensi / berita acara wajib dipilih.').default(
      'NOTULENSI_RAPAT',
    ),
    letterNumber: optionalTrimmed,
    title: nonEmptyTrimmed('Judul / perihal notulensi wajib diisi.'),
    eventDate: dateOnlyField('Tanggal rapat / kejadian'),
    startTime: optionalTimeOnlyField('Jam mulai'),
    endTime: optionalTimeOnlyField('Jam selesai'),
    location: optionalTrimmed,
    meetingMedia: notulensiMeetingMediaSchema.default('Tatap Muka'),
    departmentUnit: optionalTrimmed,
    chairperson: optionalTrimmed,
    referenceContext: optionalTrimmed,
    background: optionalTrimmed,
    participants: z.array(notulensiParticipantSchema).default([]),
    discussionItems: z.array(notulensiDiscussionItemSchema).default([]),
    summary: optionalTrimmed,
    conclusion: optionalTrimmed,
    actionItems: z.array(notulensiActionItemSchema).default([]),
    attachmentNote: optionalTrimmed,
    showParticipantSignatures: z.boolean().optional(),
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.startTime &&
      data.endTime &&
      compareTimeStrings(data.startTime, data.endTime) === 1
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['endTime'],
        message: 'Jam selesai tidak boleh lebih awal dari jam mulai.',
      });
    }
    const hasDiscussionContent = data.discussionItems.some(
      (item) =>
        item.topic.trim().length > 0 ||
        item.notes.trim().length > 0 ||
        (item.decision?.trim().length ?? 0) > 0,
    );
    const hasSummaryOrConclusion =
      (data.summary?.trim().length ?? 0) > 0 ||
      (data.conclusion?.trim().length ?? 0) > 0;
    if (!hasDiscussionContent && !hasSummaryOrConclusion) {
      ctx.addIssue({
        code: 'custom',
        path: ['discussionItems'],
        message: 'Isi minimal 1 pokok bahasan / kronologi atau ringkasan kesimpulan.',
      });
    }
  });

export const dailyReportItemStatusSchema = z.enum([
  'SELESAI',
  'PROSES',
  'BELUM',
  'TIDAK_RELEVAN',
]);

export const dailyReportEntrySchema = z.object({
  code: nonEmptyTrimmed('Kode aktivitas wajib ada.'),
  category: optionalTrimmed,
  label: nonEmptyTrimmed('Nama aktivitas wajib diisi.'),
  status: dailyReportItemStatusSchema.default('BELUM'),
  detail: optionalTrimmed,
  output: optionalTrimmed,
  obstacle: optionalTrimmed,
  followUp: optionalTrimmed,
  evidenceNote: optionalTrimmed,
  checkedCount: z.number().int().min(0).optional(),
  totalTargetDays: z.number().int().min(0).optional(),
  checkedDates: z.array(dateOnlyField('Tanggal centang')).optional(),
  fromChecklist: z.boolean().optional(),
});

export const dailyReportDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis Daily Report wajib dipilih.').default(
      'DAILY_REPORT_HARIAN',
    ),
    reportDate: dateOnlyField('Tanggal laporan'),
    startDate: optionalDateOnlyField('Tanggal awal periode'),
    endDate: optionalDateOnlyField('Tanggal akhir periode'),
    sourceChecklistId: optionalTrimmed,
    sourceChecklistNumber: optionalTrimmed,
    sourceChecklistPeriod: optionalTrimmed,
    entries: z
      .array(dailyReportEntrySchema)
      .min(1, 'Daftar aktivitas Daily Report minimal berisi 1 item.'),
    summary: optionalTrimmed,
    highlights: optionalTrimmed,
    obstaclesSummary: optionalTrimmed,
    nextDayPlan: optionalTrimmed,
    attachmentNote: optionalTrimmed,
    representativeName: optionalTrimmed,
    representativeTitle: optionalTrimmed,
    employeeSnapshot: hrgaEmployeeSnapshotSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.typeCode === 'DAILY_REPORT_PERIODE') {
      if (!data.startDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['startDate'],
          message: 'Tanggal awal periode wajib diisi.',
        });
      }
      if (!data.endDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'Tanggal akhir periode wajib diisi.',
        });
      }
      if (data.startDate && data.endDate && compareDateOnly(data.startDate, data.endDate) > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'Tanggal akhir periode tidak boleh lebih awal dari tanggal awal.',
        });
      }
    }
  });

// --- Dokumen Umum ---

export const leaveAttachmentSchema = z.object({
  id: nonEmptyTrimmed('ID lampiran wajib ada.'),
  name: nonEmptyTrimmed('Nama file lampiran wajib ada.'),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']),
  sizeBytes: z.number().int().min(1),
  dataUrl: z
    .string()
    .trim()
    .refine(isSafeLeaveAttachmentDataUrl, {
      message: 'Lampiran harus berupa gambar (PNG/JPG/WebP) atau dokumen PDF yang valid.',
    }),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  pageCount: z.number().int().positive().optional(),
});

export const permohonanCutiDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis cuti wajib dipilih.'),
    absenceCode: optionalTrimmed,
    dayUnit: z.enum(['hk', 'k']).optional(),
    startDate: dateOnlyField('Tanggal mulai'),
    endDate: dateOnlyField('Tanggal selesai'),
    leaveDates: z.array(dateOnlyField('Tanggal cuti')).optional(),
    workingDays: z.number().int().min(0, 'Jumlah hari kerja tidak boleh negatif.'),
    calendarDays: z.number().int().min(0).optional(),
    reason: nonEmptyTrimmed('Alasan / keterangan cuti wajib diisi.'),
    contactDuringAbsence: optionalTrimmed,
    handoverTo: optionalTrimmed,
    handoverNotes: optionalTrimmed,
    leaveEntitlementYear: optionalTrimmed,
    leaveQuotaDays: optionalTrimmed,
    leaveTakenDays: optionalTrimmed,
    leaveRemainingDays: optionalTrimmed,
    supervisorName: optionalTrimmed,
    attachmentNote: optionalTrimmed,
    attachments: z.array(leaveAttachmentSchema).max(MAX_LEAVE_ATTACHMENTS).optional(),
    employeeSignatureDataUrl: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? undefined : value))
      .optional()
      .refine((value) => value === undefined || isSafeSignatureDataUrl(value), {
        message: 'Format gambar tanda tangan tidak valid (gunakan PNG, JPG, atau WebP).',
      }),
    employeeSignatureWidth: z.number().positive().finite().optional(),
    employeeSignatureHeight: z.number().positive().finite().optional(),
  })
  .refine((data) => compareDateOnly(data.startDate, data.endDate) <= 0, {
    path: ['endDate'],
    message: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
  });

export const izinMasukTerlambatDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis izin masuk terlambat wajib dipilih.'),
  absenceCode: optionalTrimmed,
  date: dateOnlyField('Tanggal izin'),
  scheduledStartTime: optionalTimeOnlyField('Jam masuk seharusnya'),
  arrivalTime: timeOnlyField('Jam perkiraan tiba'),
  reason: nonEmptyTrimmed('Alasan keterlambatan wajib diisi.'),
  workContinuationPlan: optionalTrimmed,
  supervisorName: optionalTrimmed,
});

export const izinKeluarDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis izin keluar wajib dipilih.'),
    absenceCode: optionalTrimmed,
    date: dateOnlyField('Tanggal izin'),
    scheduledEndTime: optionalTimeOnlyField('Jam pulang seharusnya'),
    startTime: timeOnlyField('Jam keluar'),
    endTime: optionalTimeOnlyField('Jam perkiraan kembali'),
    durationMinutes: z
      .number()
      .int()
      .positive('Durasi izin keluar harus lebih dari 0 menit.')
      .optional(),
    destination: optionalTrimmed,
    reason: nonEmptyTrimmed('Keperluan izin keluar wajib diisi.'),
    workContinuationPlan: optionalTrimmed,
    supervisorName: optionalTrimmed,
  })
  .superRefine((data, ctx) => {
    if (data.typeCode === 'KELUAR_SEMENTARA' && !data.endTime) {
      ctx.addIssue({
        code: 'custom',
        path: ['endTime'],
        message: 'Jam perkiraan kembali wajib diisi untuk izin keluar sementara.',
      });
      return;
    }

    if (data.endTime && compareTimeStrings(data.startTime, data.endTime) !== -1) {
      ctx.addIssue({
        code: 'custom',
        path: ['endTime'],
        message: 'Jam kembali / selesai harus lebih akhir dari jam keluar.',
      });
    }
  });

export const izinSakitApprovalModeSchema = z.enum(['with-supervisor', 'hr-only']);
export type IzinSakitApprovalMode = z.infer<typeof izinSakitApprovalModeSchema>;

export const izinSakitDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis izin sakit wajib dipilih.'),
    absenceCode: optionalTrimmed,
    approvalMode: izinSakitApprovalModeSchema.optional(),
    startDate: z.string().trim().default(''),
    endDate: z.string().trim().default(''),
    workingDays: z.number().int().min(0, 'Jumlah hari kerja tidak boleh negatif.').default(0),
    hasDoctorNote: z.boolean().optional(),
    isInpatient: z.boolean().optional(),
    attachmentNote: optionalTrimmed,
    reason: z.string().trim().default(''),
    contactDuringAbsence: optionalTrimmed,
    handoverTo: optionalTrimmed,
    handoverNotes: optionalTrimmed,
  })
  .superRefine((data, ctx) => {
    const isHrOnly = data.approvalMode === 'hr-only';

    if (!isHrOnly) {
      if (!isValidDateOnly(data.startDate)) {
        ctx.addIssue({
          code: 'custom',
          path: ['startDate'],
          message: 'Tanggal mulai sakit harus berupa tanggal yang valid (YYYY-MM-DD).',
        });
      }
      if (!isValidDateOnly(data.endDate)) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'Tanggal selesai harus berupa tanggal yang valid (YYYY-MM-DD).',
        });
      } else if (
        isValidDateOnly(data.startDate) &&
        compareDateOnly(data.startDate, data.endDate) > 0
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
        });
      }
      if (!data.reason.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['reason'],
          message: 'Keterangan sakit / keluhan wajib diisi.',
        });
      }
      return;
    }

    if (data.startDate && !isValidDateOnly(data.startDate)) {
      ctx.addIssue({
        code: 'custom',
        path: ['startDate'],
        message: 'Tanggal mulai sakit harus berupa tanggal yang valid (YYYY-MM-DD).',
      });
    }
    if (data.endDate && !isValidDateOnly(data.endDate)) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Tanggal selesai harus berupa tanggal yang valid (YYYY-MM-DD).',
      });
    }
  });

export const izinTidakMasukKerjaDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis izin tidak masuk kerja wajib dipilih.'),
  absenceCode: optionalTrimmed,
  dayUnit: z.enum(['hk', 'k']).optional(),
  customReasonLabel: optionalTrimmed,
  date: dateOnlyField('Tanggal izin tidak masuk'),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  leaveDates: z.array(dateOnlyField('Tanggal izin')).optional(),
  workingDays: z.number().int().min(0, 'Jumlah hari kerja tidak boleh negatif.').optional(),
  calendarDays: z.number().int().min(0).optional(),
  reason: nonEmptyTrimmed('Alasan tidak masuk kerja wajib diisi.'),
  attachmentNote: optionalTrimmed,
  attachments: z.array(leaveAttachmentSchema).max(MAX_LEAVE_ATTACHMENTS).optional(),
  contactDuringAbsence: optionalTrimmed,
  handoverTo: optionalTrimmed,
  handoverNotes: optionalTrimmed,
  supervisorName: optionalTrimmed,
  employeeSignatureDataUrl: z
    .string()
    .trim()
    .transform((value) => (value.length === 0 ? undefined : value))
    .optional()
    .refine((value) => value === undefined || isSafeSignatureDataUrl(value), {
      message: 'Format gambar tanda tangan tidak valid (gunakan PNG, JPG, atau WebP).',
    }),
  employeeSignatureWidth: z.number().positive().finite().optional(),
  employeeSignatureHeight: z.number().positive().finite().optional(),
});

export const pengajuanTaliAsihDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Kategori tali asih wajib dipilih.'),
  eventDate: dateOnlyField('Tanggal kejadian / peristiwa'),
  recipientRelation: nonEmptyTrimmed('Hubungan / penerima manfaat wajib diisi.'),
  requestedAmount: optionalTrimmed,
  attachedDocs: z.array(z.string().trim().min(1)).optional(),
  attachmentNote: optionalTrimmed,
  reason: nonEmptyTrimmed('Keterangan pengajuan tali asih wajib diisi.'),
});

export const lupaAbsenEntrySchema = z.object({
  id: optionalTrimmed,
  employeeName: z.string().trim().default(''),
  checkInTime: optionalTrimmed,
  checkOutTime: optionalTrimmed,
  shift: optionalTrimmed,
  keterangan: optionalTrimmed,
});

export type LupaAbsenEntry = z.infer<typeof lupaAbsenEntrySchema>;

export const lupaAbsenDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis klarifikasi absensi wajib dipilih.'),
    date: dateOnlyField('Tanggal kehadiran'),
    companySubtitle: optionalTrimmed,
    departmentLabel: optionalTrimmed,
    supervisorTitle: optionalTrimmed,
    entries: z.array(lupaAbsenEntrySchema).optional(),
    actualInTime: optionalTimeOnlyField('Jam masuk aktual'),
    actualOutTime: optionalTimeOnlyField('Jam pulang aktual'),
    witnessName: optionalTrimmed,
    reason: z.string().trim().default(''),
  })
  .superRefine((data, ctx) => {
    if (
      data.actualInTime &&
      data.actualOutTime &&
      compareTimeStrings(data.actualInTime, data.actualOutTime) !== -1
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['actualOutTime'],
        message: 'Jam pulang aktual harus lebih akhir dari jam masuk aktual.',
      });
    }

    const hasEntriesList = Array.isArray(data.entries);
    if (hasEntriesList) {
      return;
    }

    if (!data.reason.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'Alasan lupa absen wajib diisi.',
      });
    }
    if (
      (data.typeCode === 'LUPA_ABSEN_MASUK' || data.typeCode === 'LUPA_ABSEN_MASUK_PULANG') &&
      !data.actualInTime
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['actualInTime'],
        message: 'Jam masuk aktual wajib diisi.',
      });
    }
    if (
      (data.typeCode === 'LUPA_ABSEN_PULANG' || data.typeCode === 'LUPA_ABSEN_MASUK_PULANG') &&
      !data.actualOutTime
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['actualOutTime'],
        message: 'Jam pulang aktual wajib diisi.',
      });
    }
  });

export const DISPENSASI_ALLOWED_TYPE_CODES = [
  'DISPENSASI_TERLAMBAT_DATANG',
  'DISPENSASI_PULANG_CEPAT',
  'DISPENSASI_LUPA_ABSEN_MASUK',
  'DISPENSASI_LUPA_ABSEN_PULANG',
  'DISPENSASI_TIDAK_BISA_ABSEN_MASUK',
  'DISPENSASI_TIDAK_BISA_ABSEN_PULANG',
  'DISPENSASI_LUPA_ABSEN',
  'DISPENSASI_TIDAK_BISA_ABSEN',
  'DISPENSASI_MANUAL',
] as const;

export const dispensasiKaryawanDetailsSchema = z
  .object({
    typeCode: z.enum(DISPENSASI_ALLOWED_TYPE_CODES, {
      message:
        'Jenis dispensasi hanya boleh Terlambat Masuk, Pulang Cepat, Lupa Presensi Masuk, Lupa Presensi Pulang, Tidak Bisa Presensi Masuk, Tidak Bisa Presensi Pulang, atau Versi Manual.',
    }),
    date: z
      .string()
      .trim()
      .default('')
      .refine((value) => value === '' || isValidDateOnly(value), {
        message: 'Tanggal kejadian harus berupa tanggal yang valid (YYYY-MM-DD).',
      }),
    scheduledStartTime: optionalTimeOnlyField('Jam masuk seharusnya'),
    scheduledEndTime: optionalTimeOnlyField('Jam pulang seharusnya'),
    actualInTime: optionalTimeOnlyField('Jam masuk aktual'),
    actualOutTime: optionalTimeOnlyField('Jam pulang aktual'),
    manualPresensiType: optionalTrimmed,
    blankDocumentDate: z.boolean().optional(),
    witnessName: optionalTrimmed,
    attachmentNote: optionalTrimmed,
    attachmentImageDataUrl: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? undefined : value))
      .optional()
      .refine((value) => value === undefined || isSafeAttachmentImageDataUrl(value), {
        message: 'Format gambar lampiran tidak valid (gunakan PNG, JPG, atau WebP).',
      }),
    attachmentImageWidth: z.number().positive().finite().optional(),
    attachmentImageHeight: z.number().positive().finite().optional(),
    employeeSignatureDataUrl: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? undefined : value))
      .optional()
      .refine((value) => value === undefined || isSafeSignatureDataUrl(value), {
        message: 'Format gambar tanda tangan tidak valid (gunakan PNG, JPG, atau WebP).',
      }),
    employeeSignatureWidth: z.number().positive().finite().optional(),
    employeeSignatureHeight: z.number().positive().finite().optional(),
    reason: z.string().trim().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.typeCode === 'DISPENSASI_MANUAL') {
      return;
    }
    if (!isValidDateOnly(data.date)) {
      ctx.addIssue({
        code: 'custom',
        path: ['date'],
        message: 'Tanggal kejadian harus berupa tanggal yang valid (YYYY-MM-DD).',
      });
    }
    if (!data.reason.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'Alasan dispensasi wajib diisi.',
      });
    }
    if (data.typeCode === 'DISPENSASI_TERLAMBAT_DATANG' && !data.actualInTime) {
      ctx.addIssue({
        code: 'custom',
        path: ['actualInTime'],
        message: 'Jam masuk aktual wajib diisi untuk dispensasi terlambat datang.',
      });
    }
    if (data.typeCode === 'DISPENSASI_PULANG_CEPAT' && !data.actualOutTime) {
      ctx.addIssue({
        code: 'custom',
        path: ['actualOutTime'],
        message: 'Jam pulang lebih cepat wajib diisi.',
      });
    }
    if (
      data.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN' &&
      !data.actualInTime &&
      !data.actualOutTime
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['actualInTime'],
        message: 'Isi minimal jam masuk aktual atau jam pulang aktual.',
      });
    }
    if (
      data.actualInTime &&
      data.actualOutTime &&
      compareTimeStrings(data.actualInTime, data.actualOutTime) !== -1
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['actualOutTime'],
        message: 'Jam pulang aktual harus lebih akhir dari jam masuk aktual.',
      });
    }
  });

export const suratPerintahDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis surat perintah wajib dipilih.'),
    issuerName: nonEmptyTrimmed('Nama / jabatan pemberi perintah wajib diisi.'),
    issuerTitle: optionalTrimmed,
    startDate: dateOnlyField('Tanggal mulai penugasan'),
    endDate: dateOnlyField('Tanggal selesai penugasan'),
    startTime: optionalTimeOnlyField('Jam mulai penugasan'),
    endTime: optionalTimeOnlyField('Jam selesai penugasan'),
    workingDays: z.number().int().min(0, 'Jumlah hari kerja tidak boleh negatif.'),
    location: nonEmptyTrimmed('Lokasi penugasan wajib diisi.'),
    reason: nonEmptyTrimmed('Instruksi / uraian tugas wajib diisi.'),
    transportNote: optionalTrimmed,
  })
  .refine((data) => compareDateOnly(data.startDate, data.endDate) <= 0, {
    path: ['endDate'],
    message: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
  });

export const permohonanTenagaKerjaDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis kebutuhan tenaga kerja wajib dipilih.'),
  requestedPosition: nonEmptyTrimmed('Jabatan yang dibutuhkan wajib diisi.'),
  targetDepartment: nonEmptyTrimmed('Departemen penempatan wajib diisi.'),
  division: optionalTrimmed,
  headcount: z
    .number({ error: 'Jumlah kebutuhan harus berupa angka.' })
    .int('Jumlah kebutuhan harus bilangan bulat.')
    .min(1, 'Jumlah kebutuhan minimal 1 orang.')
    .max(500, 'Jumlah kebutuhan maksimal 500 orang.'),
  targetJoinDate: dateOnlyField('Target tanggal bergabung'),
  grade: optionalTrimmed,
  workLocation: optionalTrimmed,
  employmentType: z.enum(['TETAP', 'KONTRAK', 'ALIH_DAYA', 'MAGANG']).optional(),
  replacedEmployeeName: optionalTrimmed,
  replacedEmployeeResignDate: optionalDateOnlyField('Tanggal berhenti karyawan yang digantikan'),
  currentHeadcount: optionalTrimmed,
  shiftCount: optionalTrimmed,
  isMpp: z.boolean().optional(),
  mppNote: optionalTrimmed,
  education: optionalTrimmed,
  experience: optionalTrimmed,
  skills: optionalTrimmed,
  qualifications: optionalTrimmed,
  reason: nonEmptyTrimmed('Alasan kebutuhan tenaga kerja wajib diisi.'),
});

export const mutasiDemosiDetailsSchema = z.object({
  typeCode: nonEmptyTrimmed('Jenis usulan mutasi / demosi wajib dipilih.'),
  employeeCategory: z.enum(['INTERNAL', 'ALIH_DAYA']).optional(),
  effectiveDate: dateOnlyField('Tanggal efektif perubahan'),
  newPosition: nonEmptyTrimmed('Jabatan baru yang diusulkan wajib diisi.'),
  newDepartment: nonEmptyTrimmed('Departemen / unit baru wajib diisi.'),
  currentSite: optionalTrimmed,
  newSite: optionalTrimmed,
  currentSubDepartment: optionalTrimmed,
  newSubDepartment: optionalTrimmed,
  currentGrade: optionalTrimmed,
  newGrade: optionalTrimmed,
  currentStatus: optionalTrimmed,
  newStatus: optionalTrimmed,
  evaluationResult: optionalTrimmed,
  reason: nonEmptyTrimmed('Dasar pertimbangan / evaluasi wajib diisi.'),
});

export const suratPeringatanDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Tingkat surat peringatan wajib dipilih.'),
    incidentDate: dateOnlyField('Tanggal kejadian / pelanggaran'),
    effectiveDate: optionalDateOnlyField('Tanggal efektif SP'),
    requesterName: optionalTrimmed,
    reason: nonEmptyTrimmed('Uraian pelanggaran / kronologi wajib diisi.'),
    correctiveAction: optionalTrimmed,
    summonToHrga: z.boolean().optional(),
    summonScheduleNote: optionalTrimmed,
  })
  .superRefine((data, ctx) => {
    if (data.effectiveDate && compareDateOnly(data.incidentDate, data.effectiveDate) > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveDate'],
        message: 'Tanggal efektif SP tidak boleh lebih awal dari tanggal kejadian.',
      });
    }
  });
