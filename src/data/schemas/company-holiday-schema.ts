import { z } from 'zod';
import { isValidDateOnly } from '../../lib/date-only';

const dateOnlySchema = z.string().refine(isValidDateOnly, {
  message: 'Tanggal hari libur harus berformat YYYY-MM-DD yang valid.',
});

export const companyHolidaysSchema = z
  .object({
    schemaVersion: z.literal(1),
    dates: z.array(dateOnlySchema),
  })
  .refine((data) => new Set(data.dates).size === data.dates.length, {
    path: ['dates'],
    message: 'Daftar tanggal hari libur tidak boleh berisi duplikat.',
  });

export type CompanyHolidays = z.infer<typeof companyHolidaysSchema>;
