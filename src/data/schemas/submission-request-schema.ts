import { z } from 'zod';
import {
  checklistDailyDetailsSchema,
  checklistInterviewDetailsSchema,
  dailyReportDetailsSchema,
  dateOnlyField,
  dispensasiKaryawanDetailsSchema,
  documentFontFamilySchema,
  documentSignatureConfigSchema,
  formChecklistDetailsSchema,
  internalMemoDetailsSchema,
  izinKeluarDetailsSchema,
  izinMasukTerlambatDetailsSchema,
  izinSakitDetailsSchema,
  izinTidakMasukKerjaDetailsSchema,
  lupaAbsenDetailsSchema,
  mutasiDemosiDetailsSchema,
  nonEmptyTrimmed,
  notulensiDetailsSchema,
  optionalTrimmed,
  paktaIntegritasDetailsSchema,
  pbKompensasiDetailsSchema,
  pbPengakhiranDetailsSchema,
  pengajuanTaliAsihDetailsSchema,
  perjanjianKerahasiaanDetailsSchema,
  permohonanCutiDetailsSchema,
  permohonanTenagaKerjaDetailsSchema,
  risalahBipartiteDetailsSchema,
  skKerjaDetailsSchema,
  suratOfferingDetailsSchema,
  suratPengunduranDiriDetailsSchema,
  suratPerintahDetailsSchema,
  suratPeringatanDetailsSchema,
  suratPhkDetailsSchema,
  suratPkwtDetailsSchema,
  suratReferensiDetailsSchema,
  suratPeringatanHrgaDetailsSchema,
  suratPemberitahuanDetailsSchema,
  suratTeguranDetailsSchema,
  suratUmumDetailsSchema,
} from './document-detail-schemas';

const isoTimestampSchema = z.string().refine(
  (value) => !Number.isNaN(Date.parse(value)) && value.includes('T'),
  {
    message: 'Timestamp harus berupa string ISO 8601 yang valid.',
  },
);

export const submissionStatusSchema = z.enum(['draft', 'submitted-locally']);

export const submissionEmployeeSchema = z.object({
  fullName: nonEmptyTrimmed('Nama lengkap wajib diisi.'),
  employeeNumber: optionalTrimmed,
  position: nonEmptyTrimmed('Jabatan wajib diisi.'),
  department: nonEmptyTrimmed('Departemen / unit kerja wajib diisi.'),
});

const optionalSubmissionEmployeeSchema = z.object({
  fullName: z.string().trim().default(''),
  employeeNumber: optionalTrimmed,
  position: z.string().trim().default(''),
  department: z.string().trim().default(''),
});

function withIzinSakitEmployeeCheck<
  T extends z.ZodType<{
    employee: { fullName: string; position: string; department: string };
    details: { approvalMode?: 'with-supervisor' | 'hr-only' };
  }>,
>(schema: T) {
  return schema.superRefine((data, ctx) => {
    if (data.details.approvalMode === 'hr-only') {
      return;
    }
    if (!data.employee.fullName.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'fullName'],
        message: 'Nama lengkap wajib diisi.',
      });
    }
    if (!data.employee.position.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'position'],
        message: 'Jabatan wajib diisi.',
      });
    }
    if (!data.employee.department.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'department'],
        message: 'Departemen / unit kerja wajib diisi.',
      });
    }
  });
}

function withDispensasiEmployeeCheck<
  T extends z.ZodType<{
    employee: { fullName: string; position: string; department: string };
    details: { typeCode: string };
  }>,
>(schema: T) {
  return schema.superRefine((data, ctx) => {
    if (data.details.typeCode === 'DISPENSASI_MANUAL') {
      return;
    }
    if (!data.employee.fullName.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'fullName'],
        message: 'Nama lengkap wajib diisi.',
      });
    }
    if (!data.employee.position.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'position'],
        message: 'Jabatan wajib diisi.',
      });
    }
    if (!data.employee.department.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'department'],
        message: 'Departemen / unit kerja wajib diisi.',
      });
    }
  });
}

function withInternalBroadcastEmployeeCheck<
  T extends z.ZodType<{
    employee: { fullName: string; position: string; department: string };
    details: { targetScope?: 'all-employees' | 'specific-employee' };
  }>,
>(schema: T) {
  return schema.superRefine((data, ctx) => {
    if (data.details.targetScope !== 'specific-employee') {
      return;
    }
    if (!data.employee.fullName.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'fullName'],
        message: 'Nama karyawan wajib diisi untuk tujuan karyawan spesifik.',
      });
    }
    if (!data.employee.position.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'position'],
        message: 'Jabatan wajib diisi.',
      });
    }
    if (!data.employee.department.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'department'],
        message: 'Departemen / unit kerja wajib diisi.',
      });
    }
  });
}

function withLupaAbsenEmployeeCheck<
  T extends z.ZodType<{
    employee: { fullName: string; position: string; department: string };
    details: { entries?: Array<{ employeeName: string }> };
  }>,
>(schema: T) {
  return schema.superRefine((data, ctx) => {
    if (Array.isArray(data.details.entries)) {
      return;
    }
    if (!data.employee.fullName.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'fullName'],
        message: 'Nama lengkap wajib diisi.',
      });
    }
    if (!data.employee.position.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'position'],
        message: 'Jabatan wajib diisi.',
      });
    }
    if (!data.employee.department.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['employee', 'department'],
        message: 'Departemen / unit kerja wajib diisi.',
      });
    }
  });
}

const baseStoredFields = {
  id: nonEmptyTrimmed('ID dokumen wajib ada.'),
  documentNumber: nonEmptyTrimmed('Nomor dokumen wajib ada.'),
  schemaVersion: z.union([z.literal(2), z.literal(3)]),
  employee: submissionEmployeeSchema,
  requestDate: dateOnlyField('Tanggal dokumen'),
  issueCity: optionalTrimmed,
  fontFamily: documentFontFamilySchema.optional(),
  signatureConfig: documentSignatureConfigSchema,
  ccList: optionalTrimmed,
  status: submissionStatusSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
};

function createDocumentVariant<C extends string, S extends z.ZodTypeAny>(
  category: C,
  detailsSchema: S,
) {
  return {
    stored: z.object({
      ...baseStoredFields,
      category: z.literal(category),
      details: detailsSchema,
    }),
    create: z.object({
      category: z.literal(category),
      employee: submissionEmployeeSchema,
      details: detailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema.default('draft'),
    }),
    update: z.object({
      category: z.literal(category),
      employee: submissionEmployeeSchema,
      details: detailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema,
    }),
  };
}

const suratPkwtVariant = createDocumentVariant('surat-pkwt', suratPkwtDetailsSchema);
const suratOfferingVariant = createDocumentVariant(
  'surat-offering',
  suratOfferingDetailsSchema,
);
const paktaIntegritasVariant = createDocumentVariant(
  'pakta-integritas',
  paktaIntegritasDetailsSchema,
);
const pbKompensasiVariant = createDocumentVariant(
  'pb-kompensasi',
  pbKompensasiDetailsSchema,
);
const suratPhkVariant = createDocumentVariant('surat-phk', suratPhkDetailsSchema);
const skKerjaVariant = createDocumentVariant('sk-kerja', skKerjaDetailsSchema);
const suratReferensiVariant = createDocumentVariant(
  'surat-referensi',
  suratReferensiDetailsSchema,
);
const perjanjianKerahasiaanVariant = createDocumentVariant(
  'perjanjian-kerahasiaan',
  perjanjianKerahasiaanDetailsSchema,
);
const suratTeguranVariant = createDocumentVariant(
  'surat-teguran',
  suratTeguranDetailsSchema,
);
const suratPeringatanHrgaVariant = createDocumentVariant(
  'surat-peringatan-hrga',
  suratPeringatanHrgaDetailsSchema,
);
const suratUmumVariant = createDocumentVariant(
  'surat-umum',
  suratUmumDetailsSchema,
);
const internalMemoVariant = {
  stored: withInternalBroadcastEmployeeCheck(
    z.object({
      ...baseStoredFields,
      employee: optionalSubmissionEmployeeSchema,
      category: z.literal('internal-memo'),
      details: internalMemoDetailsSchema,
    }),
  ),
  create: withInternalBroadcastEmployeeCheck(
    z.object({
      category: z.literal('internal-memo'),
      employee: optionalSubmissionEmployeeSchema,
      details: internalMemoDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema.default('draft'),
    }),
  ),
  update: withInternalBroadcastEmployeeCheck(
    z.object({
      category: z.literal('internal-memo'),
      employee: optionalSubmissionEmployeeSchema,
      details: internalMemoDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema,
    }),
  ),
};
const suratPemberitahuanVariant = {
  stored: withInternalBroadcastEmployeeCheck(
    z.object({
      ...baseStoredFields,
      employee: optionalSubmissionEmployeeSchema,
      category: z.literal('surat-pemberitahuan'),
      details: suratPemberitahuanDetailsSchema,
    }),
  ),
  create: withInternalBroadcastEmployeeCheck(
    z.object({
      category: z.literal('surat-pemberitahuan'),
      employee: optionalSubmissionEmployeeSchema,
      details: suratPemberitahuanDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema.default('draft'),
    }),
  ),
  update: withInternalBroadcastEmployeeCheck(
    z.object({
      category: z.literal('surat-pemberitahuan'),
      employee: optionalSubmissionEmployeeSchema,
      details: suratPemberitahuanDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema,
    }),
  ),
};
const formChecklistVariant = createDocumentVariant(
  'form-checklist',
  formChecklistDetailsSchema,
);
const checklistInterviewVariant = createDocumentVariant(
  'checklist-interview',
  checklistInterviewDetailsSchema,
);
const checklistDailyVariant = createDocumentVariant(
  'checklist-daily',
  checklistDailyDetailsSchema,
);
const notulensiVariant = createDocumentVariant(
  'notulensi',
  notulensiDetailsSchema,
);
const dailyReportVariant = createDocumentVariant(
  'daily-report',
  dailyReportDetailsSchema,
);
const permohonanCutiVariant = createDocumentVariant(
  'permohonan-cuti',
  permohonanCutiDetailsSchema,
);
const izinMasukTerlambatVariant = createDocumentVariant(
  'izin-masuk-terlambat',
  izinMasukTerlambatDetailsSchema,
);
const izinKeluarVariant = createDocumentVariant('izin-keluar', izinKeluarDetailsSchema);
const izinSakitVariant = {
  stored: withIzinSakitEmployeeCheck(
    z.object({
      ...baseStoredFields,
      employee: optionalSubmissionEmployeeSchema,
      category: z.literal('izin-sakit'),
      details: izinSakitDetailsSchema,
    }),
  ),
  create: withIzinSakitEmployeeCheck(
    z.object({
      category: z.literal('izin-sakit'),
      employee: optionalSubmissionEmployeeSchema,
      details: izinSakitDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema.default('draft'),
    }),
  ),
  update: withIzinSakitEmployeeCheck(
    z.object({
      category: z.literal('izin-sakit'),
      employee: optionalSubmissionEmployeeSchema,
      details: izinSakitDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema,
    }),
  ),
};
const izinTidakMasukKerjaVariant = createDocumentVariant(
  'izin-tidak-masuk-kerja',
  izinTidakMasukKerjaDetailsSchema,
);
const pengajuanTaliAsihVariant = createDocumentVariant(
  'pengajuan-tali-asih',
  pengajuanTaliAsihDetailsSchema,
);
const lupaAbsenVariant = {
  stored: withLupaAbsenEmployeeCheck(
    z.object({
      ...baseStoredFields,
      employee: optionalSubmissionEmployeeSchema,
      category: z.literal('lupa-absen'),
      details: lupaAbsenDetailsSchema,
    }),
  ),
  create: withLupaAbsenEmployeeCheck(
    z.object({
      category: z.literal('lupa-absen'),
      employee: optionalSubmissionEmployeeSchema,
      details: lupaAbsenDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema.default('draft'),
    }),
  ),
  update: withLupaAbsenEmployeeCheck(
    z.object({
      category: z.literal('lupa-absen'),
      employee: optionalSubmissionEmployeeSchema,
      details: lupaAbsenDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema,
    }),
  ),
};
const dispensasiKaryawanVariant = {
  stored: withDispensasiEmployeeCheck(
    z.object({
      ...baseStoredFields,
      employee: optionalSubmissionEmployeeSchema,
      category: z.literal('dispensasi-karyawan'),
      details: dispensasiKaryawanDetailsSchema,
    }),
  ),
  create: withDispensasiEmployeeCheck(
    z.object({
      category: z.literal('dispensasi-karyawan'),
      employee: optionalSubmissionEmployeeSchema,
      details: dispensasiKaryawanDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema.default('draft'),
    }),
  ),
  update: withDispensasiEmployeeCheck(
    z.object({
      category: z.literal('dispensasi-karyawan'),
      employee: optionalSubmissionEmployeeSchema,
      details: dispensasiKaryawanDetailsSchema,
      requestDate: dateOnlyField('Tanggal dokumen'),
      issueCity: optionalTrimmed,
      fontFamily: documentFontFamilySchema.optional(),
      signatureConfig: documentSignatureConfigSchema,
      ccList: optionalTrimmed,
      status: submissionStatusSchema,
    }),
  ),
};
const suratPerintahVariant = createDocumentVariant(
  'surat-perintah',
  suratPerintahDetailsSchema,
);
const permohonanTenagaKerjaVariant = createDocumentVariant(
  'permohonan-tenaga-kerja',
  permohonanTenagaKerjaDetailsSchema,
);
const mutasiDemosiVariant = createDocumentVariant('mutasi-demosi', mutasiDemosiDetailsSchema);
const suratPeringatanVariant = createDocumentVariant(
  'surat-peringatan',
  suratPeringatanDetailsSchema,
);
const pbPengakhiranVariant = createDocumentVariant(
  'pb-pengakhiran',
  pbPengakhiranDetailsSchema,
);
const risalahBipartiteVariant = createDocumentVariant(
  'risalah-bipartite',
  risalahBipartiteDetailsSchema,
);
const suratPengunduranDiriVariant = createDocumentVariant(
  'surat-pengunduran-diri',
  suratPengunduranDiriDetailsSchema,
);

export const submissionRequestSchema = z.discriminatedUnion('category', [
  suratPkwtVariant.stored,
  suratOfferingVariant.stored,
  paktaIntegritasVariant.stored,
  perjanjianKerahasiaanVariant.stored,
  pbKompensasiVariant.stored,
  suratPhkVariant.stored,
  pbPengakhiranVariant.stored,
  risalahBipartiteVariant.stored,
  skKerjaVariant.stored,
  suratReferensiVariant.stored,
  suratTeguranVariant.stored,
  suratPeringatanHrgaVariant.stored,
  suratUmumVariant.stored,
  internalMemoVariant.stored,
  suratPemberitahuanVariant.stored,
  formChecklistVariant.stored,
  checklistInterviewVariant.stored,
  checklistDailyVariant.stored,
  notulensiVariant.stored,
  dailyReportVariant.stored,
  permohonanCutiVariant.stored,
  izinMasukTerlambatVariant.stored,
  izinKeluarVariant.stored,
  izinSakitVariant.stored,
  izinTidakMasukKerjaVariant.stored,
  pengajuanTaliAsihVariant.stored,
  lupaAbsenVariant.stored,
  dispensasiKaryawanVariant.stored,
  suratPerintahVariant.stored,
  permohonanTenagaKerjaVariant.stored,
  mutasiDemosiVariant.stored,
  suratPeringatanVariant.stored,
  suratPengunduranDiriVariant.stored,
]);

export const createSubmissionInputSchema = z.discriminatedUnion('category', [
  suratPkwtVariant.create,
  suratOfferingVariant.create,
  paktaIntegritasVariant.create,
  perjanjianKerahasiaanVariant.create,
  pbKompensasiVariant.create,
  suratPhkVariant.create,
  pbPengakhiranVariant.create,
  risalahBipartiteVariant.create,
  skKerjaVariant.create,
  suratReferensiVariant.create,
  suratTeguranVariant.create,
  suratPeringatanHrgaVariant.create,
  suratUmumVariant.create,
  internalMemoVariant.create,
  suratPemberitahuanVariant.create,
  formChecklistVariant.create,
  checklistInterviewVariant.create,
  checklistDailyVariant.create,
  notulensiVariant.create,
  dailyReportVariant.create,
  permohonanCutiVariant.create,
  izinMasukTerlambatVariant.create,
  izinKeluarVariant.create,
  izinSakitVariant.create,
  izinTidakMasukKerjaVariant.create,
  pengajuanTaliAsihVariant.create,
  lupaAbsenVariant.create,
  dispensasiKaryawanVariant.create,
  suratPerintahVariant.create,
  permohonanTenagaKerjaVariant.create,
  mutasiDemosiVariant.create,
  suratPeringatanVariant.create,
  suratPengunduranDiriVariant.create,
]);

export const updateSubmissionInputSchema = z.discriminatedUnion('category', [
  suratPkwtVariant.update,
  suratOfferingVariant.update,
  paktaIntegritasVariant.update,
  perjanjianKerahasiaanVariant.update,
  pbKompensasiVariant.update,
  suratPhkVariant.update,
  pbPengakhiranVariant.update,
  risalahBipartiteVariant.update,
  skKerjaVariant.update,
  suratReferensiVariant.update,
  suratTeguranVariant.update,
  suratPeringatanHrgaVariant.update,
  suratUmumVariant.update,
  internalMemoVariant.update,
  suratPemberitahuanVariant.update,
  formChecklistVariant.update,
  checklistInterviewVariant.update,
  checklistDailyVariant.update,
  notulensiVariant.update,
  dailyReportVariant.update,
  permohonanCutiVariant.update,
  izinMasukTerlambatVariant.update,
  izinKeluarVariant.update,
  izinSakitVariant.update,
  izinTidakMasukKerjaVariant.update,
  pengajuanTaliAsihVariant.update,
  lupaAbsenVariant.update,
  dispensasiKaryawanVariant.update,
  suratPerintahVariant.update,
  permohonanTenagaKerjaVariant.update,
  mutasiDemosiVariant.update,
  suratPeringatanVariant.update,
  suratPengunduranDiriVariant.update,
]);

export const submissionStorageListSchema = z.array(submissionRequestSchema);

export const submissionStorageMetaSchema = z.object({
  schemaVersion: z.union([z.literal(2), z.literal(3)]),
  updatedAt: isoTimestampSchema,
  recordCount: z.number().int().min(0),
});

export type SubmissionStatus = z.infer<typeof submissionStatusSchema>;
export type SubmissionEmployee = z.infer<typeof submissionEmployeeSchema>;
export type SuratPkwtDetails = z.infer<typeof suratPkwtDetailsSchema>;
export type SuratOfferingDetails = z.infer<typeof suratOfferingDetailsSchema>;
export type PaktaIntegritasDetails = z.infer<typeof paktaIntegritasDetailsSchema>;
export type PbKompensasiDetails = z.infer<typeof pbKompensasiDetailsSchema>;
export type SuratPhkDetails = z.infer<typeof suratPhkDetailsSchema>;
export type PbPengakhiranDetails = z.infer<typeof pbPengakhiranDetailsSchema>;
export type RisalahBipartiteDetails = z.infer<typeof risalahBipartiteDetailsSchema>;
export type SkKerjaDetails = z.infer<typeof skKerjaDetailsSchema>;
export type SuratReferensiDetails = z.infer<typeof suratReferensiDetailsSchema>;
export type PerjanjianKerahasiaanDetails = z.infer<typeof perjanjianKerahasiaanDetailsSchema>;
export type SuratTeguranDetails = z.infer<typeof suratTeguranDetailsSchema>;
export type SuratPeringatanHrgaDetails = z.infer<typeof suratPeringatanHrgaDetailsSchema>;
export type SuratUmumDetails = z.infer<typeof suratUmumDetailsSchema>;
export type InternalMemoDetails = z.infer<typeof internalMemoDetailsSchema>;
export type SuratPemberitahuanDetails = z.infer<typeof suratPemberitahuanDetailsSchema>;
export type FormChecklistDetails = z.infer<typeof formChecklistDetailsSchema>;
export type ChecklistInterviewDetails = z.infer<typeof checklistInterviewDetailsSchema>;
export type ChecklistDailyDetails = z.infer<typeof checklistDailyDetailsSchema>;
export type NotulensiDetails = z.infer<typeof notulensiDetailsSchema>;
export type DailyReportDetails = z.infer<typeof dailyReportDetailsSchema>;
export type PermohonanCutiDetails = z.infer<typeof permohonanCutiDetailsSchema>;
export type IzinMasukTerlambatDetails = z.infer<typeof izinMasukTerlambatDetailsSchema>;
export type IzinKeluarDetails = z.infer<typeof izinKeluarDetailsSchema>;
export type IzinSakitDetails = z.infer<typeof izinSakitDetailsSchema>;
export type IzinTidakMasukKerjaDetails = z.infer<typeof izinTidakMasukKerjaDetailsSchema>;
export type PengajuanTaliAsihDetails = z.infer<typeof pengajuanTaliAsihDetailsSchema>;
export type LupaAbsenDetails = z.infer<typeof lupaAbsenDetailsSchema>;
export type DispensasiKaryawanDetails = z.infer<typeof dispensasiKaryawanDetailsSchema>;
export type SuratPerintahDetails = z.infer<typeof suratPerintahDetailsSchema>;
export type PermohonanTenagaKerjaDetails = z.infer<typeof permohonanTenagaKerjaDetailsSchema>;
export type MutasiDemosiDetails = z.infer<typeof mutasiDemosiDetailsSchema>;
export type SuratPeringatanDetails = z.infer<typeof suratPeringatanDetailsSchema>;
export type SuratPengunduranDiriDetails = z.infer<typeof suratPengunduranDiriDetailsSchema>;
export type SubmissionRequest = z.infer<typeof submissionRequestSchema>;
export type CreateSubmissionInput = z.input<typeof createSubmissionInputSchema>;
export type UpdateSubmissionInput = z.input<typeof updateSubmissionInputSchema>;
export type SubmissionStorageMeta = z.infer<typeof submissionStorageMetaSchema>;
