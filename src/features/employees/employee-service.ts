import type { Department } from '../../data/schemas/department-schema';
import {
  isEmployeeActive,
  isHigherEducationLevel,
  type CreateEmployeeInput,
  type EducationLevel,
  type EmployeeAddress,
  type EmployeeRecord,
  type EmploymentStatus,
  type UpdateEmployeeInput,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import { getRepositories } from '../../data/services/repository-factory';
import { formatNpwpDisplay, normalizeNpwpToCanonical } from './npwp-format';
import {
  formatIndonesianPhoneDisplay,
  normalizeIndonesianPhoneToCanonical,
} from './phone-format';

export type EmployeeActiveFilter = '' | 'aktif' | 'nonaktif';

export interface EmployeeFilter {
  query?: string;
  department?: string;
  employmentStatus?: '' | EmploymentStatus;
  activeStatus?: EmployeeActiveFilter;
}

export interface EmployeeCatalogOptions {
  departments: Department[];
  jobRoles: JobRole[];
}

export function formatEmploymentStatusLabel(status?: EmploymentStatus): string {
  if (status === 'tetap') return 'Karyawan Tetap';
  if (status === 'kontrak') return 'Karyawan Kontrak';
  return 'Belum dilengkapi';
}

export function formatEmploymentStatusShortLabel(status?: EmploymentStatus): string {
  if (status === 'tetap') return 'Tetap';
  if (status === 'kontrak') return 'Kontrak';
  return '—';
}

export function formatEmployeeActiveLabel(isActive?: boolean): string {
  return isActive === false ? 'Tidak Aktif' : 'Aktif';
}

export function formatEducationScoreLabel(
  level?: EducationLevel,
  score?: string,
): string {
  const trimmed = score?.trim() ?? '';
  if (!trimmed) return 'Belum dilengkapi';
  if (isHigherEducationLevel(level)) {
    return `${trimmed} (GPA)`;
  }
  return trimmed;
}

export function formatDependentsLabel(dependentsCount?: number): string {
  if (dependentsCount === undefined || dependentsCount === null) {
    return 'Belum dilengkapi';
  }
  if (dependentsCount === 0) {
    return 'Tidak ada tanggungan';
  }
  return `${dependentsCount} orang`;
}

export function buildWhatsAppHref(phoneNumber?: string | null): string | null {
  const canonical = normalizeIndonesianPhoneToCanonical(phoneNumber);
  if (!canonical) return null;
  const digits = canonical.replace(/\D/g, '');
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}`;
}

export function buildMailtoHref(email?: string | null): string | null {
  const trimmed = email?.trim() ?? '';
  if (!trimmed || !trimmed.includes('@')) return null;
  return `mailto:${trimmed}`;
}

type AddressWithOptionalCoordinates = EmployeeAddress & {
  coordinates?: { latitude: number; longitude: number } | null;
};

export function buildAddressMapsHref(
  address?: AddressWithOptionalCoordinates | null,
): string | null {
  if (!address) return null;

  const coords = address.coordinates;
  if (
    coords &&
    typeof coords.latitude === 'number' &&
    typeof coords.longitude === 'number' &&
    Number.isFinite(coords.latitude) &&
    Number.isFinite(coords.longitude)
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${coords.latitude},${coords.longitude}`;
  }

  const addressParts = [
    address.detail,
    address.village,
    address.district,
    address.city,
    address.province,
    address.postalCode,
  ]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part && part.length > 0));

  if (addressParts.length === 0) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressParts.join(', '))}`;
}

export const buildDomicileMapsHref = buildAddressMapsHref;

export function filterEmployees(
  items: readonly EmployeeRecord[],
  filter: EmployeeFilter,
): EmployeeRecord[] {
  const normalizedQuery = filter.query?.trim().toLocaleLowerCase('id-ID') ?? '';
  const normalizedDept = filter.department?.trim().toLocaleLowerCase('id-ID') ?? '';
  const targetStatus = filter.employmentStatus ?? '';
  const targetActive = filter.activeStatus ?? '';

  return items.filter((item) => {
    if (normalizedDept && item.department.toLocaleLowerCase('id-ID') !== normalizedDept) {
      return false;
    }

    if (targetStatus && item.employmentStatus !== targetStatus) {
      return false;
    }

    const active = isEmployeeActive(item);
    if (targetActive === 'aktif' && !active) {
      return false;
    }
    if (targetActive === 'nonaktif' && active) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const emergencyHaystack = (item.emergencyContacts ?? []).flatMap((contact) => [
      contact.relationship,
      contact.fullName,
      contact.phoneNumber,
      formatIndonesianPhoneDisplay(contact.phoneNumber),
    ]);

    const statusSearchLabel = item.employmentStatus
      ? formatEmploymentStatusLabel(item.employmentStatus)
      : '';
    const activeSearchLabel = formatEmployeeActiveLabel(item.isActive);

    const haystack = [
      item.employeeCode,
      item.fingerId,
      item.nationalId,
      item.taxId,
      normalizeNpwpToCanonical(item.taxId),
      formatNpwpDisplay(item.taxId),
      item.fullName,
      item.whatsappNumber,
      formatIndonesianPhoneDisplay(item.whatsappNumber),
      item.email,
      item.position,
      item.grade,
      item.department,
      statusSearchLabel,
      activeSearchLabel,
      item.employmentStatus,
      item.joinDate,
      item.employmentStartDate,
      item.employmentStatus === 'tetap' ? '' : item.employmentEndDate,
      item.referenceNumber,
      item.directSupervisorPosition,
      item.directSupervisorEmployeeCode,
      item.directSupervisorName,
      item.birthPlace,
      item.religion,
      item.educationLevel,
      item.educationScore,
      item.maritalStatus,
      item.dependentsCount !== undefined ? formatDependentsLabel(item.dependentsCount) : '',
      item.ktpAddress?.province,
      item.ktpAddress?.city,
      item.ktpAddress?.district,
      item.ktpAddress?.village,
      item.ktpAddress?.detail,
      item.ktpAddress?.postalCode,
      item.domicileAddress?.province,
      item.domicileAddress?.city,
      item.domicileAddress?.district,
      item.domicileAddress?.village,
      item.domicileAddress?.detail,
      item.domicileAddress?.postalCode,
      ...emergencyHaystack,
    ]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('id-ID');

    return haystack.includes(normalizedQuery);
  });
}

export const employeeService = {
  async list() {
    return getRepositories().employees.list();
  },

  async getById(id: string) {
    return getRepositories().employees.getById(id);
  },

  async create(input: CreateEmployeeInput) {
    return getRepositories().employees.create(input);
  },

  async update(id: string, input: UpdateEmployeeInput) {
    return getRepositories().employees.update(id, input);
  },

  async delete(id: string) {
    return getRepositories().employees.delete(id);
  },

  async exportBackup() {
    return getRepositories().employees.exportAll();
  },

  inspectRawSnapshot() {
    return getRepositories().employees.inspectRawSnapshot();
  },

  async clearCorruptedStorage() {
    return getRepositories().employees.clearCorruptedStorage();
  },

  async loadCatalogOptions(): Promise<EmployeeCatalogOptions> {
    const repos = getRepositories();
    const [departments, jobRoles] = await Promise.all([
      repos.departments.list(),
      repos.jobRoles.list(),
    ]);
    return { departments, jobRoles };
  },
};
