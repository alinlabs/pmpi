import { z } from 'zod';
import {
  kpiDirectionSchema,
  kpiFrequencySchema,
} from './kpi-definition-schema';

const nonEmptyTrimmed = z.string().trim().min(1);

const isoTimestampSchema = z.string().refine(
  (value) => !Number.isNaN(Date.parse(value)) && value.includes('T'),
  {
    message: 'Timestamp harus berupa string ISO 8601 yang valid.',
  },
);

export const kpiGeneralItemSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Kode KPI umum wajib diisi.')
    .regex(
      /^KPI-HRD-\d{2,}$/,
      'Kode KPI umum harus mengikuti format KPI-HRD-01 dan seterusnya.',
    ),
  title: nonEmptyTrimmed,
  outcome: nonEmptyTrimmed,
  unit: nonEmptyTrimmed,
  direction: kpiDirectionSchema,
  formulaDescription: nonEmptyTrimmed,
  suggestedTarget: z.number().finite().min(0, 'Target tidak boleh bernilai negatif.').nullable(),
  frequency: kpiFrequencySchema,
  weight: z.number().finite().min(0, 'Bobot minimal 0.').max(100, 'Bobot maksimal 100.'),
  dataSource: nonEmptyTrimmed,
  active: z.boolean(),
});

function validateUniqueGeneralCodes(
  items: readonly z.infer<typeof kpiGeneralItemSchema>[],
  ctx: z.RefinementCtx,
) {
  const codes = new Set<string>();
  items.forEach((item, index) => {
    if (codes.has(item.code)) {
      ctx.addIssue({
        code: 'custom',
        path: ['items', index, 'code'],
        message: `Kode KPI umum duplikat: ${item.code}`,
      });
    }
    codes.add(item.code);
  });
}

const kpiGeneralEditableFields = {
  generalSharePercent: z
    .number()
    .finite()
    .min(0, 'Porsi KPI Umum minimal 0%.')
    .max(100, 'Porsi KPI Umum maksimal 100%.'),
  updatedBy: nonEmptyTrimmed,
  notes: z.string().trim().max(500),
  items: z.array(kpiGeneralItemSchema).min(1, 'Minimal harus ada 1 indikator KPI Umum HRD.'),
};

export const kpiGeneralConfigSchema = z
  .object({
    schemaVersion: z.literal(1),
    ...kpiGeneralEditableFields,
    updatedAt: isoTimestampSchema.nullable(),
  })
  .superRefine((config, ctx) => validateUniqueGeneralCodes(config.items, ctx));

export const kpiGeneralUpdateInputSchema = z
  .object(kpiGeneralEditableFields)
  .superRefine((config, ctx) => validateUniqueGeneralCodes(config.items, ctx));

export type KpiGeneralItem = z.infer<typeof kpiGeneralItemSchema>;
export type KpiGeneralConfig = z.infer<typeof kpiGeneralConfigSchema>;
export type KpiGeneralUpdateInput = z.infer<typeof kpiGeneralUpdateInputSchema>;
