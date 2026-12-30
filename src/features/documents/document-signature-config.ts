import rawJobRoles from '../../data/json/job-roles.json';
import { loadDefaultJsonEmployees } from '../../data/json/database-karyawan-seed';
import type { DocumentSignatureConfig } from '../../data/schemas/document-detail-schemas';
import {
  isEmployeeActive,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import {
  findRoleByPosition,
  resolveDirectSupervisorForPosition,
} from '../organization/org-hierarchy';
import { formatContractPersonName, PMPI_OFFICIAL_ENTITY } from './hrga-legal-helpers';

type MinimalSignerEmployee = Pick<EmployeeRecord, 'fullName' | 'position' | 'department'> & {
  isActive?: boolean | null;
};

const DEFAULT_JOB_ROLES = (rawJobRoles as { items: JobRole[] }).items ?? [];
let cachedDefaultSeedEmployees: readonly MinimalSignerEmployee[] | null = null;
function getDefaultSeedEmployees(): readonly MinimalSignerEmployee[] {
  if (!cachedDefaultSeedEmployees) {
    cachedDefaultSeedEmployees = loadDefaultJsonEmployees();
  }
  return cachedDefaultSeedEmployees;
}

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

const DEPARTMENT_APPROVER_ROLE_CODE_BY_DEPT: Readonly<Record<string, string>> = {
  DIR: 'DIR-DIR',
  PA: 'DIR-DIR',
  HRGA: 'HRGA-SPV',
  FAT: 'FAT-MGR',
  LOG: 'LOG-MGR',
  IT: 'DIR-DIR',
  OPS: 'OPS-MGR',
  SLS: 'SLS-MGR',
};

const DEPARTMENT_MANAGER_BY_CODE: Readonly<Record<string, string>> = {
  DIR: 'Direktur',
  PA: 'Direktur',
  HRGA: 'HRGA SPV',
  FAT: 'Finance, Accounting & Tax Manager',
  LOG: 'Distribution Logistic Manager',
  IT: 'Direktur',
  OPS: 'Operation Manager',
  SLS: 'Sales Manager',
};

function isManagerLevelTitle(title?: string | null): boolean {
  const clean = (title ?? '').trim().toLowerCase();
  if (!clean) return false;
  return /\b(manager|general\s*manager|director|direktur)\b/.test(clean);
}

function findActiveEmployeeNameForRoleCode(
  roleCode: string,
  roles: readonly JobRole[],
  employees: readonly MinimalSignerEmployee[],
): string {
  const matched = employees.find((emp) => {
    if (!isEmployeeActive(emp)) return false;
    const empRole = findRoleByPosition(roles, emp.position, emp.department);
    if (empRole) return empRole.code === roleCode;
    if (roleCode === 'DIR-DIR') {
      return /^(director|direktur)$/i.test(emp.position.trim());
    }
    if (roleCode === 'HRGA-SPV') {
      return /^(hrga\s*spv|spv\s*hrga)$/i.test(emp.position.trim());
    }
    return false;
  });
  return matched?.fullName?.trim()
    ? formatContractPersonName(matched.fullName)
    : '';
}

export interface ResolvedSignerIdentity {
  roleCode: string;
  title: string;
  name: string;
}

/**
 * Resolves the active HRGA SPV signer (name + title) for Dispensasi "Mengetahui,".
 */
export function resolveHrgaSpvSigner(params?: {
  employees?: readonly MinimalSignerEmployee[];
  roles?: readonly JobRole[];
}): ResolvedSignerIdentity {
  const roles =
    params?.roles && params.roles.length > 0 ? params.roles : DEFAULT_JOB_ROLES;
  const employees =
    params?.employees && params.employees.length > 0
      ? params.employees
      : getDefaultSeedEmployees();
  const resolvedName = findActiveEmployeeNameForRoleCode('HRGA-SPV', roles, employees);
  return {
    roleCode: 'HRGA-SPV',
    title: 'HRGA SPV',
    name: resolvedName || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  };
}

function resolveHierarchyApproverRole(params: {
  department?: string | null;
  position?: string | null;
  roles: readonly JobRole[];
}): JobRole | null {
  const { roles } = params;
  const roleByCode = new Map(roles.map((r) => [r.code, r]));
  const directorRole = roleByCode.get('DIR-DIR') ?? null;
  const hrgaSpvRole = roleByCode.get('HRGA-SPV') ?? null;
  const cleanDept = params.department?.trim() ?? '';
  const cleanPos = params.position?.trim() ?? '';
  const deptCodeFromName = mapDepartmentTextToCode(cleanDept);

  // Exception: all HRGA employees route exclusively to HRGA SPV (not Direktur).
  if (deptCodeFromName === 'HRGA' && hrgaSpvRole) {
    const matchedHrgaRole = cleanPos
      ? findRoleByPosition(roles, cleanPos, cleanDept || undefined)
      : null;
    if (matchedHrgaRole?.code !== 'DIR-DIR') {
      return hrgaSpvRole;
    }
  }

  if (cleanPos) {
    // Manager-level or Director / General Manager always approves up to Direktur
    if (isManagerLevelTitle(cleanPos)) {
      return directorRole;
    }

    const matchedRole = findRoleByPosition(roles, cleanPos, cleanDept || undefined);
    if (matchedRole) {
      if (matchedRole.departmentCode === 'HRGA' && hrgaSpvRole) {
        return hrgaSpvRole;
      }
      if (
        matchedRole.code === 'DIR-DIR' ||
        matchedRole.reportsToRoleCode === 'DIR-DIR' ||
        isManagerLevelTitle(matchedRole.title)
      ) {
        return directorRole;
      }

      const visited = new Set<string>([matchedRole.code]);
      let nextCode = matchedRole.reportsToRoleCode;
      while (nextCode && !visited.has(nextCode)) {
        visited.add(nextCode);
        const parentRole = roleByCode.get(nextCode);
        if (!parentRole) break;
        if (parentRole.code === 'HRGA-SPV' && hrgaSpvRole) {
          return hrgaSpvRole;
        }
        if (parentRole.code === 'DIR-DIR') {
          return directorRole;
        }
        if (isManagerLevelTitle(parentRole.title)) {
          return parentRole;
        }
        nextCode = parentRole.reportsToRoleCode;
      }
      return directorRole;
    }
  }

  if (deptCodeFromName) {
    const roleCode = DEPARTMENT_APPROVER_ROLE_CODE_BY_DEPT[deptCodeFromName];
    if (roleCode) return roleByCode.get(roleCode) ?? directorRole;
  }

  if (cleanPos) {
    const deptCodeFromPos = mapDepartmentTextToCode(cleanPos);
    if (deptCodeFromPos) {
      const roleCode = DEPARTMENT_APPROVER_ROLE_CODE_BY_DEPT[deptCodeFromPos];
      if (roleCode) return roleByCode.get(roleCode) ?? directorRole;
    }
  }

  return null;
}

function mapDepartmentTextToCode(department?: string | null): string | undefined {
  const clean = (department ?? '').trim().toLowerCase();
  if (!clean) return undefined;
  if (/\b(f\.?a\.?t\.?|finance|accounting|account|tax|pajak|akuntansi|keuangan)\b/.test(clean)) {
    return 'FAT';
  }
  if (/\b(hrga|hr|human\s*resource|general\s*affair|legal|recruitment|personalia)\b/.test(clean)) {
    return 'HRGA';
  }
  if (/\b(log|logistic|logistik|distribution|distribusi|warehouse|gudang)\b/.test(clean)) {
    return 'LOG';
  }
  if (/\b(it|information\s*technology|teknologi\s*informasi|sistem)\b/.test(clean)) {
    return 'IT';
  }
  if (/\b(ops|operation|operasional|e-?commerce|taking\s*order|return|retur)\b/.test(clean)) {
    return 'OPS';
  }
  if (/\b(sls|sales|penjualan|modern\s*outlet)\b/.test(clean)) {
    return 'SLS';
  }
  if (/\b(dir|direksi|director|direktur)\b/.test(clean)) {
    return 'DIR';
  }
  if (/\b(pa|personal\s*assistant)\b/.test(clean)) {
    return 'PA';
  }
  return undefined;
}

/**
 * Resolves the leave/permit/dispensation approver (roleCode, position title, and active employee name)
 * following the PMPI approval policy:
 * - HRGA department -> HRGA SPV only
 * - Other departments under a Manager -> that department's Manager (e.g. FAT, LOG, OPS, SLS)
 * - Manager level, Personal Assistant, IT, or roles reporting directly to Direktur -> Direktur
 */
export function resolveDispensasiApprover(params: {
  department?: string | null;
  position?: string | null;
  employees?: readonly MinimalSignerEmployee[];
  roles?: readonly JobRole[];
}): ResolvedSignerIdentity | null {
  const roles =
    params.roles && params.roles.length > 0 ? params.roles : DEFAULT_JOB_ROLES;
  const employees =
    params.employees && params.employees.length > 0
      ? params.employees
      : getDefaultSeedEmployees();

  const targetRole = resolveHierarchyApproverRole({
    department: params.department,
    position: params.position,
    roles,
  });

  if (!targetRole) {
    const deptCode = mapDepartmentTextToCode(params.department) ?? mapDepartmentTextToCode(params.position);
    const fallbackTitle = deptCode ? DEPARTMENT_MANAGER_BY_CODE[deptCode] : undefined;
    if (!fallbackTitle) return null;
    const fallbackCode = deptCode ? DEPARTMENT_APPROVER_ROLE_CODE_BY_DEPT[deptCode] ?? '' : '';
    return {
      roleCode: fallbackCode,
      title: fallbackTitle,
      name: fallbackCode ? findActiveEmployeeNameForRoleCode(fallbackCode, roles, employees) : '',
    };
  }

  return {
    roleCode: targetRole.code,
    title: targetRole.title,
    name: findActiveEmployeeNameForRoleCode(targetRole.code, roles, employees),
  };
}

/**
 * Resolves the department Manager-level / Direktur approval title following the PMPI hierarchy.
 */
export function resolveDepartmentManagerTitle(params: {
  department?: string | null;
  position?: string | null;
  roles?: readonly JobRole[];
}): string | undefined {
  return resolveDispensasiApprover(params)?.title;
}

export type SignatureCityDateAlignment = 'left' | 'center' | 'right';

export function resolveCityDateAlignment(
  signerCount: number,
  explicitAlignment?: SignatureCityDateAlignment,
): SignatureCityDateAlignment {
  if (
    explicitAlignment === 'left' ||
    explicitAlignment === 'center' ||
    explicitAlignment === 'right'
  ) {
    return explicitAlignment;
  }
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
  supportsAdditionalSigners?: boolean;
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
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui',
        approverDescription:
          'Otomatis diisi Manager departemen masing-masing (khusus HRGA ke HRGA SPV). Nonaktifkan untuk tanda tangan tunggal Pemohon di kiri.',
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

    case 'dispensasi-karyawan':
      return {
        supportsSignatureSeekbar: true,
        approverToggleTitle: 'Tanda Tangan Menyetujui (Sesuai Hierarki)',
        approverDescription:
          'Otomatis mengikuti aturan persetujuan: Manager departemen masing-masing (mis. F.A.T Manager), khusus HRGA ke HRGA SPV, atau Direktur untuk level Manager / posisi langsung di bawah Direktur.',
        defaultIncludeApprover: true,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: 'Dept. Manager',
        ackToggleTitle: 'Tanda Tangan Mengetahui (HRGA SPV)',
        ackDescription:
          'Aktifkan untuk menyertakan kolom Mengetahui setelah Menyetujui (bawaan: HRGA SPV beserta namanya).',
        defaultIncludeAck: true,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'HRGA SPV',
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
        columnOrder: 'primary-approver-ack',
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
        columnOrder: 'primary-approver-ack',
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
        columnOrder: 'primary-approver-ack',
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
        columnOrder: 'primary-approver-ack',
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
        columnOrder: 'primary-approver-ack',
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
        columnOrder: 'primary-approver-ack',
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
        columnOrder: 'primary-approver-ack',
      };

    case 'surat-pkwt':
      return {
        supportsSignatureSeekbar: true,
        supportsAdditionalSigners: false,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui Tambahan',
        approverDescription:
          'PKWT hanya ditandatangani oleh Pihak Pertama dan Pihak Kedua.',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: 'Director',
        ackToggleTitle: 'Tanda Tangan Mengetahui / Saksi',
        ackDescription:
          'PKWT hanya ditandatangani oleh Pihak Pertama dan Pihak Kedua.',
        defaultIncludeAck: false,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: 'HRGA Manager',
        columnOrder: 'primary-approver-ack',
        isBilateralContract: true,
      };

    case 'pb-kompensasi':
    case 'surat-phk':
    case 'pb-pengakhiran':
    case 'risalah-bipartite':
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
        columnOrder: 'primary-approver-ack',
        isBilateralContract: true,
      };

    case 'surat-offering':
      return {
        supportsSignatureSeekbar: true,
        supportsAdditionalSigners: false,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui',
        approverDescription:
          'Offering Letter tidak memakai kolom Menyetujui tambahan.',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: '',
        ackToggleTitle: 'Tanda Tangan Mengetahui',
        ackDescription:
          'Offering Letter tidak memakai kolom Mengetahui tambahan.',
        defaultIncludeAck: false,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: '',
        columnOrder: 'primary-approver-ack',
      };

    case 'pakta-integritas':
      return {
        supportsSignatureSeekbar: true,
        supportsAdditionalSigners: false,
        approverToggleTitle: 'Tanda Tangan Atasan / Menyetujui',
        approverDescription:
          'Pakta Integritas tidak memakai kolom Menyetujui tambahan.',
        defaultIncludeApprover: false,
        defaultApproverLabel: 'Menyetujui,',
        defaultApproverTitle: '',
        ackToggleTitle: 'Tanda Tangan Mengetahui',
        ackDescription:
          'Pakta Integritas tidak memakai kolom Mengetahui tambahan.',
        defaultIncludeAck: false,
        defaultAckLabel: 'Mengetahui,',
        defaultAckTitle: '',
        columnOrder: 'primary-approver-ack',
      };

    case 'surat-umum':
    case 'internal-memo':
    case 'surat-pemberitahuan':
    case 'sk-kerja':
    case 'surat-referensi':
    case 'surat-teguran':
    case 'surat-peringatan-hrga':
    case 'surat-pengunduran-diri':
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
  if (defaults.supportsAdditionalSigners === false) {
    return { includeApprover: false, includeAck: false, defaults };
  }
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
    cityDateAlignment: resolveCityDateAlignment(
      columns.length,
      params.signatureConfig?.signatureAlignment,
    ),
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
    alignment: resolveCityDateAlignment(count, signatureConfig?.signatureAlignment),
  };
}
