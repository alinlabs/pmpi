import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { BottomAction } from '../../components/bottom-action';
import {
  EmailInput,
  FormField,
  NpwpInput,
  PhoneInput,
  SelectInput,
  TextInput,
} from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import { validateNikInput } from '../../features/employees/nik-format';
import type { Department } from '../../data/schemas/department-schema';
import {
  EDUCATION_LEVEL_OPTIONS,
  EMPLOYEE_CATEGORY_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  RELIGION_OPTIONS,
  isHigherEducationLevel,
  type CreateEmployeeInput,
  type EducationLevel,
  type EmployeeGender,
  type EmployeeRecord,
  type EmployeeReligion,
  type EmploymentStatus,
  type MaritalStatus,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { ComboboxOption } from '../../components/custom-select';
import {
  matchAssignedSupervisorEmployee,
  requiresSpecificDirectSupervisor,
  resolveDirectSupervisorForPosition,
  sortRolesByHierarchy,
} from '../../features/organization/org-hierarchy';
import {
  AddressFieldset,
  type AddressFieldErrorKey,
  type AddressFieldErrors,
} from './address-fieldset';
import {
  EmergencyContactsFieldset,
  type EmergencyContactFieldErrors,
  type EmergencyContactFieldKey,
  type EmergencyContactTuple,
} from './emergency-contacts-fieldset';
import {
  buildInitialFormDraft,
  collectCustomCategories,
  collectCustomDepartments,
  collectCustomPositions,
  copyKtpFieldsIntoDomicile,
  createEmptyEmergencyContactErrors,
  isCatalogDepartment,
  isCatalogJobRole,
  normalizeCatalogLabel,
  validateEmployeeFormDraft,
  type FormDraftState,
  type TopFieldErrors,
  type TopFieldKey,
} from './employee-form-mapper';
import { SupervisorPreviewPanel } from './supervisor-preview';

export interface EmployeeFormProps {
  mode: 'create' | 'edit';
  initialEmployee: EmployeeRecord | null;
  departments: readonly Department[];
  jobRoles: readonly JobRole[];
  employees?: readonly EmployeeRecord[];
  saving: boolean;
  submitError: string | null;
  onSubmit: (input: CreateEmployeeInput) => Promise<void> | void;
}

export function EmployeeForm({
  mode,
  initialEmployee,
  departments,
  jobRoles,
  employees = [],
  saving,
  submitError,
  onSubmit,
}: EmployeeFormProps) {
  const formId = useId();
  const errorAlertRef = useRef<HTMLDivElement | null>(null);

  const employeeCodeId = useId();
  const fingerIdInputId = useId();
  const nationalId = useId();
  const taxIdInputId = useId();
  const taxIdCityInputId = useId();
  const bankAccountNumberId = useId();
  const basicSalaryId = useId();
  const fullNameId = useId();
  const birthPlaceId = useId();
  const birthDateId = useId();
  const genderId = useId();
  const religionId = useId();
  const gradeId = useId();
  const educationLevelId = useId();
  const educationScoreId = useId();
  const maritalStatusId = useId();
  const hasDependentsId = useId();
  const dependentsCountId = useId();
  const whatsappNumberId = useId();
  const emailId = useId();
  const departmentId = useId();
  const positionId = useId();
  const employmentStatusId = useId();
  const categoryId = useId();
  const isActiveId = useId();
  const joinDateId = useId();
  const employmentStartDateId = useId();
  const employmentEndDateId = useId();
  const referenceNumberId = useId();
  const directSupervisorEmployeeId = useId();
  const sameAsKtpId = useId();

  const [draft, setDraft] = useState<FormDraftState>(() =>
    buildInitialFormDraft(initialEmployee, departments, jobRoles),
  );
  const [topErrors, setTopErrors] = useState<TopFieldErrors>({});
  const [ktpErrors, setKtpErrors] = useState<AddressFieldErrors>({});
  const [domicileErrors, setDomicileErrors] = useState<AddressFieldErrors>({});
  const [emergencyContactErrors, setEmergencyContactErrors] = useState<
    EmergencyContactTuple<EmergencyContactFieldErrors>
  >(() => createEmptyEmergencyContactErrors());
  const [validationBanner, setValidationBanner] = useState<string | null>(null);
  const [isNikFocused, setIsNikFocused] = useState(false);

  const sortedRoles = useMemo(() => sortRolesByHierarchy(jobRoles), [jobRoles]);

  const customDepartments = useMemo(
    () => collectCustomDepartments(employees, departments),
    [employees, departments],
  );

  const customPositions = useMemo(
    () => collectCustomPositions(employees, jobRoles),
    [employees, jobRoles],
  );

  const customCategories = useMemo(
    () => collectCustomCategories(employees),
    [employees],
  );

  const positionGroups = useMemo(() => {
    const trimmedDept = draft.department.trim();
    const normalizedDept = normalizeCatalogLabel(trimmedDept);
    const matchingRoles = normalizedDept
      ? sortedRoles.filter(
          (role) => normalizeCatalogLabel(role.department) === normalizedDept,
        )
      : [];
    const otherRoles = normalizedDept
      ? sortedRoles.filter(
          (role) => normalizeCatalogLabel(role.department) !== normalizedDept,
        )
      : [...sortedRoles];

    return { matchingRoles, otherRoles };
  }, [sortedRoles, draft.department]);

  const isNewCustomDepartment = useMemo(
    () =>
      Boolean(draft.department.trim()) &&
      !isCatalogDepartment(draft.department, departments),
    [draft.department, departments],
  );

  const isNewCustomPosition = useMemo(
    () =>
      Boolean(draft.position.trim()) &&
      !isCatalogJobRole(draft.position, jobRoles),
    [draft.position, jobRoles],
  );

  const supervisorResolution = useMemo(() => {
    const candidateSupervisors = initialEmployee
      ? employees.filter((emp) => emp.id !== initialEmployee.id)
      : employees;
    return resolveDirectSupervisorForPosition({
      positionTitle: draft.position,
      departmentName: draft.department,
      roles: jobRoles,
      employees: candidateSupervisors,
    });
  }, [draft.position, draft.department, jobRoles, employees, initialEmployee]);

  const needsSpecificSupervisor = requiresSpecificDirectSupervisor(supervisorResolution);

  const salesSupervisorOptionsData = useMemo(() => {
    const activeSupervisors = supervisorResolution.assignedSupervisors;
    const byId = new Map<string, EmployeeRecord>();
    const options: ComboboxOption[] = [];

    for (const sup of activeSupervisors) {
      byId.set(sup.id, sup);
      const areaLabel = sup.position.trim();
      const codeLabel = sup.employeeCode.trim();
      options.push({
        value: sup.id,
        eyebrow: areaLabel || sup.department.trim() || undefined,
        label: sup.fullName,
        trailingText: codeLabel || undefined,
        keywords: [sup.fullName, codeLabel, areaLabel, sup.department]
          .filter(Boolean)
          .join(' '),
      });
    }

    const candidatePool = initialEmployee
      ? employees.filter((emp) => emp.id !== initialEmployee.id)
      : employees;

    const matchedSelected = needsSpecificSupervisor
      ? matchAssignedSupervisorEmployee(
          {
            id: initialEmployee?.id ?? '',
            directSupervisorEmployeeId: draft.directSupervisorEmployeeId,
            directSupervisorEmployeeCode: draft.directSupervisorEmployeeCode,
            directSupervisorName: draft.directSupervisorName,
          },
          candidatePool,
          { allowInactiveFallback: true },
        )
      : null;

    if (matchedSelected && !byId.has(matchedSelected.id)) {
      byId.set(matchedSelected.id, matchedSelected);
      options.push({
        value: matchedSelected.id,
        eyebrow:
          matchedSelected.position.trim() ||
          matchedSelected.department.trim() ||
          undefined,
        label: `${matchedSelected.fullName} [Tidak Aktif]`,
        trailingText: matchedSelected.employeeCode.trim() || undefined,
        keywords: [
          matchedSelected.fullName,
          matchedSelected.employeeCode,
          matchedSelected.position,
          matchedSelected.department,
        ]
          .filter(Boolean)
          .join(' '),
      });
    }

    return {
      options,
      byId,
      selectedSupervisor: matchedSelected,
      selectedValue: matchedSelected?.id ?? '',
    };
  }, [
    supervisorResolution.assignedSupervisors,
    initialEmployee,
    employees,
    needsSpecificSupervisor,
    draft.directSupervisorEmployeeId,
    draft.directSupervisorEmployeeCode,
    draft.directSupervisorName,
  ]);

  function clearTopError(field: TopFieldKey) {
    setValidationBanner(null);
    setTopErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function clearAddressError(
    setter: typeof setKtpErrors,
    field: AddressFieldErrorKey,
  ) {
    setValidationBanner(null);
    setter((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleEmergencyContactChange(
    index: 0 | 1 | 2,
    field: EmergencyContactFieldKey,
    value: string,
  ) {
    setValidationBanner(null);
    setDraft((prev) => {
      const nextContacts: EmergencyContactTuple<FormDraftState['emergencyContacts'][number]> = [
        ...prev.emergencyContacts,
      ];
      nextContacts[index] = {
        ...nextContacts[index],
        [field]: value,
      };
      return { ...prev, emergencyContacts: nextContacts };
    });
    setEmergencyContactErrors((prev) => {
      if (!prev[index][field]) return prev;
      const next: EmergencyContactTuple<EmergencyContactFieldErrors> = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
      ];
      delete next[index][field];
      return next;
    });
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsNikFocused(false);
    const selectedSup = salesSupervisorOptionsData.selectedSupervisor;
    const normalizedDraft: FormDraftState =
      needsSpecificSupervisor && selectedSup
        ? {
            ...draft,
            directSupervisorEmployeeId: selectedSup.id,
            directSupervisorEmployeeCode: selectedSup.employeeCode,
            directSupervisorName: selectedSup.fullName,
          }
        : draft;
    const result = validateEmployeeFormDraft(normalizedDraft, {
      roleCode: supervisorResolution.supervisorRoleCode,
      position:
        (needsSpecificSupervisor && selectedSup?.position.trim()) ||
        supervisorResolution.supervisorPosition,
      requireSpecificEmployee:
        needsSpecificSupervisor && salesSupervisorOptionsData.options.length > 0,
    });

    if (!result.success) {
      setTopErrors(result.topErrors);
      setKtpErrors(result.ktpErrors);
      setDomicileErrors(result.domicileErrors);
      setEmergencyContactErrors(result.emergencyContactErrors);
      setValidationBanner(
        'Beberapa isian belum sesuai format atau belum valid. Periksa kembali bagian yang ditandai merah.',
      );
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          errorAlertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
      return;
    }

    setTopErrors({});
    setKtpErrors({});
    setDomicileErrors({});
    setEmergencyContactErrors(createEmptyEmergencyContactErrors());
    setValidationBanner(null);
    await onSubmit(result.data);
  }

  const displayedError = submitError ?? validationBanner;
  const displayedNikError = isNikFocused ? undefined : topErrors.nationalId;
  const isPermanentEmployee = draft.employmentStatus === 'tetap';
  const isContractEmployee = draft.employmentStatus === 'kontrak';

  return (
    <form
      id={formId}
      onSubmit={(event) => void handleFormSubmit(event)}
      noValidate
      className="space-y-6"
    >
      {displayedError ? (
        <div
          ref={errorAlertRef}
          role="alert"
          className="rounded-lg bg-danger-soft border border-danger/30 px-4 py-3 text-sm text-danger leading-relaxed"
        >
          {displayedError}
        </div>
      ) : null}

      <FormSectionCard
        title="Identitas & Kontak"
        bodyClassName="space-y-5"
      >

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            id={employeeCodeId}
            label="ID Karyawan"
            error={topErrors.employeeCode}
          >
            <TextInput
              id={employeeCodeId}
              value={draft.employeeCode}
              hasError={Boolean(topErrors.employeeCode)}
              disabled={saving}
              autoComplete="off"
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('employeeCode');
                setDraft((prev) => ({ ...prev, employeeCode: event.target.value }));
              }}
            />
          </FormField>

          <FormField
            id={fingerIdInputId}
            label="Finger ID"
            error={topErrors.fingerId}
          >
            <TextInput
              id={fingerIdInputId}
              value={draft.fingerId}
              hasError={Boolean(topErrors.fingerId)}
              disabled={saving}
              autoComplete="off"
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('fingerId');
                setDraft((prev) => ({ ...prev, fingerId: event.target.value }));
              }}
            />
          </FormField>

          <FormField
            id={nationalId}
            label="NIK"
            error={displayedNikError}
          >
            <TextInput
              id={nationalId}
              value={draft.nationalId}
              hasError={Boolean(displayedNikError)}
              disabled={saving}
              inputMode="numeric"
              autoComplete="off"
              className="tabular-nums"
              onFocus={() => setIsNikFocused(true)}
              onChange={(event) => {
                setIsNikFocused(true);
                clearTopError('nationalId');
                setDraft((prev) => ({ ...prev, nationalId: event.target.value }));
              }}
              onBlur={() => {
                setIsNikFocused(false);
                const nikError = validateNikInput(draft.nationalId);
                setTopErrors((prev) => {
                  if (!nikError) {
                    if (!prev.nationalId) return prev;
                    const next = { ...prev };
                    delete next.nationalId;
                    return next;
                  }
                  return { ...prev, nationalId: nikError };
                });
              }}
            />
          </FormField>
        </div>

        <FormField
          id={fullNameId}
          label="Nama Lengkap"
          required
          error={topErrors.fullName}
        >
          <TextInput
            id={fullNameId}
            value={draft.fullName}
            hasError={Boolean(topErrors.fullName)}
            disabled={saving}
            autoComplete="name"
            onChange={(event) => {
              clearTopError('fullName');
              setDraft((prev) => ({ ...prev, fullName: event.target.value }));
            }}
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id={taxIdInputId}
            label="NPWP"
            error={topErrors.taxId}
          >
            <NpwpInput
              id={taxIdInputId}
              value={draft.taxId}
              hasError={Boolean(topErrors.taxId)}
              disabled={saving}
              autoComplete="off"
              onValueChange={(formatted) => {
                clearTopError('taxId');
                setDraft((prev) => ({ ...prev, taxId: formatted }));
              }}
            />
          </FormField>

          <FormField
            id={taxIdCityInputId}
            label="Kota NPWP"
            optionalText="Opsional"
            error={topErrors.taxIdCity}
          >
            <TextInput
              id={taxIdCityInputId}
              value={draft.taxIdCity}
              hasError={Boolean(topErrors.taxIdCity)}
              disabled={saving}
              placeholder="Contoh: Kota Palembang"
              autoComplete="off"
              onChange={(event) => {
                clearTopError('taxIdCity');
                setDraft((prev) => ({ ...prev, taxIdCity: event.target.value }));
              }}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            id={birthPlaceId}
            label="Tempat Lahir"
            error={topErrors.birthPlace}
          >
            <TextInput
              id={birthPlaceId}
              value={draft.birthPlace}
              hasError={Boolean(topErrors.birthPlace)}
              disabled={saving}
              onChange={(event) => {
                clearTopError('birthPlace');
                setDraft((prev) => ({ ...prev, birthPlace: event.target.value }));
              }}
            />
          </FormField>

          <FormField
            id={birthDateId}
            label="Tanggal Lahir"
            error={topErrors.birthDate}
          >
            <TextInput
              id={birthDateId}
              type="date"
              value={draft.birthDate}
              hasError={Boolean(topErrors.birthDate)}
              disabled={saving}
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('birthDate');
                setDraft((prev) => ({ ...prev, birthDate: event.target.value }));
              }}
            />
          </FormField>

          <FormField
            id={genderId}
            label="Jenis Kelamin"
            error={topErrors.gender}
          >
            <SelectInput
              id={genderId}
              value={draft.gender}
              hasError={Boolean(topErrors.gender)}
              disabled={saving}
              placeholder=""
              searchPlaceholder=""
              onChange={(event) => {
                clearTopError('gender');
                setDraft((prev) => ({
                  ...prev,
                  gender: event.target.value as '' | EmployeeGender,
                }));
              }}
            >
              <option value="" disabled />
              <option value="Laki-laki">Laki-laki</option>
              <option value="Perempuan">Perempuan</option>
            </SelectInput>
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            id={religionId}
            label="Agama"
            error={topErrors.religion}
          >
            <SelectInput
              id={religionId}
              value={draft.religion}
              hasError={Boolean(topErrors.religion)}
              disabled={saving}
              placeholder=""
              searchPlaceholder=""
              onChange={(event) => {
                clearTopError('religion');
                setDraft((prev) => ({
                  ...prev,
                  religion: event.target.value as '' | EmployeeReligion,
                }));
              }}
            >
              <option value="" disabled />
              {RELIGION_OPTIONS.map((religion) => (
                <option key={religion} value={religion}>
                  {religion}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id={educationLevelId}
            label="Tingkat Pendidikan"
            error={topErrors.educationLevel}
          >
            <SelectInput
              id={educationLevelId}
              value={draft.educationLevel}
              hasError={Boolean(topErrors.educationLevel)}
              disabled={saving}
              placeholder=""
              searchPlaceholder=""
              onChange={(event) => {
                clearTopError('educationLevel');
                clearTopError('educationScore');
                setDraft((prev) => ({
                  ...prev,
                  educationLevel: event.target.value as '' | EducationLevel,
                }));
              }}
            >
              <option value="" disabled />
              {EDUCATION_LEVEL_OPTIONS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id={educationScoreId}
            label={
              isHigherEducationLevel(draft.educationLevel)
                ? 'GPA / IPK'
                : 'Nilai Rata-Rata / GPA'
            }
            helperText={
              isHigherEducationLevel(draft.educationLevel)
                ? 'Skala GPA / IPK 0,00 – 4,00.'
                : draft.educationLevel
                  ? 'Skala nilai rata-rata 0 – 100.'
                  : 'Isi GPA (0–4) atau nilai rata-rata (0–100).'
            }
            error={topErrors.educationScore}
          >
            <TextInput
              id={educationScoreId}
              inputMode="decimal"
              placeholder={
                isHigherEducationLevel(draft.educationLevel)
                  ? 'Contoh: 3.65'
                  : draft.educationLevel
                    ? 'Contoh: 86.5'
                    : 'Contoh: 3.65 atau 86.5'
              }
              value={draft.educationScore}
              hasError={Boolean(topErrors.educationScore)}
              disabled={saving}
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('educationScore');
                setDraft((prev) => ({ ...prev, educationScore: event.target.value }));
              }}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id={whatsappNumberId}
            label="Nomor WhatsApp"
            error={topErrors.whatsappNumber}
          >
            <PhoneInput
              id={whatsappNumberId}
              value={draft.whatsappNumber}
              hasError={Boolean(topErrors.whatsappNumber)}
              disabled={saving}
              autoComplete="tel-national"
              onValueChange={(formatted) => {
                clearTopError('whatsappNumber');
                setDraft((prev) => ({ ...prev, whatsappNumber: formatted }));
              }}
            />
          </FormField>

          <FormField
            id={emailId}
            label="Email"
            error={topErrors.email}
          >
            <EmailInput
              id={emailId}
              value={draft.email}
              hasError={Boolean(topErrors.email)}
              disabled={saving}
              onValueChange={(nextEmail) => {
                clearTopError('email');
                setDraft((prev) => ({ ...prev, email: nextEmail }));
              }}
            />
          </FormField>
        </div>
      </FormSectionCard>

      <FormSectionCard
        title="Status Pernikahan"
        bodyClassName="space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id={maritalStatusId}
            label="Status Pernikahan"
            error={topErrors.maritalStatus}
          >
            <SelectInput
              id={maritalStatusId}
              value={draft.maritalStatus}
              hasError={Boolean(topErrors.maritalStatus)}
              disabled={saving}
              placeholder=""
              searchPlaceholder=""
              onChange={(event) => {
                clearTopError('maritalStatus');
                setDraft((prev) => ({
                  ...prev,
                  maritalStatus: event.target.value as '' | MaritalStatus,
                }));
              }}
            >
              <option value="" disabled />
              {MARITAL_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id={hasDependentsId}
            label="Tanggungan"
            error={topErrors.dependentsCount}
          >
            <SelectInput
              id={hasDependentsId}
              value={draft.hasDependents}
              hasError={false}
              disabled={saving}
              placeholder=""
              searchPlaceholder=""
              onChange={(event) => {
                const nextHas = event.target.value as '' | 'tidak' | 'ada';
                clearTopError('dependentsCount');
                setDraft((prev) => ({
                  ...prev,
                  hasDependents: nextHas,
                  dependentsCount: nextHas === 'ada' ? prev.dependentsCount : '',
                }));
              }}
            >
              <option value="" disabled />
              <option value="tidak">Tidak ada tanggungan</option>
              <option value="ada">Ada tanggungan</option>
            </SelectInput>

            {draft.hasDependents === 'ada' ? (
              <div className="mt-2 space-y-1">
                <label
                  htmlFor={dependentsCountId}
                  className="block text-xs font-medium text-ink-secondary"
                >
                  Jumlah Tanggungan{' '}
                  <span className="text-danger" aria-hidden="true">
                    *
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <TextInput
                    id={dependentsCountId}
                    type="number"
                    min={1}
                    max={20}
                    step={1}
                    inputMode="numeric"
                    placeholder="Contoh: 2"
                    value={draft.dependentsCount}
                    hasError={Boolean(topErrors.dependentsCount)}
                    disabled={saving}
                    className="tabular-nums"
                    onChange={(event) => {
                      clearTopError('dependentsCount');
                      setDraft((prev) => ({
                        ...prev,
                        dependentsCount: event.target.value,
                      }));
                    }}
                  />
                  <span className="text-xs text-ink-muted shrink-0">orang</span>
                </div>
              </div>
            ) : null}
          </FormField>
        </div>
      </FormSectionCard>

      <FormSectionCard
        title="Status Pekerjaan"
        bodyClassName="space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id={departmentId}
            label="Departemen"
            helperText="Pilih departemen yang tersedia atau ketik langsung nama departemen baru di kolom yang sama."
            error={topErrors.department}
          >
            <SelectInput
              id={departmentId}
              value={draft.department}
              hasError={Boolean(topErrors.department)}
              disabled={saving}
              allowCustomValue
              clearable
              customOptionLabelPrefix="Gunakan departemen baru"
              placeholder="Pilih atau ketik departemen..."
              searchPlaceholder="Cari atau ketik nama departemen baru..."
              onValueChange={(nextDepartment) => {
                clearTopError('department');
                const nextResolution = resolveDirectSupervisorForPosition({
                  positionTitle: draft.position,
                  departmentName: nextDepartment,
                  roles: jobRoles,
                });
                const keepSpecificSupervisor = requiresSpecificDirectSupervisor(nextResolution);
                if (!keepSpecificSupervisor) {
                  clearTopError('directSupervisorEmployeeId');
                }
                setDraft((prev) => ({
                  ...prev,
                  department: nextDepartment,
                  ...(keepSpecificSupervisor
                    ? {}
                    : {
                        directSupervisorEmployeeId: '',
                        directSupervisorEmployeeCode: '',
                        directSupervisorName: '',
                      }),
                }));
              }}
            >
              <option value="" disabled />
              <optgroup label="Daftar Departemen">
                {departments.map((dept) => (
                  <option key={dept.code} value={dept.name}>
                    {dept.name}
                  </option>
                ))}
              </optgroup>
              {customDepartments.length > 0 ? (
                <optgroup label="Departemen Baru (Terdaftar)">
                  {customDepartments.map((deptName) => (
                    <option key={deptName} value={deptName}>
                      {deptName}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </SelectInput>

            {isNewCustomDepartment ? (
              <p
                data-testid="new-department-notice"
                className="text-xs text-ink-secondary leading-snug"
              >
                Dikategorikan sebagai nama departemen baru.
              </p>
            ) : null}
          </FormField>

          <FormField
            id={positionId}
            label="Jabatan"
            helperText="Pilih posisi yang tersedia atau ketik langsung nama posisi / jabatan baru di kolom yang sama."
            error={topErrors.position}
          >
            <SelectInput
              id={positionId}
              value={draft.position}
              hasError={Boolean(topErrors.position)}
              disabled={saving}
              allowCustomValue
              clearable
              customOptionLabelPrefix="Gunakan jabatan baru"
              placeholder="Pilih atau ketik jabatan / posisi..."
              searchPlaceholder="Cari atau ketik nama posisi / jabatan baru..."
              onValueChange={(nextPosition) => {
                clearTopError('position');
                const matchedRole = nextPosition
                  ? jobRoles.find(
                      (role) =>
                        normalizeCatalogLabel(role.title) ===
                        normalizeCatalogLabel(nextPosition),
                    )
                  : undefined;
                if (matchedRole) {
                  clearTopError('department');
                }
                const nextResolvedPosition = matchedRole ? matchedRole.title : nextPosition;
                const nextResolvedDept = matchedRole ? matchedRole.department : draft.department;
                const nextResolution = resolveDirectSupervisorForPosition({
                  positionTitle: nextResolvedPosition,
                  departmentName: nextResolvedDept,
                  roles: jobRoles,
                });
                const keepSpecificSupervisor = requiresSpecificDirectSupervisor(nextResolution);
                if (!keepSpecificSupervisor) {
                  clearTopError('directSupervisorEmployeeId');
                }
                setDraft((prev) => ({
                  ...prev,
                  position: nextResolvedPosition,
                  department: matchedRole ? matchedRole.department : prev.department,
                  ...(keepSpecificSupervisor
                    ? {}
                    : {
                        directSupervisorEmployeeId: '',
                        directSupervisorEmployeeCode: '',
                        directSupervisorName: '',
                      }),
                }));
              }}
            >
              <option value="" disabled />
              {positionGroups.matchingRoles.length > 0 ? (
                <optgroup label={`Jabatan ${draft.department.trim()}`}>
                  {positionGroups.matchingRoles.map((role) => (
                    <option key={role.code} value={role.title}>
                      {role.title}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {positionGroups.otherRoles.length > 0 ? (
                <optgroup
                  label={
                    positionGroups.matchingRoles.length > 0
                      ? 'Jabatan Departemen Lain'
                      : 'Daftar Jabatan'
                  }
                >
                  {positionGroups.otherRoles.map((role) => (
                    <option key={role.code} value={role.title}>
                      {role.title}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {customPositions.length > 0 ? (
                <optgroup label="Jabatan Baru (Terdaftar)">
                  {customPositions.map((positionTitle) => (
                    <option key={positionTitle} value={positionTitle}>
                      {positionTitle}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </SelectInput>

            {isNewCustomPosition ? (
              <p
                data-testid="new-position-notice"
                className="text-xs text-ink-secondary leading-snug"
              >
                Dikategorikan sebagai nama posisi / jabatan baru.
              </p>
            ) : null}
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            id={gradeId}
            label="Grade"
            error={topErrors.grade}
          >
            <TextInput
              id={gradeId}
              value={draft.grade}
              hasError={Boolean(topErrors.grade)}
              disabled={saving}
              placeholder="Contoh: G03"
              autoComplete="off"
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('grade');
                setDraft((prev) => ({ ...prev, grade: event.target.value }));
              }}
            />
          </FormField>

          <FormField
            id={categoryId}
            label="Kategori"
            error={topErrors.category}
          >
            <SelectInput
              id={categoryId}
              value={draft.category}
              hasError={Boolean(topErrors.category)}
              disabled={saving}
              allowCustomValue
              clearable
              customOptionLabelPrefix="Gunakan kategori baru"
              placeholder="Pilih atau ketik kategori..."
              searchPlaceholder="Cari atau ketik kategori..."
              onValueChange={(nextCategory) => {
                clearTopError('category');
                setDraft((prev) => ({ ...prev, category: nextCategory }));
              }}
            >
              <option value="" disabled />
              {EMPLOYEE_CATEGORY_OPTIONS.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
              {customCategories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id={employmentStatusId}
            label="Status Kontrak"
            error={topErrors.employmentStatus}
          >
            <SelectInput
              id={employmentStatusId}
              value={draft.employmentStatus}
              hasError={Boolean(topErrors.employmentStatus)}
              disabled={saving}
              placeholder=""
              searchPlaceholder=""
              onChange={(event) => {
                const nextStatus = event.target.value as '' | EmploymentStatus;
                clearTopError('employmentStatus');
                if (nextStatus === 'tetap') {
                  clearTopError('employmentEndDate');
                }
                setDraft((prev) => ({
                  ...prev,
                  employmentStatus: nextStatus,
                  employmentEndDate:
                    nextStatus === 'tetap' ? '' : prev.employmentEndDate,
                }));
              }}
            >
              <option value="" disabled />
              <option value="kontrak">Karyawan Kontrak</option>
              <option value="tetap">Karyawan Tetap</option>
            </SelectInput>
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id={bankAccountNumberId}
            label="Nomor Rekening"
            optionalText="Opsional"
            error={topErrors.bankAccountNumber}
          >
            <TextInput
              id={bankAccountNumberId}
              value={draft.bankAccountNumber}
              hasError={Boolean(topErrors.bankAccountNumber)}
              disabled={saving}
              inputMode="numeric"
              placeholder="Contoh: 1120028005481"
              autoComplete="off"
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('bankAccountNumber');
                const digits = event.target.value.replace(/[^\d\s-]/g, '');
                setDraft((prev) => ({ ...prev, bankAccountNumber: digits }));
              }}
            />
          </FormField>

          <FormField
            id={basicSalaryId}
            label="Gaji Pokok (Rp)"
            optionalText="Opsional"
            error={topErrors.basicSalary}
          >
            <TextInput
              id={basicSalaryId}
              value={draft.basicSalary}
              hasError={Boolean(topErrors.basicSalary)}
              disabled={saving}
              inputMode="numeric"
              placeholder="Contoh: 4.192.837"
              autoComplete="off"
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('basicSalary');
                const digits = event.target.value.replace(/[^\d]/g, '');
                const formatted = digits
                  ? new Intl.NumberFormat('id-ID').format(Number(digits))
                  : '';
                setDraft((prev) => ({ ...prev, basicSalary: formatted }));
              }}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

          <FormField
            id={isActiveId}
            label="Status Keaktifan"
            helperText="Karyawan tidak aktif dikecualikan dari pantauan kontrak & PB Kompensasi."
            error={topErrors.isActive}
          >
            <SelectInput
              id={isActiveId}
              value={draft.isActive ? 'aktif' : 'nonaktif'}
              hasError={Boolean(topErrors.isActive)}
              disabled={saving}
              placeholder=""
              searchPlaceholder=""
              onChange={(event) => {
                clearTopError('isActive');
                setDraft((prev) => ({
                  ...prev,
                  isActive: event.target.value !== 'nonaktif',
                }));
              }}
            >
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Tidak Aktif</option>
            </SelectInput>
          </FormField>

          <FormField
            id={referenceNumberId}
            label="Nomor Referensi"
            optionalText="Opsional"
            helperText="Nomor surat atau dokumen perjanjian kerja sebelumnya (mis. PKWT / SK)."
            error={topErrors.referenceNumber}
          >
            <TextInput
              id={referenceNumberId}
              value={draft.referenceNumber}
              hasError={Boolean(topErrors.referenceNumber)}
              disabled={saving}
              autoComplete="off"
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('referenceNumber');
                setDraft((prev) => ({ ...prev, referenceNumber: event.target.value }));
              }}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            id={joinDateId}
            label="Tanggal Mulai Bergabung"
            optionalText="Opsional"
            helperText="Tanggal pertama kali bergabung di perusahaan (kontrak / masuk awal); tidak berubah saat perpanjangan kontrak."
            error={topErrors.joinDate}
          >
            <TextInput
              id={joinDateId}
              type="date"
              value={draft.joinDate}
              hasError={Boolean(topErrors.joinDate)}
              disabled={saving}
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('joinDate');
                clearTopError('employmentStartDate');
                setDraft((prev) => ({
                  ...prev,
                  joinDate: event.target.value,
                }));
              }}
            />
          </FormField>

          <FormField
            id={employmentStartDateId}
            label={isPermanentEmployee ? 'Tanggal Mulai Status' : 'Tanggal Mulai Kontrak'}
            helperText={
              isPermanentEmployee
                ? 'Tanggal penetapan atau mulai status karyawan tetap.'
                : 'Tanggal awal kontrak atau perpanjangan kontrak berjalan.'
            }
            error={topErrors.employmentStartDate}
          >
            <TextInput
              id={employmentStartDateId}
              type="date"
              value={draft.employmentStartDate}
              min={draft.joinDate || undefined}
              hasError={Boolean(topErrors.employmentStartDate)}
              disabled={saving}
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('employmentStartDate');
                setDraft((prev) => ({
                  ...prev,
                  employmentStartDate: event.target.value,
                }));
              }}
            />
          </FormField>

          <FormField
            id={employmentEndDateId}
            label="Tanggal Berakhir Kontrak"
            optionalText={isPermanentEmployee ? 'Opsional' : undefined}
            helperText={
              isPermanentEmployee
                ? 'Dikosongkan otomatis untuk karyawan tetap.'
                : isContractEmployee
                  ? 'Isi sesuai tanggal berakhir kontrak kerja berjalan.'
                  : undefined
            }
            error={topErrors.employmentEndDate}
          >
            <TextInput
              id={employmentEndDateId}
              type="date"
              value={isPermanentEmployee ? '' : draft.employmentEndDate}
              min={draft.employmentStartDate || undefined}
              hasError={Boolean(topErrors.employmentEndDate)}
              disabled={saving || isPermanentEmployee}
              className="tabular-nums"
              onChange={(event) => {
                clearTopError('employmentEndDate');
                setDraft((prev) => ({
                  ...prev,
                  employmentEndDate: event.target.value,
                }));
              }}
            />
          </FormField>
        </div>

        {needsSpecificSupervisor ? (
          <FormField
            id={directSupervisorEmployeeId}
            label="Atasan Langsung"
            required={salesSupervisorOptionsData.options.length > 0}
            helperText={
              salesSupervisorOptionsData.options.length > 0
                ? 'Khusus posisi Sales: pilih 1 Supervisor Sales spesifik yang membawahi karyawan ini.'
                : 'Belum ada karyawan aktif pada posisi Sales Supervisor di Database Karyawan.'
            }
            error={topErrors.directSupervisorEmployeeId}
          >
            <SelectInput
              id={directSupervisorEmployeeId}
              value={salesSupervisorOptionsData.selectedValue}
              options={salesSupervisorOptionsData.options}
              hasError={Boolean(topErrors.directSupervisorEmployeeId)}
              disabled={saving || salesSupervisorOptionsData.options.length === 0}
              clearable
              placeholder="Pilih SPV Sales atasan langsung..."
              searchPlaceholder="Cari nama, kode karyawan, atau area SPV Sales..."
              emptyText="Tidak ada Supervisor Sales yang cocok."
              onValueChange={(nextSupervisorId) => {
                clearTopError('directSupervisorEmployeeId');
                const picked =
                  salesSupervisorOptionsData.byId.get(nextSupervisorId) ?? null;
                setDraft((prev) => ({
                  ...prev,
                  directSupervisorEmployeeId: picked?.id ?? '',
                  directSupervisorEmployeeCode: picked?.employeeCode ?? '',
                  directSupervisorName: picked?.fullName ?? '',
                }));
              }}
            />
          </FormField>
        ) : null}

        <SupervisorPreviewPanel
          resolvedPosition={draft.position}
          resolution={supervisorResolution}
          requiresSpecificSupervisor={needsSpecificSupervisor}
          selectedSupervisor={salesSupervisorOptionsData.selectedSupervisor}
        />
      </FormSectionCard>

      <AddressFieldset
        title="Alamat KTP"
        value={draft.ktpAddress}
        onChange={(updater) =>
          setDraft((prev) => {
            const nextKtp = updater(prev.ktpAddress);
            return {
              ...prev,
              ktpAddress: nextKtp,
              domicileAddress: prev.sameAsKtp
                ? copyKtpFieldsIntoDomicile(nextKtp, prev.domicileAddress)
                : prev.domicileAddress,
            };
          })
        }
        onAutoHydrate={(updater) =>
          setDraft((prev) => {
            const nextKtp = updater(prev.ktpAddress);
            return {
              ...prev,
              ktpAddress: nextKtp,
              domicileAddress: prev.sameAsKtp
                ? copyKtpFieldsIntoDomicile(nextKtp, prev.domicileAddress)
                : prev.domicileAddress,
            };
          })
        }
        errors={ktpErrors}
        onClearError={(field) => clearAddressError(setKtpErrors, field)}
        disabled={saving}
      />

      <AddressFieldset
        title="Alamat Domisili & Koordinat"
        value={draft.domicileAddress}
        onChange={(updater) =>
          setDraft((prev) => {
            const nextDom = updater(prev.domicileAddress);
            const onlyCoordsChanged =
              nextDom.province === prev.domicileAddress.province &&
              nextDom.city === prev.domicileAddress.city &&
              nextDom.district === prev.domicileAddress.district &&
              nextDom.village === prev.domicileAddress.village &&
              nextDom.rt === prev.domicileAddress.rt &&
              nextDom.rw === prev.domicileAddress.rw &&
              nextDom.detail === prev.domicileAddress.detail &&
              nextDom.postalCode === prev.domicileAddress.postalCode;

            return {
              ...prev,
              sameAsKtp: onlyCoordsChanged ? prev.sameAsKtp : false,
              domicileAddress: nextDom,
            };
          })
        }
        onAutoHydrate={(updater) =>
          setDraft((prev) => ({
            ...prev,
            domicileAddress: updater(prev.domicileAddress),
          }))
        }
        errors={domicileErrors}
        onClearError={(field) => clearAddressError(setDomicileErrors, field)}
        disabled={saving}
        withCoordinates
        headerExtra={
          <label
            htmlFor={sameAsKtpId}
            className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer select-none min-h-[32px]"
          >
            <input
              id={sameAsKtpId}
              type="checkbox"
              checked={draft.sameAsKtp}
              disabled={saving}
              onChange={(event) => {
                const checked = event.target.checked;
                setDraft((prev) => ({
                  ...prev,
                  sameAsKtp: checked,
                  domicileAddress: checked
                    ? copyKtpFieldsIntoDomicile(
                        prev.ktpAddress,
                        prev.domicileAddress,
                      )
                    : prev.domicileAddress,
                }));
                if (checked) {
                  setDomicileErrors((prev) => ({
                    latitude: prev.latitude,
                    longitude: prev.longitude,
                  }));
                }
              }}
              className="h-4 w-4 rounded border-border-strong text-brand focus-visible:outline-2 focus-visible:outline-focus-ring"
            />
            <span>Sama dengan KTP</span>
          </label>
        }
      />

      <EmergencyContactsFieldset
        title="Kontak Darurat"
        contacts={draft.emergencyContacts}
        errors={emergencyContactErrors}
        disabled={saving}
        onChangeContact={handleEmergencyContactChange}
      />

      <BottomAction
        label={mode === 'create' ? 'Simpan Karyawan' : 'Simpan Perubahan'}
        type="submit"
        form={formId}
        loading={saving}
      />
    </form>
  );
}
