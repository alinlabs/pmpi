import { z } from 'zod';

const nonEmptyTrimmed = z.string().trim().min(1);

export const appSettingsSchema = z.object({
  schemaVersion: z.literal(1),
  company: z.object({
    name: nonEmptyTrimmed,
    shortName: nonEmptyTrimmed,
  }),
  locale: z.literal('id-ID'),
  timeZone: nonEmptyTrimmed,
  workWeek: z
    .array(z.number().int().min(0).max(6))
    .min(1, 'Minimal satu hari kerja harus dikonfigurasi.')
    .max(7)
    .refine((days) => new Set(days).size === days.length, {
      message: 'Daftar hari kerja tidak boleh berisi duplikat.',
    }),
  dateFormat: nonEmptyTrimmed,
  document: z.object({
    paperSize: z.literal('A4'),
    leaveDocumentPrefix: nonEmptyTrimmed,
  }),
});

export type AppSettings = z.infer<typeof appSettingsSchema>;
