import type { Department } from '../../data/schemas/department-schema';
import {
  DEFAULT_EMPLOYEE_CATEGORY,
  EMPLOYEE_CATEGORY_OPTIONS,
  employeeInputBaseSchema,
  type CreateEmployeeInput,
  type EducationLevel,
  type EmployeeAddress,
  type EmployeeDomicileAddress,
  type EmployeeGender,
  type EmployeeRecord,
  type EmployeeReligion,
  type EmploymentStatus,
  type MaritalStatus,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import {
  formatContractPersonName,
  simplifyCityName,
  simplifyProvinceName,
} from '../../features/employees/employee-proper-case';
import {
  formatNpwpInput,
  normalizeNpwpToCanonical,
} from '../../features/employees/npwp-format';
import {
  formatLocalIndonesianPhoneInput,
  normalizeIndonesianPhoneToCanonical,
} from '../../features/employees/phone-format';
import { parseCoordinateInput } from '../../features/employees/indonesia-region-service';
import {
  createEmptyAddressDraft,
  type AddressDraft,
  type AddressFieldErrorKey,
  type AddressFieldErrors,
} from './address-fieldset';
import {
  createEmptyEmergencyContactDraft,
  createEmptyEmergencyContactsTuple,
  type EmergencyContactDraft,
  type EmergencyContactFieldErrors,
  type EmergencyContactFieldKey,
  type EmergencyContactTuple,
} from './emergency-contacts-fieldset';

export function normalizeCatalogLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');
}

export function isCatalogDepartment(
  departmentName: string,
  departments: readonly Department[],
): boolean {
  const normalized = normalizeCatalogLabel(departmentName);
  if (!normalized) return false;
  return departments.some((dept) => normalizeCatalogLabel(dept.name) === normalized);
}

export function isCatalogJobRole(
  positionTitle: string,
  jobRoles: readonly JobRole[],
): boolean {
  const normalized = normalizeCatalogLabel(positionTitle);
  if (!normalized) return false;
  return jobRoles.some((role) => normalizeCatalogLabel(role.title) === normalized);
}

export function collectCustomDepartments(
  employees: readonly EmployeeRecord[],
  departments: readonly Department[],
): string[] {
  const catalogKeys = new Set(departments.map((dept) => normalizeCatalogLabel(dept.name)));
  const customByKey = new Map<string, string>();
  for (const employee of employees) {
    const trimmed = (employee.department ?? '').trim();
    if (!trimmed) continue;
    const key = normalizeCatalogLabel(trimmed);
    if (catalogKeys.has(key) || customByKey.has(key)) continue;
    customByKey.set(key, trimmed);
  }
  return [...customByKey.values()].sort((a, b) => a.localeCompare(b, 'id-ID'));
}

export function collectCustomPositions(
  employees: readonly EmployeeRecord[],
  jobRoles: readonly JobRole[],
): string[] {
  const catalogKeys = new Set(jobRoles.map((role) => normalizeCatalogLabel(role.title)));
  const customByKey = new Map<string, string>();
  for (const employee of employees) {
    const trimmed = (employee.position ?? '').trim();
    if (!trimmed) continue;
    const key = normalizeCatalogLabel(trimmed);
    if (catalogKeys.has(key) || customByKey.has(key)) continue;
    customByKey.set(key, trimmed);
  }
  return [...customByKey.values()].sort((a, b) => a.localeCompare(b, 'id-ID'));
}

export function collectCustomCategories(
  employees: readonly EmployeeRecord[],
): string[] {
  const builtInKeys = new Set(
    EMPLOYEE_CATEGORY_OPTIONS.map((option) => normalizeCatalogLabel(option)),
  );
  const customByKey = new Map<string, string>();
  for (const employee of employees) {
    const trimmed = (employee.category ?? '').trim();
    if (!trimmed) continue;
    const key = normalizeCatalogLabel(trimmed);
    if (builtInKeys.has(key) || customByKey.has(key)) continue;
    customByKey.set(key, trimmed);
  }
  return [...customByKey.values()].sort((a, b) => a.localeCompare(b, 'id-ID'));
}

export type TopFieldKey =
  | 'employeeCode'
  | 'fingerId'
  | 'nationalId'
  | 'taxId'
  | 'taxIdCity'
  | 'bankAccountNumber'
  | 'basicSalary'
  | 'fullName'
  | 'birthPlace'
  | 'birthDate'
  | 'gender'
  | 'religion'
  | 'grade'
  | 'educationLevel'
  | 'educationScore'
  | 'maritalStatus'
  | 'dependentsCount'
  | 'whatsappNumber'
  | 'email'
  | 'department'
  | 'position'
  | 'employmentStatus'
  | 'category'
  | 'isActive'
  | 'joinDate'
  | 'employmentStartDate'
  | 'employmentEndDate'
  | 'referenceNumber'
  | 'directSupervisorEmployeeId';

export type TopFieldErrors = Partial<Record<TopFieldKey, string>>;

export interface FormDraftState {
  employeeCode: string;
  fingerId: string;
  nationalId: string;
  taxId: string;
  taxIdCity: string;
  bankAccountNumber: string;
  basicSalary: string;
  fullName: string;
  birthPlace: string;
  birthDate: string;
  gender: '' | EmployeeGender;
  religion: '' | EmployeeReligion;
  grade: string;
  educationLevel: '' | EducationLevel;
  educationScore: string;
  maritalStatus: '' | MaritalStatus;
  hasDependents: '' | 'tidak' | 'ada';
  dependentsCount: string;
  whatsappNumber: string;
  email: string;
  department: string;
  position: string;
  employmentStatus: '' | EmploymentStatus;
  category: string;
  isActive: boolean;
  joinDate: string;
  employmentStartDate: string;
  employmentEndDate: string;
  referenceNumber: string;
  directSupervisorEmployeeId: string;
  directSupervisorEmployeeCode: string;
  directSupervisorName: string;
  sameAsKtp: boolean;
  ktpAddress: AddressDraft;
  domicileAddress: AddressDraft;
  emergencyContacts: EmergencyContactTuple<EmergencyContactDraft>;
}

export function createEmptyEmergencyContactErrors(): EmergencyContactTuple<EmergencyContactFieldErrors> {
  return [{}, {}, {}];
}

export function toEmergencyContactTuple(
  contacts?: EmployeeRecord['emergencyContacts'],
): EmergencyContactTuple<EmergencyContactDraft> {
  const result = createEmptyEmergencyContactsTuple();
  if (!contacts) return result;
  for (let i = 0; i < 3; i += 1) {
    const item = contacts[i];
    if (item) {
      result[i] = {
        relationship: item.relationship ?? '',
        fullName: item.fullName ?? '',
        phoneNumber: formatLocalIndonesianPhoneInput(item.phoneNumber ?? ''),
      };
    } else {
      result[i] = createEmptyEmergencyContactDraft();
    }
  }
  return result;
}

export function toAddressDraft(
  address?: Partial<EmployeeAddress> | Partial<EmployeeDomicileAddress>,
): AddressDraft {
  if (!address) return createEmptyAddressDraft();
  const coords = 'coordinates' in address ? address.coordinates : undefined;
  return {
    provinceCode: address.provinceCode ?? '',
    province: address.province ? simplifyProvinceName(address.province) : '',
    cityCode: address.cityCode ?? '',
    city: address.city ? simplifyCityName(address.city) : '',
    districtCode: address.districtCode ?? '',
    district: address.district ?? '',
    villageCode: address.villageCode ?? '',
    village: address.village ?? '',
    rt: address.rt ?? '',
    rw: address.rw ?? '',
    detail: address.detail ?? '',
    postalCode: address.postalCode ?? '',
    latitudeText: coords ? String(coords.latitude) : '',
    longitudeText: coords ? String(coords.longitude) : '',
  };
}

export function buildInitialFormDraft(
  employee: EmployeeRecord | null,
  _departments: readonly Department[] = [],
  _jobRoles: readonly JobRole[] = [],
): FormDraftState {
  if (!employee) {
    return {
      employeeCode: '',
      fingerId: '',
      nationalId: '',
      taxId: '',
      taxIdCity: '',
      bankAccountNumber: '',
      basicSalary: '',
      fullName: '',
      birthPlace: '',
      birthDate: '',
      gender: '',
      religion: '',
      grade: '',
      educationLevel: '',
      educationScore: '',
      maritalStatus: '',
      hasDependents: '',
      dependentsCount: '',
      whatsappNumber: '',
      email: '',
      department: '',
      position: '',
      employmentStatus: '',
      category: DEFAULT_EMPLOYEE_CATEGORY,
      isActive: true,
      joinDate: '',
      employmentStartDate: '',
      employmentEndDate: '',
      referenceNumber: '',
      directSupervisorEmployeeId: '',
      directSupervisorEmployeeCode: '',
      directSupervisorName: '',
      sameAsKtp: false,
      ktpAddress: createEmptyAddressDraft(),
      domicileAddress: createEmptyAddressDraft(),
      emergencyContacts: createEmptyEmergencyContactsTuple(),
    };
  }

  const trimmedDepartment = (employee.department ?? '').trim();
  const trimmedPosition = (employee.position ?? '').trim();
  const resolvedStatus = employee.employmentStatus ?? '';

  return {
    employeeCode: employee.employeeCode ?? '',
    fingerId: employee.fingerId ?? '',
    nationalId: employee.nationalId ?? '',
    taxId: formatNpwpInput(employee.taxId ?? ''),
    taxIdCity: employee.taxIdCity ?? '',
    bankAccountNumber: employee.bankAccountNumber ?? '',
    basicSalary:
      employee.basicSalary !== undefined
        ? new Intl.NumberFormat('id-ID').format(employee.basicSalary)
        : '',
    fullName: employee.fullName,
    birthPlace: employee.birthPlace ?? '',
    birthDate: employee.birthDate ?? '',
    gender: employee.gender ?? '',
    religion: employee.religion ?? '',
    grade: employee.grade ?? '',
    educationLevel: employee.educationLevel ?? '',
    educationScore: employee.educationScore ?? '',
    maritalStatus: employee.maritalStatus ?? '',
    hasDependents:
      employee.dependentsCount === undefined
        ? ''
        : employee.dependentsCount > 0
          ? 'ada'
          : 'tidak',
    dependentsCount:
      employee.dependentsCount !== undefined && employee.dependentsCount > 0
        ? String(employee.dependentsCount)
        : '',
    whatsappNumber: formatLocalIndonesianPhoneInput(employee.whatsappNumber ?? ''),
    email: employee.email ?? '',
    department: trimmedDepartment,
    position: trimmedPosition,
    employmentStatus: resolvedStatus,
    category: employee.category?.trim() || DEFAULT_EMPLOYEE_CATEGORY,
    isActive: employee.isActive !== false,
    joinDate: employee.joinDate ?? '',
    employmentStartDate: employee.employmentStartDate ?? '',
    employmentEndDate:
      resolvedStatus === 'tetap' ? '' : (employee.employmentEndDate ?? ''),
    referenceNumber: employee.referenceNumber ?? '',
    directSupervisorEmployeeId: employee.directSupervisorEmployeeId ?? '',
    directSupervisorEmployeeCode: employee.directSupervisorEmployeeCode ?? '',
    directSupervisorName: employee.directSupervisorName ?? '',
    sameAsKtp: Boolean(employee.domicileAddress?.sameAsKtp),
    ktpAddress: toAddressDraft(employee.ktpAddress),
    domicileAddress: toAddressDraft(employee.domicileAddress),
    emergencyContacts: toEmergencyContactTuple(employee.emergencyContacts),
  };
}

export function copyKtpFieldsIntoDomicile(
  ktp: AddressDraft,
  prevDomicile: AddressDraft,
): AddressDraft {
  return {
    ...ktp,
    latitudeText: prevDomicile.latitudeText,
    longitudeText: prevDomicile.longitudeText,
  };
}

export interface SupervisorMetadataInput {
  roleCode?: string | null;
  position?: string | null;
  requireSpecificEmployee?: boolean;
}

function hasAnyAddressValue(addr: AddressDraft): boolean {
  return Boolean(
    addr.province.trim() ||
      addr.city.trim() ||
      addr.district.trim() ||
      addr.village.trim() ||
      addr.rt.trim() ||
      addr.rw.trim() ||
      addr.detail.trim() ||
      addr.postalCode.trim(),
  );
}

export function validateEmployeeFormDraft(
  draft: FormDraftState,
  supervisorMetadata?: SupervisorMetadataInput,
):
  | { success: true; data: CreateEmployeeInput }
  | {
      success: false;
      topErrors: TopFieldErrors;
      ktpErrors: AddressFieldErrors;
      domicileErrors: AddressFieldErrors;
      emergencyContactErrors: EmergencyContactTuple<EmergencyContactFieldErrors>;
    } {
  const latText = draft.domicileAddress.latitudeText.trim();
  const lngText = draft.domicileAddress.longitudeText.trim();
  const hasLat = latText.length > 0;
  const hasLng = lngText.length > 0;
  const latParsed = hasLat ? parseCoordinateInput(latText) : null;
  const lngParsed = hasLng ? parseCoordinateInput(lngText) : null;

  const hasCoordinates = hasLat || hasLng;
  const coordinatesPayload =
    hasLat && hasLng
      ? {
          latitude: latParsed ?? Number.NaN,
          longitude: lngParsed ?? Number.NaN,
        }
      : undefined;

  const ktpPayload = hasAnyAddressValue(draft.ktpAddress)
    ? {
        provinceCode: draft.ktpAddress.provinceCode || undefined,
        province: simplifyProvinceName(draft.ktpAddress.province),
        cityCode: draft.ktpAddress.cityCode || undefined,
        city: simplifyCityName(draft.ktpAddress.city),
        districtCode: draft.ktpAddress.districtCode || undefined,
        district: draft.ktpAddress.district.trim(),
        villageCode: draft.ktpAddress.villageCode || undefined,
        village: draft.ktpAddress.village.trim(),
        rt: draft.ktpAddress.rt.trim(),
        rw: draft.ktpAddress.rw.trim(),
        detail: draft.ktpAddress.detail.trim(),
        postalCode: draft.ktpAddress.postalCode.trim(),
      }
    : undefined;

  const hasDomicile = hasAnyAddressValue(draft.domicileAddress) || hasCoordinates;
  const domicilePayload = hasDomicile
    ? {
        provinceCode: draft.domicileAddress.provinceCode || undefined,
        province: simplifyProvinceName(draft.domicileAddress.province),
        cityCode: draft.domicileAddress.cityCode || undefined,
        city: simplifyCityName(draft.domicileAddress.city),
        districtCode: draft.domicileAddress.districtCode || undefined,
        district: draft.domicileAddress.district.trim(),
        villageCode: draft.domicileAddress.villageCode || undefined,
        village: draft.domicileAddress.village.trim(),
        rt: draft.domicileAddress.rt.trim(),
        rw: draft.domicileAddress.rw.trim(),
        detail: draft.domicileAddress.detail.trim(),
        postalCode: draft.domicileAddress.postalCode.trim(),
        sameAsKtp: draft.sameAsKtp,
        coordinates: coordinatesPayload,
      }
    : undefined;

  const nonEmptyContactsWithOriginalIndex: Array<{
    originalIndex: 0 | 1 | 2;
    contact: { relationship: string; fullName: string; phoneNumber: string };
  }> = [];

  for (const idx of [0, 1, 2] as const) {
    const raw = draft.emergencyContacts[idx];
    const relationship = raw.relationship.trim();
    const fullName = formatContractPersonName(raw.fullName);
    const phoneNumber = normalizeIndonesianPhoneToCanonical(raw.phoneNumber);
    if (relationship || fullName || phoneNumber) {
      nonEmptyContactsWithOriginalIndex.push({
        originalIndex: idx,
        contact: { relationship, fullName, phoneNumber },
      });
    }
  }

  let dependentsCountPayload: number | undefined;
  let customDependentsError: string | undefined;
  if (draft.hasDependents === 'tidak') {
    dependentsCountPayload = 0;
  } else if (draft.hasDependents === 'ada') {
    const rawCount = draft.dependentsCount.trim();
    if (!rawCount) {
      customDependentsError = 'Masukkan jumlah tanggungan (minimal 1 orang).';
    } else if (!/^\d+$/.test(rawCount)) {
      customDependentsError = 'Jumlah tanggungan harus berupa angka bulat.';
    } else {
      const parsedCount = Number(rawCount);
      if (parsedCount < 1) {
        customDependentsError = 'Jumlah tanggungan minimal 1 orang jika memiliki tanggungan.';
      } else if (parsedCount > 20) {
        customDependentsError = 'Jumlah tanggungan maksimal 20 orang.';
      } else {
        dependentsCountPayload = parsedCount;
      }
    }
  }

  const candidate = {
    employeeCode: draft.employeeCode.trim(),
    fingerId: draft.fingerId.trim() || undefined,
    nationalId: draft.nationalId.trim(),
    taxId: normalizeNpwpToCanonical(draft.taxId) || undefined,
    taxIdCity: draft.taxIdCity.trim() || undefined,
    bankAccountNumber: draft.bankAccountNumber.replace(/\D/g, '') || undefined,
    basicSalary: (() => {
      const digits = draft.basicSalary.replace(/[^\d]/g, '');
      return digits ? Number(digits) : undefined;
    })(),
    fullName: formatContractPersonName(draft.fullName),
    birthPlace: draft.birthPlace.trim(),
    birthDate: draft.birthDate.trim(),
    gender: draft.gender || undefined,
    religion: draft.religion || undefined,
    grade: draft.grade.trim() || undefined,
    educationLevel: draft.educationLevel || undefined,
    educationScore: draft.educationScore.trim() || undefined,
    maritalStatus: draft.maritalStatus || undefined,
    dependentsCount: dependentsCountPayload,
    whatsappNumber: normalizeIndonesianPhoneToCanonical(draft.whatsappNumber),
    email: draft.email.trim(),
    department: draft.department.trim(),
    position: draft.position.trim(),
    employmentStatus: draft.employmentStatus || undefined,
    category: draft.category.trim() || undefined,
    isActive: draft.isActive,
    joinDate: draft.joinDate.trim(),
    employmentStartDate: draft.employmentStartDate.trim(),
    employmentEndDate:
      draft.employmentStatus === 'tetap'
        ? undefined
        : draft.employmentEndDate.trim() || undefined,
    referenceNumber: draft.referenceNumber.trim() || undefined,
    directSupervisorRoleCode: supervisorMetadata?.roleCode?.trim() || undefined,
    directSupervisorPosition: supervisorMetadata?.position?.trim() || undefined,
    directSupervisorEmployeeId: supervisorMetadata?.requireSpecificEmployee
      ? draft.directSupervisorEmployeeId.trim() || undefined
      : undefined,
    directSupervisorEmployeeCode: supervisorMetadata?.requireSpecificEmployee
      ? draft.directSupervisorEmployeeCode.trim() || undefined
      : undefined,
    directSupervisorName: supervisorMetadata?.requireSpecificEmployee
      ? draft.directSupervisorName.trim()
        ? formatContractPersonName(draft.directSupervisorName)
        : undefined
      : undefined,
    ktpAddress: ktpPayload,
    domicileAddress: domicilePayload,
    emergencyContacts:
      nonEmptyContactsWithOriginalIndex.length > 0
        ? nonEmptyContactsWithOriginalIndex.map((entry) => entry.contact)
        : undefined,
  };

  const parsed = employeeInputBaseSchema.safeParse(candidate);
  const topErrors: TopFieldErrors = {};
  const ktpErrors: AddressFieldErrors = {};
  const domicileErrors: AddressFieldErrors = {};
  const emergencyContactErrors = createEmptyEmergencyContactErrors();

  if (hasLat && !hasLng) {
    domicileErrors.longitude = 'Isi Longitude atau kosongkan Latitude.';
  } else if (!hasLat && hasLng) {
    domicileErrors.latitude = 'Isi Latitude atau kosongkan Longitude.';
  }
  if (hasLat && (latParsed === null || latParsed < -90 || latParsed > 90)) {
    domicileErrors.latitude = 'Latitude wajib berupa angka -90 sampai 90.';
  }
  if (hasLng && (lngParsed === null || lngParsed < -180 || lngParsed > 180)) {
    domicileErrors.longitude = 'Longitude wajib berupa angka -180 sampai 180.';
  }

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [root, sub, leaf] = issue.path;
      if (root === 'ktpAddress' && typeof sub === 'string') {
        const key = sub as AddressFieldErrorKey;
        if (!ktpErrors[key]) ktpErrors[key] = issue.message;
      } else if (root === 'domicileAddress') {
        if (sub === 'coordinates' && (leaf === 'latitude' || leaf === 'longitude')) {
          if (!domicileErrors[leaf]) {
            domicileErrors[leaf] =
              leaf === 'latitude'
                ? 'Latitude wajib berupa angka -90 sampai 90.'
                : 'Longitude wajib berupa angka -180 sampai 180.';
          }
        } else if (typeof sub === 'string') {
          const key = sub as AddressFieldErrorKey;
          if (!domicileErrors[key]) domicileErrors[key] = issue.message;
        }
      } else if (
        root === 'emergencyContacts' &&
        typeof sub === 'number' &&
        typeof leaf === 'string'
      ) {
        const originalSlot =
          nonEmptyContactsWithOriginalIndex[sub]?.originalIndex ?? sub;
        if (originalSlot === 0 || originalSlot === 1 || originalSlot === 2) {
          const key = leaf as EmergencyContactFieldKey;
          if (!emergencyContactErrors[originalSlot][key]) {
            emergencyContactErrors[originalSlot][key] = issue.message;
          }
        }
      } else if (typeof root === 'string') {
        const key = root as TopFieldKey;
        if (!topErrors[key]) topErrors[key] = issue.message;
      }
    }
  }

  if (customDependentsError) {
    topErrors.dependentsCount = customDependentsError;
  }

  let missingSpecificSupervisorError = false;
  if (
    supervisorMetadata?.requireSpecificEmployee &&
    !draft.directSupervisorEmployeeId.trim()
  ) {
    missingSpecificSupervisorError = true;
    topErrors.directSupervisorEmployeeId =
      'Pilih atasan langsung (Supervisor Sales) terlebih dahulu.';
  }

  const hasHalfCoordinateError = Boolean(
    domicileErrors.latitude || domicileErrors.longitude,
  );

  if (
    parsed.success &&
    !hasHalfCoordinateError &&
    !customDependentsError &&
    !missingSpecificSupervisorError
  ) {
    return { success: true, data: parsed.data };
  }

  return {
    success: false,
    topErrors,
    ktpErrors,
    domicileErrors,
    emergencyContactErrors,
  };
}
