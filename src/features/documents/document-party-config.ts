import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import {
  formatDocumentEmployeeNumber,
  type EmployeeSelectOption,
} from './document-employee-resolver';
import {
  findMatchingEmployeeByCodeOrName,
  PMPI_OFFICIAL_ENTITY,
} from './hrga-legal-helpers';
import { formatContractPersonName } from '../employees/employee-proper-case';

export type OfficialPartyMode =
  | 'none'
  | 'representative'
  | 'signer'
  | 'issuer'
  | 'requester'
  | 'interview-dual';

export interface DocumentPartyConfig {
  mode: OfficialPartyMode;
  cardTitle: string;
  targetLabel: string;
  officialLabel: string;
  officialPlaceholder: string;
  officialRequired: boolean;
  defaultOfficialName: string;
  defaultOfficialTitle: string;
  defaultOfficialDepartment: string;
  defaultOfficialEmployeeNumber: string;
}

export interface OfficialPartySnapshot {
  employeeNumber: string;
  name: string;
  title: string;
  department: string;
  isDefaultApplied: boolean;
}

const DEFAULT_HRGA_OFFICIAL = {
  employeeNumber: PMPI_OFFICIAL_ENTITY.defaultHrgaSignerEmployeeNumber,
  name: PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  title: PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle,
  department: 'HRGA',
} as const;

const DEFAULT_DIRECTOR_OFFICIAL = {
  employeeNumber: '',
  name: PMPI_OFFICIAL_ENTITY.defaultDirectorSignerName,
  title: PMPI_OFFICIAL_ENTITY.defaultDirectorSignerTitle,
  department: 'Direksi',
} as const;

export function getDocumentPartyConfig(
  category: SubmissionCategory,
): DocumentPartyConfig {
  switch (category) {
    case 'surat-teguran':
      return {
        mode: 'representative',
        cardTitle: 'Tertuju & Pengirim',
        targetLabel: 'Tertuju',
        officialLabel: 'Pembuat',
        officialPlaceholder: 'Pilih pejabat...',
        officialRequired: false,
        defaultOfficialName: DEFAULT_HRGA_OFFICIAL.name,
        defaultOfficialTitle: DEFAULT_HRGA_OFFICIAL.title,
        defaultOfficialDepartment: DEFAULT_HRGA_OFFICIAL.department,
        defaultOfficialEmployeeNumber: DEFAULT_HRGA_OFFICIAL.employeeNumber,
      };
    case 'surat-peringatan-hrga':
      return {
        mode: 'issuer',
        cardTitle: 'Penerima SP & Pembuat (Dibuat oleh)',
        targetLabel: 'Saudara/Saudari (Penerima SP)',
        officialLabel: 'Dibuat oleh (Pembuat SP)',
        officialPlaceholder: 'Pilih atasan / pejabat pembuat SP...',
        officialRequired: false,
        defaultOfficialName: '',
        defaultOfficialTitle: '',
        defaultOfficialDepartment: '',
        defaultOfficialEmployeeNumber: '',
      };
    case 'surat-umum':
    case 'internal-memo':
    case 'surat-pemberitahuan':
      return {
        mode: 'representative',
        cardTitle: 'Tertuju & Pengirim',
        targetLabel: 'Tertuju / PIC Terkait',
        officialLabel: 'Pembuat',
        officialPlaceholder: 'Pilih pejabat...',
        officialRequired: false,
        defaultOfficialName: DEFAULT_HRGA_OFFICIAL.name,
        defaultOfficialTitle: DEFAULT_HRGA_OFFICIAL.title,
        defaultOfficialDepartment: DEFAULT_HRGA_OFFICIAL.department,
        defaultOfficialEmployeeNumber: DEFAULT_HRGA_OFFICIAL.employeeNumber,
      };
    case 'sk-kerja':
    case 'surat-referensi':
      return {
        mode: 'representative',
        cardTitle: 'Tertuju & Pengirim',
        targetLabel: 'Tertuju',
        officialLabel: 'Pembuat',
        officialPlaceholder: 'Pilih pejabat...',
        officialRequired: false,
        defaultOfficialName: DEFAULT_HRGA_OFFICIAL.name,
        defaultOfficialTitle: DEFAULT_HRGA_OFFICIAL.title,
        defaultOfficialDepartment: DEFAULT_HRGA_OFFICIAL.department,
        defaultOfficialEmployeeNumber: DEFAULT_HRGA_OFFICIAL.employeeNumber,
      };
    case 'surat-pkwt':
      return {
        mode: 'representative',
        cardTitle: 'Nama Pekerja / Kandidat',
        targetLabel: 'Nama Pekerja / Kandidat',
        officialLabel: 'Pejabat Pihak Pertama',
        officialPlaceholder: 'Pilih pejabat...',
        officialRequired: false,
        defaultOfficialName: DEFAULT_HRGA_OFFICIAL.name,
        defaultOfficialTitle: DEFAULT_HRGA_OFFICIAL.title,
        defaultOfficialDepartment: DEFAULT_HRGA_OFFICIAL.department,
        defaultOfficialEmployeeNumber: DEFAULT_HRGA_OFFICIAL.employeeNumber,
      };
    case 'pb-kompensasi':
    case 'surat-phk':
    case 'pb-pengakhiran':
    case 'risalah-bipartite':
    case 'perjanjian-kerahasiaan':
      return {
        mode: 'representative',
        cardTitle: 'Karyawan & Pihak Pertama',
        targetLabel: 'Karyawan (Pihak Kedua)',
        officialLabel: 'Pejabat Pihak Pertama',
        officialPlaceholder: 'Pilih pejabat...',
        officialRequired: false,
        defaultOfficialName: DEFAULT_HRGA_OFFICIAL.name,
        defaultOfficialTitle: DEFAULT_HRGA_OFFICIAL.title,
        defaultOfficialDepartment: DEFAULT_HRGA_OFFICIAL.department,
        defaultOfficialEmployeeNumber: DEFAULT_HRGA_OFFICIAL.employeeNumber,
      };
    case 'surat-offering':
      return {
        mode: 'signer',
        cardTitle: 'Identitas Kandidat',
        targetLabel: 'Nama Lengkap Kandidat',
        officialLabel: 'Pembuat / Penandatangan',
        officialPlaceholder: 'Pilih penandatangan...',
        officialRequired: false,
        defaultOfficialName: DEFAULT_DIRECTOR_OFFICIAL.name,
        defaultOfficialTitle: DEFAULT_DIRECTOR_OFFICIAL.title,
        defaultOfficialDepartment: DEFAULT_DIRECTOR_OFFICIAL.department,
        defaultOfficialEmployeeNumber: DEFAULT_DIRECTOR_OFFICIAL.employeeNumber,
      };
    case 'surat-perintah':
      return {
        mode: 'issuer',
        cardTitle: 'Tertuju & Pemberi Perintah',
        targetLabel: 'Tertuju',
        officialLabel: 'Pemberi Perintah',
        officialPlaceholder: 'Pilih pemberi perintah...',
        officialRequired: true,
        defaultOfficialName: '',
        defaultOfficialTitle: '',
        defaultOfficialDepartment: '',
        defaultOfficialEmployeeNumber: '',
      };
    case 'surat-peringatan':
      return {
        mode: 'none',
        cardTitle: 'Data Karyawan Tertuju',
        targetLabel: 'Tertuju',
        officialLabel: '',
        officialPlaceholder: '',
        officialRequired: false,
        defaultOfficialName: '',
        defaultOfficialTitle: '',
        defaultOfficialDepartment: '',
        defaultOfficialEmployeeNumber: '',
      };
    case 'checklist-interview':
      return {
        mode: 'interview-dual',
        cardTitle: 'Kandidat & Pejabat HR',
        targetLabel: 'Nama Lengkap Kandidat',
        officialLabel: 'Pejabat HR',
        officialPlaceholder: '',
        officialRequired: false,
        defaultOfficialName: '',
        defaultOfficialTitle: '',
        defaultOfficialDepartment: '',
        defaultOfficialEmployeeNumber: '',
      };
    case 'checklist-daily':
      return {
        mode: 'representative',
        cardTitle: 'Pelaksana HRD & Peninjau HRGA',
        targetLabel: 'Pelaksana / PIC HRD',
        officialLabel: 'Diperiksa / Diketahui Oleh',
        officialPlaceholder: 'Pilih peninjau...',
        officialRequired: false,
        defaultOfficialName: DEFAULT_HRGA_OFFICIAL.name,
        defaultOfficialTitle: DEFAULT_HRGA_OFFICIAL.title,
        defaultOfficialDepartment: DEFAULT_HRGA_OFFICIAL.department,
        defaultOfficialEmployeeNumber: DEFAULT_HRGA_OFFICIAL.employeeNumber,
      };
    case 'notulensi':
      return {
        mode: 'representative',
        cardTitle: 'Notulis / Pembuat & Pimpinan / Peninjau',
        targetLabel: 'Notulis / Pembuat Catatan',
        officialLabel: 'Pimpinan Rapat / Peninjau',
        officialPlaceholder: 'Pilih pimpinan / peninjau...',
        officialRequired: false,
        defaultOfficialName: DEFAULT_HRGA_OFFICIAL.name,
        defaultOfficialTitle: DEFAULT_HRGA_OFFICIAL.title,
        defaultOfficialDepartment: DEFAULT_HRGA_OFFICIAL.department,
        defaultOfficialEmployeeNumber: DEFAULT_HRGA_OFFICIAL.employeeNumber,
      };
    case 'daily-report':
      return {
        mode: 'representative',
        cardTitle: 'Pelaksana HRD & Atasan / Peninjau',
        targetLabel: 'Pelaksana / Pelapor HRD',
        officialLabel: 'Dilaporkan Kepada (Atasan / Peninjau)',
        officialPlaceholder: 'Pilih atasan / peninjau...',
        officialRequired: false,
        defaultOfficialName: DEFAULT_HRGA_OFFICIAL.name,
        defaultOfficialTitle: DEFAULT_HRGA_OFFICIAL.title,
        defaultOfficialDepartment: DEFAULT_HRGA_OFFICIAL.department,
        defaultOfficialEmployeeNumber: DEFAULT_HRGA_OFFICIAL.employeeNumber,
      };
    case 'permohonan-tenaga-kerja':
      return {
        mode: 'none',
        cardTitle: 'Data Pemohon / Kepala Unit',
        targetLabel: 'Nama Pemohon',
        officialLabel: '',
        officialPlaceholder: '',
        officialRequired: false,
        defaultOfficialName: '',
        defaultOfficialTitle: '',
        defaultOfficialDepartment: '',
        defaultOfficialEmployeeNumber: '',
      };
    default:
      return {
        mode: 'none',
        cardTitle: 'Data Karyawan',
        targetLabel: 'Nama Karyawan',
        officialLabel: '',
        officialPlaceholder: '',
        officialRequired: false,
        defaultOfficialName: '',
        defaultOfficialTitle: '',
        defaultOfficialDepartment: '',
        defaultOfficialEmployeeNumber: '',
      };
  }
}

export function extractOfficialFieldsFromRecord(
  record: SubmissionRequest | null | undefined,
): { employeeNumber: string; name: string; title: string } {
  if (!record) {
    return { employeeNumber: '', name: '', title: '' };
  }

  switch (record.category) {
    case 'surat-teguran':
      return {
        employeeNumber: record.details.representativeEmployeeNumber ?? '',
        name: formatContractPersonName(record.details.representativeName ?? ''),
        title: record.details.representativeTitle ?? '',
      };
    case 'surat-pkwt':
    case 'pb-kompensasi':
    case 'surat-phk':
    case 'pb-pengakhiran':
    case 'risalah-bipartite':
    case 'sk-kerja':
    case 'surat-referensi':
    case 'perjanjian-kerahasiaan':
    case 'surat-umum':
    case 'internal-memo':
    case 'surat-pemberitahuan':
    case 'checklist-interview':
    case 'checklist-daily':
    case 'notulensi':
    case 'daily-report':
      return {
        employeeNumber: '',
        name: formatContractPersonName(record.details.representativeName ?? ''),
        title: record.details.representativeTitle ?? '',
      };
    case 'surat-offering':
      return {
        employeeNumber: '',
        name: formatContractPersonName(record.details.signerName ?? ''),
        title: record.details.signerTitle ?? '',
      };
    case 'surat-perintah':
    case 'surat-peringatan-hrga':
      return {
        employeeNumber: '',
        name: formatContractPersonName(record.details.issuerName ?? ''),
        title: record.details.issuerTitle ?? '',
      };
    case 'surat-peringatan':
      return {
        employeeNumber: '',
        name: formatContractPersonName(record.details.requesterName ?? ''),
        title: '',
      };
    default:
      return { employeeNumber: '', name: '', title: '' };
  }
}

export function resolveMatchedOfficialEmployee(
  employees: readonly EmployeeRecord[],
  record: SubmissionRequest | null | undefined,
): EmployeeRecord | null {
  if (!record) return null;
  const extracted = extractOfficialFieldsFromRecord(record);
  if (!extracted.employeeNumber && !extracted.name) return null;
  return findMatchingEmployeeByCodeOrName(employees, {
    employeeNumber: extracted.employeeNumber,
    name: extracted.name,
  });
}

export function resolveDefaultOfficialEmployee(
  category: SubmissionCategory,
  employees: readonly EmployeeRecord[],
): EmployeeRecord | null {
  const config = getDocumentPartyConfig(category);
  if (config.mode === 'none' || config.mode === 'interview-dual') return null;
  if (!config.defaultOfficialEmployeeNumber && !config.defaultOfficialName) {
    return null;
  }
  return findMatchingEmployeeByCodeOrName(employees, {
    employeeNumber: config.defaultOfficialEmployeeNumber,
    name: config.defaultOfficialName,
  });
}

export function resolveLegacyOfficialLabel(
  category: SubmissionCategory,
  record: SubmissionRequest | null | undefined,
  matchedOfficial: EmployeeRecord | null,
): string | undefined {
  if (!record || matchedOfficial) return undefined;
  const config = getDocumentPartyConfig(category);
  if (config.mode === 'none' || config.mode === 'interview-dual') return undefined;
  const extracted = extractOfficialFieldsFromRecord(record);
  if (!extracted.name) return undefined;
  if (
    config.defaultOfficialName &&
    extracted.name.toLowerCase() === config.defaultOfficialName.toLowerCase()
  ) {
    return undefined;
  }
  return extracted.name;
}

export function resolveOfficialPartySummary(params: {
  category: SubmissionCategory;
  employees: readonly EmployeeRecord[];
  selectedOfficialId: string;
  values: {
    representativeEmployeeNumber: string;
    representativeName: string;
    representativeTitle: string;
    signerName: string;
    signerTitle: string;
    issuerName: string;
    issuerTitle: string;
    requesterName: string;
  };
}): OfficialPartySnapshot | null {
  const { category, employees, selectedOfficialId, values } = params;
  const config = getDocumentPartyConfig(category);
  if (config.mode === 'none' || config.mode === 'interview-dual') {
    return null;
  }

  const selectedRecord =
    employees.find((item) => item.id === selectedOfficialId) ?? null;

  if (config.mode === 'issuer') {
    const cleanName = formatContractPersonName(values.issuerName);
    if (!selectedRecord && !cleanName) return null;
    return {
      employeeNumber: selectedRecord
        ? formatDocumentEmployeeNumber(selectedRecord)
        : '—',
      name: cleanName || formatContractPersonName(selectedRecord?.fullName ?? ''),
      title: values.issuerTitle.trim() || selectedRecord?.position.trim() || '—',
      department: selectedRecord?.department.trim() || '—',
      isDefaultApplied: false,
    };
  }

  if (config.mode === 'requester') {
    const cleanName = formatContractPersonName(values.requesterName);
    if (!selectedRecord && !cleanName) return null;
    return {
      employeeNumber: selectedRecord
        ? formatDocumentEmployeeNumber(selectedRecord)
        : '—',
      name: cleanName || formatContractPersonName(selectedRecord?.fullName ?? ''),
      title: selectedRecord?.position.trim() || '—',
      department: selectedRecord?.department.trim() || '—',
      isDefaultApplied: false,
    };
  }

  if (config.mode === 'signer') {
    const customName = formatContractPersonName(values.signerName);
    const customTitle = values.signerTitle.trim();
    const isUsingDefault = !selectedRecord && !customName && !customTitle;
    const defaultRecord = isUsingDefault
      ? findMatchingEmployeeByCodeOrName(employees, {
          name: config.defaultOfficialName,
        })
      : null;
    const record = selectedRecord ?? defaultRecord;
    return {
      employeeNumber: record ? formatDocumentEmployeeNumber(record) : '—',
      name:
        customName ||
        formatContractPersonName(record?.fullName ?? config.defaultOfficialName),
      title:
        customTitle ||
        (isUsingDefault
          ? config.defaultOfficialTitle
          : record?.position.trim() || config.defaultOfficialTitle),
      department:
        record?.department.trim() || config.defaultOfficialDepartment || '—',
      isDefaultApplied: isUsingDefault,
    };
  }

  // representative mode
  const customName = formatContractPersonName(values.representativeName);
  const customTitle = values.representativeTitle.trim();
  const customEmpNo = values.representativeEmployeeNumber.trim();
  const isUsingDefault = !selectedRecord && !customName && !customTitle && !customEmpNo;

  const lookupRecord =
    selectedRecord ??
    findMatchingEmployeeByCodeOrName(employees, {
      employeeNumber: customEmpNo || (isUsingDefault ? config.defaultOfficialEmployeeNumber : ''),
      name: customName || (isUsingDefault ? config.defaultOfficialName : ''),
    });

  return {
    employeeNumber: lookupRecord
      ? formatDocumentEmployeeNumber(lookupRecord)
      : customEmpNo || (isUsingDefault ? config.defaultOfficialEmployeeNumber : '—'),
    name:
      customName ||
      formatContractPersonName(lookupRecord?.fullName ?? config.defaultOfficialName),
    title:
      customTitle ||
      (isUsingDefault
        ? config.defaultOfficialTitle
        : lookupRecord?.position.trim() || config.defaultOfficialTitle),
    department:
      lookupRecord?.department.trim() || config.defaultOfficialDepartment || '—',
    isDefaultApplied: isUsingDefault,
  };
}

export function buildOfficialComboboxOptions(
  employeeOptions: readonly EmployeeSelectOption[],
): Array<{
  value: string;
  eyebrow?: string;
  label: string;
  trailingText?: string;
  keywords: string;
}> {
  return employeeOptions.map((option) => {
    const cleanName = formatContractPersonName(option.employee.fullName);
    const employeeCode = option.employee.employeeCode.trim();
    const position =
      option.employee.position.trim() || option.employee.department.trim();
    const category = option.employee.category?.trim() || '';
    const isOs =
      category.toLowerCase() === 'outsourcing' || category.toLowerCase() === 'os';
    return {
      value: option.id,
      eyebrow: position || undefined,
      label: cleanName,
      trailingText: employeeCode || undefined,
      keywords: [
        option.label,
        employeeCode,
        option.employee.nationalId,
        option.employee.position,
        option.employee.department,
        category,
        isOs ? 'OS' : '',
      ]
        .filter(Boolean)
        .join(' '),
    };
  });
}
