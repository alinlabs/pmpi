import { z } from 'zod';

const nonEmptyTrimmed = z.string().trim().min(1);

export const leaveTypeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .regex(/^[A-Z0-9_]+$/, 'Kode jenis cuti harus huruf kapital, angka, atau garis bawah.'),
  label: nonEmptyTrimmed,
  description: nonEmptyTrimmed,
  active: z.boolean(),
  requiresAttachment: z.boolean(),
  note: nonEmptyTrimmed.optional(),
});

export const leaveTypeCatalogSchema = z
  .object({
    schemaVersion: z.literal(1),
    items: z.array(leaveTypeSchema).min(1),
  })
  .superRefine((catalog, ctx) => {
    const codes = new Set<string>();
    catalog.items.forEach((item, index) => {
      if (codes.has(item.code)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'code'],
          message: `Kode jenis cuti duplikat: ${item.code}`,
        });
      }
      codes.add(item.code);
    });
  });

export type LeaveType = z.infer<typeof leaveTypeSchema>;
export type LeaveTypeCatalog = z.infer<typeof leaveTypeCatalogSchema>;
