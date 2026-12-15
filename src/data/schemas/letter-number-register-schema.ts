import { z } from 'zod';
import { isValidDateOnly } from '../../lib/date-only';
import { submissionCategorySchema } from './submission-type-schema';

const nonEmptyTrimmed = (message: string) => z.string().trim().min(1, message);

const optionalTrimmed = z
  .string()
  .trim()
  .transform((value) => (value.length > 0 ? value : undefined))
  .optional();

const optionalDateOnly = z
  .string()
  .trim()
  .transform((value) => (value.length > 0 ? value : undefined))
  .refine((value) => value === undefined || isValidDateOnly(value), {
    message: 'Tanggal surat harus berupa tanggal yang valid (YYYY-MM-DD).',
  })
  .optional();

const isoTimestampSchema = z.string().refine(
  (value) => !Number.isNaN(Date.parse(value)) && value.includes('T'),
  {
    message: 'Timestamp harus berupa string ISO 8601 yang valid.',
  },
);

export const letterBookSchema = z.enum([
  'pkwt',
  'perjanjian-kerja',
  'paklaring',
  'sk',
  'sp',
  'st',
  'umum',
]);

export type LetterBookId = z.infer<typeof letterBookSchema>;

export const letterNumberRegisterEntrySchema = z.object({
  id: nonEmptyTrimmed('ID register nomor wajib ada.'),
  schemaVersion: z.literal(1),
  letterBook: letterBookSchema.optional(),
  category: submissionCategorySchema,
  letterNumber: nonEmptyTrimmed('Nomor surat wajib diisi.'),
  sequenceNumber: z.number().int().min(0).optional(),
  letterCode: optionalTrimmed,
  monthToken: optionalTrimmed,
  year: z.number().int().min(1990).max(2100),
  letterDate: optionalDateOnly,
  recipientName: optionalTrimmed,
  notes: optionalTrimmed,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export const createLetterNumberRegisterInputSchema = z.object({
  letterBook: letterBookSchema.optional(),
  category: submissionCategorySchema,
  letterNumber: nonEmptyTrimmed('Nomor surat wajib diisi.'),
  sequenceNumber: z.number().int().min(0).optional(),
  letterCode: optionalTrimmed,
  monthToken: optionalTrimmed,
  year: z.number().int().min(1990).max(2100).optional(),
  letterDate: optionalDateOnly,
  recipientName: optionalTrimmed,
  notes: optionalTrimmed,
});

export const updateLetterNumberRegisterInputSchema = createLetterNumberRegisterInputSchema;

export const letterNumberRegisterStorageListSchema = z.array(letterNumberRegisterEntrySchema);

export const letterNumberRegisterStorageMetaSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: isoTimestampSchema,
  recordCount: z.number().int().min(0),
  seedTag: z.string().optional(),
});

export type LetterNumberRegisterEntry = z.infer<typeof letterNumberRegisterEntrySchema>;
export type CreateLetterNumberRegisterInput = z.input<
  typeof createLetterNumberRegisterInputSchema
>;
export type UpdateLetterNumberRegisterInput = z.input<
  typeof updateLetterNumberRegisterInputSchema
>;
export type LetterNumberRegisterStorageMeta = z.infer<
  typeof letterNumberRegisterStorageMetaSchema
>;
