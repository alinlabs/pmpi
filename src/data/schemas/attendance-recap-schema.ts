import { z } from 'zod';
import { isValidDateOnly } from '../../lib/date-only';

export const ATTENDANCE_PRESENT_STATUS = 'Hadir' as const;

export const ATTENDANCE_ABSENCE_TYPES = [
  'Cuti',
  'Sakit',
  'Izin Tidak Masuk',
  'Izin Masuk Terlambat',
  'Izin Pulang Cepat',
  'Masuk Terlambat',
  'Pulang Cepat',
  'Tidak Ada Absen Masuk',
  'Tidak Ada Absen Pulang',
  'Tanpa Keterangan',
] as const;

export const ATTENDANCE_STATUS_OPTIONS = [
  ATTENDANCE_PRESENT_STATUS,
  ...ATTENDANCE_ABSENCE_TYPES,
] as const;

export type AttendanceAbsenceType = (typeof ATTENDANCE_ABSENCE_TYPES)[number];
export type AttendanceStatusOption = (typeof ATTENDANCE_STATUS_OPTIONS)[number];

/** Normalizes legacy stored status labels (e.g. 'Izin' -> 'Izin Tidak Masuk'). */
export function normalizeAttendanceStatusLabel(rawStatus: string): string {
  const trimmed = rawStatus.trim();
  if (trimmed.toLocaleLowerCase('id-ID') === 'izin') {
    return 'Izin Tidak Masuk';
  }
  return trimmed;
}

const isoDateTimeSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Stempel waktu tidak valid.',
  });

export const attendanceRecapEntrySchema = z.object({
  id: z.string().trim().min(1),
  employeeId: z.string().trim().optional(),
  employeeCode: z.string().trim().optional(),
  employeeName: z
    .string()
    .trim()
    .max(120, 'Nama karyawan maksimal 120 karakter.'),
  department: z.string().trim().max(120).optional(),
  position: z.string().trim().max(120).optional(),
  absenceType: z
    .string()
    .trim()
    .max(80, 'Jenis ketidakhadiran maksimal 80 karakter.'),
  notes: z
    .string()
    .trim()
    .max(300, 'Keterangan maksimal 300 karakter.')
    .default(''),
});

export const attendanceNoteKindSchema = z.enum(['custom', 'employee']);

export const attendanceNoteItemSchema = z.object({
  id: z.string().trim().min(1),
  kind: attendanceNoteKindSchema.default('custom'),
  content: z
    .string()
    .trim()
    .max(500, 'Catatan maksimal 500 karakter.')
    .default(''),
  employeeId: z.string().trim().optional(),
  employeeCode: z.string().trim().optional(),
  employeeName: z
    .string()
    .trim()
    .max(120, 'Nama karyawan maksimal 120 karakter.')
    .optional(),
  department: z.string().trim().max(120).optional(),
  position: z.string().trim().max(120).optional(),
});

export const attendanceRecapRecordSchema = z.object({
  date: z
    .string()
    .trim()
    .refine((value) => isValidDateOnly(value), {
      message: 'Tanggal harus valid dengan format YYYY-MM-DD.',
    }),
  entries: z.array(attendanceRecapEntrySchema).default([]),
  generalNotes: z
    .string()
    .max(4000, 'Catatan lainnya maksimal 4.000 karakter.')
    .default(''),
  noteItems: z.array(attendanceNoteItemSchema).optional(),
  updatedAt: isoDateTimeSchema,
});

export const attendanceRecapStoreSchema = z.object({
  schemaVersion: z.literal(1),
  records: z.array(attendanceRecapRecordSchema).default([]),
});

export type AttendanceNoteKind = z.infer<typeof attendanceNoteKindSchema>;
export type AttendanceNoteItem = z.infer<typeof attendanceNoteItemSchema>;
export type AttendanceRecapEntry = z.infer<typeof attendanceRecapEntrySchema>;
export type AttendanceRecapRecord = z.infer<typeof attendanceRecapRecordSchema>;
export type AttendanceRecapStore = z.infer<typeof attendanceRecapStoreSchema>;
