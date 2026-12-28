export type LeaveAbsenceGroup =
  | 'Cuti Tahunan'
  | 'Izin Dibayar (Khusus)'
  | 'Izin Sakit'
  | 'Izin Tidak Masuk Kerja'
  | 'Izin Terlambat'
  | 'Izin Pulang Cepat'
  | 'Izin & Kehadiran'
  | 'Izin Tidak Dibayar';

export interface LeaveCategoryDefinition {
  code: 'CUTI_TAHUNAN' | 'CUTI_PENTING' | 'IZIN_SAKIT' | 'CUTI_KHUSUS';
  title: string;
  shortTitle: string;
  summary: string;
  jpayrollCodes: readonly string[];
  rules: readonly string[];
}

export interface PaidLeaveReasonEntry {
  id: string;
  jpayrollCode: string | null;
  label: string;
  entitlementLabel: string;
  requiredDocument: string;
  note?: string;
}

export interface AbsenceCodeEntry {
  code: string;
  label: string;
  group: LeaveAbsenceGroup;
  description: string;
  paidStatus: 'Dibayar' | 'Potongan Gaji / Tidak Dibayar' | 'Sesuai Ketentuan';
  entitlementLabel?: string;
  requiredDocument?: string;
  documentCategory?: string;
}

export const ANNUAL_LEAVE_RULES = {
  annualQuotaDays: 12,
  grantMonthLabel: 'Januari',
  validityMonths: 18,
  proratedExample:
    'Karyawan bergabung 1 Juli akan memperoleh 6 hari cuti pada bulan Januari tahun berikutnya.',
  validityExample:
    'Cuti yang diperoleh 1 Januari 2022 berlaku 18 bulan dan hangus pada 30 Juni 2023.',
  bullets: [
    'Cuti tahunan diberikan setiap awal tahun pada bulan Januari sebanyak 12 hari.',
    'Karyawan baru yang belum genap 1 tahun masa kerja memperoleh cuti secara proporsional (contoh: bergabung 1 Juli → Januari tahun berikutnya memperoleh 6 hari cuti).',
    'Masa berlaku cuti tahunan adalah 18 bulan sejak cuti diperoleh (contoh: diperoleh 1 Januari 2022 → hangus 30 Juni 2023).',
  ],
} as const;

export const PAID_LEAVE_MECHANISM_STEPS: readonly string[] = [
  'Informasikan rencana izin kepada atasan langsung (user).',
  'Isi Form Permohonan Cuti / Izin Tidak Masuk Kerja (PMPI-HRD-FRM-01-001).',
  'Lakukan input pengajuan pada sistem dan Jpayroll.',
  'Lengkapi dan lampirkan dokumen pendukung yang dibutuhkan (gambar atau PDF).',
];

export const LEAVE_CATEGORY_DEFINITIONS: readonly LeaveCategoryDefinition[] = [
  {
    code: 'CUTI_TAHUNAN',
    title: 'Cuti Tahunan',
    shortTitle: 'Cuti Tahunan (AL)',
    summary:
      'Hak cuti yang diterima karyawan untuk tidak masuk kerja, beristirahat, atau memenuhi kebutuhan pribadinya.',
    jpayrollCodes: ['AL'],
    rules: ANNUAL_LEAVE_RULES.bullets,
  },
  {
    code: 'CUTI_PENTING',
    title: 'Izin yang Dibayar (Izin Khusus)',
    shortTitle: 'Izin Dibayar',
    summary:
      'Izin yang diberikan untuk keperluan khusus karyawan sesuai dengan ketentuan undang-undang.',
    jpayrollCodes: [
      'SL001',
      'SL002',
      'SL003',
      'SL004',
      'SL005',
      'SL006',
      'SL007',
      'SL008',
      'SL009',
      'SL012',
    ],
    rules: [
      'Wajib menginformasikan atasan langsung, mengisi form permohonan cuti/izin, dan input pada sistem serta Jpayroll.',
      'Wajib melampirkan dokumen pendukung sesuai jenis keperluan (dapat diunggah dalam format gambar atau PDF).',
    ],
  },
  {
    code: 'IZIN_SAKIT',
    title: 'Izin Sakit',
    shortTitle: 'Izin Sakit',
    summary: 'Izin yang diberikan kepada karyawan yang sakit.',
    jpayrollCodes: ['OP', 'HOS', 'HOSWA', 'OPWA'],
    rules: [
      'OP: Wajib surat keterangan dokter dari faskes BPJS (pengecualian malam hari dan akhir pekan/weekend).',
      'HOS: Rawat inap (dibayar). HOSWA: Rawat inap kecelakaan kerja. OPWA: Rawat jalan kecelakaan kerja (dibayar penuh).',
    ],
  },
  {
    code: 'CUTI_KHUSUS',
    title: 'Izin yang Tidak Dibayar',
    shortTitle: 'Izin Tidak Dibayar',
    summary:
      'Izin keperluan pribadi karyawan di luar ketentuan undang-undang dan karyawan tidak memiliki saldo cuti.',
    jpayrollCodes: [],
    rules: [
      'Digunakan apabila keperluan di luar izin khusus sesuai undang-undang dan saldo cuti tahunan sudah tidak tersedia.',
      'Wajib mendapatkan persetujuan atasan langsung.',
    ],
  },
];

export const PAID_LEAVE_REASON_CATALOG: readonly PaidLeaveReasonEntry[] = [
  {
    id: 'SL001',
    jpayrollCode: 'SL001',
    label: 'Karyawan Menikah',
    entitlementLabel: '3 hari',
    requiredDocument: 'Surat keterangan menikah',
  },
  {
    id: 'SL002',
    jpayrollCode: 'SL002',
    label: 'Anak Karyawan Menikah',
    entitlementLabel: '2 hari',
    requiredDocument: 'Surat keterangan menikah',
  },
  {
    id: 'SL003',
    jpayrollCode: 'SL003',
    label: 'Pemilu',
    entitlementLabel: 'Sesuai ketentuan',
    requiredDocument: 'Bukti pemungutan suara / keterangan terkait',
  },
  {
    id: 'SL004',
    jpayrollCode: 'SL004',
    label: 'Ibadah Haji',
    entitlementLabel: '40 hari',
    requiredDocument: 'Surat keberangkatan haji',
  },
  {
    id: 'SL005',
    jpayrollCode: 'SL005',
    label: 'Kematian Keluarga Inti',
    entitlementLabel: '2 hari',
    requiredDocument: 'Surat keterangan meninggal',
    note: 'Suami/istri/anak/orang tua/mertua/menantu/saudara kandung.',
  },
  {
    id: 'SL006',
    jpayrollCode: 'SL006',
    label: 'Kematian Keluarga 1 Rumah',
    entitlementLabel: '1 hari',
    requiredDocument: 'Surat keterangan meninggal',
    note: 'Anggota keluarga lain dalam satu rumah selain keluarga inti.',
  },
  {
    id: 'SL007',
    jpayrollCode: 'SL007',
    label: 'Cuti Hamil & Melahirkan',
    entitlementLabel: '45 + 45 hari (90 hari)',
    requiredDocument: 'Surat nikah & surat keterangan melahirkan',
    note: '45 hari pra-persalinan dan 45 hari pasca-persalinan (1,5 bulan sebelum dan sesudah).',
  },
  {
    id: 'SL008',
    jpayrollCode: 'SL008',
    label: 'Perceraian',
    entitlementLabel: '2 hari',
    requiredDocument: 'Surat keterangan / dokumen resmi perceraian',
  },
  {
    id: 'SL009',
    jpayrollCode: 'SL009',
    label: 'Baptis & Khitanan Anak',
    entitlementLabel: '2 hari',
    requiredDocument: 'Surat keterangan khitanan / baptis',
  },
  {
    id: 'SL012',
    jpayrollCode: 'SL012',
    label: 'Rolling / Pending',
    entitlementLabel: 'Sesuai jadwal',
    requiredDocument: 'Keterangan jadwal dari atasan / HRGA',
  },
];

export const ABSENCE_CODE_CATALOG: readonly AbsenceCodeEntry[] = [
  {
    code: 'AL',
    label: 'Annual Leave (Cuti Tahunan)',
    group: 'Cuti Tahunan',
    description:
      'Hak cuti tahunan 12 hari setiap Januari (proporsional bagi karyawan baru < 1 tahun, berlaku 18 bulan).',
    paidStatus: 'Dibayar',
    entitlementLabel: '12 hari / tahun',
    requiredDocument: 'Form Permohonan Cuti (PMPI-HRD-FRM-01-001)',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL001',
    label: 'Karyawan Menikah',
    group: 'Izin Dibayar (Khusus)',
    description: 'Izin khusus dibayar untuk pernikahan karyawan.',
    paidStatus: 'Dibayar',
    entitlementLabel: '3 hari',
    requiredDocument: 'Surat keterangan menikah',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL002',
    label: 'Anak Karyawan Menikah',
    group: 'Izin Dibayar (Khusus)',
    description: 'Izin khusus dibayar untuk pernikahan anak karyawan.',
    paidStatus: 'Dibayar',
    entitlementLabel: '2 hari',
    requiredDocument: 'Surat keterangan menikah',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL003',
    label: 'Pemilu',
    group: 'Izin Dibayar (Khusus)',
    description: 'Izin khusus pelaksanaan pemilihan umum (Pemilu).',
    paidStatus: 'Dibayar',
    entitlementLabel: 'Sesuai ketentuan',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL004',
    label: 'Ibadah Haji',
    group: 'Izin Dibayar (Khusus)',
    description: 'Menjalankan dan menunaikan ibadah haji.',
    paidStatus: 'Dibayar',
    entitlementLabel: '40 hari',
    requiredDocument: 'Surat keberangkatan haji',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL005',
    label: 'Kematian Keluarga Inti',
    group: 'Izin Dibayar (Khusus)',
    description:
      'Kematian suami/istri/anak/orang tua/mertua/menantu/saudara kandung.',
    paidStatus: 'Dibayar',
    entitlementLabel: '2 hari',
    requiredDocument: 'Surat keterangan meninggal',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL006',
    label: 'Kematian Keluarga 1 Rumah',
    group: 'Izin Dibayar (Khusus)',
    description: 'Kematian anggota keluarga lain dalam satu rumah selain keluarga inti.',
    paidStatus: 'Dibayar',
    entitlementLabel: '1 hari',
    requiredDocument: 'Surat keterangan meninggal',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL007',
    label: 'Cuti Hamil & Melahirkan',
    group: 'Izin Dibayar (Khusus)',
    description: '45 hari pra-persalinan dan 45 hari pasca-persalinan (1,5 bulan sebelum dan sesudah).',
    paidStatus: 'Dibayar',
    entitlementLabel: '45 + 45 hari (90 hari)',
    requiredDocument: 'Surat nikah & surat keterangan melahirkan',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL008',
    label: 'Perceraian',
    group: 'Izin Dibayar (Khusus)',
    description: 'Izin khusus untuk pengurusan perceraian.',
    paidStatus: 'Dibayar',
    entitlementLabel: '2 hari',
    requiredDocument: 'Surat keterangan / dokumen resmi perceraian',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL009',
    label: 'Baptis & Khitanan Anak',
    group: 'Izin Dibayar (Khusus)',
    description: 'Pembaptisan anak atau khitanan anak karyawan.',
    paidStatus: 'Dibayar',
    entitlementLabel: '2 hari',
    requiredDocument: 'Surat keterangan khitanan / baptis',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'SL012',
    label: 'Rolling / Pending',
    group: 'Izin Dibayar (Khusus)',
    description: 'Status rolling atau pending jadwal cuti/izin.',
    paidStatus: 'Sesuai Ketentuan',
    entitlementLabel: 'Sesuai jadwal',
    documentCategory: 'permohonan-cuti',
  },
  {
    code: 'OP',
    label: 'Sakit dengan Surat Dokter',
    group: 'Izin Sakit',
    description:
      'Pengajuan sakit dengan surat keterangan dokter. Wajib dari dokter faskes BPJS (pengecualian malam hari & weekend).',
    paidStatus: 'Dibayar',
    requiredDocument: 'Surat keterangan dokter faskes BPJS',
    documentCategory: 'izin-sakit',
  },
  {
    code: 'HOS',
    label: 'Rawat Inap',
    group: 'Izin Sakit',
    description: 'Izin sakit karena rawat inap di rumah sakit / fasilitas kesehatan (dibayar).',
    paidStatus: 'Dibayar',
    requiredDocument: 'Surat keterangan rawat inap',
    documentCategory: 'izin-sakit',
  },
  {
    code: 'HOSWA',
    label: 'Rawat Inap Kecelakaan Kerja',
    group: 'Izin Sakit',
    description: 'Perawatan inap akibat kecelakaan kerja.',
    paidStatus: 'Dibayar',
    requiredDocument: 'Surat keterangan rumah sakit & laporan kecelakaan kerja',
    documentCategory: 'izin-sakit',
  },
  {
    code: 'OPWA',
    label: 'Rawat Jalan Kecelakaan Kerja',
    group: 'Izin Sakit',
    description: 'Perawatan jalan akibat kecelakaan kerja (dibayar penuh).',
    paidStatus: 'Dibayar',
    requiredDocument: 'Surat keterangan dokter / bukti kunjungan rawat jalan',
    documentCategory: 'izin-sakit',
  },
  {
    code: 'FD',
    label: 'Izin Tidak Masuk Kerja / Sakit Tanpa Surat Dokter',
    group: 'Izin Tidak Masuk Kerja',
    description:
      'Izin tidak masuk kerja (termasuk pengajuan sakit tanpa surat dokter) dengan potongan gaji.',
    paidStatus: 'Potongan Gaji / Tidak Dibayar',
    requiredDocument: 'Form Izin Tidak Masuk Kerja',
    documentCategory: 'izin-tidak-masuk-kerja',
  },
  {
    code: 'LT',
    label: 'Late (Terlambat)',
    group: 'Izin Terlambat',
    description: 'Catatan keterlambatan hadir melewati jam masuk kerja.',
    paidStatus: 'Sesuai Ketentuan',
    requiredDocument: 'Form Izin Masuk Terlambat',
    documentCategory: 'izin-masuk-terlambat',
  },
  {
    code: 'PLT',
    label: 'Izin Terlambat (Permit Late)',
    group: 'Izin Terlambat',
    description: 'Permohonan izin resmi datang terlambat dengan persetujuan atasan.',
    paidStatus: 'Sesuai Ketentuan',
    requiredDocument: 'Form Izin Masuk Terlambat',
    documentCategory: 'izin-masuk-terlambat',
  },
  {
    code: 'LE',
    label: 'Leave Early (Pulang Lebih Cepat)',
    group: 'Izin Pulang Cepat',
    description: 'Catatan pulang lebih cepat dari jam kerja operasional.',
    paidStatus: 'Sesuai Ketentuan',
    requiredDocument: 'Form Izin Keluar / Pulang Cepat',
    documentCategory: 'izin-keluar',
  },
  {
    code: 'PLE',
    label: 'Izin Pulang Lebih Cepat',
    group: 'Izin Pulang Cepat',
    description: 'Permohonan izin resmi pulang lebih cepat sebelum jam berakhir.',
    paidStatus: 'Sesuai Ketentuan',
    requiredDocument: 'Form Izin Keluar / Pulang Cepat',
    documentCategory: 'izin-keluar',
  },
  {
    code: 'ICC',
    label: 'Tidak Absen Masuk/Pulang atau Setengah Hari',
    group: 'Izin & Kehadiran',
    description: 'Tidak melakukan absensi masuk/pulang atau bekerja setengah hari.',
    paidStatus: 'Sesuai Ketentuan',
    requiredDocument: 'Form Lupa Absen / Dispensasi Karyawan',
    documentCategory: 'lupa-absen',
  },
];

export const ABSENCE_CODES_BY_DOCUMENT_CATEGORY: Readonly<
  Record<string, readonly string[]>
> = {
  'permohonan-cuti': [
    'AL',
    'SL001',
    'SL002',
    'SL003',
    'SL004',
    'SL005',
    'SL006',
    'SL007',
    'SL008',
    'SL009',
    'SL012',
  ],
  'izin-sakit': ['OP', 'HOS', 'HOSWA', 'OPWA'],
  'izin-tidak-masuk-kerja': ['FD'],
  'izin-masuk-terlambat': ['LT', 'PLT'],
  'izin-keluar': ['LE', 'PLE'],
};

export function getAbsenceCodesForCategory(
  category: string,
): readonly AbsenceCodeEntry[] {
  const allowed = ABSENCE_CODES_BY_DOCUMENT_CATEGORY[category];
  if (!allowed || allowed.length === 0) return [];
  const byCode = new Map(
    ABSENCE_CODE_CATALOG.map((entry) => [entry.code.toUpperCase(), entry]),
  );
  const result: AbsenceCodeEntry[] = [];
  for (const code of allowed) {
    const entry = byCode.get(code.toUpperCase());
    if (entry) result.push(entry);
  }
  return result;
}

export function findPaidLeaveReasonById(
  id?: string | null,
): PaidLeaveReasonEntry | null {
  const clean = id?.trim().toUpperCase() ?? '';
  if (!clean) return null;
  return (
    PAID_LEAVE_REASON_CATALOG.find(
      (entry) =>
        entry.id.toUpperCase() === clean ||
        (entry.jpayrollCode && entry.jpayrollCode.toUpperCase() === clean),
    ) ?? null
  );
}

export function findAbsenceCodeEntry(
  code?: string | null,
): AbsenceCodeEntry | null {
  const clean = code?.trim().toUpperCase() ?? '';
  if (!clean) return null;
  return (
    ABSENCE_CODE_CATALOG.find((entry) => entry.code.toUpperCase() === clean) ?? null
  );
}

export function formatLeaveAbsenceCodeLabel(code?: string | null): string {
  const clean = code?.trim() ?? '';
  if (!clean) return '';
  const paidReason = findPaidLeaveReasonById(clean);
  if (paidReason) {
    return paidReason.jpayrollCode
      ? `${paidReason.jpayrollCode} — ${paidReason.label}`
      : paidReason.label;
  }
  const entry = findAbsenceCodeEntry(clean);
  if (entry) {
    return `${entry.code} — ${entry.label}`;
  }
  return clean;
}

export interface AbsencePickerOption {
  value: string;
  label: string;
  subtitle: string;
  trailingText: string;
  showTrailingInTrigger: true;
  preserveFullLabel: true;
  group: string;
  keywords: string;
}

const ABSENCE_EXTRA_KEYWORDS: Readonly<Record<string, string>> = {
  AL: 'cuti tahunan annual leave istirahat pribadi',
  SL001: 'menikah nikah pernikahan karyawan kawin',
  SL002: 'anak menikah nikah pernikahan anak',
  SL003: 'pemilu pilihan umum coblos',
  SL004: 'haji ibadah berangkat tanah suci',
  SL005: 'kematian meninggal duka suami istri anak orang tua mertua menantu saudara kandung',
  SL006: 'kematian meninggal duka anggota keluarga 1 rumah serumah',
  SL007: 'hamil melahirkan persalinan pra pasca 1.5 bulan',
  SL008: 'perceraian cerai',
  SL009: 'baptis anak baptis khitan khitanan sunat',
  SL012: 'rolling pending jadwal',
  OP: 'sakit surat dokter bpjs faskes rawat jalan',
  HOS: 'sakit rawat inap opname rumah sakit',
  HOSWA: 'sakit rawat inap opname kecelakaan kerja',
  OPWA: 'sakit rawat jalan kecelakaan kerja',
  FD: 'tidak masuk kerja tanpa surat dokter potong gaji alpha',
  LT: 'terlambat late datang telat',
  PLT: 'izin terlambat permit late telat',
  LE: 'pulang lebih cepat leave early awal',
  PLE: 'izin pulang lebih cepat awal',
  ICC: 'lupa absen tidak absen masuk pulang setengah hari dispensasi',
};

function formatEntitlementSubtitle(entitlementLabel: string): string {
  const trimmed = entitlementLabel.trim();
  if (!trimmed) return '';
  if (!/^\d/.test(trimmed)) return trimmed;
  const formatted = trimmed
    .replace(/\bhari\b/gi, 'Hari')
    .replace(/\btahun\b/gi, 'Tahun');
  return `Maks. ${formatted}`;
}

/**
 * Builds searchable combobox options (bold label, small subtitle below, plain UI-font code right)
 * strictly scoped to the Jpayroll codes assigned to the given document category.
 */
export function buildAbsencePickerOptions(category: string): AbsencePickerOption[] {
  return getAbsenceCodesForCategory(category).map((entry) => {
    const subtitle = entry.entitlementLabel
      ? formatEntitlementSubtitle(entry.entitlementLabel)
      : entry.paidStatus;
    return {
      value: entry.code,
      label: entry.label,
      subtitle,
      trailingText: entry.code,
      showTrailingInTrigger: true,
      preserveFullLabel: true,
      group: entry.group,
      keywords: [
        entry.code,
        entry.label,
        entry.group,
        subtitle,
        entry.description,
        entry.requiredDocument ?? '',
        ABSENCE_EXTRA_KEYWORDS[entry.code] ?? '',
      ]
        .filter(Boolean)
        .join(' '),
    };
  });
}

export interface AbsenceAutoFillPatch {
  leaveAbsenceCode: string;
  typeCode?: string;
  leaveDayUnit?: 'hk' | 'k';
  hasDoctorNote?: boolean;
  isInpatient?: boolean;
}

/**
 * Resolves automatic form field updates when a user chooses a Jpayroll absence code
 * from the searchable picker for the specified document category.
 */
export function resolveAutoFillForAbsenceCode(
  category: string,
  rawCode: string,
): AbsenceAutoFillPatch {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { leaveAbsenceCode: '' };
  }

  if (category === 'permohonan-cuti') {
    if (code === 'AL') {
      return {
        leaveAbsenceCode: 'AL',
        typeCode: 'CUTI_TAHUNAN',
        leaveDayUnit: 'hk',
      };
    }
    if (findPaidLeaveReasonById(code)) {
      return {
        leaveAbsenceCode: code,
        typeCode: 'CUTI_PENTING',
      };
    }
    return { leaveAbsenceCode: code };
  }

  if (category === 'izin-sakit') {
    if (code === 'HOS' || code === 'HOSWA') {
      return {
        leaveAbsenceCode: code,
        typeCode: 'SAKIT_RAWAT_INAP',
        hasDoctorNote: true,
        isInpatient: true,
      };
    }
    if (code === 'OP' || code === 'OPWA') {
      return {
        leaveAbsenceCode: code,
        typeCode: 'SAKIT_SURAT_DOKTER',
        hasDoctorNote: true,
        isInpatient: false,
      };
    }
    return { leaveAbsenceCode: code };
  }

  if (category === 'izin-keluar') {
    if (code === 'LE' || code === 'PLE') {
      return {
        leaveAbsenceCode: code,
        typeCode: 'PULANG_AWAL',
      };
    }
    return { leaveAbsenceCode: code };
  }

  if (category === 'izin-tidak-masuk-kerja') {
    return { leaveAbsenceCode: 'FD' };
  }

  return { leaveAbsenceCode: code };
}

const PAID_LEAVE_MAX_DAYS: Readonly<Record<string, number>> = {
  SL001: 3,
  SL002: 2,
  SL004: 40,
  SL005: 2,
  SL006: 1,
  SL007: 90,
  SL008: 2,
  SL009: 2,
};

/**
 * Returns the maximum paid day entitlement for a Jpayroll special leave code (SL001-SL012),
 * or null when no fixed numeric cap applies (e.g. Pemilu SL003, Rolling SL012).
 */
export function getPaidLeaveEntitlementDays(code?: string | null): number | null {
  const clean = code?.trim().toUpperCase() ?? '';
  if (!clean) return null;
  return Object.prototype.hasOwnProperty.call(PAID_LEAVE_MAX_DAYS, clean)
    ? PAID_LEAVE_MAX_DAYS[clean]
    : null;
}

export function parseNonNegativeLeaveNumber(raw?: string | null): number | null {
  const clean = raw?.trim().replace(',', '.') ?? '';
  if (!clean) return null;
  const parsed = Number(clean);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.floor(parsed);
}

export interface LeavePaidUnpaidSplitInput {
  typeCode?: string | null;
  absenceCode?: string | null;
  requestedDays: number;
  leaveRemainingDays?: string | null;
  dates?: readonly string[];
}

export interface LeavePaidUnpaidSplitResult {
  isAnnual: boolean;
  isPaidSpecial: boolean;
  isLegacyUnpaid: boolean;
  requestedDays: number;
  entitlementDays: number | null;
  paidDays: number;
  unpaidDays: number;
  hasUnpaidExcess: boolean;
  paidDates: string[];
  unpaidDates: string[];
}

/**
 * Automatically splits requested leave days into paid (annual / special paid leave)
 * and unpaid (excess beyond entitlement or remaining annual leave balance).
 * Example: SL009 (max 2 days) with 3 requested days -> 2 paidDays + 1 unpaidDays.
 */
export function calculateLeavePaidUnpaidSplit(
  input: LeavePaidUnpaidSplitInput,
): LeavePaidUnpaidSplitResult {
  const upperType = (input.typeCode ?? '').trim().toUpperCase();
  const upperCode = (input.absenceCode ?? '').trim().toUpperCase();
  const requestedDays =
    Number.isFinite(input.requestedDays) && input.requestedDays > 0
      ? Math.floor(input.requestedDays)
      : 0;
  const sortedDates = [...(input.dates ?? [])].filter(Boolean).sort();

  const isAnnual =
    upperCode === 'AL' ||
    ((upperType === 'CUTI_TAHUNAN' || upperType === 'CUTI-TAHUNAN') &&
      !findPaidLeaveReasonById(upperCode));
  const isPaidSpecial =
    Boolean(findPaidLeaveReasonById(upperCode)) ||
    (!isAnnual && upperType === 'CUTI_PENTING');
  const isLegacyUnpaid = !isAnnual && !isPaidSpecial && upperType === 'CUTI_KHUSUS';

  let entitlementDays: number | null = null;
  if (isAnnual) {
    entitlementDays = parseNonNegativeLeaveNumber(input.leaveRemainingDays);
  } else if (isPaidSpecial) {
    entitlementDays = getPaidLeaveEntitlementDays(upperCode);
  } else if (isLegacyUnpaid) {
    entitlementDays = 0;
  }

  let paidDays = requestedDays;
  let unpaidDays = 0;

  if (isLegacyUnpaid) {
    paidDays = 0;
    unpaidDays = requestedDays;
  } else if (entitlementDays !== null) {
    paidDays = Math.min(requestedDays, Math.max(0, entitlementDays));
    unpaidDays = Math.max(0, requestedDays - paidDays);
  }

  const canSplitDates = sortedDates.length > 0 && sortedDates.length === requestedDays;
  const shouldCapPaidDates =
    sortedDates.length > 0 && (isPaidSpecial || unpaidDays > 0);
  const paidDates = canSplitDates
    ? sortedDates.slice(0, paidDays)
    : shouldCapPaidDates
      ? paidDays > 0
        ? sortedDates.slice(0, paidDays)
        : []
      : unpaidDays === 0
        ? sortedDates
        : [];
  const unpaidDates = canSplitDates
    ? sortedDates.slice(paidDays)
    : shouldCapPaidDates
      ? unpaidDays > 0
        ? sortedDates.slice(paidDays, paidDays + unpaidDays)
        : []
      : paidDays === 0
        ? sortedDates
        : [];

  return {
    isAnnual,
    isPaidSpecial,
    isLegacyUnpaid,
    requestedDays,
    entitlementDays,
    paidDays,
    unpaidDays,
    hasUnpaidExcess: (isAnnual || isPaidSpecial) && unpaidDays > 0,
    paidDates,
    unpaidDates,
  };
}

/**
 * Calculates prorated annual leave days granted in January of the following year
 * for a new employee who joined mid-year (e.g. 2026-07-01 -> 6 days).
 */
export function calculateProratedAnnualLeave(joinDateIso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(joinDateIso.trim());
  if (!match) return 0;
  const month = Number(match[2]);
  if (!Number.isInteger(month) || month < 1 || month > 12) return 0;
  // Months worked from join month through December inclusive
  const monthsWorked = 13 - month;
  return Math.max(0, Math.min(ANNUAL_LEAVE_RULES.annualQuotaDays, monthsWorked));
}

/**
 * Computes the 18-month expiration date for annual leave granted on YYYY-MM-DD.
 * Example: '2022-01-01' -> '2023-06-30'.
 */
export function calculateAnnualLeaveExpiryDate(grantDateIso: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(grantDateIso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1 + ANNUAL_LEAVE_RULES.validityMonths, day - 1));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
