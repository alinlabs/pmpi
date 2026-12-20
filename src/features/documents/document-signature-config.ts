import rawJobRoles from '../../data/json/job-roles.json';
import type { DocumentSignatureConfig } from '../../data/schemas/document-detail-schemas';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import { resolveDirectSupervisorForPosition } from '../organization/org-hierarchy';
import { formatContractPersonName } from './hrga-legal-helpers';

const DEFAULT_JOB_ROLES = (rawJobRoles as { items: JobRole[] }).items ?? [];

export function resolveDefaultSupervisorPosition(
  employeePosition?: string | null,
): string | undefined {
  const cleanPos = employeePosition?.trim() ?? '';
  if (!cleanPos) return undefined;
  return (
    resolveDirectSupervisorForPosition({
      positionTitle: cleanPos,
      roles: DEFAULT_JOB_ROLES,
    }).supervisorPosition?.trim() || undefined
  );
}

export type SignatureCityDateAlignment = 'left' | 'center' | 'right';

export function resolveCityDateAlignment(
  signerCount: number,
): SignatureCityDateAlignment {
  if (signerCount <= 1) return 'left';
  if (signerCount === 2) return 'center';
  return 'right';
}

export interface DocumentSignatureDefaults {
  supportsSignatureSeekbar: boolean;
  approverToggleTitle: string;
  approverDescription: string;
  defaultIncludeApprover: boolean;
  defaultApproverLabel: string;
  defaultApproverTitle: string;
  ackToggleTitle: string;
  ackDescription: string;
  defaultIncludeAck: boolean;
  defaultAckLabel: string;
  defaultAckTitle: string;
  columnOrder: 'primary-approver-ack' | 'primary-ack-approver';
  isBilateralContract?: boolean;
}

export interface ResolvedSignatureColumn {
  key: 'primary' | 'secondary' | 'approver' | 'ack';
  header: string;
  roleTitle?: string;
  signerName?: string;
}

export function getDocumentSignatureDefaults(
  category: SubmissionCategory,
): DocumentSignatureDefaults {
  switch (category) {
    case 'form-checklist':
      return {
        supportsSignatureSeekbar: false,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui',
        approverDescription: 'Form checklist 4-in-1 tidak memakai blok tanda tangan.',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: '',
        ackToggleTitle: 'Tanda Tangan Mengetahui',
        ackDescription: 'Form checklist 4-in-1 tidak memakai blok tanda tangan.',
        defaultIncludeAck: false,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'HRGA Manager',
        columnOrder: 'primary-approver-ack',
      };

    case 'permohonan-cuti':
    case 'izin-masuk-terlambat':
    case 'izin-keluar':
    case 'izin-sakit':
    case 'izin-tidak-masuk-kerja':
    case 'lupa-absen':
    case 'dispensasi-karyawan':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui',
        approverDescription:
          'Aktifkan untuk menyertakan kolom tanda tangan Atasan / Menyetujui, atau nonaktifkan untuk tanda tangan tunggal Pemohon di kiri.',
        defaultIncludeApprover: true,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: '',
        ackToggleTitle: 'Tanda Tangan Mengetahui',
        ackDescription:
          'Aktifkan bila diperlukan kolom tambahan Mengetahui (misalnya HRGA atau pimpinan unit) beserta nama & jabatannya.',
        defaultIncludeAck: false,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'HRGA Manager',
        columnOrder: 'primary-approver-ack',
      };

    case 'pengajuan-tali-asih':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Penerima / Menyetujui',
        approverDescription:
          'Aktifkan untuk menyertakan kolom Diterima oleh / Menyetujui, atau nonaktifkan untuk 1 penandatangan di kiri.',
        defaultIncludeApprover: true,
        defaultApproverLabel: 'Diterima oleh,',
        defaultApproverTitle: 'Finance, Accounting & Tax Manager',
        ackToggleTitle: 'Tanda Tangan Mengetahui',
        ackDescription:
          'Aktifkan bila perlu menambahkan kolom Mengetahui (misalnya HRGA atau Director).',
        defaultIncludeAck: false,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'Director',
        columnOrder: 'primary-approver-ack',
      };

    case 'surat-perintah':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui',
        approverDescription:
          'Aktifkan untuk menyertakan kolom persetujuan Director / Atasan dan sesuaikan nama atau jabatannya.',
        defaultIncludeApprover: true,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: 'Director',
        ackToggleTitle: 'Tanda Tangan Mengetahui',
        ackDescription:
          'Aktifkan untuk menyertakan kolom Mengetahui HRGA dan sesuaikan nama atau jabatannya.',
        defaultIncludeAck: true,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'HRGA Manager',
        columnOrder: 'primary-ack-approver',
      };

    case 'permohonan-tenaga-kerja':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui',
        approverDescription:
          'Aktifkan untuk menyertakan kolom Menyetujui dan sesuaikan siapa yang menandatangani.',
        defaultIncludeApprover: true,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: 'Director',
        ackToggleTitle: 'Tanda Tangan Memeriksa / Mengetahui',
        ackDescription:
          'Aktifkan untuk menyertakan kolom Memeriksa / Mengetahui HRGA dan sesuaikan pejabatnya.',
        defaultIncludeAck: true,
        defaultAckLabel: 'Memeriksa,',
        defaultAckTitle: 'HRGA Manager',
        columnOrder: 'primary-ack-approver',
      };

    case 'mutasi-demosi':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Atasan / Disetujui',
        approverDescription:
          'Aktifkan untuk menyertakan kolom Disetujui oleh pimpinan / atasan dan sesuaikan nama atau jabatannya.',
        defaultIncludeApprover: true,
        defaultApproverLabel: 'Disetujui,',
        defaultApproverTitle: 'Director',
        ackToggleTitle: 'Tanda Tangan Mengetahui',
        ackDescription:
          'Aktifkan untuk menyertakan kolom Mengetahui dan sesuaikan nama atau jabatannya.',
        defaultIncludeAck: true,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'HRGA Manager',
        columnOrder: 'primary-ack-approver',
      };

    case 'surat-peringatan':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Verifikasi & Disetujui',
        approverDescription:
          'Aktifkan untuk menyertakan kolom Verifikasi & Disetujui atasan dan sesuaikan nama atau jabatannya.',
        defaultIncludeApprover: true,
        defaultApproverLabel: 'Diverifikasi & Disetujui oleh,',
        defaultApproverTitle: 'Dept. Head',
        ackToggleTitle: 'Tanda Tangan Mengetahui',
        ackDescription:
          'Aktifkan untuk menyertakan kolom Mengetahui HRGA dan sesuaikan nama atau jabatannya.',
        defaultIncludeAck: true,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'HRGA Manager',
        columnOrder: 'primary-approver-ack',
      };

    case 'checklist-interview':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui Tambahan',
        approverDescription:
          'Aktifkan untuk menambahkan kolom Menyetujui (misalnya User / Manajemen).',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: 'User / Manajemen',
        ackToggleTitle: 'Tanda Tangan Peninjau / Mengetahui',
        ackDescription:
          'Aktifkan atau sesuaikan kolom Peninjau HRGA / Mengetahui (nonaktifkan jika hanya Interviewer HR).',
        defaultIncludeAck: true,
        defaultAckLabel: 'Diketahui / Ditindaklanjuti Oleh',
        defaultAckTitle: 'HRGA SPV',
        columnOrder: 'primary-ack-approver',
      };

    case 'checklist-daily':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui Tambahan',
        approverDescription:
          'Aktifkan untuk menambahkan kolom persetujuan tambahan (misalnya HRGA Manager / Director).',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: 'HRGA Manager',
        ackToggleTitle: 'Tanda Tangan Peninjau / Mengetahui',
        ackDescription:
          'Aktifkan untuk menyertakan kolom Diperiksa / Diketahui Oleh peninjau HRGA.',
        defaultIncludeAck: true,
        defaultAckLabel: 'Diperiksa / Diketahui Oleh,',
        defaultAckTitle: 'HRGA SPV',
        columnOrder: 'primary-ack-approver',
      };

    case 'notulensi':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Menyetujui Tambahan',
        approverDescription:
          'Aktifkan untuk menambahkan kolom Menyetujui (misalnya HRGA Manager / Director / Dept. Head).',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: 'HRGA Manager',
        ackToggleTitle: 'Tanda Tangan Pimpinan Rapat / Mengetahui',
        ackDescription:
          'Aktifkan untuk menyertakan kolom pengesahan Pimpinan Rapat / Peninjau di samping Notulis.',
        defaultIncludeAck: true,
        defaultAckLabel: 'Pimpinan Rapat / Mengetahui,',
        defaultAckTitle: 'HRGA SPV',
        columnOrder: 'primary-ack-approver',
      };

    case 'daily-report':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Menyetujui Tambahan',
        approverDescription:
          'Aktifkan untuk menambahkan kolom Menyetujui (misalnya HRGA Manager / Director).',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: 'HRGA Manager',
        ackToggleTitle: 'Tanda Tangan Atasan / Peninjau',
        ackDescription:
          'Aktifkan untuk menyertakan kolom Diperiksa / Diketahui Oleh atasan langsung sebagai bukti pelaporan.',
        defaultIncludeAck: true,
        defaultAckLabel: 'Diperiksa / Diketahui Oleh,',
        defaultAckTitle: 'HRGA SPV',
        columnOrder: 'primary-ack-approver',
      };

    case 'surat-pkwt':
    case 'pb-kompensasi':
    case 'surat-phk':
    case 'perjanjian-kerahasiaan':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui Tambahan',
        approverDescription:
          'Aktifkan bila diperlukan kolom tanda tangan Menyetujui tambahan selain Pihak Pertama & Kedua.',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: 'Director',
        ackToggleTitle: 'Tanda Tangan Mengetahui / Saksi',
        ackDescription:
          'Aktifkan bila diperlukan kolom Mengetahui / Saksi pada halaman tanda tangan.',
        defaultIncludeAck: false,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'HRGA Manager',
        columnOrder: 'primary-ack-approver',
        isBilateralContract: true,
      };

    case 'surat-umum':
    case 'internal-memo':
    case 'surat-pemberitahuan':
    case 'surat-offering':
    case 'pakta-integritas':
    case 'sk-kerja':
    case 'surat-referensi':
    case 'surat-teguran':
    case 'surat-peringatan-hrga':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui',
        approverDescription:
          'Aktifkan bila surat ini perlu disertai kolom Menyetujui / Atasan dan sesuaikan nama atau jabatannya.',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: '',
        ackToggleTitle: 'Tanda Tangan Mengetahui',
        ackDescription:
          'Aktifkan bila surat ini perlu disertai kolom Mengetahui dan sesuaikan nama atau jabatannya.',
        defaultIncludeAck: false,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'HRGA Manager',
        columnOrder: 'primary-approver-ack',
      };
  }
}

export function resolveEffectiveSignatureFlags(
  category: SubmissionCategory,
  signatureConfig?: DocumentSignatureConfig,
): {
  includeApprover: boolean;
  includeAck: boolean;
  defaults: DocumentSignatureDefaults;
} {
  const defaults = getDocumentSignatureDefaults(category);
  const includeApprover =
    typeof signatureConfig?.includeApproverSignature === 'boolean'
      ? signatureConfig.includeApproverSignature
      : defaults.defaultIncludeApprover;
  const includeAck =
    typeof signatureConfig?.includeAckSignature === 'boolean'
      ? signatureConfig.includeAckSignature
      : defaults.defaultIncludeAck;

  return { includeApprover, includeAck, defaults };
}

function cleanPersonName(value?: string | null): string | undefined {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return undefined;
  return formatContractPersonName(trimmed) || undefined;
}

export function resolveAdditionalSignatureColumns(params: {
  category: SubmissionCategory;
  signatureConfig?: DocumentSignatureConfig;
  approverFallbackName?: string | null;
  approverFallbackTitle?: string | null;
  ackFallbackName?: string | null;
  ackFallbackTitle?: string | null;
}): {
  includeApprover: boolean;
  includeAck: boolean;
  approverColumn: ResolvedSignatureColumn | null;
  ackColumn: ResolvedSignatureColumn | null;
  orderedAdditionalColumns: ResolvedSignatureColumn[];
  defaults: DocumentSignatureDefaults;
} {
  const { includeApprover, includeAck, defaults } = resolveEffectiveSignatureFlags(
    params.category,
    params.signatureConfig,
  );
  const cfg = params.signatureConfig;

  const approverColumn: ResolvedSignatureColumn | null = includeApprover
    ? {
        key: 'approver',
        header: cfg?.approverLabel?.trim() || defaults.defaultApproverLabel,
        roleTitle:
          cfg?.approverTitle?.trim() ||
          params.approverFallbackTitle?.trim() ||
          defaults.defaultApproverTitle ||
          undefined,
        signerName: cleanPersonName(cfg?.approverName) ?? cleanPersonName(params.approverFallbackName),
      }
    : null;

  const ackColumn: ResolvedSignatureColumn | null = includeAck
    ? {
        key: 'ack',
        header: cfg?.ackLabel?.trim() || defaults.defaultAckLabel,
        roleTitle:
          cfg?.ackTitle?.trim() ||
          params.ackFallbackTitle?.trim() ||
          defaults.defaultAckTitle,
        signerName: cleanPersonName(cfg?.ackName) ?? cleanPersonName(params.ackFallbackName),
      }
    : null;

  const orderedAdditionalColumns: ResolvedSignatureColumn[] = [];
  if (defaults.columnOrder === 'primary-ack-approver') {
    if (ackColumn) orderedAdditionalColumns.push(ackColumn);
    if (approverColumn) orderedAdditionalColumns.push(approverColumn);
  } else {
    if (approverColumn) orderedAdditionalColumns.push(approverColumn);
    if (ackColumn) orderedAdditionalColumns.push(ackColumn);
  }

  return {
    includeApprover,
    includeAck,
    approverColumn,
    ackColumn,
    orderedAdditionalColumns,
    defaults,
  };
}

export function resolveCombinedSignatureColumns(params: {
  category: SubmissionCategory;
  primaryColumns: readonly ResolvedSignatureColumn[];
  signatureConfig?: DocumentSignatureConfig;
  approverFallbackName?: string | null;
  approverFallbackTitle?: string | null;
  ackFallbackName?: string | null;
  ackFallbackTitle?: string | null;
}): {
  columns: ResolvedSignatureColumn[];
  cityDateAlignment: SignatureCityDateAlignment;
} {
  const { orderedAdditionalColumns } = resolveAdditionalSignatureColumns(params);
  const columns = [...params.primaryColumns, ...orderedAdditionalColumns];
  return {
    columns,
    cityDateAlignment: resolveCityDateAlignment(columns.length),
  };
}

export function countPlannedSigners(
  category: SubmissionCategory,
  signatureConfig?: DocumentSignatureConfig,
  isIzinSakitHrOnly = false,
): { count: number; alignment: SignatureCityDateAlignment } {
  if (category === 'form-checklist' || (category === 'izin-sakit' && isIzinSakitHrOnly)) {
    return { count: 0, alignment: 'left' };
  }
  const { includeApprover, includeAck, defaults } = resolveEffectiveSignatureFlags(
    category,
    signatureConfig,
  );
  const baseCount = defaults.isBilateralContract ? 2 : 1;
  const count = baseCount + (includeApprover ? 1 : 0) + (includeAck ? 1 : 0);
  return {
    count,
    alignment: resolveCityDateAlignment(count),
  };
}
