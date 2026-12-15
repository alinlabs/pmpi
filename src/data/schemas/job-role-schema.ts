import { z } from 'zod';

const nonEmptyTrimmed = z.string().trim().min(1);
const slugSchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug jabatan harus lowercase kebab-case.');
const roleCodeSchema = z
  .string()
  .trim()
  .min(1)
  .regex(
    /^[A-Z0-9_-]+$/,
    'Kode jabatan harus huruf kapital, angka, tanda hubung, atau garis bawah.',
  );

export const jobRoleSchema = z.object({
  code: roleCodeSchema,
  slug: slugSchema,
  title: nonEmptyTrimmed,
  departmentCode: z
    .string()
    .trim()
    .min(1)
    .regex(
      /^[A-Z0-9_-]+$/,
      'Kode departemen harus huruf kapital, angka, tanda hubung, atau garis bawah.',
    ),
  department: nonEmptyTrimmed,
  reportsToRoleCode: roleCodeSchema.nullable(),
  hierarchyOrder: z.number().int().min(1),
  purpose: nonEmptyTrimmed,
  responsibilities: z.array(nonEmptyTrimmed).min(1),
  recurringActivities: z.array(nonEmptyTrimmed).min(1),
  authority: z.array(nonEmptyTrimmed).min(1),
  coordination: z.object({
    internal: z.array(nonEmptyTrimmed).min(1),
    external: z.array(nonEmptyTrimmed).optional(),
  }),
  requirements: z.array(nonEmptyTrimmed).min(1),
  deliverables: z.array(nonEmptyTrimmed).min(1),
  contentStatus: z.enum(['proposed-draft', 'approved']),
});

export const jobRoleCatalogSchema = z
  .object({
    schemaVersion: z.literal(1),
    items: z.array(jobRoleSchema).min(1),
  })
  .superRefine((catalog, ctx) => {
    const codes = new Set<string>();
    const slugs = new Set<string>();
    const roleByCode = new Map<string, (typeof catalog.items)[number]>();

    catalog.items.forEach((item, index) => {
      if (codes.has(item.code)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'code'],
          message: `Kode jabatan duplikat: ${item.code}`,
        });
      }
      codes.add(item.code);
      roleByCode.set(item.code, item);

      if (slugs.has(item.slug)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'slug'],
          message: `Slug jabatan duplikat: ${item.slug}`,
        });
      }
      slugs.add(item.slug);
    });

    catalog.items.forEach((item, index) => {
      if (item.reportsToRoleCode === null) {
        return;
      }

      if (item.reportsToRoleCode === item.code) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'reportsToRoleCode'],
          message: `Jabatan ${item.code} tidak boleh melapor ke dirinya sendiri.`,
        });
        return;
      }

      if (!roleByCode.has(item.reportsToRoleCode)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'reportsToRoleCode'],
          message: `Atasan langsung ${item.reportsToRoleCode} untuk ${item.code} tidak ditemukan.`,
        });
        return;
      }

      const visited = new Set<string>([item.code]);
      let cursor: string | null = item.reportsToRoleCode;
      while (cursor !== null) {
        if (visited.has(cursor)) {
          ctx.addIssue({
            code: 'custom',
            path: ['items', index, 'reportsToRoleCode'],
            message: `Terdeteksi siklus hirarki pada jabatan ${item.code}.`,
          });
          break;
        }
        visited.add(cursor);
        cursor = roleByCode.get(cursor)?.reportsToRoleCode ?? null;
      }
    });
  });

export type JobRole = z.infer<typeof jobRoleSchema>;
export type JobRoleCatalog = z.infer<typeof jobRoleCatalogSchema>;
