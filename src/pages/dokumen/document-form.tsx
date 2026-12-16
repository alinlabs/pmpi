import { useId, useMemo, useRef, useState, type FormEvent, type MutableRefObject, type Ref } from 'react';
import { BottomAction } from '../../components/bottom-action';
import { Button, LinkButton } from '../../components/button';
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import {
  isEmployeeActive,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { LetterNumberRegisterEntry } from '../../data/schemas/letter-number-register-schema';
import {
  createSubmissionInputSchema,
  type CreateSubmissionInput,
  type SubmissionRequest,
  type SubmissionStatus,
} from '../../data/schemas/submission-request-schema';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import {
  buildEmployeeNameOptions,
  findMatchingEmployeeForDocument,
  resolveEmployeeDirectSupervisorDetails,
  toSubmissionEmployee,
} from '../../features/documents/document-employee-resolver';
import {
  buildOfficialComboboxOptions,
  extractOfficialFieldsFromRecord,
  getDocumentPartyConfig,
  resolveLegacyOfficialLabel,
  resolveMatchedOfficialEmployee,
} from '../../features/documents/document-party-config';
import {
  buildHrgaEmployeeSnapshot,
  calculatePbCompensation,
  findMatchingEmployeeByCodeOrName,
  formatKtpStreetWithRtRw,
  PMPI_OFFICIAL_ENTITY,
} from '../../features/documents/hrga-legal-helpers';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import {
  computeAutoLetterNumberParts,
  resolveLetterBookFromCategory,
  supportsSegmentedLetterNumber,
} from '../../features/documents/hrga-letter-number';
import {
  applyBookFormatOverrideToSettings,
  clearFormatControlledSegmentOverrides,
  normalizeLocalBookFormatOverride,
} from '../../features/documents/letter-number-form-format';
import {
  useLetterNumberFormatSettings,
  type LetterBookFormatConfig,
} from '../../features/documents/letter-number-format-settings';
import {
  calculateWorkingDays,
  formatWorkWeekSummary,
} from '../../features/leave-requests/leave-day-calculator';
import {
  syncPkwtOnDurationChange,
  syncPkwtOnEmployeePrefill,
  syncPkwtOnEndDateChange,
  syncPkwtOnStartDateChange,
} from '../../features/documents/pkwt-duration';
import { mergeFormChecklistItems } from '../../features/documents/form-checklist';
import {
  buildInterviewPejabatOptions,
  findMatchingPejabatOptionId,
} from '../../features/documents/interview-checklist';
import { getTodayDateOnly } from '../../lib/date-only';
import { calculateTimeDurationMinutes } from '../../lib/time-range';
import type { PdfViewerSource } from '../../pdf-generator/types';
import {
  PdfDocumentViewer,
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';
import { DocumentDetailFields } from './document-detail-fields';
import { InterviewChecklistSectionsCards } from './interview-checklist-fields';
import { RegisterFormatModal } from './register-format-modal';
import { SuratTeguranAdditionalCards } from './surat-teguran-sections';
import {
  buildCandidateDocumentPayload,
  buildInitialDocumentValues,
  buildUnsavedPreviewSubmissionRequest,
  getCategorySectionTitle,
  type DocumentFieldErrors,
  type DocumentFormValues,
} from './document-form-helpers';
import type { LetterNumberSegmentKey } from './letter-number-input';

const LEGACY_EMPLOYEE_OPTION = '__legacy__';
const LEGACY_REPRESENTATIVE_OPTION = '__legacy_rep__';
const LEGACY_INTERVIEWER_OPTION = '__legacy_interviewer__';

export interface DocumentFormProps {
  categoryCatalog: SubmissionCategoryCatalogItem;
  companyName?: string;
  workWeek: readonly number[];
  holidays: readonly string[];
  timeZone: string;
  employees?: readonly EmployeeRecord[];
  jobRoles?: readonly JobRole[];
  existingDocuments?: readonly SubmissionRequest[];
  registerEntries?: readonly LetterNumberRegisterEntry[];
  initialRecord?: SubmissionRequest | null;
  initialEmployeeId?: string | null;
  submitting: boolean;
  submitError?: string | null;
  previewOpen?: boolean;
  onOpenPdfPreview?: () => void;
  pdfViewerRef?: Ref<PdfDocumentViewerHandle>;
  pdfZoom?: PdfZoomPreset;
  onPdfReady?: () => void;
  getValuesRef?: MutableRefObject<(() => DocumentFormValues) | null>;
  onSubmit: (
    payload: CreateSubmissionInput & { status: SubmissionStatus },
  ) => Promise<void>;
}

function applyEmployeePrefillToValues(
  prev: DocumentFormValues,
  matched: EmployeeRecord,
  options: {
    category: SubmissionCategoryCatalogItem['category'];
    isHrgaCategory: boolean;
    todayIso: string;
    applyCategoryFields: boolean;
    overwritePbDates: boolean;
    employees: readonly EmployeeRecord[];
    jobRoles: readonly JobRole[];
  },
): DocumentFormValues {
  const {
    category,
    isHrgaCategory,
    todayIso,
    applyCategoryFields,
    overwritePbDates,
    employees,
    jobRoles,
  } = options;
  const resolved = toSubmissionEmployee(matched);
  const supervisorDetails = resolveEmployeeDirectSupervisorDetails({
    employee: matched,
    employees,
    jobRoles,
  });
  const snapshot = isHrgaCategory ? buildHrgaEmployeeSnapshot(matched) : prev.pkwtEmployeeSnapshot;
  if (!applyCategoryFields) {
    return {
      ...prev,
      fullName: resolved.fullName,
      employeeNumber: resolved.employeeNumber ?? '',
      position: resolved.position,
      department: resolved.department,
      pkwtEmployeeSnapshot: snapshot,
    };
  }
  const offeringAddress = matched.ktpAddress
    ? [
        [
          formatKtpStreetWithRtRw(matched.ktpAddress),
          matched.ktpAddress.village ? `Desa ${matched.ktpAddress.village}` : '',
          matched.ktpAddress.district ? `Kec. ${matched.ktpAddress.district}` : '',
        ]
          .filter(Boolean)
          .join(', '),
        matched.ktpAddress.city?.trim() || '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const syncedPkwt =
    category === 'surat-pkwt'
      ? syncPkwtOnEmployeePrefill(
          {
            startDate: prev.startDate,
            durationMonths: prev.pkwtDurationMonths,
            endDate: prev.endDate,
          },
          matched.employmentStartDate,
          matched.employmentEndDate,
        )
      : null;

  const pbStart =
    category === 'pb-kompensasi'
      ? matched.employmentStartDate || matched.joinDate || (overwritePbDates ? '' : prev.joinDate)
      : prev.joinDate;
  const pbEnd =
    category === 'pb-kompensasi'
      ? matched.employmentEndDate || (overwritePbDates ? '' : prev.effectiveDate)
      : prev.effectiveDate;
  const pbCalc =
    category === 'pb-kompensasi' ? calculatePbCompensation(pbStart, pbEnd) : null;

  return {
    ...prev,
    fullName: resolved.fullName,
    employeeNumber: resolved.employeeNumber ?? '',
    position: resolved.position,
    department: resolved.department,
    pkwtEmployeeSnapshot: snapshot,
    ...(syncedPkwt
      ? {
          requestDate: syncedPkwt.startDate || prev.requestDate,
          startDate: syncedPkwt.startDate,
          pkwtDurationMonths: syncedPkwt.durationMonths,
          endDate: syncedPkwt.endDate,
        }
      : {}),
    ...(category === 'surat-offering'
      ? {
          targetJoinDate: matched.employmentStartDate || prev.targetJoinDate,
          recipientAddress: offeringAddress || prev.recipientAddress,
          directSupervisor: supervisorDetails.supervisorPosition,
        }
      : {}),
    ...(category === 'permohonan-cuti' ||
    category === 'izin-masuk-terlambat' ||
    category === 'izin-keluar' ||
    category === 'izin-tidak-masuk-kerja'
      ? {
          supervisorName: supervisorDetails.supervisorName,
        }
      : {}),
    ...(category === 'surat-peringatan'
      ? {
          requesterName: supervisorDetails.supervisorName,
        }
      : {}),
    ...(category === 'pb-kompensasi'
      ? {
          joinDate: pbStart,
          effectiveDate: pbEnd,
          pkwtNumber: matched.referenceNumber?.trim() || (overwritePbDates ? '' : prev.pkwtNumber),
          pkwtDate: matched.employmentStartDate || (overwritePbDates ? '' : prev.pkwtDate),
          compensationAmount: pbCalc?.valid
            ? pbCalc.formattedInput
            : overwritePbDates
              ? ''
              : prev.compensationAmount,
        }
      : {}),
    ...(category === 'surat-phk'
      ? {
          joinDate: matched.joinDate || matched.employmentStartDate || prev.joinDate,
          effectiveDate: matched.employmentEndDate || prev.effectiveDate,
          pkwtNumber: matched.referenceNumber?.trim() || prev.pkwtNumber,
          pkwtDate: matched.employmentStartDate || prev.pkwtDate,
        }
      : {}),
    ...(category === 'sk-kerja' || category === 'surat-referensi'
      ? {
          joinDate: matched.joinDate || matched.employmentStartDate || prev.joinDate,
          endDate: matched.employmentEndDate || prev.endDate,
        }
      : {}),
    ...(category === 'perjanjian-kerahasiaan'
      ? {
          effectiveDate:
            matched.employmentStartDate || matched.joinDate || prev.effectiveDate,
        }
      : {}),
    ...(category === 'form-checklist'
      ? {
          joinDate: matched.joinDate || matched.employmentStartDate || prev.joinDate,
          requestDate: prev.requestDate || todayIso,
        }
      : {}),
    ...(category === 'mutasi-demosi'
      ? {
          currentGrade: matched.grade?.trim() || prev.currentGrade,
          currentStatus:
            matched.employmentStatus === 'tetap'
              ? 'Karyawan Tetap'
              : matched.employmentStatus === 'kontrak'
                ? 'Karyawan Kontrak (PKWT)'
                : prev.currentStatus,
        }
      : {}),
    ...(category === 'surat-teguran'
      ? {
          directSupervisor: supervisorDetails.supervisorPosition,
        }
      : {}),
  };
}

export function DocumentForm({
  categoryCatalog,
  companyName = PMPI_OFFICIAL_ENTITY.companyNameFull,
  workWeek,
  holidays,
  timeZone,
  employees = [],
  jobRoles = [],
  existingDocuments = [],
  registerEntries = [],
  initialRecord,
  initialEmployeeId,
  submitting,
  submitError,
  previewOpen = false,
  onOpenPdfPreview,
  pdfViewerRef,
  pdfZoom = 1,
  onPdfReady,
  getValuesRef,
  onSubmit,
}: DocumentFormProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const category = categoryCatalog.category;
  const formatSettings = useLetterNumberFormatSettings();
  const activeSubtypes = useMemo(
    () => categoryCatalog.subtypes.filter((item) => item.active),
    [categoryCatalog],
  );

  const requiresActiveEmployee =
    category === 'pb-kompensasi' || category === 'surat-pkwt';

  const activeEmployeeOptions = useMemo(
    () =>
      buildEmployeeNameOptions(employees, {
        activeOnly: requiresActiveEmployee,
      }),
    [employees, requiresActiveEmployee],
  );

  const initialMatchedEmployee = useMemo(() => {
    if (initialRecord) {
      return findMatchingEmployeeForDocument(employees, initialRecord.employee);
    }
    if (initialEmployeeId) {
      const candidate = employees.find((item) => item.id === initialEmployeeId) ?? null;
      if (requiresActiveEmployee && candidate && !isEmployeeActive(candidate)) {
        return null;
      }
      return candidate;
    }
    return null;
  }, [employees, initialRecord, initialEmployeeId, requiresActiveEmployee]);

  const employeeOptions = useMemo(() => {
    if (
      requiresActiveEmployee &&
      initialRecord &&
      initialMatchedEmployee &&
      !isEmployeeActive(initialMatchedEmployee)
    ) {
      return buildEmployeeNameOptions(
        [
          ...employees.filter(isEmployeeActive),
          initialMatchedEmployee,
        ],
      );
    }
    return activeEmployeeOptions;
  }, [
    activeEmployeeOptions,
    employees,
    initialMatchedEmployee,
    initialRecord,
    requiresActiveEmployee,
  ]);

  const partyConfig = useMemo(() => getDocumentPartyConfig(category), [category]);
  const hasSingleOfficialPicker =
    partyConfig.mode !== 'none' && partyConfig.mode !== 'interview-dual';

  const initialMatchedOfficial = useMemo(() => {
    if (!hasSingleOfficialPicker || !initialRecord) return null;
    return resolveMatchedOfficialEmployee(employees, initialRecord);
  }, [employees, hasSingleOfficialPicker, initialRecord]);

  const legacyRepresentativeName = useMemo(
    () =>
      resolveLegacyOfficialLabel(
        category,
        initialRecord,
        initialMatchedOfficial,
      ),
    [category, initialMatchedOfficial, initialRecord],
  );

  const officialEmployeeOptions = useMemo(() => {
    const activeOnly = buildEmployeeNameOptions(employees, { activeOnly: true });
    const baseList =
      activeOnly.length > 0
        ? activeOnly
        : buildEmployeeNameOptions(employees, { activeOnly: false });
    if (initialMatchedOfficial && !isEmployeeActive(initialMatchedOfficial)) {
      const alreadyIncluded = baseList.some(
        (opt) => opt.id === initialMatchedOfficial.id,
      );
      if (!alreadyIncluded) {
        return buildEmployeeNameOptions([
          ...baseList.map((opt) => opt.employee),
          initialMatchedOfficial,
        ]);
      }
    }
    return baseList;
  }, [employees, initialMatchedOfficial]);

  const targetComboboxOptions = useMemo(
    () => buildOfficialComboboxOptions(employeeOptions),
    [employeeOptions],
  );
  const officialComboboxOptions = useMemo(
    () => buildOfficialComboboxOptions(officialEmployeeOptions),
    [officialEmployeeOptions],
  );

  const interviewPejabatOptions = useMemo(
    () =>
      category === 'checklist-interview'
        ? buildInterviewPejabatOptions(employees)
        : [],
    [category, employees],
  );

  const initialMatchedInterviewer = useMemo(() => {
    if (
      category !== 'checklist-interview' ||
      !initialRecord ||
      initialRecord.category !== 'checklist-interview'
    ) {
      return null;
    }
    const name = formatContractPersonName(initialRecord.details.interviewerName ?? '');
    if (!name) return null;
    return findMatchingEmployeeByCodeOrName(employees, { name });
  }, [category, employees, initialRecord]);

  const legacyInterviewerName = useMemo(() => {
    if (
      category !== 'checklist-interview' ||
      !initialRecord ||
      initialRecord.category !== 'checklist-interview' ||
      initialMatchedInterviewer
    ) {
      return undefined;
    }
    const name = formatContractPersonName(initialRecord.details.interviewerName ?? '');
    return name || undefined;
  }, [category, initialMatchedInterviewer, initialRecord]);

  const initialMatchedInterviewRep = useMemo(() => {
    if (
      category !== 'checklist-interview' ||
      !initialRecord ||
      initialRecord.category !== 'checklist-interview'
    ) {
      return null;
    }
    const name = formatContractPersonName(initialRecord.details.representativeName ?? '');
    if (!name) return null;
    return findMatchingEmployeeByCodeOrName(employees, { name });
  }, [category, employees, initialRecord]);

  const legacyInterviewRepName = useMemo(() => {
    if (
      category !== 'checklist-interview' ||
      !initialRecord ||
      initialRecord.category !== 'checklist-interview' ||
      initialMatchedInterviewRep
    ) {
      return undefined;
    }
    const name = formatContractPersonName(initialRecord.details.representativeName ?? '');
    return name || undefined;
  }, [category, initialMatchedInterviewRep, initialRecord]);

  const isHrgaCategory = categoryCatalog.group === 'hrga';

  const todayIso = useMemo(() => getTodayDateOnly(timeZone), [timeZone]);

  const [values, setValues] = useState<DocumentFormValues>(() => {
    let initial = buildInitialDocumentValues(categoryCatalog, initialRecord);
    if (
      !initialRecord &&
      (category === 'form-checklist' ||
        category === 'checklist-interview' ||
        categoryCatalog.group === 'umum')
    ) {
      initial = {
        ...initial,
        requestDate: initial.requestDate || todayIso,
        ...(category === 'izin-tidak-masuk-kerja'
          ? { date: initial.date || initial.requestDate || todayIso }
          : {}),
      };
    }
    if (initialMatchedEmployee) {
      initial = applyEmployeePrefillToValues(initial, initialMatchedEmployee, {
        category,
        isHrgaCategory,
        todayIso,
        applyCategoryFields: !initialRecord,
        overwritePbDates: !initialRecord,
        employees,
        jobRoles,
      });
      if (initialRecord) {
        const supervisorDetails = resolveEmployeeDirectSupervisorDetails({
          employee: initialMatchedEmployee,
          employees,
          jobRoles,
        });
        if (
          (category === 'surat-offering' || category === 'surat-teguran') &&
          !initial.directSupervisor.trim()
        ) {
          initial = {
            ...initial,
            directSupervisor: supervisorDetails.supervisorPosition,
          };
        } else if (
          (category === 'permohonan-cuti' ||
            category === 'izin-masuk-terlambat' ||
            category === 'izin-keluar' ||
            category === 'izin-tidak-masuk-kerja') &&
          !initial.supervisorName.trim()
        ) {
          initial = {
            ...initial,
            supervisorName: supervisorDetails.supervisorName,
          };
        } else if (
          category === 'surat-peringatan' &&
          !initial.requesterName.trim()
        ) {
          initial = {
            ...initial,
            requesterName: supervisorDetails.supervisorName,
          };
        }
      }
    }
    if (initialMatchedOfficial && hasSingleOfficialPicker) {
      if (partyConfig.mode === 'representative') {
        initial = {
          ...initial,
          representativeEmployeeNumber:
            initial.representativeEmployeeNumber ||
            initialMatchedOfficial.employeeCode.trim(),
          representativeName: formatContractPersonName(
            initialMatchedOfficial.fullName,
          ),
          representativeTitle:
            initial.representativeTitle || initialMatchedOfficial.position.trim(),
        };
      } else if (partyConfig.mode === 'signer') {
        initial = {
          ...initial,
          signerName: formatContractPersonName(initialMatchedOfficial.fullName),
          signerTitle:
            initial.signerTitle || initialMatchedOfficial.position.trim(),
        };
      } else if (partyConfig.mode === 'issuer') {
        initial = {
          ...initial,
          issuerName: formatContractPersonName(initialMatchedOfficial.fullName),
          issuerTitle:
            initial.issuerTitle || initialMatchedOfficial.position.trim(),
        };
      } else if (partyConfig.mode === 'requester') {
        initial = {
          ...initial,
          requesterName: formatContractPersonName(initialMatchedOfficial.fullName),
        };
      }
    }
    return initial;
  });
  const [errors, setErrors] = useState<DocumentFieldErrors>({});
  const [pbCompensationCustom, setPbCompensationCustom] = useState<boolean>(() =>
    Boolean(
      category === 'pb-kompensasi' &&
        initialRecord?.category === 'pb-kompensasi' &&
        initialRecord.details.compensationAmount?.trim(),
    ),
  );
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(() => {
    if (initialMatchedEmployee) return initialMatchedEmployee.id;
    if (initialRecord) return LEGACY_EMPLOYEE_OPTION;
    return '';
  });
  const [selectedRepresentativeId, setSelectedRepresentativeId] = useState<string>(() => {
    if (initialMatchedOfficial) return initialMatchedOfficial.id;
    if (legacyRepresentativeName) return LEGACY_REPRESENTATIVE_OPTION;
    return '';
  });

  const [pendingSubmitStatus, setPendingSubmitStatus] =
    useState<SubmissionStatus | null>(null);
  const [formatModalOpen, setFormatModalOpen] = useState(false);
  const [localBookFormatOverride, setLocalBookFormatOverride] =
    useState<LetterBookFormatConfig | null>(null);

  const activeLetterBookId = useMemo(
    () =>
      supportsSegmentedLetterNumber(category)
        ? resolveLetterBookFromCategory(category)
        : null,
    [category],
  );

  const effectiveFormatSettings = useMemo(
    () =>
      applyBookFormatOverrideToSettings(
        formatSettings,
        activeLetterBookId,
        localBookFormatOverride,
      ),
    [formatSettings, activeLetterBookId, localBookFormatOverride],
  );

  const latestValuesRef = useRef(values);
  latestValuesRef.current = values;
  if (getValuesRef) {
    getValuesRef.current = () => latestValuesRef.current;
  }

  const autoLetterParts = useMemo(() => {
    if (!supportsSegmentedLetterNumber(category)) {
      return undefined;
    }
    const activeDate = category === 'surat-pkwt' ? values.startDate : values.requestDate;
    return computeAutoLetterNumberParts({
      category,
      dateIso: activeDate,
      fallbackDateIso: todayIso,
      existingDocuments,
      registerEntries,
      excludeDocumentId: initialRecord?.id,
      formatSettings: effectiveFormatSettings,
    });
  }, [
    category,
    values.startDate,
    values.requestDate,
    todayIso,
    existingDocuments,
    registerEntries,
    initialRecord?.id,
    effectiveFormatSettings,
  ]);

  const selectedSubtype = useMemo(
    () => categoryCatalog.subtypes.find((item) => item.code === values.typeCode) ?? null,
    [categoryCatalog, values.typeCode],
  );

  const dayCalculation = useMemo(
    () =>
      calculateWorkingDays({
        startDate: values.startDate,
        endDate: values.endDate,
        workWeek,
        holidays,
      }),
    [values.startDate, values.endDate, workWeek, holidays],
  );

  const timeCalculation = useMemo(() => {
    if (category !== 'izin-keluar' || !values.endTime.trim()) {
      return null;
    }
    return calculateTimeDurationMinutes(values.startTime, values.endTime);
  }, [category, values.startTime, values.endTime]);

  const workWeekSummary = useMemo(() => formatWorkWeekSummary(workWeek), [workWeek]);

  const selectedEmployeeRecord = useMemo(
    () => employees.find((item) => item.id === selectedEmployeeId) ?? null,
    [employees, selectedEmployeeId],
  );

  const pbCompensationCalc = useMemo(() => {
    if (category !== 'pb-kompensasi') return null;
    return calculatePbCompensation(values.joinDate, values.effectiveDate);
  }, [category, values.joinDate, values.effectiveDate]);

  const previewPdfSource = useMemo<PdfViewerSource | null>(() => {
    if (!previewOpen) return null;

    const workingDays = dayCalculation.valid ? dayCalculation.workingDays : 0;
    const durationMinutes =
      category === 'izin-keluar' && values.endTime.trim() && timeCalculation?.valid
        ? timeCalculation.minutes
        : undefined;

    const previewRequest = buildUnsavedPreviewSubmissionRequest({
      categoryCatalog,
      values,
      workingDays,
      durationMinutes,
      autoLetterParts,
      initialRecord,
      forceSubmitAutoLetterNumber: Boolean(localBookFormatOverride),
    });

    const resolvedTypeCode = previewRequest.details.typeCode;
    const subtypeMeta =
      categoryCatalog.subtypes.find((item) => item.code === resolvedTypeCode) ?? null;

    const resolvedRepresentativeRecord =
      findMatchingEmployeeByCodeOrName(employees, {
        employeeNumber: values.representativeEmployeeNumber,
        name:
          values.representativeName.trim() ||
          PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
      }) ?? null;

    const supervisorDetails = resolveEmployeeDirectSupervisorDetails({
      employee: selectedEmployeeRecord,
      employees,
      jobRoles,
    });

    return {
      kind: 'submission-document',
      request: previewRequest,
      categoryCatalog,
      companyName,
      subtypeLabel: subtypeMeta?.label ?? resolvedTypeCode ?? '',
      requiresAttachment: subtypeMeta?.requiresAttachment ?? false,
      workWeekSummary,
      employeeRecord: selectedEmployeeRecord,
      representativeRecord: resolvedRepresentativeRecord,
      supervisorName: supervisorDetails.supervisorName || null,
      supervisorPosition: supervisorDetails.supervisorPosition || null,
    };
  }, [
    previewOpen,
    dayCalculation,
    category,
    values,
    timeCalculation,
    categoryCatalog,
    autoLetterParts,
    initialRecord,
    localBookFormatOverride,
    companyName,
    workWeekSummary,
    selectedEmployeeRecord,
    employees,
    jobRoles,
  ]);

  function updateField<K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) {
    if (category === 'pb-kompensasi' && key === 'compensationAmount') {
      setPbCompensationCustom(true);
    }

    setValues((prev) => {
      const next: DocumentFormValues = {
        ...prev,
        [key]: value,
        ...(category === 'pakta-integritas' && key === 'effectiveDate'
          ? { requestDate: value as string }
          : {}),
        ...(category === 'izin-tidak-masuk-kerja' && key === 'requestDate'
          ? { date: value as string }
          : {}),
        ...(category === 'izin-sakit' && key === 'typeCode'
          ? {
              hasDoctorNote:
                prev.izinSakitApprovalMode !== 'hr-only' &&
                (value === 'SAKIT_SURAT_DOKTER' || value === 'SAKIT_RAWAT_INAP'),
              isInpatient:
                prev.izinSakitApprovalMode !== 'hr-only' &&
                value === 'SAKIT_RAWAT_INAP',
            }
          : {}),
        ...(category === 'izin-sakit' && key === 'izinSakitApprovalMode'
          ? value === 'hr-only'
            ? {
                hasDoctorNote: false,
                isInpatient: false,
              }
            : {
                hasDoctorNote:
                  prev.typeCode === 'SAKIT_SURAT_DOKTER' ||
                  prev.typeCode === 'SAKIT_RAWAT_INAP',
                isInpatient: prev.typeCode === 'SAKIT_RAWAT_INAP',
              }
          : {}),
        ...(category === 'dispensasi-karyawan' && key === 'typeCode'
          ? value === 'DISPENSASI_TERLAMBAT_DATANG'
            ? {
                actualInTime: prev.actualInTime || '09:00',
                actualOutTime: '',
              }
            : value === 'DISPENSASI_PULANG_CEPAT'
              ? {
                  actualInTime: '',
                  actualOutTime: prev.actualOutTime || '15:00',
                }
              : {
                  actualInTime: prev.actualInTime || '08:00',
                  actualOutTime: prev.actualOutTime,
                }
          : {}),
      };

      if (
        category === 'pb-kompensasi' &&
        (key === 'joinDate' || key === 'effectiveDate') &&
        !pbCompensationCustom
      ) {
        const calc = calculatePbCompensation(next.joinDate, next.effectiveDate);
        next.compensationAmount = calc.valid ? calc.formattedInput : '';
      }

      return next;
    });
    if (
      category === 'izin-sakit' &&
      key === 'izinSakitApprovalMode' &&
      value === 'hr-only'
    ) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.fullName;
        delete next.startDate;
        delete next.endDate;
        delete next.reason;
        delete next.requestDate;
        return next;
      });
    } else if (
      errors[key] ||
      (category === 'pakta-integritas' && key === 'effectiveDate' && errors.requestDate) ||
      (category === 'izin-tidak-masuk-kerja' && key === 'requestDate' && errors.date) ||
      (category === 'surat-teguran' &&
        key === 'teguranIncidentEntries' &&
        errors.incidentDate)
    ) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        if (category === 'pakta-integritas' && key === 'effectiveDate') {
          delete next.requestDate;
        }
        if (category === 'izin-tidak-masuk-kerja' && key === 'requestDate') {
          delete next.date;
        }
        if (category === 'surat-teguran' && key === 'teguranIncidentEntries') {
          delete next.incidentDate;
        }
        return next;
      });
    }
  }

  function handleChecklistItemChange(
    code: string,
    patch: { checked?: boolean; note?: string },
  ) {
    setValues((prev) => ({
      ...prev,
      checklistItems: mergeFormChecklistItems(prev.checklistItems).map((item) =>
        item.code === code
          ? {
              ...item,
              ...(patch.checked !== undefined ? { checked: patch.checked } : {}),
              ...(patch.note !== undefined ? { note: patch.note } : {}),
            }
          : item,
      ),
    }));
  }

  function handleToggleAllChecklist(checked: boolean) {
    setValues((prev) => ({
      ...prev,
      checklistItems: mergeFormChecklistItems(prev.checklistItems).map((item) => ({
        ...item,
        checked,
      })),
    }));
  }

  function handleRecalculatePbCompensation() {
    if (category !== 'pb-kompensasi') return;
    setPbCompensationCustom(false);
    const calc = calculatePbCompensation(values.joinDate, values.effectiveDate);
    setValues((prev) => ({
      ...prev,
      compensationAmount: calc.valid ? calc.formattedInput : prev.compensationAmount,
    }));
  }

  function handleStartDateChange(nextStart: string) {
    if (category === 'surat-pkwt') {
      setValues((prev) => {
        const synced = syncPkwtOnStartDateChange(
          {
            startDate: prev.startDate,
            durationMonths: prev.pkwtDurationMonths,
            endDate: prev.endDate,
          },
          nextStart,
        );
        return {
          ...prev,
          requestDate: synced.startDate,
          startDate: synced.startDate,
          pkwtDurationMonths: synced.durationMonths,
          endDate: synced.endDate,
        };
      });
    } else {
      setValues((prev) => ({
        ...prev,
        startDate: nextStart,
        endDate: prev.endDate && prev.endDate < nextStart ? nextStart : prev.endDate,
      }));
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next.startDate;
      delete next.endDate;
      if (category === 'surat-pkwt') {
        delete next.requestDate;
        delete next.pkwtDurationMonths;
      }
      return next;
    });
  }

  function handlePkwtDurationChange(nextRawDuration: string) {
    setValues((prev) => {
      const synced = syncPkwtOnDurationChange(
        {
          startDate: prev.startDate,
          durationMonths: prev.pkwtDurationMonths,
          endDate: prev.endDate,
        },
        nextRawDuration,
      );
      return {
        ...prev,
        startDate: synced.startDate,
        pkwtDurationMonths: synced.durationMonths,
        endDate: synced.endDate,
      };
    });
    setErrors((prev) => {
      const next = { ...prev };
      delete next.pkwtDurationMonths;
      delete next.endDate;
      return next;
    });
  }

  function handleEndDateChange(nextEnd: string) {
    if (category === 'surat-pkwt') {
      setValues((prev) => {
        const synced = syncPkwtOnEndDateChange(
          {
            startDate: prev.startDate,
            durationMonths: prev.pkwtDurationMonths,
            endDate: prev.endDate,
          },
          nextEnd,
        );
        return {
          ...prev,
          startDate: synced.startDate,
          pkwtDurationMonths: synced.durationMonths,
          endDate: synced.endDate,
        };
      });
      setErrors((prev) => {
        const next = { ...prev };
        delete next.endDate;
        delete next.pkwtDurationMonths;
        return next;
      });
      return;
    }
    updateField('endDate', nextEnd);
  }

  function handlePickRepresentative(employeeId: string) {
    setSelectedRepresentativeId(employeeId);

    if (employeeId === LEGACY_REPRESENTATIVE_OPTION && initialRecord) {
      const legacy = extractOfficialFieldsFromRecord(initialRecord);
      setValues((prev) => {
        if (partyConfig.mode === 'signer') {
          return {
            ...prev,
            signerName: legacy.name,
            signerTitle: legacy.title,
          };
        }
        if (partyConfig.mode === 'issuer') {
          return {
            ...prev,
            issuerName: legacy.name,
            issuerTitle: legacy.title,
          };
        }
        if (partyConfig.mode === 'requester') {
          return {
            ...prev,
            requesterName: legacy.name,
          };
        }
        return {
          ...prev,
          representativeEmployeeNumber: legacy.employeeNumber,
          representativeName: legacy.name,
          representativeTitle: legacy.title,
        };
      });
    } else {
      const matched = employees.find((item) => item.id === employeeId);
      setValues((prev) => {
        const nextName = matched ? formatContractPersonName(matched.fullName) : '';
        const nextTitle = matched ? matched.position.trim() : '';
        const nextEmpNo = matched ? matched.employeeCode.trim() : '';
        if (partyConfig.mode === 'signer') {
          return {
            ...prev,
            signerName: nextName,
            signerTitle: nextTitle,
          };
        }
        if (partyConfig.mode === 'issuer') {
          return {
            ...prev,
            issuerName: nextName,
            issuerTitle: nextTitle,
          };
        }
        if (partyConfig.mode === 'requester') {
          return {
            ...prev,
            requesterName: nextName,
          };
        }
        return {
          ...prev,
          representativeEmployeeNumber: nextEmpNo,
          representativeName: nextName,
          representativeTitle: nextTitle,
        };
      });
    }

    setErrors((prev) => {
      const next = { ...prev };
      delete next.representativeName;
      delete next.representativeTitle;
      delete next.signerName;
      delete next.signerTitle;
      delete next.issuerName;
      delete next.issuerTitle;
      delete next.requesterName;
      return next;
    });
  }

  function handlePickInterviewOfficial(
    role: 'interviewer' | 'representative',
    employeeId: string,
  ) {
    if (role === 'interviewer') {
      if (employeeId === LEGACY_INTERVIEWER_OPTION && legacyInterviewerName) {
        updateField('interviewerName', legacyInterviewerName);
        if (
          initialRecord?.category === 'checklist-interview' &&
          initialRecord.details.interviewerTitle
        ) {
          updateField('interviewerTitle', initialRecord.details.interviewerTitle);
        }
        return;
      }
      if (!employeeId) {
        updateField('interviewerName', '');
        updateField('interviewerTitle', '');
        return;
      }
      const matched = interviewPejabatOptions.find((opt) => opt.id === employeeId);
      if (!matched) return;
      updateField('interviewerName', matched.name);
      updateField('interviewerTitle', matched.position);
      return;
    }

    if (employeeId === LEGACY_REPRESENTATIVE_OPTION && legacyInterviewRepName) {
      updateField('representativeName', legacyInterviewRepName);
      if (
        initialRecord?.category === 'checklist-interview' &&
        initialRecord.details.representativeTitle
      ) {
        updateField('representativeTitle', initialRecord.details.representativeTitle);
      }
      return;
    }
    if (!employeeId) {
      updateField('representativeName', '');
      updateField('representativeTitle', '');
      return;
    }
    const matched = interviewPejabatOptions.find((opt) => opt.id === employeeId);
    if (!matched) return;
    updateField('representativeName', matched.name);
    updateField('representativeTitle', matched.position);
  }

  function handleLetterSegmentChange(segment: LetterNumberSegmentKey, nextValue: string) {
    const keyMap: Record<LetterNumberSegmentKey, keyof DocumentFormValues> = {
      seq: 'letterNoSeq',
      code: 'letterNoCode',
      day: 'letterNoDay',
      month: 'letterNoMonth',
      year: 'letterNoYear',
    };
    const fieldKey = keyMap[segment];
    setValues((prev) => ({ ...prev, [fieldKey]: nextValue }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.contractNumber;
      delete next.letterNumber;
      delete next[fieldKey];
      return next;
    });
  }

  function handlePickEmployee(employeeId: string) {
    setSelectedEmployeeId(employeeId);

    if (employeeId === LEGACY_EMPLOYEE_OPTION && initialRecord) {
      setValues((prev) => ({
        ...prev,
        fullName: formatContractPersonName(initialRecord.employee.fullName),
        employeeNumber: initialRecord.employee.employeeNumber ?? '',
        position: initialRecord.employee.position,
        department: initialRecord.employee.department,
      }));
    } else {
      const matched = employees.find((item) => item.id === employeeId);
      if (!matched) {
        setValues((prev) => ({
          ...prev,
          fullName: '',
          employeeNumber: '',
          position: '',
          department: '',
          directSupervisor: '',
          supervisorName: '',
          ...(category === 'surat-peringatan' ? { requesterName: '' } : {}),
          pkwtEmployeeSnapshot: undefined,
        }));
        return;
      }

      if (category === 'pb-kompensasi') {
        setPbCompensationCustom(false);
      }

      setValues((prev) =>
        applyEmployeePrefillToValues(prev, matched, {
          category,
          isHrgaCategory,
          todayIso,
          applyCategoryFields: true,
          overwritePbDates: true,
          employees,
          jobRoles,
        }),
      );
    }

    setErrors((prev) => {
      const next = { ...prev };
      delete next.fullName;
      delete next.employeeNumber;
      delete next.position;
      delete next.department;
      return next;
    });
  }

  async function submitWithStatus(targetStatus: SubmissionStatus) {
    const workingDays = dayCalculation.valid ? dayCalculation.workingDays : 0;
    const durationMinutes =
      category === 'izin-keluar' && values.endTime.trim() && timeCalculation?.valid
        ? timeCalculation.minutes
        : undefined;

    const candidate = buildCandidateDocumentPayload(
      category,
      values,
      targetStatus,
      workingDays,
      durationMinutes,
      autoLetterParts,
      { forceSubmitAutoLetterNumber: Boolean(localBookFormatOverride) },
    );
    const parsed = createSubmissionInputSchema.safeParse(candidate);

    const hasMissingTeguranDeadline =
      category === 'surat-teguran' && !values.confirmationDeadline.trim();

    if (!parsed.success || hasMissingTeguranDeadline) {
      const nextErrors: DocumentFieldErrors = {};
      if (hasMissingTeguranDeadline) {
        nextErrors.confirmationDeadline =
          'Tenggat waktu konfirmasi kepada atasan langsung dan HRGA wajib diisi.';
      }
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
        const leafKey = issue.path[issue.path.length - 1];
        if (typeof leafKey !== 'string') continue;

        if (category === 'surat-pkwt' && leafKey === 'requestDate') {
          if (!nextErrors.startDate) {
            nextErrors.startDate =
              'Tanggal mulai kontrak harus berupa tanggal yang valid (YYYY-MM-DD).';
          }
          continue;
        }

        if (category === 'pakta-integritas' && leafKey === 'requestDate') {
          if (!nextErrors.effectiveDate) {
            nextErrors.effectiveDate =
              'Tanggal tanda tangan harus berupa tanggal yang valid (YYYY-MM-DD).';
          }
          continue;
        }

        if (category === 'izin-tidak-masuk-kerja' && leafKey === 'date') {
          if (!nextErrors.requestDate) {
            nextErrors.requestDate =
              'Tanggal izin tidak masuk harus berupa tanggal yang valid (YYYY-MM-DD).';
          }
          continue;
        }

        if (
          leafKey === 'fullName' ||
          leafKey === 'employeeNumber' ||
          leafKey === 'position' ||
          leafKey === 'department'
        ) {
          if (category === 'checklist-interview') {
            const candidateErrorMap: Record<string, string> = {
              fullName: 'Nama kandidat wajib diisi.',
              position: 'Posisi yang dilamar wajib diisi.',
              department: 'Departemen / divisi tujuan wajib diisi.',
            };
            if (!nextErrors[leafKey as keyof DocumentFormValues]) {
              nextErrors[leafKey as keyof DocumentFormValues] =
                candidateErrorMap[leafKey] ?? issue.message;
            }
          } else if (!nextErrors.fullName) {
            nextErrors.fullName = !selectedEmployeeId
              ? employees.length > 0
                ? 'Pilih nama karyawan terlebih dahulu.'
                : 'Tambahkan data karyawan di Database Karyawan lalu pilih namanya.'
              : issue.message;
          }
          continue;
        }

        if (!(leafKey in nextErrors)) {
          nextErrors[leafKey as keyof DocumentFormValues] = issue.message;
        }
        }
      }
      setErrors(nextErrors);
      requestAnimationFrame(() => {
        const firstInvalid = formRef.current?.querySelector<HTMLElement>(
          '[aria-invalid="true"], [role="alert"]',
        );
        firstInvalid?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      return;
    }

    const typeExists = categoryCatalog.subtypes.some(
      (item) => item.code === parsed.data.details.typeCode,
    );
    if (!typeExists) {
      setErrors({ typeCode: 'Jenis dokumen yang dipilih tidak tersedia.' });
      return;
    }

    setErrors({});
    setPendingSubmitStatus(targetStatus);
    try {
      await onSubmit({ ...parsed.data, status: targetStatus });
    } finally {
      setPendingSubmitStatus(null);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitWithStatus('submitted-locally');
  }

  const isCandidateInterview = category === 'checklist-interview';
  const isIzinSakitHrOnly =
    category === 'izin-sakit' && values.izinSakitApprovalMode === 'hr-only';

  const officialFieldError =
    errors.representativeName ||
    errors.representativeTitle ||
    errors.signerName ||
    errors.signerTitle ||
    errors.issuerName ||
    errors.issuerTitle ||
    errors.requesterName;

  const selectedInterviewInterviewerId = useMemo(() => {
    if (!isCandidateInterview) return '';
    const matchedId = findMatchingPejabatOptionId(
      interviewPejabatOptions,
      values.interviewerName,
    );
    if (matchedId) return matchedId;
    if (
      legacyInterviewerName &&
      formatContractPersonName(values.interviewerName) === legacyInterviewerName
    ) {
      return LEGACY_INTERVIEWER_OPTION;
    }
    return '';
  }, [
    interviewPejabatOptions,
    isCandidateInterview,
    legacyInterviewerName,
    values.interviewerName,
  ]);

  const selectedInterviewRepId = useMemo(() => {
    if (!isCandidateInterview) return '';
    const matchedId = findMatchingPejabatOptionId(
      interviewPejabatOptions,
      values.representativeName,
    );
    if (matchedId) return matchedId;
    if (
      legacyInterviewRepName &&
      formatContractPersonName(values.representativeName) === legacyInterviewRepName
    ) {
      return LEGACY_REPRESENTATIVE_OPTION;
    }
    return '';
  }, [
    interviewPejabatOptions,
    isCandidateInterview,
    legacyInterviewRepName,
    values.representativeName,
  ]);

  const showAbsenceHandoverSection =
    !isIzinSakitHrOnly &&
    (category === 'permohonan-cuti' ||
      category === 'izin-sakit' ||
      category === 'izin-tidak-masuk-kerja');

  const isDraftSubmitting = submitting && pendingSubmitStatus === 'draft';
  const isFinalSubmitting =
    submitting && (pendingSubmitStatus === 'submitted-locally' || pendingSubmitStatus === null);

  const draftButtonLabel = initialRecord ? 'Simpan Draft' : 'Buat Draft';

  const targetPickerField = (
    <FormField
      id="doc-employee-name"
      label={partyConfig.targetLabel}
      required
      helperText={
        category === 'pb-kompensasi'
          ? 'Menampilkan karyawan berstatus aktif. Nilai kompensasi dihitung otomatis Rp 100.000 × bulan masa kontrak.'
          : category === 'surat-umum'
            ? 'Pilih karyawan atau PIC internal terkait untuk pencatatan arsip dan pengisian cepat penerima surat.'
            : requiresActiveEmployee
              ? 'Menampilkan karyawan berstatus aktif. ID / NIK, jabatan, dan departemen akan terisi otomatis.'
              : 'Pilih nama karyawan. ID / NIK, jabatan, dan departemen akan terisi otomatis dari Database Karyawan.'
      }
      error={errors.fullName}
    >
      <SelectInput
        id="doc-employee-name"
        name="employeeId"
        value={selectedEmployeeId}
        onChange={(event) => handlePickEmployee(event.target.value)}
        hasError={Boolean(errors.fullName)}
        placeholder=""
        searchPlaceholder="Ketik nama, ID, atau jabatan karyawan..."
        options={[
          ...targetComboboxOptions,
          ...(initialRecord && !initialMatchedEmployee
            ? [
                {
                  value: LEGACY_EMPLOYEE_OPTION,
                  label: `${formatContractPersonName(initialRecord.employee.fullName)} (data draf tersimpan)`,
                },
              ]
            : []),
        ]}
        required
      />
    </FormField>
  );

  return (
    <>
      <form
        id={formId}
        ref={formRef}
        onSubmit={handleFormSubmit}
        noValidate
        className={previewOpen ? 'hidden' : 'space-y-6'}
      >
      {submitError ? (
        <div
          role="alert"
          className="rounded-lg border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {submitError}
        </div>
      ) : null}

      {category === 'izin-sakit' ? (
        <FormSectionCard as="fieldset" title="Versi Formulir Izin Sakit">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              htmlFor="doc-izin-sakit-approval-with-supervisor"
              className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors duration-150 ${
                values.izinSakitApprovalMode === 'with-supervisor'
                  ? 'border-brand bg-brand-soft/40'
                  : 'border-border-base bg-surface hover:bg-surface-subtle'
              }`}
            >
              <input
                id="doc-izin-sakit-approval-with-supervisor"
                type="radio"
                name="izinSakitApprovalMode"
                value="with-supervisor"
                checked={values.izinSakitApprovalMode === 'with-supervisor'}
                onChange={() =>
                  updateField('izinSakitApprovalMode', 'with-supervisor')
                }
                className="mt-0.5 w-4 h-4 accent-brand cursor-pointer shrink-0"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-ink">
                  Dengan Tanda Tangan Atasan
                </span>
                <span className="block text-xs text-ink-secondary leading-relaxed">
                  Pengajuan atas nama karyawan, persetujuan Atasan Langsung & HRGA · 1 form / A4
                </span>
              </span>
            </label>

            <label
              htmlFor="doc-izin-sakit-approval-hr-only"
              className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors duration-150 ${
                values.izinSakitApprovalMode === 'hr-only'
                  ? 'border-brand bg-brand-soft/40'
                  : 'border-border-base bg-surface hover:bg-surface-subtle'
              }`}
            >
              <input
                id="doc-izin-sakit-approval-hr-only"
                type="radio"
                name="izinSakitApprovalMode"
                value="hr-only"
                checked={values.izinSakitApprovalMode === 'hr-only'}
                onChange={() => updateField('izinSakitApprovalMode', 'hr-only')}
                className="mt-0.5 w-4 h-4 accent-brand cursor-pointer shrink-0"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-ink">
                  Tanpa Tanda Tangan (Rekap HRD)
                </span>
                <span className="block text-xs text-ink-secondary leading-relaxed">
                  Formulir 6 bagian per 1 lembar A4 — siap cetak untuk rekap dan arsip HRD
                </span>
              </span>
            </label>
          </div>
        </FormSectionCard>
      ) : null}

      {/* Section 1: Data Karyawan / Kandidat & Pejabat */}
      {!isIzinSakitHrOnly ? (
      <FormSectionCard as="fieldset" title={partyConfig.cardTitle}>
        {isCandidateInterview ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                id="doc-candidate-name"
                label="Nama Lengkap Kandidat"
                required
                error={errors.fullName}
              >
                <TextInput
                  id="doc-candidate-name"
                  name="fullName"
                  value={values.fullName}
                  placeholder="Mis. Andi Pratama"
                  onChange={(event) => updateField('fullName', event.target.value)}
                  hasError={Boolean(errors.fullName)}
                  required
                />
              </FormField>

              <FormField
                id="doc-candidate-position"
                label="Posisi yang Dilamar"
                required
                error={errors.position}
              >
                <TextInput
                  id="doc-candidate-position"
                  name="position"
                  value={values.position}
                  placeholder="Mis. Staff Admin Operasional / Supervisor Gudang"
                  onChange={(event) => updateField('position', event.target.value)}
                  hasError={Boolean(errors.position)}
                  required
                />
              </FormField>

              <FormField
                id="doc-candidate-department"
                label="Departemen / Divisi Tujuan"
                required
                error={errors.department}
              >
                <TextInput
                  id="doc-candidate-department"
                  name="department"
                  value={values.department}
                  placeholder="Mis. Operasional / Finance & Accounting"
                  onChange={(event) => updateField('department', event.target.value)}
                  hasError={Boolean(errors.department)}
                  required
                />
              </FormField>

              <FormField
                id="doc-candidate-contact"
                label="Kontak / No. WhatsApp Kandidat"
                optionalText="opsional"
                error={errors.employeeNumber}
              >
                <TextInput
                  id="doc-candidate-contact"
                  name="employeeNumber"
                  value={values.employeeNumber}
                  placeholder="Mis. 0812-xxxx-xxxx"
                  onChange={(event) => updateField('employeeNumber', event.target.value)}
                  hasError={Boolean(errors.employeeNumber)}
                />
              </FormField>
            </div>

            <div className="pt-4 border-t border-border-base grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="space-y-3 min-w-0">
                <FormField
                  id="doc-interviewer-picker"
                  label="Pembuat Form (Interviewer HR)"
                  optionalText="opsional"
                  helperText="Pilih pejabat interviewer dari Database Karyawan; jabatan & departemen terisi otomatis."
                  error={errors.interviewerName || errors.interviewerTitle}
                >
                  <SelectInput
                    id="doc-interviewer-picker"
                    name="interviewerEmployeeId"
                    value={selectedInterviewInterviewerId}
                    onChange={(event) =>
                      handlePickInterviewOfficial('interviewer', event.target.value)
                    }
                    placeholder="Pilih pejabat pembuat form..."
                    searchPlaceholder="Ketik nama, ID, atau jabatan..."
                    options={[
                      { value: '', label: 'Belum dipilih' },
                      ...interviewPejabatOptions.map((option) => ({
                        value: option.id,
                        label: option.name,
                        trailingText: option.employeeCode || undefined,
                        keywords: `${option.label} ${option.employeeCode} ${option.position} ${option.department}`,
                      })),
                      ...(legacyInterviewerName
                        ? [
                            {
                              value: LEGACY_INTERVIEWER_OPTION,
                              label: `${legacyInterviewerName} (data draf tersimpan)`,
                            },
                          ]
                        : []),
                    ]}
                  />
                </FormField>
              </div>

              <div className="space-y-3 min-w-0">
                <FormField
                  id="doc-rep-picker-interview"
                  label="Peninjau HRGA"
                  optionalText="opsional"
                  helperText="Pilih pejabat peninjau HRGA dari Database Karyawan; jabatan & departemen terisi otomatis."
                  error={errors.representativeName || errors.representativeTitle}
                >
                  <SelectInput
                    id="doc-rep-picker-interview"
                    name="representativeEmployeeIdInterview"
                    value={selectedInterviewRepId}
                    onChange={(event) =>
                      handlePickInterviewOfficial('representative', event.target.value)
                    }
                    placeholder={`Pilih peninjau (mis. ${PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName})...`}
                    searchPlaceholder="Ketik nama, ID, atau jabatan..."
                    options={[
                      { value: '', label: 'Belum dipilih' },
                      ...interviewPejabatOptions.map((option) => ({
                        value: option.id,
                        label: option.name,
                        trailingText: option.employeeCode || undefined,
                        keywords: `${option.label} ${option.employeeCode} ${option.position} ${option.department}`,
                      })),
                      ...(legacyInterviewRepName
                        ? [
                            {
                              value: LEGACY_REPRESENTATIVE_OPTION,
                              label: `${legacyInterviewRepName} (data draf tersimpan)`,
                            },
                          ]
                        : []),
                    ]}
                  />
                </FormField>
              </div>
            </div>
          </div>
        ) : employeeOptions.length === 0 && !initialRecord ? (
          <div className="rounded-lg border border-border-base bg-surface-subtle p-4 space-y-3">
            <p className="text-sm text-ink-secondary leading-relaxed">
              {employees.length === 0
                ? 'Belum ada data karyawan di Database Karyawan. Tambahkan data karyawan terlebih dahulu agar nama dapat dipilih saat membuat dokumen.'
                : 'Semua karyawan saat ini berstatus Tidak Aktif. Aktifkan data karyawan di Database Karyawan untuk membuat dokumen baru ini.'}
            </p>
            {errors.fullName ? (
              <p role="alert" className="text-xs text-danger">
                {errors.fullName}
              </p>
            ) : null}
            <div>
              <LinkButton to="/karyawan" variant="secondary" size="sm">
                Buka Database Karyawan
              </LinkButton>
            </div>
          </div>
        ) : hasSingleOfficialPicker ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="min-w-0">{targetPickerField}</div>

            <div className="min-w-0">
              <FormField
                id="doc-official-picker"
                label={partyConfig.officialLabel}
                required={partyConfig.officialRequired}
                optionalText={partyConfig.officialRequired ? undefined : 'Opsional'}
                helperText={
                  partyConfig.officialRequired
                    ? 'Pilih nama pejabat dari Database Karyawan. ID / NIK, jabatan, dan departemen terisi otomatis.'
                    : 'Pilih nama pejabat dari Database Karyawan, atau biarkan bawaan resmi perusahaan.'
                }
                error={officialFieldError}
              >
                <SelectInput
                  id="doc-official-picker"
                  name="officialEmployeeId"
                  value={selectedRepresentativeId}
                  onChange={(event) => handlePickRepresentative(event.target.value)}
                  hasError={Boolean(officialFieldError)}
                  placeholder={partyConfig.officialPlaceholder}
                  searchPlaceholder="Ketik nama, ID, atau jabatan pejabat..."
                  required={partyConfig.officialRequired}
                  options={[
                    ...(!partyConfig.officialRequired
                      ? [
                          {
                            value: '',
                            label: partyConfig.officialPlaceholder,
                            keywords: `${partyConfig.defaultOfficialName} ${partyConfig.defaultOfficialTitle}`,
                          },
                        ]
                      : []),
                    ...officialComboboxOptions,
                    ...(legacyRepresentativeName
                      ? [
                          {
                            value: LEGACY_REPRESENTATIVE_OPTION,
                            label: `${legacyRepresentativeName} (data draf tersimpan)`,
                          },
                        ]
                      : []),
                  ]}
                />
              </FormField>
            </div>
          </div>
        ) : (
          targetPickerField
        )}
      </FormSectionCard>
      ) : null}

      {/* Section 2: Rincian Dokumen */}
      <FormSectionCard as="fieldset" title={getCategorySectionTitle(category)}>
        {isIzinSakitHrOnly ? (
          <div className="rounded-lg border border-border-base bg-surface-subtle p-4 space-y-3">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-ink">
                Formulir Cetak Kosong — Rekap HRD (6 Form / 1 Lembar A4)
              </h3>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Mode ini disiapkan khusus untuk keperluan cetak arsip dan rekap HRD tanpa tanda tangan (termasuk tanpa tanda tangan HRGA).
              </p>
            </div>
            <ul className="space-y-1.5 text-xs text-ink-secondary leading-relaxed list-disc pl-4">
              <li>Tidak perlu memilih atau mengisi nama karyawan, tanggal, maupun keluhan.</li>
              <li>Seluruh kotak checklist (Surat Dokter dan Opname) dicetak dalam kondisi kosong.</li>
              <li>1 lembar A4 memuat 6 formulir identik tanpa kolom tanda tangan, siap cetak dan dipotong dengan garis bantu.</li>
            </ul>
            {onOpenPdfPreview ? (
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onOpenPdfPreview}
                >
                  Lihat Pratinjau Cetak (6 Form / A4)
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            {category !== 'surat-pkwt' &&
            category !== 'surat-offering' &&
            category !== 'pakta-integritas' &&
            category !== 'surat-teguran' &&
            category !== 'form-checklist' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="doc-type"
                  label="Jenis Dokumen"
                  required
                  helperText={
                    selectedSubtype
                      ? `${selectedSubtype.description}${
                          selectedSubtype.requiresAttachment
                            ? ' Memerlukan dokumen pendukung sesuai ketentuan perusahaan.'
                            : ''
                        }${selectedSubtype.note ? ` ${selectedSubtype.note}` : ''}`
                      : 'Pilih jenis dokumen yang paling sesuai.'
                  }
                  error={errors.typeCode}
                >
                  <SelectInput
                    id="doc-type"
                    name="typeCode"
                    value={values.typeCode}
                    onChange={(event) => updateField('typeCode', event.target.value)}
                    hasError={Boolean(errors.typeCode)}
                    placeholder=""
                    searchPlaceholder=""
                    required
                  >
                    <option value="" disabled />
                    {activeSubtypes.map((subtype) => (
                      <option key={subtype.code} value={subtype.code}>
                        {subtype.label}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField
                  id="doc-request-date"
                  label={
                    category === 'izin-tidak-masuk-kerja'
                      ? 'Tanggal Izin & Dokumen (1 Hari)'
                      : 'Tanggal Dokumen'
                  }
                  required
                  helperText={
                    category === 'izin-tidak-masuk-kerja'
                      ? 'Berlaku untuk 1 hari izin, bersamaan dengan tanggal dokumen.'
                      : undefined
                  }
                  error={errors.requestDate || (category === 'izin-tidak-masuk-kerja' ? errors.date : undefined)}
                >
                  <TextInput
                    id="doc-request-date"
                    name="requestDate"
                    type="date"
                    value={values.requestDate}
                    onChange={(event) => updateField('requestDate', event.target.value)}
                    hasError={Boolean(
                      errors.requestDate ||
                        (category === 'izin-tidak-masuk-kerja' && errors.date),
                    )}
                    className="tabular-nums"
                    required
                  />
                </FormField>
              </div>
            ) : null}

            <DocumentDetailFields
              category={category}
              values={values}
              errors={errors}
              selectedSubtype={selectedSubtype}
              dayCalculation={dayCalculation}
              timeCalculation={timeCalculation}
              workWeekSummary={workWeekSummary}
              holidaysCount={holidays.length}
              selectedEmployeeRecord={selectedEmployeeRecord}
              autoLetterParts={autoLetterParts}
              letterFormatCustomized={Boolean(localBookFormatOverride)}
              onOpenLetterFormatSettings={
                activeLetterBookId ? () => setFormatModalOpen(true) : undefined
              }
              onLetterSegmentChange={handleLetterSegmentChange}
              onFieldChange={updateField}
              onStartDateChange={handleStartDateChange}
              onEndDateChange={handleEndDateChange}
              onPkwtDurationChange={handlePkwtDurationChange}
              pbCompensationCalc={pbCompensationCalc}
              pbCompensationCustom={pbCompensationCustom}
              onRecalculatePbCompensation={handleRecalculatePbCompensation}
              onChecklistItemChange={handleChecklistItemChange}
              onToggleAllChecklist={handleToggleAllChecklist}
            />
          </>
        )}
      </FormSectionCard>

      {category === 'checklist-interview' ? (
        <InterviewChecklistSectionsCards
          values={values}
          errors={errors}
          onFieldChange={updateField}
        />
      ) : null}

      {category === 'surat-teguran' ? (
        <SuratTeguranAdditionalCards
          values={values}
          errors={errors}
          onFieldChange={updateField}
        />
      ) : null}

      {/* Section 3: Kontak & Pengalihan Tugas untuk Cuti, Sakit, Dispensasi */}
      {showAbsenceHandoverSection ? (
        <FormSectionCard as="fieldset" title="Kontak dan Pengalihan Tugas (Opsional)">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="doc-contact"
              label="Kontak yang Dapat Dihubungi"
              optionalText="opsional"
              error={errors.contactDuringAbsence}
            >
              <TextInput
                id="doc-contact"
                value={values.contactDuringAbsence}
                onChange={(event) =>
                  updateField('contactDuringAbsence', event.target.value)
                }
                hasError={Boolean(errors.contactDuringAbsence)}
              />
            </FormField>

            <FormField
              id="doc-handover-to"
              label="Pekerjaan Dialihkan Kepada"
              optionalText="opsional"
              error={errors.handoverTo}
            >
              <TextInput
                id="doc-handover-to"
                value={values.handoverTo}
                onChange={(event) => updateField('handoverTo', event.target.value)}
                hasError={Boolean(errors.handoverTo)}
              />
            </FormField>
          </div>

          <FormField
            id="doc-handover-notes"
            label="Catatan Serah Terima Pekerjaan"
            optionalText="opsional"
            error={errors.handoverNotes}
          >
            <TextArea
              id="doc-handover-notes"
              rows={2}
              value={values.handoverNotes}
              onChange={(event) => updateField('handoverNotes', event.target.value)}
              hasError={Boolean(errors.handoverNotes)}
            />
          </FormField>
        </FormSectionCard>
      ) : null}

      <p className="px-1 text-xs text-ink-muted leading-relaxed">
        Data dokumen hanya disimpan secara lokal di browser pada perangkat ini dan tidak
        dikirimkan secara otomatis ke HRGA atau atasan.
      </p>

        {!previewOpen ? (
          <BottomAction>
            <div className="flex items-center gap-2.5 sm:gap-3 w-full">
              <Button
                type="button"
                variant="secondary"
                data-testid="doc-submit-draft"
                loading={isDraftSubmitting}
                disabled={submitting}
                onClick={() => void submitWithStatus('draft')}
                className="flex-1 min-w-0 min-h-[44px] px-3 sm:px-5"
              >
                {draftButtonLabel}
              </Button>
              <Button
                type="submit"
                form={formId}
                variant="primary"
                data-testid="doc-submit-final"
                loading={isFinalSubmitting}
                disabled={submitting}
                className="flex-1 min-w-0 min-h-[44px] px-3 sm:px-5"
              >
                {isIzinSakitHrOnly ? (
                  <>
                    <span className="hidden sm:inline">Simpan Dan Cetak (6 Form / A4)</span>
                    <span className="sm:hidden">Simpan Dan Cetak</span>
                  </>
                ) : (
                  'Simpan Dan Cetak'
                )}
              </Button>
            </div>
          </BottomAction>
        ) : null}
      </form>

      {previewOpen && previewPdfSource ? (
        <PdfDocumentViewer
          ref={pdfViewerRef}
          source={previewPdfSource}
          zoom={pdfZoom}
          onPdfReady={onPdfReady}
        />
      ) : null}

      {activeLetterBookId ? (
        <RegisterFormatModal
          open={formatModalOpen}
          bookId={activeLetterBookId}
          existingDocuments={existingDocuments}
          registerEntries={registerEntries}
          formatSettings={formatSettings}
          referenceDateIso={
            (category === 'surat-pkwt' ? values.startDate : values.requestDate) ||
            todayIso
          }
          allowScopeSelection
          initialScope="this-letter"
          activeLocalFormat={localBookFormatOverride}
          onClose={() => setFormatModalOpen(false)}
          onSavedLocal={(savedConfig) => {
            setLocalBookFormatOverride(
              normalizeLocalBookFormatOverride(
                activeLetterBookId,
                formatSettings,
                savedConfig,
              ),
            );
            setValues((prev) =>
              clearFormatControlledSegmentOverrides(prev, savedConfig),
            );
            setErrors((prev) => {
              const next = { ...prev };
              delete next.contractNumber;
              delete next.letterNumber;
              return next;
            });
            setFormatModalOpen(false);
          }}
          onSaved={(_message, savedConfig) => {
            setLocalBookFormatOverride(null);
            if (savedConfig) {
              setValues((prev) =>
                clearFormatControlledSegmentOverrides(prev, savedConfig),
              );
            }
            setErrors((prev) => {
              const next = { ...prev };
              delete next.contractNumber;
              delete next.letterNumber;
              return next;
            });
            setFormatModalOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
