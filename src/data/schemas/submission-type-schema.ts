import { z } from 'zod';

const nonEmptyTrimmed = z.string().trim().min(1);

export const documentGroupSchema = z.enum(['hrga', 'umum']);

export const submissionCategorySchema = z.enum([
  // Dokumen HRGA
  'surat-pkwt',
  'surat-offering',
  'pakta-integritas',
  'perjanjian-kerahasiaan',
  'pb-kompensasi',
  'surat-phk',
  'pb-pengakhiran',
  'risalah-bipartite',
  'sk-kerja',
  'surat-referensi',
  'surat-teguran',
  'surat-peringatan-hrga',
  'surat-umum',
  'internal-memo',
  'surat-pemberitahuan',
  'form-checklist',
  'checklist-interview',
  'checklist-daily',
  'notulensi',
  'daily-report',
  // Dokumen Umum
  'permohonan-cuti',
  'izin-masuk-terlambat',
  'izin-keluar',
  'izin-sakit',
  'izin-tidak-masuk-kerja',
  'pengajuan-tali-asih',
  'lupa-absen',
  'dispensasi-karyawan',
  'surat-perintah',
  'permohonan-tenaga-kerja',
  'mutasi-demosi',
  'surat-peringatan',
  'surat-pengunduran-diri',
]);

export const DOCUMENT_GROUP_LABELS: Record<DocumentGroup, string> = {
  hrga: 'Dokumen HRGA',
  umum: 'Dokumen Umum',
};

export const submissionSubtypeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .regex(/^[A-Z0-9_]+$/, 'Kode subtipe dokumen harus huruf kapital, angka, atau garis bawah.'),
  label: nonEmptyTrimmed,
  description: nonEmptyTrimmed,
  active: z.boolean(),
  requiresAttachment: z.boolean(),
  note: nonEmptyTrimmed.optional(),
});

export const submissionCategoryCatalogItemSchema = z
  .object({
    category: submissionCategorySchema,
    group: documentGroupSchema,
    label: nonEmptyTrimmed,
    shortLabel: nonEmptyTrimmed,
    documentPrefix: z
      .string()
      .trim()
      .min(1)
      .regex(/^PMPI-[A-Z0-9]+$/, 'Prefix nomor dokumen harus mengikuti pola PMPI-KODE.'),
    printTitle: nonEmptyTrimmed,
    description: nonEmptyTrimmed,
    subtypes: z.array(submissionSubtypeSchema).min(1),
  })
  .superRefine((item, ctx) => {
    const subtypeCodes = new Set<string>();
    item.subtypes.forEach((subtype, index) => {
      if (subtypeCodes.has(subtype.code)) {
        ctx.addIssue({
          code: 'custom',
          path: ['subtypes', index, 'code'],
          message: `Kode subtipe duplikat dalam kategori ${item.category}: ${subtype.code}`,
        });
      }
      subtypeCodes.add(subtype.code);
    });
  });

export const submissionTypeCatalogSchema = z
  .object({
    schemaVersion: z.literal(2),
    items: z.array(submissionCategoryCatalogItemSchema).min(20),
  })
  .superRefine((catalog, ctx) => {
    const categories = new Set<string>();
    const prefixes = new Set<string>();

    catalog.items.forEach((item, index) => {
      if (categories.has(item.category)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'category'],
          message: `Kategori dokumen duplikat: ${item.category}`,
        });
      }
      categories.add(item.category);

      if (prefixes.has(item.documentPrefix)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'documentPrefix'],
          message: `Prefix dokumen duplikat: ${item.documentPrefix}`,
        });
      }
      prefixes.add(item.documentPrefix);
    });
  });

export type DocumentGroup = z.infer<typeof documentGroupSchema>;
export type SubmissionCategory = z.infer<typeof submissionCategorySchema>;
export type SubmissionSubtype = z.infer<typeof submissionSubtypeSchema>;
export type SubmissionCategoryCatalogItem = z.infer<
  typeof submissionCategoryCatalogItemSchema
>;
export type SubmissionTypeCatalog = z.infer<typeof submissionTypeCatalogSchema>;
