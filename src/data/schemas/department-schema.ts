import { z } from 'zod';

const nonEmptyTrimmed = z.string().trim().min(1);
const slugSchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug departemen harus lowercase kebab-case.');

export const departmentSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .regex(/^[A-Z0-9_-]+$/, 'Kode departemen harus huruf kapital, angka, tanda hubung, atau garis bawah.'),
  slug: slugSchema,
  name: nonEmptyTrimmed,
  description: nonEmptyTrimmed,
  displayOrder: z.number().int().min(1),
});

export const departmentCatalogSchema = z
  .object({
    schemaVersion: z.literal(1),
    items: z.array(departmentSchema).min(1),
  })
  .superRefine((catalog, ctx) => {
    const codes = new Set<string>();
    const slugs = new Set<string>();
    const orders = new Set<number>();

    catalog.items.forEach((item, index) => {
      if (codes.has(item.code)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'code'],
          message: `Kode departemen duplikat: ${item.code}`,
        });
      }
      codes.add(item.code);

      if (slugs.has(item.slug)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'slug'],
          message: `Slug departemen duplikat: ${item.slug}`,
        });
      }
      slugs.add(item.slug);

      if (orders.has(item.displayOrder)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'displayOrder'],
          message: `Urutan tampilan departemen duplikat: ${item.displayOrder}`,
        });
      }
      orders.add(item.displayOrder);
    });
  });

export type Department = z.infer<typeof departmentSchema>;
export type DepartmentCatalog = z.infer<typeof departmentCatalogSchema>;
