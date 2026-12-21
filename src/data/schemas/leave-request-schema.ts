import { z } from 'zod';
import { compareDateOnly, isValidDateOnly } from '../../lib/date-only';

const nonEmptyTrimmed = (message: string) => z.string().trim().min(1, message);

const optionalTrimmed = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .optional();

const dateOnlyField = (label: string) =>
  z.string().refine(isValidDateOnly, {
    message: `${label} harus berupa tanggal yang valid (YYYY-MM-DD).`,
  });

const isoTimestampSchema = z.string().refine(
  (value) => !Number.isNaN(Date.parse(value)) && value.includes('T'),
  {
    message: 'Timestamp harus berupa string ISO 8601 yang valid.',
  },
);

export const leaveRequestStatusSchema = z.enum(['draft', 'submitted-locally']);

export const leaveRequestEmployeeSchema = z.object({
  fullName: nonEmptyTrimmed('Nama lengkap wajib diisi.'),
  employeeNumber: optionalTrimmed,
  position: nonEmptyTrimmed('Jabatan wajib diisi.'),
  department: nonEmptyTrimmed('Departemen / unit kerja wajib diisi.'),
});

export const leaveRequestDetailsSchema = z
  .object({
    typeCode: nonEmptyTrimmed('Jenis cuti wajib dipilih.'),
    startDate: dateOnlyField('Tanggal mulai'),
    endDate: dateOnlyField('Tanggal selesai'),
    workingDays: z.number().int().min(0, 'Jumlah hari kerja tidak boleh negatif.'),
    reason: nonEmptyTrimmed('Alasan / keterangan wajib diisi.'),
    contactDuringLeave: optionalTrimmed,
    handoverTo: optionalTrimmed,
    handoverNotes: optionalTrimmed,
  })
  .refine((data) => compareDateOnly(data.startDate, data.endDate) <= 0, {
    path: ['endDate'],
    message: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
  });

export const leaveRequestSchema = z.object({
  id: nonEmptyTrimmed('ID pengajuan wajib ada.'),
  documentNumber: nonEmptyTrimmed('Nomor dokumen wajib ada.'),
  schemaVersion: z.literal(1),
  employee: leaveRequestEmployeeSchema,
  leave: leaveRequestDetailsSchema,
  requestDate: dateOnlyField('Tanggal pengajuan'),
  status: leaveRequestStatusSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export const createLeaveRequestInputSchema = z.object({
  employee: leaveRequestEmployeeSchema,
  leave: leaveRequestDetailsSchema,
  requestDate: dateOnlyField('Tanggal pengajuan'),
  status: leaveRequestStatusSchema.default('draft'),
});

export const updateLeaveRequestInputSchema = z.object({
  employee: leaveRequestEmployeeSchema,
  leave: leaveRequestDetailsSchema,
  requestDate: dateOnlyField('Tanggal pengajuan'),
  status: leaveRequestStatusSchema,
});

export const leaveRequestStorageListSchema = z.array(leaveRequestSchema);

export const storageMetaSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: isoTimestampSchema,
  recordCount: z.number().int().min(0),
});

export type LeaveRequestStatus = z.infer<typeof leaveRequestStatusSchema>;
export type LeaveRequestEmployee = z.infer<typeof leaveRequestEmployeeSchema>;
export type LeaveRequestDetails = z.infer<typeof leaveRequestDetailsSchema>;
export type LeaveRequest = z.infer<typeof leaveRequestSchema>;
export type CreateLeaveRequestInput = z.input<typeof createLeaveRequestInputSchema>;
export type UpdateLeaveRequestInput = z.input<typeof updateLeaveRequestInputSchema>;
export type StorageMeta = z.infer<typeof storageMetaSchema>;
