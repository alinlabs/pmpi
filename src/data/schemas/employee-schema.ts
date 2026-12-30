import { z } from 'zod';
import { validateNikInput } from '../../features/employees/nik-format';
import { normalizeNpwpToCanonical } from '../../features/employees/npwp-format';
import { compareDateOnly, isValidDateOnly } from '../../lib/date-only';

const isoDateTimeSchema = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: 'Stempel waktu tidak valid.',
});

function createDateOnlySchema(message: string) {
  return z
    .string()
    .trim()
    .refine((value) => isValidDateOnly(value), { message });
}

export const dateOnlySchema = createDateOnlySchema(
  'Tanggal lahir harus valid dengan format YYYY-MM-DD.',
);

export const employmentStatusSchema = z.enum(['kontrak', 'tetap'], {
  message: 'Status kontrak wajib dipilih (Kontrak atau Tetap).',
});

export type EmploymentStatus = z.infer<typeof employmentStatusSchema>;

export const DEFAULT_EMPLOYEE_CATEGORY = 'Organic';
export const OUTSOURCING_EMPLOYEE_CATEGORY = 'Outsourcing';

export const EMPLOYEE_CATEGORY_OPTIONS = ['Organic', 'Outsourcing'] as const;

export const genderSchema = z.enum(['Laki-laki', 'Perempuan'], {
  message: 'Jenis kelamin wajib dipilih (Laki-laki atau Perempuan).',
});

export type EmployeeGender = z.infer<typeof genderSchema>;

export const EDUCATION_LEVEL_OPTIONS = [
  'SD',
  'SMP',
  'SMA/SMK',
  'D1',
  'D2',
  'D3',
  'D4',
  'S1',
  'S2',
  'S3',
] as const;

export const educationLevelSchema = z.enum(EDUCATION_LEVEL_OPTIONS, {
  message: 'Tingkat pendidikan tidak valid.',
});

export type EducationLevel = z.infer<typeof educationLevelSchema>;

const HIGHER_EDUCATION_LEVELS = new Set<EducationLevel>([
  'D1',
  'D2',
  'D3',
  'D4',
  'S1',
  'S2',
  'S3',
]);

export function isHigherEducationLevel(level?: EducationLevel | ''): boolean {
  return Boolean(level && HIGHER_EDUCATION_LEVELS.has(level));
}

export const MARITAL_STATUS_OPTIONS = [
  'Belum Menikah',
  'Menikah',
  'Cerai Hidup',
  'Cerai Mati',
] as const;

export const maritalStatusSchema = z.enum(MARITAL_STATUS_OPTIONS, {
  message: 'Status pernikahan tidak valid.',
});

export type MaritalStatus = z.infer<typeof maritalStatusSchema>;

export const RELIGION_OPTIONS = [
  'Islam',
  'Kristen',
  'Katolik',
  'Buddha',
  'Hindu',
  'Konghucu',
] as const;

export const religionSchema = z.enum(RELIGION_OPTIONS, {
  message: 'Agama tidak valid.',
});

export type EmployeeReligion = z.infer<typeof religionSchema>;

const optionalEmptyToUndefined = (value: unknown): unknown => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
};

const normalizeEducationScoreInput = (value: unknown): unknown => {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return undefined;
    }
    return trimmed.replace(',', '.');
  }
  return value;
};

const optionalStringDefaultEmpty = (
  schema: z.ZodType<string>,
) =>
  z.preprocess(
    (value) => (value === undefined || value === null ? '' : value),
    schema,
  );

const optionalBirthDateSchema = z.preprocess(
  optionalEmptyToUndefined,
  dateOnlySchema.optional(),
);

const optionalJoinDateSchema = z.preprocess(
  optionalEmptyToUndefined,
  createDateOnlySchema(
    'Tanggal mulai bergabung harus valid dengan format YYYY-MM-DD.',
  ).optional(),
);

const employmentStartDateSchema = createDateOnlySchema(
  'Tanggal mulai bekerja harus valid dengan format YYYY-MM-DD.',
);

const optionalEmploymentStartDateSchema = z.preprocess(
  optionalEmptyToUndefined,
  employmentStartDateSchema.optional(),
);

const optionalEmploymentEndDateSchema = z.preprocess(
  optionalEmptyToUndefined,
  createDateOnlySchema(
    'Tanggal berakhir kontrak harus valid dengan format YYYY-MM-DD.',
  ).optional(),
);

const optionalReferenceNumberSchema = z.preprocess(
  optionalEmptyToUndefined,
  z
    .string()
    .trim()
    .max(80, 'Nomor referensi maksimal 80 karakter.')
    .optional(),
);

export const addressCoordinatesSchema = z.object({
  latitude: z
    .number({ error: 'Latitude wajib berupa angka.' })
    .finite('Latitude tidak valid.')
    .min(-90, 'Latitude harus berada di antara -90 sampai 90.')
    .max(90, 'Latitude harus berada di antara -90 sampai 90.'),
  longitude: z
    .number({ error: 'Longitude wajib berupa angka.' })
    .finite('Longitude tidak valid.')
    .min(-180, 'Longitude harus berada di antara -180 sampai 180.')
    .max(180, 'Longitude harus berada di antara -180 sampai 180.'),
});

export const employeeAddressSchema = z.object({
  provinceCode: z.string().trim().max(24).optional(),
  province: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(120, 'Nama provinsi maksimal 120 karakter.')
      .refine((v) => v.length === 0 || v.length >= 2, 'Nama provinsi minimal 2 karakter.'),
  ),
  cityCode: z.string().trim().max(24).optional(),
  city: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(120, 'Nama kota/kabupaten maksimal 120 karakter.')
      .refine((v) => v.length === 0 || v.length >= 2, 'Nama kota/kabupaten minimal 2 karakter.'),
  ),
  districtCode: z.string().trim().max(24).optional(),
  district: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(120, 'Nama kecamatan maksimal 120 karakter.')
      .refine((v) => v.length === 0 || v.length >= 2, 'Nama kecamatan minimal 2 karakter.'),
  ),
  villageCode: z.string().trim().max(24).optional(),
  village: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(120, 'Nama desa/kelurahan maksimal 120 karakter.')
      .refine((v) => v.length === 0 || v.length >= 2, 'Nama desa/kelurahan minimal 2 karakter.'),
  ),
  rt: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(5, 'RT maksimal 5 karakter.')
      .refine((v) => v.length === 0 || /^\d{1,5}$/.test(v), 'RT harus berupa angka (contoh: 001).'),
  ),
  rw: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(5, 'RW maksimal 5 karakter.')
      .refine((v) => v.length === 0 || /^\d{1,5}$/.test(v), 'RW harus berupa angka (contoh: 002).'),
  ),
  detail: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(240, 'Detail alamat maksimal 240 karakter.')
      .refine((v) => v.length === 0 || v.length >= 3, 'Detail alamat minimal 3 karakter.'),
  ),
  postalCode: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .refine((v) => v.length === 0 || /^\d{5}$/.test(v), 'Kode Pos harus terdiri dari 5 digit angka.'),
  ),
});

export function isValidPhoneNumber(value: string): boolean {
  const trimmed = value.trim();
  if (!/^[+0-9][0-9\s()-]{6,22}$/.test(trimmed)) {
    return false;
  }
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 17;
}

function createOptionalPhoneNumberSchema(fieldLabel: string) {
  return z
    .string()
    .trim()
    .max(24, `${fieldLabel} maksimal 24 karakter.`)
    .refine((value) => isValidPhoneNumber(value), {
      message: `${fieldLabel} harus berupa nomor telepon/WhatsApp yang valid (8–15 digit).`,
    });
}

export const emergencyContactSchema = z.object({
  relationship: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(60, 'Hubungan maksimal 60 karakter.')
      .refine((v) => v.length === 0 || v.length >= 2, 'Hubungan minimal 2 karakter.'),
  ),
  fullName: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(120, 'Nama lengkap maksimal 120 karakter.')
      .refine((v) => v.length === 0 || v.length >= 2, 'Nama lengkap minimal 2 karakter.'),
  ),
  phoneNumber: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(24, 'Nomor kontak darurat maksimal 24 karakter.')
      .refine(
        (value) => value.length === 0 || isValidPhoneNumber(value),
        'Nomor kontak darurat harus berupa nomor telepon/WhatsApp yang valid (8–15 digit).',
      ),
  ),
});

export const employeeDomicileAddressSchema = employeeAddressSchema.extend({
  sameAsKtp: z.boolean().optional(),
  coordinates: addressCoordinatesSchema.optional(),
});

const employeeInputShape = {
  employeeCode: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(32, 'ID Karyawan maksimal 32 karakter.')
      .refine((v) => v.length === 0 || v.length >= 2, 'ID Karyawan minimal 2 karakter.'),
  ),
  fingerId: z.preprocess(
    optionalEmptyToUndefined,
    z
      .string()
      .trim()
      .max(32, 'Finger ID maksimal 32 karakter.')
      .optional(),
  ),
  nationalId: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(100, 'NIK maksimal 100 karakter.'),
  ),
  taxId: z.preprocess(
    optionalEmptyToUndefined,
    z
      .string()
      .trim()
      .max(32, 'NPWP maksimal 32 karakter.')
      .optional(),
  ),
  taxIdCity: z.preprocess(
    optionalEmptyToUndefined,
    z
      .string()
      .trim()
      .max(120, 'Kota NPWP maksimal 120 karakter.')
      .optional(),
  ),
  bankAccountNumber: z.preprocess(
    optionalEmptyToUndefined,
    z
      .string()
      .trim()
      .max(40, 'Nomor rekening maksimal 40 karakter.')
      .refine(
        (v) => /^[0-9\s-]{5,40}$/.test(v),
        'Nomor rekening hanya boleh berisi angka, spasi, atau tanda hubung (minimal 5 digit).',
      )
      .optional(),
  ),
  basicSalary: z.preprocess(
    (value) => {
      if (value === undefined || value === null || value === '') {
        return undefined;
      }
      if (typeof value === 'string') {
        const cleaned = value.replace(/[^\d]/g, '');
        return cleaned ? Number(cleaned) : undefined;
      }
      return value;
    },
    z
      .number({ error: 'Gaji pokok harus berupa angka.' })
      .int('Gaji pokok harus berupa angka bulat.')
      .min(0, 'Gaji pokok tidak boleh negatif.')
      .max(1_000_000_000, 'Gaji pokok terlalu besar.')
      .optional(),
  ),
  fullName: z
    .string()
    .trim()
    .min(2, 'Nama karyawan minimal 2 karakter.')
    .max(120, 'Nama karyawan maksimal 120 karakter.'),
  birthPlace: z.preprocess(
    optionalEmptyToUndefined,
    z
      .string()
      .trim()
      .min(2, 'Tempat lahir minimal 2 karakter.')
      .max(120, 'Tempat lahir maksimal 120 karakter.')
      .optional(),
  ),
  birthDate: optionalBirthDateSchema,
  gender: z.preprocess(optionalEmptyToUndefined, genderSchema.optional()),
  religion: z.preprocess(optionalEmptyToUndefined, religionSchema.optional()),
  grade: z.preprocess(
    optionalEmptyToUndefined,
    z
      .string()
      .trim()
      .max(24, 'Grade maksimal 24 karakter.')
      .optional(),
  ),
  educationLevel: z.preprocess(
    optionalEmptyToUndefined,
    educationLevelSchema.optional(),
  ),
  educationScore: z.preprocess(
    normalizeEducationScoreInput,
    z
      .string()
      .trim()
      .regex(
        /^\d+(?:\.\d{1,2})?$/,
        'Nilai rata-rata / GPA harus berupa angka yang valid (maksimal 2 angka di belakang koma).',
      )
      .optional(),
  ),
  maritalStatus: z.preprocess(
    optionalEmptyToUndefined,
    maritalStatusSchema.optional(),
  ),
  dependentsCount: z.preprocess(
    (value) => (value === '' || value === null ? undefined : value),
    z
      .number({ error: 'Jumlah tanggungan harus berupa angka bulat.' })
      .int('Jumlah tanggungan harus berupa angka bulat.')
      .min(0, 'Jumlah tanggungan minimal 0 orang.')
      .max(20, 'Jumlah tanggungan maksimal 20 orang.')
      .optional(),
  ),
  whatsappNumber: z.preprocess(
    optionalEmptyToUndefined,
    createOptionalPhoneNumberSchema('Nomor WhatsApp').optional(),
  ),
  email: z.preprocess(
    optionalEmptyToUndefined,
    z
      .string()
      .trim()
      .email('Format email tidak valid.')
      .max(120, 'Email maksimal 120 karakter.')
      .optional(),
  ),
  position: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(120, 'Jabatan maksimal 120 karakter.')
      .refine((v) => v.length === 0 || v.length >= 2, 'Jabatan minimal 2 karakter.'),
  ),
  department: optionalStringDefaultEmpty(
    z
      .string()
      .trim()
      .max(120, 'Departemen maksimal 120 karakter.')
      .refine((v) => v.length === 0 || v.length >= 2, 'Departemen minimal 2 karakter.'),
  ),
  employmentStatus: z.preprocess(optionalEmptyToUndefined, employmentStatusSchema.optional()),
  category: z.preprocess(
    optionalEmptyToUndefined,
    z
      .string()
      .trim()
      .max(60, 'Kategori maksimal 60 karakter.')
      .optional(),
  ),
  isActive: z.boolean().optional(),
  joinDate: optionalJoinDateSchema,
  employmentStartDate: optionalEmploymentStartDateSchema,
  employmentEndDate: optionalEmploymentEndDateSchema,
  referenceNumber: optionalReferenceNumberSchema,
  directSupervisorRoleCode: z.string().trim().max(40).optional(),
  directSupervisorPosition: z.string().trim().max(120).optional(),
  directSupervisorEmployeeId: z.preprocess(
    optionalEmptyToUndefined,
    z.string().trim().max(80).optional(),
  ),
  directSupervisorEmployeeCode: z.preprocess(
    optionalEmptyToUndefined,
    z.string().trim().max(32).optional(),
  ),
  directSupervisorName: z.preprocess(
    optionalEmptyToUndefined,
    z.string().trim().max(120).optional(),
  ),
  ktpAddress: employeeAddressSchema.optional(),
  domicileAddress: employeeDomicileAddressSchema.optional(),
  emergencyContacts: z
    .array(emergencyContactSchema)
    .max(3, 'Maksimal 3 kontak darurat.')
    .optional(),
};

export const employeeInputObjectSchema = z.object(employeeInputShape);

function validateEmployeeBusinessRules(
  data: {
    employmentStatus?: EmploymentStatus;
    joinDate?: string;
    employmentStartDate?: string;
    employmentEndDate?: string;
    educationLevel?: EducationLevel;
    educationScore?: string;
  },
  ctx: z.RefinementCtx,
) {
  if (
    data.joinDate &&
    data.employmentStartDate &&
    compareDateOnly(data.employmentStartDate, data.joinDate) < 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['employmentStartDate'],
      message:
        'Tanggal mulai kontrak / status tidak boleh lebih awal dari tanggal mulai bergabung.',
    });
  }

  if (
    data.employmentStatus !== 'tetap' &&
    data.employmentStartDate &&
    data.employmentEndDate &&
    compareDateOnly(data.employmentEndDate, data.employmentStartDate) < 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['employmentEndDate'],
      message: 'Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.',
    });
  }

  if (data.educationScore !== undefined) {
    const numericScore = Number(data.educationScore);
    if (!Number.isFinite(numericScore) || numericScore < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['educationScore'],
        message: 'Nilai rata-rata / GPA tidak boleh bernilai negatif.',
      });
    } else if (isHigherEducationLevel(data.educationLevel)) {
      if (numericScore > 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['educationScore'],
          message: 'Nilai GPA/IPK (D1–S3) harus berada di antara 0,00 sampai 4,00.',
        });
      }
    } else if (numericScore > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['educationScore'],
        message: data.educationLevel
          ? 'Nilai rata-rata (SD–SMA/SMK) harus berada di antara 0 sampai 100.'
          : 'Nilai rata-rata / GPA harus berada di antara 0 sampai 100.',
      });
    }
  }
}

export const employeeInputBaseSchema = employeeInputObjectSchema
  .superRefine((data, ctx) => {
    validateEmployeeBusinessRules(data, ctx);
    const nikError = validateNikInput(data.nationalId);
    if (nikError) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nationalId'],
        message: nikError,
      });
    }
  })
  .transform((data): z.infer<typeof employeeInputObjectSchema> => {
    const normalizedTaxId = data.taxId
      ? normalizeNpwpToCanonical(data.taxId) || undefined
      : undefined;
    const normalizedBankAccountNumber = data.bankAccountNumber
      ? data.bankAccountNumber.replace(/\D/g, '') || undefined
      : undefined;
    return {
      ...data,
      taxId: normalizedTaxId,
      bankAccountNumber: normalizedBankAccountNumber,
      employmentEndDate:
        data.employmentStatus === 'tetap' ? undefined : data.employmentEndDate,
    };
  });

export const createEmployeeInputSchema = employeeInputBaseSchema;
export const updateEmployeeInputSchema = employeeInputBaseSchema;

export const employeeRecordV1Schema = z.object({
  id: z.string().trim().min(1),
  schemaVersion: z.literal(1),
  employeeCode: employeeInputShape.employeeCode,
  fingerId: employeeInputShape.fingerId,
  nationalId: employeeInputShape.nationalId,
  taxId: employeeInputShape.taxId,
  taxIdCity: employeeInputShape.taxIdCity,
  bankAccountNumber: employeeInputShape.bankAccountNumber,
  basicSalary: employeeInputShape.basicSalary,
  fullName: employeeInputShape.fullName,
  position: employeeInputShape.position,
  department: employeeInputShape.department,
  grade: employeeInputShape.grade,
  employmentStatus: employmentStatusSchema.optional(),
  category: employeeInputShape.category,
  isActive: z.boolean().optional(),
  joinDate: optionalJoinDateSchema,
  employmentStartDate: employmentStartDateSchema.optional(),
  employmentEndDate: optionalEmploymentEndDateSchema,
  referenceNumber: optionalReferenceNumberSchema,
  directSupervisorRoleCode: employeeInputShape.directSupervisorRoleCode,
  directSupervisorPosition: employeeInputShape.directSupervisorPosition,
  directSupervisorEmployeeId: employeeInputShape.directSupervisorEmployeeId,
  directSupervisorEmployeeCode: employeeInputShape.directSupervisorEmployeeCode,
  directSupervisorName: employeeInputShape.directSupervisorName,
  birthPlace: z.string().trim().optional(),
  birthDate: dateOnlySchema.optional(),
  gender: z.preprocess(optionalEmptyToUndefined, genderSchema.optional()),
  religion: employeeInputShape.religion,
  educationLevel: employeeInputShape.educationLevel,
  educationScore: employeeInputShape.educationScore,
  maritalStatus: employeeInputShape.maritalStatus,
  dependentsCount: employeeInputShape.dependentsCount,
  whatsappNumber: z.string().trim().optional(),
  email: z.string().trim().optional(),
  ktpAddress: employeeAddressSchema.optional(),
  domicileAddress: employeeDomicileAddressSchema.optional(),
  emergencyContacts: z.array(emergencyContactSchema).optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const employeeRecordV2Schema = z.object({
  id: z.string().trim().min(1),
  schemaVersion: z.literal(2),
  employeeCode: employeeInputShape.employeeCode,
  fingerId: employeeInputShape.fingerId,
  nationalId: employeeInputShape.nationalId,
  taxId: employeeInputShape.taxId,
  taxIdCity: employeeInputShape.taxIdCity,
  bankAccountNumber: employeeInputShape.bankAccountNumber,
  basicSalary: employeeInputShape.basicSalary,
  fullName: employeeInputShape.fullName,
  birthPlace: employeeInputShape.birthPlace,
  birthDate: employeeInputShape.birthDate,
  gender: employeeInputShape.gender,
  religion: employeeInputShape.religion,
  grade: employeeInputShape.grade,
  educationLevel: employeeInputShape.educationLevel,
  educationScore: employeeInputShape.educationScore,
  maritalStatus: employeeInputShape.maritalStatus,
  dependentsCount: employeeInputShape.dependentsCount,
  whatsappNumber: z.string().trim().optional(),
  email: z.string().trim().optional(),
  position: employeeInputShape.position,
  department: employeeInputShape.department,
  employmentStatus: employmentStatusSchema.optional(),
  category: employeeInputShape.category,
  isActive: z.boolean().optional(),
  joinDate: optionalJoinDateSchema,
  employmentStartDate: employmentStartDateSchema.optional(),
  employmentEndDate: optionalEmploymentEndDateSchema,
  referenceNumber: optionalReferenceNumberSchema,
  directSupervisorRoleCode: employeeInputShape.directSupervisorRoleCode,
  directSupervisorPosition: employeeInputShape.directSupervisorPosition,
  directSupervisorEmployeeId: employeeInputShape.directSupervisorEmployeeId,
  directSupervisorEmployeeCode: employeeInputShape.directSupervisorEmployeeCode,
  directSupervisorName: employeeInputShape.directSupervisorName,
  ktpAddress: employeeAddressSchema,
  domicileAddress: employeeDomicileAddressSchema,
  emergencyContacts: z.array(emergencyContactSchema).optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const employeeRecordV3Schema = z.object({
  id: z.string().trim().min(1),
  schemaVersion: z.literal(3),
  employeeCode: employeeInputShape.employeeCode,
  fingerId: employeeInputShape.fingerId,
  nationalId: employeeInputShape.nationalId,
  taxId: employeeInputShape.taxId,
  taxIdCity: employeeInputShape.taxIdCity,
  bankAccountNumber: employeeInputShape.bankAccountNumber,
  basicSalary: employeeInputShape.basicSalary,
  fullName: employeeInputShape.fullName,
  birthPlace: employeeInputShape.birthPlace,
  birthDate: employeeInputShape.birthDate,
  gender: employeeInputShape.gender,
  religion: employeeInputShape.religion,
  grade: employeeInputShape.grade,
  educationLevel: employeeInputShape.educationLevel,
  educationScore: employeeInputShape.educationScore,
  maritalStatus: employeeInputShape.maritalStatus,
  dependentsCount: employeeInputShape.dependentsCount,
  whatsappNumber: employeeInputShape.whatsappNumber,
  email: employeeInputShape.email,
  position: employeeInputShape.position,
  department: employeeInputShape.department,
  employmentStatus: employmentStatusSchema.optional(),
  category: employeeInputShape.category,
  isActive: z.boolean().optional(),
  joinDate: optionalJoinDateSchema,
  employmentStartDate: employmentStartDateSchema.optional(),
  employmentEndDate: optionalEmploymentEndDateSchema,
  referenceNumber: optionalReferenceNumberSchema,
  directSupervisorRoleCode: employeeInputShape.directSupervisorRoleCode,
  directSupervisorPosition: employeeInputShape.directSupervisorPosition,
  directSupervisorEmployeeId: employeeInputShape.directSupervisorEmployeeId,
  directSupervisorEmployeeCode: employeeInputShape.directSupervisorEmployeeCode,
  directSupervisorName: employeeInputShape.directSupervisorName,
  ktpAddress: employeeAddressSchema,
  domicileAddress: employeeDomicileAddressSchema,
  emergencyContacts: employeeInputShape.emergencyContacts,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const employeeRecordV4Schema = employeeInputObjectSchema
  .extend({
    id: z.string().trim().min(1),
    schemaVersion: z.literal(4),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
  })
  .superRefine(validateEmployeeBusinessRules)
  .transform((data) =>
    data.employmentStatus === 'tetap'
      ? { ...data, employmentEndDate: undefined }
      : data,
  );

export const employeeRecordSchema = z.union([
  employeeRecordV4Schema,
  employeeRecordV3Schema,
  employeeRecordV2Schema,
  employeeRecordV1Schema,
]);

export const employeeStorageListSchema = z.array(employeeRecordSchema);

export const employeeStorageMetaSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  updatedAt: isoDateTimeSchema,
  recordCount: z.number().int().min(0),
});

export function isEmployeeActive(
  employee: { isActive?: boolean | null } | null | undefined,
): boolean {
  if (!employee) return false;
  return employee.isActive !== false;
}

export type AddressCoordinates = z.infer<typeof addressCoordinatesSchema>;
export type EmployeeAddress = z.infer<typeof employeeAddressSchema>;
export type EmployeeDomicileAddress = z.infer<typeof employeeDomicileAddressSchema>;
export type EmergencyContact = z.infer<typeof emergencyContactSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeInputSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeInputSchema>;
export type EmployeeRecord = z.infer<typeof employeeRecordSchema>;
export type EmployeeStorageMeta = z.infer<typeof employeeStorageMetaSchema>;
