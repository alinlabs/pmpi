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
  isManualEmployeeOptionValue,
  MANUAL_EMPLOYEE_OPTION,
  resolveEmployeeSelection,
  resolveEmployeeValidationErrorMessage,
  shouldShowLiveManualEmployeeFields,
  type EmployeeSearchState,
} from '../../features/documents/manual-employee-entry';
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
import { getMonthDateBounds } from '../../features/documents/daily-checklist';
import { buildDailyReportEntriesFromChecklist } from '../../features/documents/daily-report';
import { loadSavedEmployeeSignature } from '../../features/documents/employee-signature-store';
import { getTodayDateOnly } from '../../lib/date-only';
import { calculateTimeDurationMinutes } from '../../lib/time-range';
import type { PdfViewerSource } from '../../pdf-generator/types';
import {
  PdfDocumentViewer,
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';
import { DocumentAttachmentCard } from './document-attachment-card';
import { DocumentDetailFields } from './document-detail-fields';
import { DocumentTembusanEditor } from './document-tembusan-editor';
import { InterviewChecklistSectionsCards } from './interview-checklist-fields';
import { RegisterFormatModal } from './register-format-modal';
import { SignatureApprovalSeekbar } from './signature-approval-seekbar';
import { SuratTeguranAdditionalCards } from './surat-teguran-sections';
import {
  getDocumentSignatureDefaults,
  resolveDispensasiApprover,
} from '../../features/documents/document-signature-config';
import { supportsCustomTembusan } from '../../features/documents/document-tembusan';
import {
  buildCandidateDocumentPayload,
  buildInitialDocumentValues,
  buildUnsavedPreviewSubmissionRequest,
  getCategorySectionTitle,
  type DocumentFieldErrors,
  type DocumentFormValues,
} from './document-form-helpers';
import type { LetterNumberSegmentKey } from './letter-number-input';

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
  initialChecklistId?: string | null;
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
    category === 'izin-sakit' ||
    category === 'izin-tidak-masuk-kerja' ||
    category === 'lupa-absen' ||
    category === 'dispensasi-karyawan'
      ? (() => {
          const dispensasiApprover =
            category === 'dispensasi-karyawan'
              ? resolveDispensasiApprover({
                  department: matched.department,
                  position: matched.position,
                  employees,
                  roles: jobRoles,
                })
              : null;
          return {
            supervisorName:
              category === 'permohonan-cuti' ||
              category === 'izin-masuk-terlambat' ||
              category === 'izin-keluar' ||
              category === 'izin-tidak-masuk-kerja'
                ? supervisorDetails.supervisorName
                : prev.supervisorName,
            ...(category === 'dispensasi-karyawan'
              ? {
                  sigApproverTitle:
                    dispensasiApprover?.title || supervisorDetails.supervisorPosition,
                  sigApproverName: dispensasiApprover?.name || '',
                }
              : {
                  sigApproverTitle: supervisorDetails.supervisorPosition,
                }),
          };
        })()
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
    ...(category === 'surat-peringatan-hrga'
      ? {
          recipientNameOverride: resolved.fullName.toUpperCase(),
          recipientNik: matched.employeeCode.trim() || resolved.employeeNumber || '',
          recipientSection: resolved.department.toUpperCase(),
          issuerName: supervisorDetails.supervisorName || '',
          issuerTitle: supervisorDetails.supervisorPosition || '',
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
  initialChecklistId,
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

  const initialSourceChecklist = useMemo(() => {
    if (category !== 'daily-report' || initialRecord || !initialChecklistId) {
      return null;
    }
    const found = existingDocuments.find(
      (doc): doc is Extract<SubmissionRequest, { category: 'checklist-daily' }> =>
        doc.id === initialChecklistId && doc.category === 'checklist-daily',
    );
    return found ?? null;
  }, [category, existingDocuments, initialChecklistId, initialRecord]);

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
    if (initialSourceChecklist) {
      return findMatchingEmployeeForDocument(employees, initialSourceChecklist.employee);
    }
    return null;
  }, [employees, initialRecord, initialEmployeeId, initialSourceChecklist, requiresActiveEmployee]);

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
        category === 'checklist-daily' ||
        category === 'notulensi' ||
        category === 'daily-report' ||
        categoryCatalog.group === 'umum')
    ) {
      initial = {
        ...initial,
        requestDate: initial.requestDate || todayIso,
        ...(category === 'checklist-daily'
          ? (() => {
              const pm = todayIso.slice(0, 7);
              const bounds = getMonthDateBounds(pm);
              return {
                dailyPeriodMonth: pm,
                startDate: bounds.startDate,
                endDate: bounds.endDate,
              };
            })()
          : {}),
        ...(category === 'notulensi'
          ? {
              eventDate: initial.eventDate || todayIso,
            }
          : {}),
        ...(category === 'daily-report'
          ? {
              dailyReportDate: initial.dailyReportDate || todayIso,
              startDate: initial.startDate || todayIso,
              endDate: initial.endDate || todayIso,
            }
          : {}),
        ...(category === 'izin-tidak-masuk-kerja' || category === 'lupa-absen'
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
      if (!initialRecord && category === 'lupa-absen') {
        const supervisorDetails = resolveEmployeeDirectSupervisorDetails({
          employee: initialMatchedEmployee,
          employees,
          jobRoles,
        });
        const formattedName = formatContractPersonName(initialMatchedEmployee.fullName);
        const existingEntries = initial.lupaAbsenEntries ?? [];
        const nextEntries =
          existingEntries.length > 0
            ? existingEntries.map((row, idx) =>
                idx === 0 && !row.employeeName.trim()
                  ? { ...row, employeeName: formattedName }
                  : row,
              )
            : [
                {
                  id: 'la-row-1',
                  employeeName: formattedName,
                  checkInTime: '',
                  checkOutTime: '',
                  shift: '',
                  keterangan: '',
                },
              ];
        initial = {
          ...initial,
          lupaAbsenDepartmentLabel:
            initial.lupaAbsenDepartmentLabel.trim() ||
            initialMatchedEmployee.department.trim(),
          lupaAbsenSupervisorTitle:
            initial.lupaAbsenSupervisorTitle.trim() ||
            supervisorDetails.supervisorPosition,
          lupaAbsenEntries: nextEntries,
        };
      }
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
          category === 'permohonan-cuti' ||
          category === 'izin-masuk-terlambat' ||
          category === 'izin-keluar' ||
          category === 'izin-sakit' ||
          category === 'izin-tidak-masuk-kerja' ||
          category === 'lupa-absen' ||
          category === 'dispensasi-karyawan'
        ) {
          initial = {
            ...initial,
            ...(!initial.supervisorName.trim() &&
            (category === 'permohonan-cuti' ||
              category === 'izin-masuk-terlambat' ||
              category === 'izin-keluar' ||
              category === 'izin-tidak-masuk-kerja')
              ? { supervisorName: supervisorDetails.supervisorName }
              : {}),
            ...(!initial.sigApproverTitle.trim()
              ? (() => {
                  const dispensasiApprover =
                    category === 'dispensasi-karyawan'
                      ? resolveDispensasiApprover({
                          department: initialMatchedEmployee.department,
                          position: initialMatchedEmployee.position,
                          employees,
                          roles: jobRoles,
                        })
                      : null;
                  const nextTitle =
                    category === 'dispensasi-karyawan'
                      ? dispensasiApprover?.title || supervisorDetails.supervisorPosition
                      : supervisorDetails.supervisorPosition;
                  const nextName =
                    category === 'dispensasi-karyawan' && !initial.sigApproverName.trim()
                      ? dispensasiApprover?.name || ''
                      : '';
                  return {
                    ...(nextTitle ? { sigApproverTitle: nextTitle } : {}),
                    ...(nextName ? { sigApproverName: nextName } : {}),
                  };
                })()
              : {}),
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
    if (category === 'daily-report' && !initialRecord && initialSourceChecklist) {
      const imported = buildDailyReportEntriesFromChecklist({
        checklist: initialSourceChecklist,
        reportDate: todayIso,
        workWeek,
        holidays,
      });
      initial = {
        ...initial,
        ...(!initialMatchedEmployee
          ? {
              fullName: formatContractPersonName(initialSourceChecklist.employee.fullName),
              employeeNumber: initialSourceChecklist.employee.employeeNumber?.trim() ?? '',
              position: initialSourceChecklist.employee.position?.trim() ?? '',
              department: initialSourceChecklist.employee.department?.trim() ?? '',
            }
          : {}),
        typeCode: imported.typeCode,
        dailyReportDate: imported.reportDate,
        startDate: imported.startDate,
        endDate: imported.endDate,
        dailyReportSourceChecklistId: imported.sourceChecklistId,
        dailyReportSourceChecklistNumber: imported.sourceChecklistNumber,
        dailyReportSourceChecklistPeriod: imported.sourceChecklistPeriod,
        dailyReportEntries: imported.entries,
        dailyReportSummary: initial.dailyReportSummary || imported.suggestedSummary || '',
        representativeName:
          initial.representativeName || imported.suggestedRepresentativeName || '',
        representativeTitle:
          initial.representativeTitle || imported.suggestedRepresentativeTitle || '',
      };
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
    if (
      initialRecord &&
      (initialRecord.category === 'internal-memo' ||
        initialRecord.category === 'surat-pemberitahuan') &&
      !initialRecord.employee.fullName.trim()
    ) {
      return '';
    }
    if (initialRecord || initialSourceChecklist) return MANUAL_EMPLOYEE_OPTION;
    return '';
  });
  const [employeeSearchState, setEmployeeSearchState] =
    useState<EmployeeSearchState>({
      isOpen: false,
      query: '',
      matchedCount: targetComboboxOptions.length,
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

  const selectedSupervisorDetails = useMemo(
    () =>
      resolveEmployeeDirectSupervisorDetails({
        employee: selectedEmployeeRecord,
        employees,
        jobRoles,
      }),
    [selectedEmployeeRecord, employees, jobRoles],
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
      workWeek,
      holidays,
      workWeekSummary,
      employeeRecord: selectedEmployeeRecord,
      representativeRecord: resolvedRepresentativeRecord,
      supervisorName: supervisorDetails.supervisorName || null,
      supervisorPosition: supervisorDetails.supervisorPosition || null,
      employees,
      jobRoles,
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
    workWeek,
    holidays,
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
        ...(category === 'lupa-absen' && key === 'date'
          ? { requestDate: value as string }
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
          ? value === 'DISPENSASI_MANUAL'
            ? {
                requestDate: '',
                date: '',
                actualInTime: '',
                actualOutTime: '',
                reason: '',
              }
            : value === 'DISPENSASI_TERLAMBAT_DATANG'
              ? {
                  ...(prev.typeCode === 'DISPENSASI_MANUAL'
                    ? { requestDate: prev.requestDate || todayIso }
                    : {}),
                  actualInTime: prev.actualInTime || '09:00',
                  actualOutTime: '',
                }
              : value === 'DISPENSASI_PULANG_CEPAT'
                ? {
                    ...(prev.typeCode === 'DISPENSASI_MANUAL'
                      ? { requestDate: prev.requestDate || todayIso }
                      : {}),
                    actualInTime: '',
                    actualOutTime: prev.actualOutTime || '15:00',
                  }
                : value === 'DISPENSASI_LUPA_ABSEN'
                  ? {
                      ...(prev.typeCode === 'DISPENSASI_MANUAL'
                        ? { requestDate: prev.requestDate || todayIso }
                        : {}),
                      actualInTime: '',
                      actualOutTime: '',
                    }
                  : value === 'DISPENSASI_LUPA_ABSEN_MASUK'
                    ? {
                        ...(prev.typeCode === 'DISPENSASI_MANUAL'
                          ? { requestDate: prev.requestDate || todayIso }
                          : {}),
                        actualInTime: '',
                        actualOutTime:
                          prev.typeCode === 'DISPENSASI_PULANG_CEPAT'
                            ? ''
                            : prev.actualOutTime,
                      }
                    : value === 'DISPENSASI_LUPA_ABSEN_PULANG'
                      ? {
                          ...(prev.typeCode === 'DISPENSASI_MANUAL'
                            ? { requestDate: prev.requestDate || todayIso }
                            : {}),
                          actualInTime:
                            prev.typeCode === 'DISPENSASI_TERLAMBAT_DATANG'
                              ? ''
                              : prev.actualInTime,
                          actualOutTime: '',
                        }
                      : {
                          ...(prev.typeCode === 'DISPENSASI_MANUAL'
                            ? { requestDate: prev.requestDate || todayIso }
                            : {}),
                          actualInTime: prev.actualInTime || '08:00',
                          actualOutTime: prev.actualOutTime,
                        }
          : {}),
        ...(category === 'permohonan-cuti' &&
        key === 'typeCode' &&
        value === 'CUTI_TAHUNAN'
          ? { leaveDayUnit: 'hk' as const }
          : {}),
        ...((category === 'internal-memo' || category === 'surat-pemberitahuan') &&
        key === 'broadcastTargetScope'
          ? value === 'all-employees'
            ? {
                fullName: '',
                employeeNumber: '',
                position: '',
                department: '',
                pkwtEmployeeSnapshot: undefined,
                recipientName:
                  !prev.recipientName.trim() ||
                  (prev.fullName.trim() &&
                    prev.recipientName.trim().toLowerCase() ===
                      prev.fullName.trim().toLowerCase())
                    ? 'Seluruh Karyawan PT PMPI'
                    : prev.recipientName,
              }
            : {
                recipientName:
                  prev.recipientName.trim() === 'Seluruh Karyawan PT PMPI'
                    ? ''
                    : prev.recipientName,
              }
          : {}),
        ...(category === 'daily-report' &&
        key === 'typeCode' &&
        value === 'DAILY_REPORT_PERIODE'
          ? {
              startDate: prev.startDate || prev.dailyReportDate || todayIso,
              endDate: prev.endDate || prev.dailyReportDate || todayIso,
            }
          : {}),
        ...((category === 'permohonan-cuti' ||
          category === 'izin-masuk-terlambat' ||
          category === 'izin-keluar' ||
          category === 'izin-tidak-masuk-kerja') &&
        key === 'sigApproverName'
          ? { supervisorName: value as string }
          : {}),
        ...((category === 'permohonan-cuti' ||
          category === 'izin-masuk-terlambat' ||
          category === 'izin-keluar' ||
          category === 'izin-tidak-masuk-kerja') &&
        key === 'supervisorName' &&
        prev.sigApproverName.trim()
          ? { sigApproverName: value as string }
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
      (category === 'internal-memo' || category === 'surat-pemberitahuan') &&
      key === 'broadcastTargetScope' &&
      value === 'all-employees'
    ) {
      setSelectedEmployeeId('');
      setEmployeeSearchState({
        isOpen: false,
        query: '',
        matchedCount: targetComboboxOptions.length,
      });
      setErrors((prev) => {
        const next = { ...prev };
        delete next.fullName;
        delete next.employeeNumber;
        delete next.position;
        delete next.department;
        return next;
      });
    }
    if (
      (category === 'izin-sakit' &&
        key === 'izinSakitApprovalMode' &&
        value === 'hr-only') ||
      (category === 'dispensasi-karyawan' &&
        key === 'typeCode' &&
        value === 'DISPENSASI_MANUAL')
    ) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.fullName;
        delete next.position;
        delete next.department;
        delete next.startDate;
        delete next.endDate;
        delete next.date;
        delete next.actualInTime;
        delete next.actualOutTime;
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
        errors.incidentDate) ||
      (category === 'notulensi' &&
        key === 'notulensiConclusion' &&
        errors.notulensiDiscussions)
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
        if (category === 'notulensi' && key === 'notulensiConclusion') {
          delete next.notulensiDiscussions;
        }
        return next;
      });
    }
  }

  function patchFields(patch: Partial<DocumentFormValues>) {
    setValues((prev) => ({
      ...prev,
      ...patch,
    }));
    const keys = Object.keys(patch) as Array<keyof DocumentFormValues>;
    if (keys.length === 0) return;
    setErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const k of keys) {
        if (k in next) {
          delete next[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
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

  function handlePickEmployee(pickedValue: string) {
    const resolution = resolveEmployeeSelection({
      pickedValue,
      employees,
      initialRecord,
    });
    const wasAlreadyManual = isManualEmployeeOptionValue(selectedEmployeeId);
    setSelectedEmployeeId(resolution.selectedEmployeeId);

    if (resolution.mode === 'empty') {
      setValues((prev) => ({
        ...prev,
        fullName: '',
        employeeNumber: '',
        position: '',
        department: '',
        directSupervisor: '',
        supervisorName: '',
        sigApproverTitle: '',
        ...(category === 'surat-peringatan' ? { requesterName: '' } : {}),
        ...(category === 'surat-peringatan-hrga'
          ? {
              recipientNameOverride: '',
              recipientNik: '',
              recipientSection: '',
              issuerName: '',
              issuerTitle: '',
            }
          : {}),
        ...(category === 'dispensasi-karyawan'
          ? {
              employeeSignatureDataUrl: '',
              employeeSignatureWidth: 0,
              employeeSignatureHeight: 0,
            }
          : {}),
        pkwtEmployeeSnapshot: undefined,
      }));
      if (category === 'surat-peringatan-hrga') {
        setSelectedRepresentativeId('');
      }
    } else if (resolution.mode === 'legacy-draft') {
      setValues((prev) => ({
        ...prev,
        fullName: resolution.fullName,
        employeeNumber: resolution.employeeNumber,
        position: resolution.position,
        department: resolution.department,
      }));
    } else if (resolution.mode === 'manual') {
      if (category === 'pb-kompensasi' && !wasAlreadyManual) {
        setPbCompensationCustom(false);
      }
      if (category === 'surat-peringatan-hrga' && !wasAlreadyManual) {
        setSelectedRepresentativeId('');
      }
      setValues((prev) =>
        wasAlreadyManual
          ? {
              ...prev,
              fullName: resolution.fullName,
            }
          : {
              ...prev,
              fullName: resolution.fullName,
              employeeNumber: '',
              position: '',
              department: '',
              directSupervisor: '',
              supervisorName: '',
              sigApproverTitle: '',
              ...(category === 'surat-peringatan' ? { requesterName: '' } : {}),
              ...(category === 'surat-peringatan-hrga'
                ? {
                    recipientNameOverride: '',
                    recipientNik: '',
                    recipientSection: '',
                    issuerName: '',
                    issuerTitle: '',
                  }
                : {}),
              pkwtEmployeeSnapshot: undefined,
            },
      );
    } else {
      const matched = resolution.matchedEmployee;

      if (category === 'pb-kompensasi') {
        setPbCompensationCustom(false);
      }

      if (category === 'surat-peringatan-hrga') {
        const supDetails = resolveEmployeeDirectSupervisorDetails({
          employee: matched,
          employees,
          jobRoles,
        });
        const matchedIssuer = supDetails.supervisorName
          ? findMatchingEmployeeByCodeOrName(employees, {
              name: supDetails.supervisorName,
            })
          : null;
        setSelectedRepresentativeId(matchedIssuer ? matchedIssuer.id : '');
      }

      setValues((prev) => {
        const nextValues = applyEmployeePrefillToValues(prev, matched, {
          category,
          isHrgaCategory,
          todayIso,
          applyCategoryFields: true,
          overwritePbDates: true,
          employees,
          jobRoles,
        });
        if (category === 'dispensasi-karyawan') {
          const savedSig = loadSavedEmployeeSignature({
            employeeCode: matched.employeeCode,
            fullName: matched.fullName,
          });
          return {
            ...nextValues,
            employeeSignatureDataUrl: savedSig?.dataUrl ?? '',
            employeeSignatureWidth: savedSig?.width ?? 0,
            employeeSignatureHeight: savedSig?.height ?? 0,
          };
        }
        if (
          (category === 'internal-memo' || category === 'surat-pemberitahuan') &&
          prev.broadcastTargetScope === 'specific-employee' &&
          (!prev.recipientName.trim() ||
            prev.recipientName.trim() === 'Seluruh Karyawan PT PMPI' ||
            (prev.fullName.trim() &&
              prev.recipientName.trim().toLowerCase() ===
                prev.fullName.trim().toLowerCase()))
        ) {
          return {
            ...nextValues,
            recipientName: nextValues.fullName,
          };
        }
        return nextValues;
      });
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

  function handleResetDispensasiManual() {
    setSelectedEmployeeId('');
    setEmployeeSearchState({
      isOpen: false,
      query: '',
      matchedCount: targetComboboxOptions.length,
    });
    setValues((prev) => ({
      ...prev,
      typeCode: 'DISPENSASI_MANUAL',
      fullName: '',
      employeeNumber: '',
      position: '',
      department: '',
      directSupervisor: '',
      supervisorName: '',
      sigApproverTitle: '',
      sigApproverName: '',
      sigHrgaName: '',
      requestDate: '',
      date: '',
      actualInTime: '',
      actualOutTime: '',
      manualPresensiType: '',
      employeeSignatureDataUrl: '',
      employeeSignatureWidth: 0,
      employeeSignatureHeight: 0,
      attachmentImageDataUrl: '',
      attachmentImageWidth: 0,
      attachmentImageHeight: 0,
      attachmentImageCropped: false,
      witnessName: '',
      attachmentNote: '',
      reason: '',
    }));
    setErrors({});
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

        if (category === 'notulensi') {
          if (leafKey === 'title') {
            if (!nextErrors.notulensiTitle) nextErrors.notulensiTitle = issue.message;
            continue;
          }
          if (
            leafKey === 'discussionItems' ||
            (issue.path.includes('discussionItems') &&
              (leafKey === 'topic' || leafKey === 'notes' || leafKey === 'decision'))
          ) {
            if (!nextErrors.notulensiDiscussions) {
              nextErrors.notulensiDiscussions = issue.message;
            }
            continue;
          }
          if (leafKey === 'participants' || issue.path.includes('participants')) {
            if (!nextErrors.notulensiParticipants) {
              nextErrors.notulensiParticipants = issue.message;
            }
            continue;
          }
          if (leafKey === 'actionItems' || issue.path.includes('actionItems')) {
            if (!nextErrors.notulensiActionItems) {
              nextErrors.notulensiActionItems = issue.message;
            }
            continue;
          }
          if (leafKey === 'meetingMedia') {
            if (!nextErrors.notulensiMedia) nextErrors.notulensiMedia = issue.message;
            continue;
          }
        }

        if (category === 'daily-report') {
          if (leafKey === 'reportDate') {
            if (!nextErrors.dailyReportDate) nextErrors.dailyReportDate = issue.message;
            continue;
          }
          if (leafKey === 'entries' || issue.path.includes('entries')) {
            if (!nextErrors.dailyReportEntries) {
              nextErrors.dailyReportEntries = issue.message;
            }
            continue;
          }
        }

        if (
          leafKey === 'fullName' ||
          leafKey === 'employeeNumber' ||
          leafKey === 'position' ||
          leafKey === 'department'
        ) {
          const resolvedError = resolveEmployeeValidationErrorMessage({
            leafKey,
            issueMessage: issue.message,
            category,
            selectedEmployeeId,
          });
          if (!nextErrors[resolvedError.targetKey]) {
            nextErrors[resolvedError.targetKey] = resolvedError.message;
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
  const isLupaAbsenSheet = category === 'lupa-absen';
  const isDispensasiManual =
    category === 'dispensasi-karyawan' && values.typeCode === 'DISPENSASI_MANUAL';
  const isInternalBroadcastCategory =
    category === 'internal-memo' || category === 'surat-pemberitahuan';
  const isBroadcastAllEmployees =
    isInternalBroadcastCategory && values.broadcastTargetScope === 'all-employees';
  const signatureDefaults = useMemo(
    () => getDocumentSignatureDefaults(category),
    [category],
  );
  const showSignatureSection =
    !isIzinSakitHrOnly &&
    !isLupaAbsenSheet &&
    signatureDefaults.supportsSignatureSeekbar;
  const showTembusanSection =
    !isLupaAbsenSheet && supportsCustomTembusan(category, isIzinSakitHrOnly);
  const showSignatureOrTembusanCard =
    showSignatureSection || showTembusanSection;
  const signatureOrTembusanCardTitle =
    showSignatureSection && showTembusanSection
      ? 'Tanda Tangan & Tembusan'
      : showSignatureSection
        ? 'Tanda Tangan'
        : 'Tembusan';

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

  const isManualEmployee = isManualEmployeeOptionValue(selectedEmployeeId);
  const showManualEmployeeFields = shouldShowLiveManualEmployeeFields({
    selectedEmployeeId,
    searchState: employeeSearchState,
  });
  const isLiveUnmatchedPreview = showManualEmployeeFields && !isManualEmployee;
  const employeeSelectorValue = isManualEmployee
    ? values.fullName
    : selectedEmployeeId;
  const manualDisplayValues = isLiveUnmatchedPreview
    ? { employeeNumber: '', position: '', department: '' }
    : values;
  const activeManualDisplayName =
    (isLiveUnmatchedPreview
      ? formatContractPersonName(employeeSearchState.query)
      : formatContractPersonName(values.fullName)) || 'Karyawan Baru';

  const targetPickerField = isBroadcastAllEmployees ? (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-ink">Tujuan Sebaran</p>
      <div className="rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 text-sm text-ink">
        Semua Karyawan (Sebaran Umum)
      </div>
      <p className="text-xs text-ink-secondary leading-relaxed">
        Dokumen tidak terikat ke satu karyawan. Tuliskan cakupan penerima pada kolom{' '}
        <span className="font-medium text-ink">
          {category === 'internal-memo' ? 'Kepada (Penerima Internal)' : 'Kepada Yth. (Penerima Internal)'}
        </span>{' '}
        di bawah (mis. Seluruh Karyawan PT PMPI atau Kepala Departemen).
      </p>
    </div>
  ) : (
    <FormField
      id="doc-employee-name"
      label={partyConfig.targetLabel}
      required={!isDispensasiManual}
      optionalText={
        isDispensasiManual ? 'opsional — kosongkan untuk cetak template' : undefined
      }
      helperText={
        isDispensasiManual
          ? 'Kosongkan agar nama, ID, jabatan, dan departemen tercetak titik-titik untuk diisi tulisan tangan, atau pilih karyawan.'
          : category === 'pb-kompensasi'
            ? 'Pilih karyawan aktif untuk perhitungan otomatis, atau ketik nama baru untuk mengisi data secara manual.'
            : category === 'surat-umum' ||
                category === 'internal-memo' ||
                category === 'surat-pemberitahuan'
              ? 'Pilih karyawan spesifik terkait, atau ketik nama baru untuk mengisi data secara manual.'
              : employeeOptions.length === 0
                ? 'Database Karyawan belum memiliki data aktif; ketik nama karyawan untuk mengisi data secara manual.'
                : 'Pilih nama dari Database Karyawan (ID, jabatan, departemen terisi otomatis), atau ketik nama baru untuk mengisi secara manual.'
      }
      error={errors.fullName}
    >
      <SelectInput
        id="doc-employee-name"
        name="employeeId"
        value={employeeSelectorValue}
        allowCustomValue
        customOptionLabelPrefix="Karyawan baru (isi manual)"
        onChange={(event) => handlePickEmployee(event.target.value)}
        onSearchStateChange={setEmployeeSearchState}
        hasError={Boolean(errors.fullName)}
        placeholder={
          isDispensasiManual
            ? 'Kosongkan untuk cetak template, atau pilih karyawan...'
            : 'Pilih atau ketik nama karyawan...'
        }
        searchPlaceholder="Ketik nama, ID, atau ketik nama karyawan baru..."
        options={targetComboboxOptions}
        required={!isDispensasiManual}
      />
    </FormField>
  );

  const manualEmployeeFieldsPanel = !isBroadcastAllEmployees && showManualEmployeeFields ? (
    <div
      data-testid="manual-employee-fields"
      className="rounded-lg border border-border-base bg-surface-subtle p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs font-semibold text-ink">
            Data Karyawan Baru / Input Manual ({activeManualDisplayName})
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Nama belum terdaftar di Database Karyawan. Lengkapi ID, jabatan, dan departemen karyawan di bawah ini.
          </p>
        </div>
        {isManualEmployee ? (
          <Button
            type="button"
            variant="tertiary"
            size="sm"
            onClick={() => handlePickEmployee('')}
            className="shrink-0"
          >
            Reset Pilihan
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-start">
        <FormField
          id="doc-manual-employee-number"
          label={category === 'permohonan-cuti' ? 'NIK' : 'ID Karyawan'}
          optionalText="opsional"
          error={errors.employeeNumber}
        >
          <TextInput
            id="doc-manual-employee-number"
            name="employeeNumber"
            value={manualDisplayValues.employeeNumber}
            placeholder="Mis. PMPI-099 / 151260099"
            onChange={(event) => updateField('employeeNumber', event.target.value)}
            hasError={Boolean(errors.employeeNumber)}
          />
        </FormField>

        <FormField
          id="doc-manual-employee-position"
          label={category === 'permohonan-cuti' ? 'Jabatan / Posisi' : 'Jabatan'}
          required={!isDispensasiManual}
          optionalText={isDispensasiManual ? 'opsional' : undefined}
          error={errors.position}
        >
          <TextInput
            id="doc-manual-employee-position"
            name="position"
            value={manualDisplayValues.position}
            placeholder="Mis. Staff Operasional"
            onChange={(event) => updateField('position', event.target.value)}
            hasError={Boolean(errors.position)}
            required={!isDispensasiManual}
          />
        </FormField>

        <FormField
          id="doc-manual-employee-department"
          label={category === 'permohonan-cuti' ? 'Dept./ Bagian' : 'Departemen / Unit Kerja'}
          required={!isDispensasiManual}
          optionalText={isDispensasiManual ? 'opsional' : undefined}
          error={errors.department}
        >
          <TextInput
            id="doc-manual-employee-department"
            name="department"
            value={manualDisplayValues.department}
            placeholder="Mis. Operation / HRGA / Sales"
            onChange={(event) => updateField('department', event.target.value)}
            hasError={Boolean(errors.department)}
            required={!isDispensasiManual}
          />
        </FormField>
      </div>
    </div>
  ) : null;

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

      {isInternalBroadcastCategory ? (
        <FormSectionCard as="fieldset" title="Tujuan Sebaran Dokumen">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              htmlFor="doc-broadcast-scope-all"
              className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors duration-150 ${
                values.broadcastTargetScope === 'all-employees'
                  ? 'border-brand bg-brand-soft/40'
                  : 'border-border-base bg-surface hover:bg-surface-subtle'
              }`}
            >
              <input
                id="doc-broadcast-scope-all"
                type="radio"
                name="broadcastTargetScope"
                value="all-employees"
                checked={values.broadcastTargetScope === 'all-employees'}
                onChange={() => updateField('broadcastTargetScope', 'all-employees')}
                className="mt-0.5 w-4 h-4 accent-brand cursor-pointer shrink-0"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-ink">
                  Semua Karyawan (Sebaran Umum)
                </span>
                <span className="block text-xs text-ink-secondary leading-relaxed">
                  Tidak terikat ke 1 karyawan tertentu; cocok untuk info hari libur, kebijakan, atau memo umum.
                </span>
              </span>
            </label>

            <label
              htmlFor="doc-broadcast-scope-specific"
              className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors duration-150 ${
                values.broadcastTargetScope === 'specific-employee'
                  ? 'border-brand bg-brand-soft/40'
                  : 'border-border-base bg-surface hover:bg-surface-subtle'
              }`}
            >
              <input
                id="doc-broadcast-scope-specific"
                type="radio"
                name="broadcastTargetScope"
                value="specific-employee"
                checked={values.broadcastTargetScope === 'specific-employee'}
                onChange={() => updateField('broadcastTargetScope', 'specific-employee')}
                className="mt-0.5 w-4 h-4 accent-brand cursor-pointer shrink-0"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-ink">
                  Karyawan Spesifik
                </span>
                <span className="block text-xs text-ink-secondary leading-relaxed">
                  Ditujukan untuk karyawan tertentu dari Database Karyawan atau input manual.
                </span>
              </span>
            </label>
          </div>
        </FormSectionCard>
      ) : null}

      {/* Section 1: Data Karyawan / Kandidat & Pejabat */}
      {!isIzinSakitHrOnly && !isLupaAbsenSheet ? (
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
                  placeholder="Mis. Operasional / Finance, Accounting & Tax"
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

            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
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
        ) : hasSingleOfficialPicker ? (
          <div className="space-y-4">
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

            {manualEmployeeFieldsPanel}

            {!isBroadcastAllEmployees && employeeOptions.length === 0 && !initialRecord ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
                <span>
                  {employees.length === 0
                    ? 'Belum ada data karyawan tersimpan di Database Karyawan.'
                    : 'Semua karyawan saat ini berstatus Tidak Aktif.'}
                </span>
                <LinkButton to="/karyawan" variant="secondary" size="sm">
                  Buka Database Karyawan
                </LinkButton>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            {targetPickerField}
            {manualEmployeeFieldsPanel}
            {employeeOptions.length === 0 && !initialRecord ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
                <span>
                  {employees.length === 0
                    ? 'Belum ada data karyawan tersimpan di Database Karyawan.'
                    : 'Semua karyawan saat ini berstatus Tidak Aktif.'}
                </span>
                <LinkButton to="/karyawan" variant="secondary" size="sm">
                  Buka Database Karyawan
                </LinkButton>
              </div>
            ) : null}
          </div>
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
            category !== 'surat-peringatan-hrga' &&
            category !== 'form-checklist' &&
            category !== 'checklist-daily' &&
            category !== 'lupa-absen' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="doc-type"
                  label="Jenis Dokumen"
                  required={!isDispensasiManual}
                  optionalText={
                    isDispensasiManual ? 'opsional — kosongkan untuk cetak template' : undefined
                  }
                  helperText={
                    isDispensasiManual
                      ? 'Dikosongkan agar seluruh centang jenis dispensasi tercetak kosong. Pilih salah satu bila ingin langsung mengisi.'
                      : selectedSubtype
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
                    value={isDispensasiManual ? '' : values.typeCode}
                    onChange={(event) => updateField('typeCode', event.target.value)}
                    hasError={Boolean(errors.typeCode)}
                    placeholder={
                      isDispensasiManual ? 'Kosong — tanpa centang (template)' : ''
                    }
                    searchPlaceholder=""
                    required={!isDispensasiManual}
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
                  required={category !== 'dispensasi-karyawan'}
                  optionalText={
                    category === 'dispensasi-karyawan'
                      ? 'opsional — kosongkan untuk titik-titik'
                      : undefined
                  }
                  helperText={
                    category === 'dispensasi-karyawan'
                      ? 'Kosongkan agar Tanggal Pengajuan tercetak titik-titik untuk diisi tulisan tangan.'
                      : category === 'izin-tidak-masuk-kerja'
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
                    required={category !== 'dispensasi-karyawan'}
                  />
                </FormField>
              </div>
            ) : null}

            <DocumentDetailFields
              category={category}
              subtypes={activeSubtypes}
              values={values}
              errors={errors}
              selectedSubtype={selectedSubtype}
              dayCalculation={dayCalculation}
              timeCalculation={timeCalculation}
              workWeek={workWeek}
              holidays={holidays}
              workWeekSummary={workWeekSummary}
              holidaysCount={holidays.length}
              selectedEmployeeRecord={selectedEmployeeRecord}
              employees={employees}
              existingDocuments={existingDocuments}
              autoLetterParts={autoLetterParts}
              letterFormatCustomized={Boolean(localBookFormatOverride)}
              onOpenLetterFormatSettings={
                activeLetterBookId ? () => setFormatModalOpen(true) : undefined
              }
              onLetterSegmentChange={handleLetterSegmentChange}
              onFieldChange={updateField}
              onPatchFields={patchFields}
              onStartDateChange={handleStartDateChange}
              onEndDateChange={handleEndDateChange}
              onPkwtDurationChange={handlePkwtDurationChange}
              pbCompensationCalc={pbCompensationCalc}
              pbCompensationCustom={pbCompensationCustom}
              onRecalculatePbCompensation={handleRecalculatePbCompensation}
              onChecklistItemChange={handleChecklistItemChange}
              onToggleAllChecklist={handleToggleAllChecklist}
              onOpenPdfPreview={onOpenPdfPreview}
              onResetDispensasiManual={
                category === 'dispensasi-karyawan'
                  ? handleResetDispensasiManual
                  : undefined
              }
            />
          </>
        )}

        {!isIzinSakitHrOnly && !isLupaAbsenSheet ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="doc-issue-city"
              label="Kota Pembuatan Dokumen"
              optionalText="opsional"
              helperText="Kosongkan untuk menggunakan default Jakarta."
              error={errors.issueCity}
            >
              <TextInput
                id="doc-issue-city"
                name="issueCity"
                value={values.issueCity}
                onChange={(event) => updateField('issueCity', event.target.value)}
                placeholder="Jakarta"
                hasError={Boolean(errors.issueCity)}
              />
            </FormField>
          </div>
        ) : null}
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

      <DocumentAttachmentCard
        category={category}
        values={values}
        errors={errors}
        selectedSubtype={selectedSubtype}
        isIzinSakitHrOnly={isIzinSakitHrOnly}
        onFieldChange={updateField}
      />

      {showSignatureOrTembusanCard ? (
        <FormSectionCard as="fieldset" title={signatureOrTembusanCardTitle}>
          {showSignatureSection ? (
            <SignatureApprovalSeekbar
              category={category}
              values={values}
              employeeOptions={officialEmployeeOptions}
              isIzinSakitHrOnly={isIzinSakitHrOnly}
              resolvedSupervisorPosition={selectedSupervisorDetails.supervisorPosition}
              resolvedSupervisorName={selectedSupervisorDetails.supervisorName}
              employeeSignatureError={errors.employeeSignatureDataUrl}
              onFieldChange={updateField}
            />
          ) : null}

          {showTembusanSection ? (
            <DocumentTembusanEditor
              value={values.ccList}
              jobRoles={jobRoles}
              onChange={(nextValue) => updateField('ccList', nextValue)}
              error={errors.ccList}
            />
          ) : null}
        </FormSectionCard>
      ) : null}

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
