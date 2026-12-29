import { z } from 'zod';

const nonEmptyTrimmed = z.string().trim().min(1);

export const kpiFormulaKeySchema = z.enum(['percentage-ratio', 'direct-value']);

export const kpiDirectionSchema = z.enum(['higher-is-better', 'lower-is-better']);

export const kpiFrequencySchema = z.enum([
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'annual',
]);

export const kpiDefinitionSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .regex(/^KPI-[A-Z0-9]+-\d{2,}$/, 'Kode KPI harus mengikuti pola KPI-<KODE>-<NOMOR>.'),
  title: nonEmptyTrimmed,
  outcome: nonEmptyTrimmed,
  unit: nonEmptyTrimmed,
  direction: kpiDirectionSchema,
  formulaDescription: nonEmptyTrimmed,
  formulaKey: kpiFormulaKeySchema.nullable(),
  suggestedTarget: z.number().finite().nullable(),
  frequency: kpiFrequencySchema,
  weight: z.number().min(0).max(100),
  dataSource: nonEmptyTrimmed,
  roleCodes: z
    .array(nonEmptyTrimmed)
    .min(1)
    .refine((codes) => new Set(codes).size === codes.length, {
      message: 'roleCodes pada satu KPI tidak boleh duplikat.',
    }),
  contentStatus: z.enum(['proposed-draft', 'approved']),
});

export const kpiCatalogSchema = z
  .object({
    schemaVersion: z.literal(1),
    items: z.array(kpiDefinitionSchema).min(1),
  })
  .superRefine((catalog, ctx) => {
    const codes = new Set<string>();
    catalog.items.forEach((item, index) => {
      if (codes.has(item.code)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'code'],
          message: `Kode KPI duplikat: ${item.code}`,
        });
      }
      codes.add(item.code);
    });
  });

export type KpiFormulaKey = z.infer<typeof kpiFormulaKeySchema>;
export type KpiDirection = z.infer<typeof kpiDirectionSchema>;
export type KpiFrequency = z.infer<typeof kpiFrequencySchema>;
export type KpiDefinition = z.infer<typeof kpiDefinitionSchema>;
export type KpiCatalog = z.infer<typeof kpiCatalogSchema>;
