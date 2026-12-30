import { z } from 'zod';
import { isValidDateOnly } from '../../lib/date-only';

const nonEmptyTrimmed = z.string().trim().min(1);
const slugSchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug harus lowercase kebab-case.');

const dateOnlySchema = z.string().refine(isValidDateOnly, {
  message: 'Tanggal harus berformat YYYY-MM-DD yang valid.',
});

const sameOriginPdfPathSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      value.startsWith('/assets/sop/') &&
      value.toLowerCase().endsWith('.pdf') &&
      !value.includes('..') &&
      !value.startsWith('//'),
    {
      message: 'Path PDF harus same-origin di bawah /assets/sop/ dan berakhiran .pdf.',
    },
  );

export const sopContentTableSchema = z.object({
  caption: nonEmptyTrimmed.optional(),
  headers: z.array(nonEmptyTrimmed).min(2),
  rows: z.array(z.array(z.string())).min(1),
});

export const sopContentSectionSchema = z
  .object({
    heading: nonEmptyTrimmed,
    paragraphs: z.array(nonEmptyTrimmed).min(1).optional(),
    orderedSteps: z.array(nonEmptyTrimmed).min(1).optional(),
    bullets: z.array(nonEmptyTrimmed).min(1).optional(),
    tables: z.array(sopContentTableSchema).min(1).optional(),
  })
  .refine(
    (section) =>
      Boolean(
        section.paragraphs?.length ||
          section.orderedSteps?.length ||
          section.bullets?.length ||
          section.tables?.length,
      ),
    {
      message:
        'Setiap bagian SOP harus memiliki minimal satu paragraf, langkah, poin, atau tabel.',
    },
  );

export const sopAssetSchema = z.object({
  type: z.literal('pdf'),
  path: sameOriginPdfPathSchema,
});

export const sopDocumentSchema = z
  .object({
    id: nonEmptyTrimmed,
    slug: slugSchema,
    title: nonEmptyTrimmed,
    category: nonEmptyTrimmed,
    scope: z.enum(['general', 'department']),
    departmentCodes: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .regex(/^[A-Z0-9_-]+$/, 'Kode departemen harus huruf kapital, angka, tanda hubung, atau garis bawah.'),
      )
      .refine((codes) => new Set(codes).size === codes.length, {
        message: 'departmentCodes pada satu SOP tidak boleh duplikat.',
      }),
    summary: nonEmptyTrimmed,
    documentNumber: nonEmptyTrimmed.nullable(),
    revision: nonEmptyTrimmed.nullable(),
    effectiveDate: dateOnlySchema.nullable(),
    owner: nonEmptyTrimmed.nullable(),
    contentSections: z.array(sopContentSectionSchema).min(1),
    asset: sopAssetSchema.nullable(),
    contentStatus: z.enum(['proposed-draft', 'approved']),
  })
  .superRefine((doc, ctx) => {
    if (doc.scope === 'general' && doc.departmentCodes.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['departmentCodes'],
        message: 'SOP umum (scope: general) tidak boleh memiliki departmentCodes.',
      });
    }
    if (doc.scope === 'department' && doc.departmentCodes.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['departmentCodes'],
        message: 'SOP divisi (scope: department) wajib mencantumkan minimal satu kode departemen.',
      });
    }
  });

export const sopCatalogSchema = z
  .object({
    schemaVersion: z.literal(1),
    items: z.array(sopDocumentSchema),
  })
  .superRefine((catalog, ctx) => {
    const ids = new Set<string>();
    const slugs = new Set<string>();

    catalog.items.forEach((item, index) => {
      if (ids.has(item.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'id'],
          message: `ID SOP duplikat: ${item.id}`,
        });
      }
      ids.add(item.id);

      if (slugs.has(item.slug)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'slug'],
          message: `Slug SOP duplikat: ${item.slug}`,
        });
      }
      slugs.add(item.slug);
    });
  });

export type SopContentSection = z.infer<typeof sopContentSectionSchema>;
export type SopAsset = z.infer<typeof sopAssetSchema>;
export type SopScope = 'general' | 'department';
export type SopDocument = z.infer<typeof sopDocumentSchema>;
export type SopCatalog = z.infer<typeof sopCatalogSchema>;
