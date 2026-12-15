import { z } from 'zod';
import { isValidDateOnly } from '../../lib/date-only';
import { kpiDirectionSchema, kpiFrequencySchema } from './kpi-definition-schema';

const nonEmptyTrimmed = z.string().trim().min(1);

const isoTimestampSchema = z.string().refine(
  (value) => !Number.isNaN(Date.parse(value)) && value.includes('T'),
  {
    message: 'Timestamp harus berupa string ISO 8601 yang valid.',
  },
);

export const kpiRecordStatusSchema = z.enum(['draft', 'finalized']);
export const kpiPeriodTypeSchema = z.enum(['monthly', 'quarterly', 'annual']);
export const kpiScoringInputModeSchema = z.enum([
  'rating-scale',
  'seekbar',
  'target-actual',
]);

export const kpiRecordEntrySchema = z.object({
  code: nonEmptyTrimmed,
  title: nonEmptyTrimmed,
  unit: nonEmptyTrimmed,
  direction: kpiDirectionSchema,
  frequency: kpiFrequencySchema,
  weight: z.number().finite().min(0).max(100),
  dataSource: nonEmptyTrimmed,
  targetValue: z.number().finite().min(0, 'Target tidak boleh negatif.').nullable(),
  actualValue: z.number().finite().min(0, 'Nilai realisasi tidak boleh negatif.').nullable(),
  ratingScore: z
    .number()
    .finite()
    .min(0, 'Nilai rating minimal 0.')
    .max(100, 'Nilai rating maksimal 100.')
    .nullable()
    .optional(),
  notes: z.string().trim().max(400),
});

export const kpiRecordEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama lengkap karyawan wajib diisi.'),
  employeeNumber: z.string().trim().max(40),
  evaluatorName: z.string().trim().min(2, 'Nama penilai atau atasan langsung wajib diisi.'),
  evaluatorTitle: z.string().trim().max(80),
});

export const kpiRecordPeriodSchema = z.object({
  periodType: kpiPeriodTypeSchema,
  periodLabel: z.string().trim().min(2, 'Periode penilaian wajib diisi.'),
  evaluationDate: z
    .string()
    .trim()
    .refine(isValidDateOnly, 'Tanggal penilaian tidak valid.'),
});

export const kpiRecordCompositionSchema = z
  .object({
    generalSharePercent: z.number().finite().min(0).max(100),
    roleSharePercent: z.number().finite().min(0).max(100),
  })
  .refine(
    (value) => Math.abs(value.generalSharePercent + value.roleSharePercent - 100) < 1e-6,
    {
      message: 'Total komposisi bobot KPI Umum dan KPI Posisi harus tepat 100%.',
    },
  );

const kpiRecordMutableFields = {
  status: kpiRecordStatusSchema,
  inputMode: kpiScoringInputModeSchema.optional(),
  roleCode: nonEmptyTrimmed,
  roleSlug: nonEmptyTrimmed,
  roleTitle: nonEmptyTrimmed,
  departmentCode: nonEmptyTrimmed,
  departmentName: nonEmptyTrimmed,
  employee: kpiRecordEmployeeSchema,
  period: kpiRecordPeriodSchema,
  composition: kpiRecordCompositionSchema,
  generalEntries: z.array(kpiRecordEntrySchema),
  roleEntries: z.array(kpiRecordEntrySchema).min(1),
  summaryNotes: z.string().trim().max(1000),
};

export const kpiRecordSchema = z.object({
  id: nonEmptyTrimmed,
  documentNumber: nonEmptyTrimmed,
  schemaVersion: z.literal(1),
  ...kpiRecordMutableFields,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export const kpiRecordStorageListSchema = z.array(kpiRecordSchema);

export const kpiRecordStorageMetaSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: isoTimestampSchema,
  recordCount: z.number().int().nonnegative(),
});

function isRatingInputMode(mode: KpiScoringInputMode | undefined): boolean {
  return mode === 'rating-scale' || mode === 'seekbar';
}

export const createKpiRecordInputSchema = z
  .object(kpiRecordMutableFields)
  .superRefine((input, ctx) => {
    if (input.status === 'finalized') {
      const useRatingMode = isRatingInputMode(input.inputMode);

      if (input.composition.generalSharePercent > 0) {
        input.generalEntries.forEach((entry, index) => {
          if (useRatingMode) {
            if (entry.ratingScore === null || entry.ratingScore === undefined) {
              ctx.addIssue({
                code: 'custom',
                path: ['generalEntries', index, 'ratingScore'],
                message: `Rating pada KPI Umum "${entry.title}" wajib diisi sebelum finalisasi.`,
              });
            }
            return;
          }

          if (entry.targetValue === null) {
            ctx.addIssue({
              code: 'custom',
              path: ['generalEntries', index, 'targetValue'],
              message: `Target pada KPI Umum "${entry.title}" wajib diisi sebelum finalisasi.`,
            });
          }
          if (entry.actualValue === null) {
            ctx.addIssue({
              code: 'custom',
              path: ['generalEntries', index, 'actualValue'],
              message: `Nilai realisasi pada KPI Umum "${entry.title}" wajib diisi sebelum finalisasi.`,
            });
          }
        });
      }

      input.roleEntries.forEach((entry, index) => {
        if (useRatingMode) {
          if (entry.ratingScore === null || entry.ratingScore === undefined) {
            ctx.addIssue({
              code: 'custom',
              path: ['roleEntries', index, 'ratingScore'],
              message: `Rating pada KPI Posisi "${entry.title}" wajib diisi sebelum finalisasi.`,
            });
          }
          return;
        }

        if (entry.targetValue === null) {
          ctx.addIssue({
            code: 'custom',
            path: ['roleEntries', index, 'targetValue'],
            message: `Target pada KPI Posisi "${entry.title}" wajib diisi sebelum finalisasi.`,
          });
        }
        if (entry.actualValue === null) {
          ctx.addIssue({
            code: 'custom',
            path: ['roleEntries', index, 'actualValue'],
            message: `Nilai realisasi pada KPI Posisi "${entry.title}" wajib diisi sebelum finalisasi.`,
          });
        }
      });
    }
  });

export const updateKpiRecordInputSchema = createKpiRecordInputSchema;

export type KpiRecordStatus = z.infer<typeof kpiRecordStatusSchema>;
export type KpiPeriodType = z.infer<typeof kpiPeriodTypeSchema>;
export type KpiScoringInputMode = z.infer<typeof kpiScoringInputModeSchema>;
export type KpiRecordEntry = z.infer<typeof kpiRecordEntrySchema>;
export type KpiRecordEmployee = z.infer<typeof kpiRecordEmployeeSchema>;
export type KpiRecordPeriod = z.infer<typeof kpiRecordPeriodSchema>;
export type KpiRecordComposition = z.infer<typeof kpiRecordCompositionSchema>;
export type KpiRecord = z.infer<typeof kpiRecordSchema>;
export type KpiRecordStorageMeta = z.infer<typeof kpiRecordStorageMetaSchema>;
export type CreateKpiRecordInput = z.infer<typeof createKpiRecordInputSchema>;
export type UpdateKpiRecordInput = z.infer<typeof updateKpiRecordInputSchema>;
