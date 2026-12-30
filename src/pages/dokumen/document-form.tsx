import { ExternalLink, X } from 'lucide-react';
import { useId, useMemo, useRef, useState, type FormEvent, type MutableRefObject, type Ref } from 'react';
import { Link } from 'react-router';
import { BottomAction } from '../../components/bottom-action';
import { Button, LinkButton } from '../../components/button';
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from '../../components/form-field';
import {
  FORM_CARD_TITLE_CLASS,
  FormSectionCard,
} from '../../components/form-section-card';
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
  resolveDefaultOfficialEmployee,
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
  formatOfficialLetterNumber,
  resolveLetterBookFromCategory,
  resolveSegmentedLetterNumber,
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
  calculateWorkingDaysForDates,
  formatWorkWeekSummary,
  normalizeSelectedLeaveDates,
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
import {
  applyAttendanceRecapToDailyReportEntries,
  getAttendanceRecapByDate,
} from '../../features/attendance/attendance-recap-service';
import { readImageFileToNormalizedDataUrl } from '../../features/documents/auto-sign-extractor';
import {
  SIGNATURE_LANDSCAPE_ASPECT_RATIO,
  isSafeSignatureDataUrl,
  loadSavedEmployeeSignature,
  removeSavedEmployeeSignature,
  saveEmployeeSignature,
  type ProcessedSignatureImage,
} from '../../features/documents/employee-signature-store';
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
import {
  IzinTidakMasukTypePicker,
  PermohonanCutiTypePicker,
} from './umum-attendance-fields';
import { DocumentTembusanEditor } from './document-tembusan-editor';
import { InterviewChecklistSectionsCards } from './interview-checklist-fields';
import { generateBrandedQrSignaturePng } from '../../features/esign/esign-qr-generator';
import { esignService } from '../../features/esign/esign-service';
import {
  ESIGN_INDEFINITE_EXPIRY_DATE,
  addYearsToDateOnly,
  buildEsignAutoDescription,
  buildEsignQrIdPayload,
  buildEsignVerifyUrl,
  resolveEsignAppPaths,
  resolveEsignDocumentTypeLabel,
} from '../../features/esign/esign-verify-helpers';
import { CameraCaptureModal } from '../../components/camera-capture-modal';
import { RegisterFormatModal } from './register-format-modal';
import { usePaktaSignatureControl } from './pakta-signature-card';
import {
  PublicSignBottomButton,
  type DispensasiEmployeeSignActions,
} from './public-sign-bottom-button';
import { SignatureActionButtons } from './signature-action-buttons';
import { SignatureDrawModal } from './signature-draw-modal';
import {
  SignatureAlignmentTabs,
  SignatureApprovalSeekbar,
} from './signature-approval-seekbar';
import { SuratTeguranAdditionalCards } from './surat-teguran-sections';
import {
  countPlannedSigners,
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
  initialPresensiDate?: string | null;
  submitting: boolean;
  submitError?: string | null;
  previewOpen?: boolean;
  publicMode?: boolean;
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
          const hierarchyApprover = resolveDispensasiApprover({
            department: matched.department,
            position: matched.position,
            employees,
            roles: jobRoles,
          });
          const resolvedTitle =
            hierarchyApprover?.title || supervisorDetails.supervisorPosition;
          const resolvedName =
            hierarchyApprover?.name || supervisorDetails.supervisorName || '';
          return {
            supervisorName:
              category === 'permohonan-cuti' ||
              category === 'izin-masuk-terlambat' ||
              category === 'izin-keluar' ||
              category === 'izin-tidak-masuk-kerja'
                ? resolvedName
                : prev.supervisorName,
            sigApproverTitle: resolvedTitle,
            sigApproverName: resolvedName,
            ...(category === 'lupa-absen'
              ? { lupaAbsenSupervisorTitle: resolvedTitle }
              : {}),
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
    ...(category === 'pb-pengakhiran' || category === 'risalah-bipartite'
      ? {
          joinDate: matched.joinDate || matched.employmentStartDate || prev.joinDate,
          effectiveDate: matched.employmentEndDate || prev.effectiveDate,
        }
      : {}),
    ...(category === 'surat-pengunduran-diri'
      ? {
          effectiveDate: matched.employmentEndDate || prev.effectiveDate,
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
  initialPresensiDate,
  submitting,
  submitError,
  previewOpen = false,
  publicMode = false,
  onOpenPdfPreview,
  pdfViewerRef,
  pdfZoom = 1,
  onPdfReady,
  getValuesRef,
  onSubmit,
}: DocumentFormProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const dispensasiEmployeeActionsRef = useRef<DispensasiEmployeeSignActions | null>(null);
  const [dispensasiEmployeeBusy, setDispensasiEmployeeBusy] = useState(false);
  const category = categoryCatalog.category;
  const isPublicDispensasi = publicMode && category === 'dispensasi-karyawan';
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
    if (category === 'surat-offering') {
      return null;
    }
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
  }, [category, employees, initialRecord, initialEmployeeId, initialSourceChecklist, requiresActiveEmployee]);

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
  const defaultMatchedOfficial = useMemo(() => {
    if (!hasSingleOfficialPicker || partyConfig.officialRequired) return null;
    return resolveDefaultOfficialEmployee(
      category,
      officialEmployeeOptions.map((option) => option.employee),
    );
  }, [
    category,
    hasSingleOfficialPicker,
    officialEmployeeOptions,
    partyConfig.officialRequired,
  ]);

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
        ...(category === 'izin-tidak-masuk-kerja'
          ? {
              date: initial.date || initial.requestDate || todayIso,
              startDate: initial.startDate || initial.date || initial.requestDate || todayIso,
              endDate: initial.endDate || initial.date || initial.requestDate || todayIso,
              leaveDates:
                initial.leaveDates && initial.leaveDates.some((d) => d.trim())
                  ? initial.leaveDates
                  : [initial.date || initial.requestDate || todayIso],
            }
          : {}),
        ...(category === 'lupa-absen'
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
      if (
        !initialRecord &&
        !initial.employeeSignatureDataUrl.trim() &&
        (category === 'dispensasi-karyawan' ||
          category === 'izin-tidak-masuk-kerja' ||
          category === 'permohonan-cuti')
      ) {
        const savedSig = loadSavedEmployeeSignature({
          employeeCode: initialMatchedEmployee.employeeCode,
          fullName: initialMatchedEmployee.fullName,
        });
        if (savedSig) {
          initial = {
            ...initial,
            employeeSignatureDataUrl: savedSig.dataUrl,
            employeeSignatureWidth: savedSig.width,
            employeeSignatureHeight: savedSig.height,
          };
        }
      }
      if (!initialRecord && category === 'lupa-absen') {
        const supervisorDetails = resolveEmployeeDirectSupervisorDetails({
          employee: initialMatchedEmployee,
          employees,
          jobRoles,
        });
        const hierarchyApprover = resolveDispensasiApprover({
          department: initialMatchedEmployee.department,
          position: initialMatchedEmployee.position,
          employees,
          roles: jobRoles,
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
            hierarchyApprover?.title ||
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
          const hierarchyApprover = resolveDispensasiApprover({
            department: initialMatchedEmployee.department,
            position: initialMatchedEmployee.position,
            employees,
            roles: jobRoles,
          });
          const resolvedTitle =
            hierarchyApprover?.title || supervisorDetails.supervisorPosition;
          const resolvedName =
            hierarchyApprover?.name || supervisorDetails.supervisorName || '';
          initial = {
            ...initial,
            ...(!initial.supervisorName.trim() &&
            (category === 'permohonan-cuti' ||
              category === 'izin-masuk-terlambat' ||
              category === 'izin-keluar' ||
              category === 'izin-tidak-masuk-kerja')
              ? { supervisorName: resolvedName }
              : {}),
            ...(!initial.sigApproverTitle.trim()
              ? {
                  ...(resolvedTitle ? { sigApproverTitle: resolvedTitle } : {}),
                  ...(!initial.sigApproverName.trim() && resolvedName
                    ? { sigApproverName: resolvedName }
                    : {}),
                }
              : !initial.sigApproverName.trim() && resolvedName
                ? { sigApproverName: resolvedName }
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
    if (category === 'daily-report' && !initialRecord && initialPresensiDate) {
      const presensiRecap = getAttendanceRecapByDate(initialPresensiDate);
      if (presensiRecap) {
        const applied = applyAttendanceRecapToDailyReportEntries(
          initial.dailyReportEntries,
          presensiRecap,
        );
        initial = {
          ...initial,
          typeCode: 'DAILY_REPORT_HARIAN',
          requestDate: presensiRecap.date,
          dailyReportDate: presensiRecap.date,
          dailyReportEntries: applied.entries,
          dailyReportSummary: initial.dailyReportSummary || applied.summaryText,
        };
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
    if (
      (category === 'surat-pkwt' || category === 'surat-offering') &&
      !initial.sigRepresentativeSignatureDataUrl &&
      defaultMatchedOfficial
    ) {
      const savedOfficialSig = loadSavedEmployeeSignature({
        employeeCode: defaultMatchedOfficial.employeeCode,
        fullName: defaultMatchedOfficial.fullName,
      });
      if (savedOfficialSig) {
        initial = {
          ...initial,
          sigRepresentativeSignatureDataUrl: savedOfficialSig.dataUrl,
          sigRepresentativeSignatureWidth: savedOfficialSig.width,
          sigRepresentativeSignatureHeight: savedOfficialSig.height,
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
    if (defaultMatchedOfficial) return defaultMatchedOfficial.id;
    return '';
  });

  const [pendingSubmitStatus, setPendingSubmitStatus] =
    useState<SubmissionStatus | null>(null);
  const [formatModalOpen, setFormatModalOpen] = useState(false);
  const [localBookFormatOverride, setLocalBookFormatOverride] =
    useState<LetterBookFormatConfig | null>(null);
  const officialSigInputRef = useRef<HTMLInputElement | null>(null);
  const [officialSigDrawOpen, setOfficialSigDrawOpen] = useState(false);
  const [officialSigCameraOpen, setOfficialSigCameraOpen] = useState(false);
  const [officialSigInitialImage, setOfficialSigInitialImage] =
    useState<ProcessedSignatureImage | null>(null);
  const [officialSigProcessing, setOfficialSigProcessing] = useState(false);
  const [officialSigError, setOfficialSigError] = useState<string | null>(null);
  const [officialSigVerifyMeta, setOfficialSigVerifyMeta] = useState<{
    token: string;
    url: string;
  } | null>(null);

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

  const dayCalculation = useMemo(() => {
    if (category === 'permohonan-cuti' || category === 'izin-tidak-masuk-kerja') {
      const targetDates =
        values.leaveDates && values.leaveDates.some((d) => d.trim())
          ? values.leaveDates
          : values.date.trim()
            ? [values.date]
            : values.leaveDates;
      return calculateWorkingDaysForDates(targetDates, workWeek, holidays);
    }
    return calculateWorkingDays({
      startDate: values.startDate,
      endDate: values.endDate,
      workWeek,
      holidays,
    });
  }, [category, values.date, values.leaveDates, values.startDate, values.endDate, workWeek, holidays]);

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

  const usesDepartmentApprover =
    category === 'permohonan-cuti' ||
    category === 'izin-masuk-terlambat' ||
    category === 'izin-keluar' ||
    category === 'izin-sakit' ||
    category === 'izin-tidak-masuk-kerja' ||
    category === 'lupa-absen' ||
    category === 'dispensasi-karyawan';

  const dispensasiApproverDetails = useMemo(() => {
    if (!usesDepartmentApprover) return null;
    const dept = selectedEmployeeRecord?.department || values.department;
    const pos = selectedEmployeeRecord?.position || values.position;
    if (!dept?.trim() && !pos?.trim()) return null;
    return resolveDispensasiApprover({
      department: dept,
      position: pos,
      employees,
      roles: jobRoles,
    });
  }, [
    usesDepartmentApprover,
    selectedEmployeeRecord?.department,
    selectedEmployeeRecord?.position,
    values.department,
    values.position,
    employees,
    jobRoles,
  ]);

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
      employeeRecord: category === 'surat-offering' ? null : selectedEmployeeRecord,
      representativeRecord: resolvedRepresentativeRecord,
      supervisorName:
        (usesDepartmentApprover
          ? dispensasiApproverDetails?.name || supervisorDetails.supervisorName
          : supervisorDetails.supervisorName) || null,
      supervisorPosition:
        (usesDepartmentApprover
          ? dispensasiApproverDetails?.title || supervisorDetails.supervisorPosition
          : supervisorDetails.supervisorPosition) || null,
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
    usesDepartmentApprover,
    dispensasiApproverDetails,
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
        ...(category === 'lupa-absen' && key === 'date'
          ? { requestDate: value as string }
          : {}),
        ...(category === 'permohonan-cuti' && key === 'typeCode'
          ? value === 'CUTI_TAHUNAN'
            ? {
                leaveDayUnit: 'hk' as const,
                leaveAbsenceCode: 'AL',
              }
            : value === 'CUTI_PENTING'
              ? {
                  leaveAbsenceCode:
                    prev.leaveAbsenceCode.trim().toUpperCase() === 'AL'
                      ? ''
                      : prev.leaveAbsenceCode,
                }
              : {
                  leaveAbsenceCode: '',
                }
          : {}),
        ...(category === 'izin-sakit' && key === 'typeCode'
          ? {
              hasDoctorNote:
                prev.izinSakitApprovalMode !== 'hr-only' &&
                (value === 'SAKIT_SURAT_DOKTER' || value === 'SAKIT_RAWAT_INAP'),
              isInpatient:
                prev.izinSakitApprovalMode !== 'hr-only' &&
                value === 'SAKIT_RAWAT_INAP',
              leaveAbsenceCode:
                value === 'SAKIT_RAWAT_INAP'
                  ? prev.leaveAbsenceCode === 'HOSWA'
                    ? 'HOSWA'
                    : 'HOS'
                  : value === 'SAKIT_SURAT_DOKTER'
                    ? prev.leaveAbsenceCode === 'OPWA'
                      ? 'OPWA'
                      : 'OP'
                    : prev.leaveAbsenceCode,
            }
          : {}),
        ...(category === 'izin-tidak-masuk-kerja' && key === 'typeCode'
          ? { leaveAbsenceCode: 'FD' }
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
                scheduledStartTime: '',
                scheduledEndTime: '',
                actualInTime: '',
                actualOutTime: '',
                reason: '',
              }
            : value === 'DISPENSASI_TERLAMBAT_DATANG'
              ? {
                  ...(prev.typeCode === 'DISPENSASI_MANUAL'
                    ? { requestDate: prev.requestDate || todayIso }
                    : {}),
                  scheduledStartTime: prev.scheduledStartTime || '08:00',
                  actualInTime: prev.actualInTime || '09:00',
                  actualOutTime: '',
                }
              : value === 'DISPENSASI_PULANG_CEPAT'
                ? {
                    ...(prev.typeCode === 'DISPENSASI_MANUAL'
                      ? { requestDate: prev.requestDate || todayIso }
                      : {}),
                    scheduledEndTime: prev.scheduledEndTime || '17:00',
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
                  : value === 'DISPENSASI_LUPA_ABSEN_MASUK' ||
                      value === 'DISPENSASI_TIDAK_BISA_ABSEN_MASUK'
                    ? {
                        ...(prev.typeCode === 'DISPENSASI_MANUAL'
                          ? { requestDate: prev.requestDate || todayIso }
                          : {}),
                        actualInTime: prev.actualInTime,
                        actualOutTime: '',
                      }
                    : value === 'DISPENSASI_LUPA_ABSEN_PULANG' ||
                        value === 'DISPENSASI_TIDAK_BISA_ABSEN_PULANG'
                      ? {
                          ...(prev.typeCode === 'DISPENSASI_MANUAL'
                            ? { requestDate: prev.requestDate || todayIso }
                            : {}),
                          actualInTime: '',
                          actualOutTime: prev.actualOutTime,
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
        delete next.scheduledStartTime;
        delete next.scheduledEndTime;
        delete next.actualInTime;
        delete next.actualOutTime;
        delete next.reason;
        delete next.requestDate;
        return next;
      });
    } else if (
      errors[key] ||
      (category === 'pakta-integritas' && key === 'effectiveDate' && errors.requestDate) ||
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
          const savedOfficialSig =
            category === 'surat-offering' && matched
              ? loadSavedEmployeeSignature({
                  employeeCode: matched.employeeCode,
                  fullName: matched.fullName,
                })
              : null;
          const offeringSigPatch =
            category === 'surat-offering'
              ? {
                  sigRepresentativeSignatureDataUrl: savedOfficialSig?.dataUrl ?? '',
                  sigRepresentativeSignatureWidth: savedOfficialSig?.width ?? 0,
                  sigRepresentativeSignatureHeight: savedOfficialSig?.height ?? 0,
                }
              : {};
          return {
            ...prev,
            signerName: nextName,
            signerTitle: nextTitle,
            ...offeringSigPatch,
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
        const savedOfficialSig =
          category === 'surat-pkwt' && matched
            ? loadSavedEmployeeSignature({
                employeeCode: matched.employeeCode,
                fullName: matched.fullName,
              })
            : null;
        const pkwtSigPatch =
          category === 'surat-pkwt'
            ? {
                sigRepresentativeSignatureDataUrl: savedOfficialSig?.dataUrl ?? '',
                sigRepresentativeSignatureWidth: savedOfficialSig?.width ?? 0,
                sigRepresentativeSignatureHeight: savedOfficialSig?.height ?? 0,
              }
            : {};
        return {
          ...prev,
          representativeEmployeeNumber: nextEmpNo,
          representativeName: nextName,
          representativeTitle: nextTitle,
          ...pkwtSigPatch,
        };
      });
    }
    setOfficialSigError(null);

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
        ...(category === 'dispensasi-karyawan' ||
        category === 'izin-tidak-masuk-kerja' ||
        category === 'permohonan-cuti'
          ? {
              sigApproverName: '',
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
              ...(usesDepartmentApprover ? { sigApproverName: '' } : {}),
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
        if (
          category === 'dispensasi-karyawan' ||
          category === 'izin-tidak-masuk-kerja' ||
          category === 'permohonan-cuti'
        ) {
          const savedSig = loadSavedEmployeeSignature({
            employeeCode: matched.employeeCode,
            fullName: matched.fullName,
          });
          const keepDrawnBeforePick =
            category !== 'dispensasi-karyawan' &&
            !prev.fullName.trim() &&
            Boolean(prev.employeeSignatureDataUrl.trim());
          return {
            ...nextValues,
            employeeSignatureDataUrl:
              savedSig?.dataUrl ??
              (keepDrawnBeforePick ? prev.employeeSignatureDataUrl : ''),
            employeeSignatureWidth:
              savedSig?.width ??
              (keepDrawnBeforePick ? prev.employeeSignatureWidth : 0),
            employeeSignatureHeight:
              savedSig?.height ??
              (keepDrawnBeforePick ? prev.employeeSignatureHeight : 0),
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
      scheduledStartTime: '',
      scheduledEndTime: '',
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

    let cutiDateValidationError: string | null = null;
    if (category === 'permohonan-cuti' || category === 'izin-tidak-masuk-kerja') {
      const rawRows =
        values.leaveDates && values.leaveDates.length > 0
          ? values.leaveDates
          : category === 'izin-tidak-masuk-kerja' && values.date.trim()
            ? [values.date]
            : [];
      const hasBlankRow = rawRows.length > 0 && rawRows.some((d) => !d.trim());
      const validUnique = normalizeSelectedLeaveDates(rawRows);
      const validNonEmptyCount = rawRows.filter((d) => d.trim().length > 0).length;
      if (validUnique.length === 0) {
        cutiDateValidationError =
          category === 'izin-tidak-masuk-kerja'
            ? 'Pilih minimal 1 tanggal izin yang valid.'
            : 'Pilih minimal 1 tanggal cuti / izin yang valid.';
      } else if (hasBlankRow) {
        cutiDateValidationError = 'Lengkapi atau hapus baris tanggal yang masih kosong.';
      } else if (validUnique.length < validNonEmptyCount) {
        cutiDateValidationError =
          'Ada tanggal duplikat. Hapus salah satu agar setiap tanggal dipilih satu kali.';
      }
    }

    if (!parsed.success || hasMissingTeguranDeadline || cutiDateValidationError) {
      const nextErrors: DocumentFieldErrors = {};
      if (hasMissingTeguranDeadline) {
        nextErrors.confirmationDeadline =
          'Tenggat waktu konfirmasi kepada atasan langsung dan HRGA wajib diisi.';
      }
      if (cutiDateValidationError) {
        nextErrors.leaveDates = cutiDateValidationError;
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

        if (
          (category === 'permohonan-cuti' || category === 'izin-tidak-masuk-kerja') &&
          (leafKey === 'startDate' ||
            leafKey === 'endDate' ||
            leafKey === 'leaveDates' ||
            (category === 'izin-tidak-masuk-kerja' && leafKey === 'date'))
        ) {
          if (!nextErrors.leaveDates) {
            nextErrors.leaveDates = issue.message;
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

  const isPkwt = category === 'surat-pkwt';
  const isOffering = category === 'surat-offering';
  const isPaktaIntegritas = category === 'pakta-integritas';
  const usesMinimalBottomSignerCard = isPkwt || isOffering;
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
  const minimalSigPlannedAlignment = useMemo(
    () =>
      countPlannedSigners(category, {
        ...(values.sigAlignment ? { signatureAlignment: values.sigAlignment } : {}),
      }).alignment,
    [category, values.sigAlignment],
  );
  const showSignatureSection =
    !isIzinSakitHrOnly && signatureDefaults.supportsSignatureSeekbar;
  const showTembusanSection =
    !isLupaAbsenSheet &&
    category !== 'dispensasi-karyawan' &&
    category !== 'izin-tidak-masuk-kerja' &&
    supportsCustomTembusan(category, isIzinSakitHrOnly);
  const showSignatureOrTembusanCard =
    showSignatureSection || showTembusanSection;
  const signatureOrTembusanCardTitle =
    showSignatureSection && showTembusanSection
      ? 'Tanda Tangan & Tembusan'
      : showSignatureSection
        ? 'Tanda Tangan'
        : 'Tembusan';

  const selectedOfficialRecord = useMemo(
    () => employees.find((item) => item.id === selectedRepresentativeId) ?? null,
    [employees, selectedRepresentativeId],
  );
  const activeOfficialName = formatContractPersonName(
    (partyConfig.mode === 'signer' ? values.signerName : values.representativeName).trim() ||
      partyConfig.defaultOfficialName,
  );
  const activeOfficialCode =
    (partyConfig.mode === 'signer'
      ? selectedOfficialRecord?.employeeCode.trim() ?? ''
      : values.representativeEmployeeNumber.trim()) ||
    partyConfig.defaultOfficialEmployeeNumber ||
    (partyConfig.mode === 'signer' ? defaultMatchedOfficial?.employeeCode.trim() ?? '' : '');

  function applyProcessedOfficialSignature(
    processed: ProcessedSignatureImage,
    options?: { persistAsReusable?: boolean; verifyMeta?: { token: string; url: string } | null },
  ): boolean {
    if (!isSafeSignatureDataUrl(processed.dataUrl)) {
      setOfficialSigError(
        'Ukuran gambar terlalu besar. Gunakan gambar tanda tangan yang lebih kecil.',
      );
      return false;
    }
    setOfficialSigError(null);
    setOfficialSigVerifyMeta(options?.verifyMeta ?? null);
    patchFields({
      sigRepresentativeSignatureDataUrl: processed.dataUrl,
      sigRepresentativeSignatureWidth: processed.width,
      sigRepresentativeSignatureHeight: processed.height,
    });
    const shouldPersist = options?.persistAsReusable ?? true;
    if (shouldPersist) {
      if (activeOfficialName || activeOfficialCode) {
        saveEmployeeSignature({
          employeeCode: activeOfficialCode,
          fullName: activeOfficialName,
          dataUrl: processed.dataUrl,
          width: processed.width,
          height: processed.height,
        });
      }
    }
    return true;
  }

  function resolveCurrentDocumentNumberLabel(): string {
    if (autoLetterParts) {
      const resolved = resolveSegmentedLetterNumber(
        {
          seq: values.letterNoSeq,
          code: values.letterNoCode,
          day: values.letterNoDay,
          includeDate: values.letterNoIncludeDate,
          dateFormat: values.letterNoDateFormat || undefined,
          separator: values.letterNoSeparator || undefined,
          seqSeparator: values.letterNoSeqSeparator || undefined,
          codeSeparator: values.letterNoCodeSeparator || undefined,
          dateSeparator: values.letterNoDateSeparator || undefined,
          monthSeparator: values.letterNoMonthSeparator || undefined,
          month: values.letterNoMonth,
          year: values.letterNoYear,
        },
        autoLetterParts,
      );
      if (resolved.submittedValue || resolved.previewNumber) {
        return resolved.submittedValue || resolved.previewNumber;
      }
      return formatOfficialLetterNumber(autoLetterParts);
    }
    return values.contractNumber.trim() || values.letterNumber.trim();
  }

  async function handleCreateOfficialQrId() {
    if (!activeOfficialCode && !activeOfficialName) {
      setOfficialSigError('Pilih pejabat penandatangan terlebih dahulu.');
      return;
    }

    setOfficialSigProcessing(true);
    setOfficialSigError(null);
    try {
      const payload = buildEsignQrIdPayload({
        employeeCode: activeOfficialCode,
        fullName: activeOfficialName,
      });
      const processed = await generateBrandedQrSignaturePng(payload);
      applyProcessedOfficialSignature(processed, {
        persistAsReusable: false,
        verifyMeta: null,
      });
    } catch (err) {
      setOfficialSigError(
        err instanceof Error ? err.message : 'Gagal membuat QR ID tanda tangan.',
      );
    } finally {
      setOfficialSigProcessing(false);
    }
  }

  async function handleCreateOfficialQrVerify() {
    if (!activeOfficialCode) {
      setOfficialSigError(
        'Pejabat penandatangan belum memiliki ID karyawan untuk QR Verify.',
      );
      return;
    }

    const isPermanentPkwt = isPkwt && values.pkwtContractType === 'PKWTT';
    let createdAt = todayIso;
    let expiresAt = addYearsToDateOnly(todayIso, 1);

    if (isPkwt) {
      if (!values.startDate.trim()) {
        setOfficialSigError(
          'Isi Tanggal Mulai Kontrak terlebih dahulu untuk membuat QR Verify.',
        );
        return;
      }
      createdAt = values.startDate.trim();
      if (isPermanentPkwt) {
        expiresAt = ESIGN_INDEFINITE_EXPIRY_DATE;
      } else {
        if (!values.endDate.trim()) {
          setOfficialSigError(
            'Isi Tanggal Berakhir Kontrak terlebih dahulu untuk membuat QR Verify.',
          );
          return;
        }
        expiresAt = values.endDate.trim();
      }
    } else if (isOffering) {
      createdAt = values.requestDate.trim() || todayIso;
      expiresAt = values.targetJoinDate.trim() || addYearsToDateOnly(createdAt, 1);
      if (expiresAt < createdAt) {
        expiresAt = addYearsToDateOnly(createdAt, 1);
      }
    } else if (values.requestDate.trim()) {
      createdAt = values.requestDate.trim();
      expiresAt =
        values.endDate.trim() ||
        values.effectiveDate.trim() ||
        addYearsToDateOnly(createdAt, 1);
    }

    if (expiresAt < createdAt) {
      setOfficialSigError(
        'Tanggal berakhir masa berlaku tidak boleh lebih awal dari tanggal mulai.',
      );
      return;
    }

    const docNumber = resolveCurrentDocumentNumberLabel();
    const targetEmployeeName = values.fullName.trim()
      ? formatContractPersonName(values.fullName)
      : '';
    const contractType = values.pkwtContractType === 'PKWTT' ? 'PKWTT' : 'PKWT';
    const documentType = resolveEsignDocumentTypeLabel({
      category,
      documentLabel: categoryCatalog.label,
      contractType,
    });
    const description = buildEsignAutoDescription({
      category,
      documentLabel: categoryCatalog.label,
      documentNumber: docNumber,
      employeeName: targetEmployeeName,
      contractType,
    });

    setOfficialSigProcessing(true);
    setOfficialSigError(null);
    try {
      const created = await esignService.createRecord({
        employee_id: activeOfficialCode,
        document_type: documentType,
        created_at: createdAt,
        expires_at: expiresAt,
        description,
      });
      const verifyUrl = buildEsignVerifyUrl(created.token, {
        currentOrigin:
          typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      const processed = await generateBrandedQrSignaturePng(verifyUrl);
      applyProcessedOfficialSignature(processed, {
        persistAsReusable: false,
        verifyMeta: { token: created.token, url: verifyUrl },
      });
    } catch (err) {
      setOfficialSigError(
        err instanceof Error ? err.message : 'Gagal membuat QR Verify tanda tangan.',
      );
    } finally {
      setOfficialSigProcessing(false);
    }
  }

  async function handleUploadOfficialSignature(file: File) {
    if (!file.type.startsWith('image/')) {
      setOfficialSigError('Format file harus berupa gambar PNG, JPG, WebP, atau BMP.');
      return;
    }
    setOfficialSigProcessing(true);
    setOfficialSigError(null);
    try {
      const normalized = await readImageFileToNormalizedDataUrl(file, 1400);
      setOfficialSigInitialImage(normalized);
      setOfficialSigDrawOpen(true);
    } catch (err) {
      setOfficialSigError(
        err instanceof Error ? err.message : 'Gagal memproses gambar tanda tangan.',
      );
    } finally {
      setOfficialSigProcessing(false);
    }
  }

  function handleClearOfficialSignature() {
    setOfficialSigError(null);
    setOfficialSigVerifyMeta(null);
    if (activeOfficialName || activeOfficialCode) {
      removeSavedEmployeeSignature({
        employeeCode: activeOfficialCode,
        fullName: activeOfficialName,
      });
    }
    patchFields({
      sigRepresentativeSignatureDataUrl: '',
      sigRepresentativeSignatureWidth: 0,
      sigRepresentativeSignatureHeight: 0,
    });
  }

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
    (category === 'permohonan-cuti' || category === 'izin-sakit');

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

  const manualPositionOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ value: string; label: string; subtitle?: string; keywords?: string }> = [];
    const push = (rawTitle: string, rawDept?: string) => {
      const title = rawTitle.trim();
      if (!title) return;
      const key = title.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const dept = rawDept?.trim() || '';
      list.push({
        value: title,
        label: title,
        ...(dept ? { subtitle: dept, keywords: `${title} ${dept}` } : { keywords: title }),
      });
    };
    for (const role of jobRoles) {
      push(role.title, role.department);
    }
    for (const emp of employees) {
      push(emp.position, emp.department);
    }
    return list.sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [employees, jobRoles]);

  const manualDepartmentOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ value: string; label: string; keywords?: string }> = [];
    const push = (rawDept: string) => {
      const dept = rawDept.trim();
      if (!dept) return;
      const key = dept.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ value: dept, label: dept, keywords: dept });
    };
    for (const role of jobRoles) {
      push(role.department);
    }
    for (const emp of employees) {
      push(emp.department);
    }
    return list.sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [employees, jobRoles]);

  const manualEmployeeInputsGrid = (
    <div
      data-testid={
        isPkwt ||
        isPaktaIntegritas ||
        category === 'dispensasi-karyawan' ||
        category === 'izin-tidak-masuk-kerja'
          ? 'manual-employee-fields'
          : undefined
      }
      className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-start"
    >
      <FormField
        id="doc-manual-employee-number"
        label={
          category === 'permohonan-cuti' || category === 'izin-tidak-masuk-kerja'
            ? 'NIK'
            : 'ID Karyawan'
        }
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
        label={
          category === 'permohonan-cuti' || category === 'izin-tidak-masuk-kerja'
            ? 'Jabatan / Posisi'
            : category === 'dispensasi-karyawan'
              ? 'Posisi'
              : 'Jabatan'
        }
        required={!isDispensasiManual}
        optionalText={isDispensasiManual ? 'opsional' : undefined}
        error={errors.position}
      >
        {category === 'izin-tidak-masuk-kerja' ? (
          <SelectInput
            id="doc-manual-employee-position"
            name="position"
            value={manualDisplayValues.position}
            options={manualPositionOptions}
            allowCustomValue
            clearable
            customOptionLabelPrefix="Gunakan jabatan baru"
            placeholder="Pilih atau ketik jabatan / posisi..."
            searchPlaceholder="Cari atau ketik jabatan / posisi baru..."
            hasError={Boolean(errors.position)}
            required={!isDispensasiManual}
            onValueChange={(nextPosition) => {
              const matchedRole = nextPosition
                ? jobRoles.find(
                    (role) =>
                      role.title.trim().toLowerCase() ===
                      nextPosition.trim().toLowerCase(),
                  )
                : undefined;
              updateField('position', matchedRole ? matchedRole.title : nextPosition);
              if (matchedRole?.department?.trim() && !values.department.trim()) {
                updateField('department', matchedRole.department.trim());
              }
            }}
          />
        ) : (
          <TextInput
            id="doc-manual-employee-position"
            name="position"
            value={manualDisplayValues.position}
            placeholder="Mis. Staff Operasional"
            onChange={(event) => updateField('position', event.target.value)}
            hasError={Boolean(errors.position)}
            required={!isDispensasiManual}
          />
        )}
      </FormField>

      <FormField
        id="doc-manual-employee-department"
        label={
          category === 'permohonan-cuti' || category === 'izin-tidak-masuk-kerja'
            ? 'Dept./ Bagian'
            : category === 'dispensasi-karyawan'
              ? 'Departemen'
              : 'Departemen / Unit Kerja'
        }
        required={!isDispensasiManual}
        optionalText={isDispensasiManual ? 'opsional' : undefined}
        error={errors.department}
      >
        {category === 'izin-tidak-masuk-kerja' ? (
          <SelectInput
            id="doc-manual-employee-department"
            name="department"
            value={manualDisplayValues.department}
            options={manualDepartmentOptions}
            allowCustomValue
            clearable
            customOptionLabelPrefix="Gunakan departemen baru"
            placeholder="Pilih atau ketik dept. / bagian..."
            searchPlaceholder="Cari atau ketik dept. / bagian baru..."
            hasError={Boolean(errors.department)}
            required={!isDispensasiManual}
            onValueChange={(nextDepartment) => {
              updateField('department', nextDepartment);
            }}
          />
        ) : (
          <TextInput
            id="doc-manual-employee-department"
            name="department"
            value={manualDisplayValues.department}
            placeholder="Mis. Operation / HRGA / Sales"
            onChange={(event) => updateField('department', event.target.value)}
            hasError={Boolean(errors.department)}
            required={!isDispensasiManual}
          />
        )}
      </FormField>
    </div>
  );

  const manualEmployeeFieldsPanel = !isBroadcastAllEmployees && showManualEmployeeFields ? (
    isPkwt ||
    isPaktaIntegritas ||
    category === 'dispensasi-karyawan' ||
    category === 'izin-tidak-masuk-kerja' ? (
      manualEmployeeInputsGrid
    ) : (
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

        {manualEmployeeInputsGrid}
      </div>
    )
  ) : null;

  const pkwtInlineEmployeePicker = (
    <div className="w-full min-w-0 space-y-1">
      <SelectInput
        id="doc-employee-name"
        name="employeeId"
        aria-label={
          category === 'dispensasi-karyawan'
            ? 'Nama Karyawan Pemohon'
            : partyConfig.targetLabel
        }
        value={employeeSelectorValue}
        allowCustomValue
        clearable={
          category === 'dispensasi-karyawan' ||
          isPaktaIntegritas ||
          category === 'izin-tidak-masuk-kerja'
        }
        customOptionLabelPrefix="Karyawan baru (isi manual)"
        onChange={(event) => handlePickEmployee(event.target.value)}
        onSearchStateChange={setEmployeeSearchState}
        hasError={Boolean(errors.fullName)}
        placeholder={
          category === 'dispensasi-karyawan' ||
          isPaktaIntegritas ||
          category === 'izin-tidak-masuk-kerja'
            ? 'Pilih atau ketik nama karyawan...'
            : 'Pilih atau ketik nama pekerja / kandidat...'
        }
        searchPlaceholder="Ketik nama, ID, atau ketik nama karyawan baru..."
        options={targetComboboxOptions}
        required
      />
      {errors.fullName ? (
        <p role="alert" className="text-xs text-danger leading-snug">
          {errors.fullName}
        </p>
      ) : null}
    </div>
  );

  const officialPickerSelect = (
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
  );

  const officialPickerField = (
    <FormField
      id="doc-official-picker"
      label={isPkwt ? 'Pejabat Pihak Pertama (Penandatangan)' : partyConfig.officialLabel}
      required={partyConfig.officialRequired}
      optionalText={partyConfig.officialRequired ? undefined : 'Opsional'}
      helperText={
        isPkwt
          ? 'Digunakan otomatis sebagai Pihak Pertama pada isi perjanjian sekaligus penandatangan pada dokumen PDF.'
          : 'Pilih nama pejabat dari Database Karyawan. ID / NIK, jabatan, dan departemen terisi otomatis.'
      }
      error={officialFieldError}
    >
      {officialPickerSelect}
    </FormField>
  );

  const hasOfficialSig = Boolean(values.sigRepresentativeSignatureDataUrl);
  const officialDisplayName = activeOfficialName;

  const officialSignatureControls = (
    <>
      <input
        ref={officialSigInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        className="hidden"
        data-testid="pkwt-official-signature-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) {
            void handleUploadOfficialSignature(file);
          }
        }}
      />
      <SignatureActionButtons
        size="md"
        busy={officialSigProcessing}
        compactLabels={hasOfficialSig && !usesMinimalBottomSignerCard}
        unifiedCreateMenu={usesMinimalBottomSignerCard}
        testIdPrefix="pkwt-sig"
        onUploadClick={() => officialSigInputRef.current?.click()}
        onCameraClick={() => setOfficialSigCameraOpen(true)}
        onCreateManual={() => {
          setOfficialSigInitialImage(null);
          setOfficialSigDrawOpen(true);
        }}
        onCreateQrId={() => void handleCreateOfficialQrId()}
        onCreateQrVerify={() => void handleCreateOfficialQrVerify()}
      />
    </>
  );

  const pkwtOfficialSignatureRow = (
    <div className="space-y-1.5">
      {usesMinimalBottomSignerCard ? (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <label
            htmlFor="doc-official-picker"
            className="text-sm font-medium text-ink whitespace-nowrap shrink-0"
          >
            Pejabat Perusahaan
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <div className="w-full sm:w-auto min-w-0 sm:flex-1">{officialPickerSelect}</div>
            {officialSignatureControls}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="min-w-0 flex-1">{officialPickerSelect}</div>
          {officialSignatureControls}
        </div>
      )}

      {officialSigVerifyMeta ? (
        <div
          data-testid="pkwt-sig-verify-link-row"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-emerald-700"
        >
          <span>
            QR Verify dibuat (token{' '}
            <code className="font-mono font-semibold">{officialSigVerifyMeta.token}</code>).
          </span>
          {!publicMode ? (
            <>
              <Link
                to={
                  resolveEsignAppPaths(
                    officialSigVerifyMeta.token,
                    typeof window !== 'undefined' ? window.location.origin : undefined,
                  ).verifyPath
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
              >
                <span>Buka Verifikasi</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </Link>
              <Link
                to={
                  resolveEsignAppPaths(
                    undefined,
                    typeof window !== 'undefined' ? window.location.origin : undefined,
                  ).historyPath
                }
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-ink-secondary hover:text-ink hover:underline"
              >
                Riwayat
              </Link>
            </>
          ) : null}
        </div>
      ) : null}

      {officialSigError ? (
        <p role="alert" className="text-xs text-danger leading-snug">
          {officialSigError}
        </p>
      ) : officialFieldError ? (
        <p role="alert" className="text-xs text-danger leading-snug">
          {officialFieldError}
        </p>
      ) : null}
    </div>
  );

  const paktaSignature = usePaktaSignatureControl({
    enabled: isPaktaIntegritas,
    employeeName: values.fullName,
    employeeCode: values.employeeNumber,
    signatureDataUrl: values.employeeSignatureDataUrl,
    error: errors.employeeSignatureDataUrl,
    documentLabel: categoryCatalog.label,
    documentNumber: resolveCurrentDocumentNumberLabel(),
    effectiveDate: values.effectiveDate,
    onChange: (next) =>
      patchFields({
        employeeSignatureDataUrl: next.dataUrl,
        employeeSignatureWidth: next.width,
        employeeSignatureHeight: next.height,
      }),
  });

  const showEmptyEmployeeNotice =
    !isBroadcastAllEmployees && employeeOptions.length === 0 && !initialRecord;
  const hasPkwtCardBody =
    Boolean(manualEmployeeFieldsPanel) ||
    showEmptyEmployeeNotice ||
    paktaSignature.hasBody;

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
      isPkwt ||
      isPaktaIntegritas ||
      category === 'dispensasi-karyawan' ||
      category === 'izin-tidak-masuk-kerja' ? (
        <FormSectionCard
          as="fieldset"
          title={
            category === 'dispensasi-karyawan'
              ? 'Karyawan Pemohon'
              : partyConfig.cardTitle
          }
          inlineHeader={
            category === 'dispensasi-karyawan' ||
            isPaktaIntegritas ||
            category === 'izin-tidak-masuk-kerja'
          }
          headerOnly={!hasPkwtCardBody}
          headerExtra={
            isPaktaIntegritas ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-2.5 w-full min-w-0">
                <div className="w-full sm:w-auto sm:min-w-[180px] sm:flex-1">{pkwtInlineEmployeePicker}</div>
                {paktaSignature.actionButton}
              </div>
            ) : (
              pkwtInlineEmployeePicker
            )
          }
          headerExtraClassName={
            isPaktaIntegritas
              ? 'w-full sm:flex-1 sm:max-w-2xl min-w-0'
              : 'w-full sm:flex-1 sm:max-w-lg min-w-0'
          }
        >
          {manualEmployeeFieldsPanel}
          {paktaSignature.bodyContent}

          {showEmptyEmployeeNotice ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
              <span>
                {employees.length === 0
                  ? 'Belum ada data karyawan tersimpan di Database Karyawan.'
                  : 'Semua karyawan saat ini berstatus Tidak Aktif.'}
              </span>
              {!publicMode ? (
                <LinkButton to="/karyawan" variant="secondary" size="sm">
                  Buka Database Karyawan
                </LinkButton>
              ) : null}
            </div>
          ) : null}
        </FormSectionCard>
      ) : (
      <FormSectionCard as="fieldset" title={partyConfig.cardTitle}>
        {isOffering ? (
          <div
            data-testid="offering-candidate-identity-fields"
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <FormField
              id="doc-offering-candidate-name"
              label="Nama Lengkap Kandidat"
              required
              error={errors.fullName}
            >
              <TextInput
                id="doc-offering-candidate-name"
                name="fullName"
                value={values.fullName}
                placeholder="Mis. Andi Pratama"
                onChange={(event) => updateField('fullName', event.target.value)}
                hasError={Boolean(errors.fullName)}
                required
              />
            </FormField>

            <FormField
              id="doc-offering-candidate-position"
              label="Posisi / Jabatan yang Ditawarkan"
              required
              error={errors.position}
            >
              <TextInput
                id="doc-offering-candidate-position"
                name="position"
                value={values.position}
                placeholder="Mis. Staff Admin Operasional"
                onChange={(event) => updateField('position', event.target.value)}
                hasError={Boolean(errors.position)}
                required
              />
            </FormField>

            <FormField
              id="doc-offering-candidate-department"
              label="Departemen / Divisi"
              required
              error={errors.department}
            >
              <TextInput
                id="doc-offering-candidate-department"
                name="department"
                value={values.department}
                placeholder="Mis. Operasional / HRGA"
                onChange={(event) => updateField('department', event.target.value)}
                hasError={Boolean(errors.department)}
                required
              />
            </FormField>

            <FormField
              id="doc-offering-candidate-contact"
              label="No. Telepon / WhatsApp Kandidat"
              optionalText="opsional"
              error={errors.employeeNumber}
            >
              <TextInput
                id="doc-offering-candidate-contact"
                name="employeeNumber"
                value={values.employeeNumber}
                placeholder="Mis. 0812-xxxx-xxxx"
                onChange={(event) => updateField('employeeNumber', event.target.value)}
                hasError={Boolean(errors.employeeNumber)}
              />
            </FormField>

            <div className="sm:col-span-2">
              <FormField
                id="doc-recipient-address"
                label="Alamat Kandidat (Kepada Yth)"
                optionalText="opsional"
                error={errors.recipientAddress}
              >
                <TextArea
                  id="doc-recipient-address"
                  rows={2}
                  value={values.recipientAddress}
                  placeholder="Alamat domisili / KTP kandidat untuk bagian tujuan surat..."
                  onChange={(event) => updateField('recipientAddress', event.target.value)}
                  hasError={Boolean(errors.recipientAddress)}
                />
              </FormField>
            </div>
          </div>
        ) : isCandidateInterview ? (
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
                        eyebrow: option.position.trim() || option.department.trim() || undefined,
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
                        eyebrow: option.position.trim() || option.department.trim() || undefined,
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

              <div className="min-w-0">{officialPickerField}</div>
            </div>

            {manualEmployeeFieldsPanel}

            {!isBroadcastAllEmployees && employeeOptions.length === 0 && !initialRecord ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
                <span>
                  {employees.length === 0
                    ? 'Belum ada data karyawan tersimpan di Database Karyawan.'
                    : 'Semua karyawan saat ini berstatus Tidak Aktif.'}
                </span>
                {!publicMode ? (
                  <LinkButton to="/karyawan" variant="secondary" size="sm">
                    Buka Database Karyawan
                  </LinkButton>
                ) : null}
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
                {!publicMode ? (
                  <LinkButton to="/karyawan" variant="secondary" size="sm">
                    Buka Database Karyawan
                  </LinkButton>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </FormSectionCard>
      )
      ) : null}

      {/* Section 2: Rincian Dokumen */}
      <FormSectionCard
        as="fieldset"
        title={getCategorySectionTitle(category)}
        inlineHeader={isPkwt}
        headerExtra={
          isPkwt ? (
            <div
              role="group"
              aria-label="Jenis Perjanjian Kerja"
              data-testid="pkwt-contract-type-toggle"
              className="inline-flex items-center rounded-lg border border-border-base bg-surface p-1 gap-1 shrink-0"
            >
              {(
                [
                  { value: 'PKWT', label: 'Waktu Tertentu' },
                  { value: 'PKWTT', label: 'Waktu Tidak Tertentu' },
                ] as const
              ).map((option) => {
                const isSelected = values.pkwtContractType === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    data-testid={`pkwt-contract-type-option-${option.value}`}
                    aria-pressed={isSelected}
                    onClick={() => {
                      updateField('pkwtContractType', option.value);
                      if (option.value === 'PKWTT') {
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.endDate;
                          delete next.pkwtDurationMonths;
                          return next;
                        });
                      }
                    }}
                    className={`inline-flex items-center rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-brand text-white shadow-xs'
                        : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          ) : undefined
        }
        headerExtraClassName={
          isPkwt ? 'flex items-center justify-end shrink-0' : undefined
        }
      >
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
            category !== 'lupa-absen' ? (() => {
              const isDispensasi = category === 'dispensasi-karyawan';
              const isDispensasiInType =
                isDispensasi &&
                (values.typeCode === 'DISPENSASI_LUPA_ABSEN_MASUK' ||
                  values.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN_MASUK');
              const isDispensasiOutType =
                isDispensasi &&
                (values.typeCode === 'DISPENSASI_LUPA_ABSEN_PULANG' ||
                  values.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN_PULANG');
              const hasDispensasiSingleTime = isDispensasiInType || isDispensasiOutType;

              return (
                <div
                  className={
                    hasDispensasiSingleTime
                      ? 'grid grid-cols-1 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,0.8fr)] gap-4 items-start'
                      : category === 'izin-tidak-masuk-kerja'
                        ? 'grid grid-cols-1 gap-4 items-start'
                        : 'grid grid-cols-1 sm:grid-cols-2 gap-4 items-start'
                  }
                >
                  {category === 'permohonan-cuti' ? (
                    <PermohonanCutiTypePicker
                      values={values}
                      onFieldChange={updateField}
                      onPatchFields={patchFields}
                    />
                  ) : category === 'izin-tidak-masuk-kerja' ? (
                    <IzinTidakMasukTypePicker
                      subtypes={activeSubtypes}
                      values={values}
                      onFieldChange={updateField}
                      onPatchFields={patchFields}
                    />
                  ) : (
                    <FormField
                      id="doc-type"
                      label="Jenis Dokumen"
                      required={!isDispensasiManual}
                      optionalText={
                        isDispensasiManual ? 'opsional — kosongkan untuk cetak template' : undefined
                      }
                      helperText={
                        isDispensasiManual
                          ? 'Dikosongkan agar kolom jenis dispensasi tercetak garis kosong untuk diisi manual. Pilih salah satu bila ingin langsung mengisi.'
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
                          isDispensasiManual ? 'Kosong — template manual' : ''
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
                  )}

                  {isDispensasi ? (
                    <>
                      <FormField
                        id="doc-date"
                        label="Tanggal Kejadian"
                        required={!isDispensasiManual}
                        optionalText={
                          isDispensasiManual
                            ? 'opsional — kosongkan untuk titik-titik'
                            : undefined
                        }
                        error={errors.date}
                      >
                        <TextInput
                          id="doc-date"
                          type="date"
                          value={values.date}
                          onChange={(event) => updateField('date', event.target.value)}
                          hasError={Boolean(errors.date)}
                          className="min-h-[44px] tabular-nums"
                          required={!isDispensasiManual}
                        />
                      </FormField>

                      {isDispensasiInType ? (
                        <FormField
                          id="doc-actual-in"
                          label="Jam Masuk Tercatat"
                          optionalText="opsional"
                          error={errors.actualInTime}
                        >
                          <TextInput
                            id="doc-actual-in"
                            type="time"
                            value={values.actualInTime}
                            onChange={(event) =>
                              updateField('actualInTime', event.target.value)
                            }
                            hasError={Boolean(errors.actualInTime)}
                            className="min-h-[44px]"
                          />
                        </FormField>
                      ) : isDispensasiOutType ? (
                        <FormField
                          id="doc-actual-out"
                          label="Jam Pulang Tercatat"
                          optionalText="opsional"
                          error={errors.actualOutTime}
                        >
                          <TextInput
                            id="doc-actual-out"
                            type="time"
                            value={values.actualOutTime}
                            onChange={(event) =>
                              updateField('actualOutTime', event.target.value)
                            }
                            hasError={Boolean(errors.actualOutTime)}
                            className="min-h-[44px]"
                          />
                        </FormField>
                      ) : null}
                    </>
                  ) : category === 'izin-tidak-masuk-kerja' ? null : (
                    <FormField
                      id="doc-request-date"
                      label="Tanggal Dokumen"
                      required
                      error={errors.requestDate}
                    >
                      <TextInput
                        id="doc-request-date"
                        name="requestDate"
                        type="date"
                        value={values.requestDate}
                        onChange={(event) => updateField('requestDate', event.target.value)}
                        hasError={Boolean(errors.requestDate)}
                        className="tabular-nums"
                        required
                      />
                    </FormField>
                  )}
                </div>
              );
            })() : null}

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

        {category !== 'dispensasi-karyawan' &&
        !isPaktaIntegritas &&
        !isIzinSakitHrOnly &&
        !isLupaAbsenSheet &&
        !supportsSegmentedLetterNumber(category) ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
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

            {category === 'izin-tidak-masuk-kerja' ? (
              <FormField
                id="doc-request-date"
                label="Tanggal Pembuatan"
                required
                helperText="Tanggal pembuatan surat permohonan (berbeda dari tanggal izin)."
                error={errors.requestDate}
              >
                <TextInput
                  id="doc-request-date"
                  name="requestDate"
                  type="date"
                  value={values.requestDate}
                  onChange={(event) => updateField('requestDate', event.target.value)}
                  hasError={Boolean(errors.requestDate)}
                  className="tabular-nums"
                  required
                />
              </FormField>
            ) : null}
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

      {isPaktaIntegritas ? null : showSignatureOrTembusanCard ? (
        usesMinimalBottomSignerCard &&
        showSignatureSection &&
        hasSingleOfficialPicker &&
        !showTembusanSection ? (
          <FormSectionCard as="fieldset" ariaLabel={signatureOrTembusanCardTitle}>
            <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-5">
              <div className="flex-1 min-w-0 flex flex-col justify-between gap-4 sm:min-h-[108px]">
                <div
                  data-testid={isPkwt ? 'pkwt-sig-card-header' : 'offering-sig-card-header'}
                  className="pb-3 border-b border-border-base flex flex-row flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3"
                >
                  <div className="min-w-0 shrink-0">
                    <h2 className={FORM_CARD_TITLE_CLASS}>
                      {signatureOrTembusanCardTitle}
                    </h2>
                  </div>
                  {isPkwt ? (
                    <div className="flex items-center justify-end shrink-0">
                      <SignatureAlignmentTabs
                        value={minimalSigPlannedAlignment}
                        ariaLabel="Posisi Kota, Tanggal & Tanda Tangan"
                        compact
                        onChange={(next) => updateField('sigAlignment', next)}
                      />
                    </div>
                  ) : null}
                </div>

                {pkwtOfficialSignatureRow}
              </div>

              {hasOfficialSig ? (
                <div
                  data-testid="pkwt-official-signature-preview"
                  title={`Tanda tangan ${officialDisplayName}`}
                  className="relative self-end sm:self-start w-40 sm:w-36 aspect-[4/3] shrink-0 rounded-lg border border-border-base bg-white overflow-hidden"
                >
                  <img
                    src={values.sigRepresentativeSignatureDataUrl}
                    alt={`Tanda tangan ${officialDisplayName}`}
                    className="absolute inset-0 block w-full h-full object-contain p-1.5"
                  />
                  <button
                    type="button"
                    data-testid="pkwt-official-signature-clear-btn"
                    onClick={handleClearOfficialSignature}
                    aria-label="Hapus tanda tangan pejabat"
                    title="Hapus tanda tangan"
                    className="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-5 h-5 rounded-full bg-surface/95 border border-border-base text-ink-secondary hover:text-danger hover:border-danger/40 hover:bg-danger-soft shadow-xs transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          </FormSectionCard>
        ) : (
          <FormSectionCard
            as="fieldset"
            title={signatureOrTembusanCardTitle}
            mobileTitle={
              category === 'permohonan-cuti' &&
              showSignatureSection &&
              showTembusanSection
                ? 'Tanda Tangan'
                : undefined
            }
            inlineHeader={
              (isPkwt ||
                category === 'dispensasi-karyawan' ||
                category === 'izin-tidak-masuk-kerja' ||
                category === 'permohonan-cuti') &&
              showSignatureSection
            }
            headerExtra={
              (isPkwt ||
                category === 'dispensasi-karyawan' ||
                category === 'izin-tidak-masuk-kerja' ||
                category === 'permohonan-cuti') &&
              showSignatureSection ? (
                <SignatureAlignmentTabs
                  value={minimalSigPlannedAlignment}
                  ariaLabel={
                    category === 'dispensasi-karyawan' ||
                    category === 'izin-tidak-masuk-kerja' ||
                    category === 'permohonan-cuti'
                      ? 'Posisi Tanda Tangan'
                      : 'Posisi Kota, Tanggal & Tanda Tangan'
                  }
                  compact
                  onChange={(next) => updateField('sigAlignment', next)}
                />
              ) : undefined
            }
            headerExtraClassName={
              (isPkwt ||
                category === 'dispensasi-karyawan' ||
                category === 'izin-tidak-masuk-kerja' ||
                category === 'permohonan-cuti') &&
              showSignatureSection
                ? 'flex items-center justify-end shrink-0'
                : undefined
            }
          >
            {usesMinimalBottomSignerCard && hasSingleOfficialPicker ? (
              pkwtOfficialSignatureRow
            ) : null}

            {showSignatureSection && !usesMinimalBottomSignerCard ? (
              <SignatureApprovalSeekbar
                category={category}
                values={values}
                employeeOptions={officialEmployeeOptions}
                isIzinSakitHrOnly={isIzinSakitHrOnly}
                alignmentOnly={isLupaAbsenSheet}
                resolvedSupervisorPosition={
                  usesDepartmentApprover
                    ? dispensasiApproverDetails?.title ||
                      selectedSupervisorDetails.supervisorPosition
                    : selectedSupervisorDetails.supervisorPosition
                }
                resolvedSupervisorName={
                  usesDepartmentApprover
                    ? dispensasiApproverDetails?.name ||
                      selectedSupervisorDetails.supervisorName
                    : selectedSupervisorDetails.supervisorName
                }
                employeeSignatureError={errors.employeeSignatureDataUrl}
                publicMode={isPublicDispensasi}
                employeeActionsRef={isPublicDispensasi ? dispensasiEmployeeActionsRef : undefined}
                onEmployeeBusyChange={isPublicDispensasi ? setDispensasiEmployeeBusy : undefined}
                onFieldChange={updateField}
              />
            ) : null}

            {showTembusanSection ? (
              <div
                className={
                  showSignatureSection && !usesMinimalBottomSignerCard
                    ? 'pt-4 border-t border-border-base'
                    : undefined
                }
              >
                <DocumentTembusanEditor
                  value={values.ccList}
                  jobRoles={jobRoles}
                  onChange={(nextValue) => updateField('ccList', nextValue)}
                  error={errors.ccList}
                />
              </div>
            ) : null}
          </FormSectionCard>
        )
      ) : null}

        {!previewOpen ? (
          <BottomAction>
            {isPublicDispensasi ? (
              <PublicSignBottomButton
                actionsRef={dispensasiEmployeeActionsRef}
                busy={dispensasiEmployeeBusy}
                disabled={submitting}
              />
            ) : (
              <div className="flex items-center gap-2.5 sm:gap-3 w-full">
                {!publicMode ? (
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
                ) : null}
                <Button
                  type="submit"
                  form={formId}
                  variant="primary"
                  data-testid="doc-submit-final"
                  loading={isFinalSubmitting}
                  disabled={submitting}
                  className="flex-1 min-w-0 min-h-[44px] px-3 sm:px-5"
                >
                  {publicMode ? (
                    isIzinSakitHrOnly ? (
                      <>
                        <span className="hidden sm:inline">Cetak PDF (6 Form / A4)</span>
                        <span className="sm:hidden">Cetak PDF</span>
                      </>
                    ) : (
                      'Cetak Dokumen'
                    )
                  ) : isIzinSakitHrOnly ? (
                    <>
                      <span className="hidden sm:inline">Simpan Dan Cetak (6 Form / A4)</span>
                      <span className="sm:hidden">Simpan Dan Cetak</span>
                    </>
                  ) : (
                    'Simpan Dan Cetak'
                  )}
                </Button>
              </div>
            )}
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

      <SignatureDrawModal
        open={officialSigDrawOpen}
        signerName={activeOfficialName}
        initialImage={officialSigInitialImage}
        onClose={() => {
          setOfficialSigDrawOpen(false);
          setOfficialSigInitialImage(null);
        }}
        onSave={(processed) => {
          applyProcessedOfficialSignature(processed);
          setOfficialSigInitialImage(null);
        }}
      />
      <CameraCaptureModal
        open={officialSigCameraOpen}
        onClose={() => setOfficialSigCameraOpen(false)}
        onCapture={(file) => void handleUploadOfficialSignature(file)}
        title="Ambil Foto Tanda Tangan Pejabat"
        subtitle="Foto tanda tangan pejabat di atas kertas putih dengan pencahayaan terang."
        filePrefix="ttd-pejabat"
      />
      {paktaSignature.modals}
    </>
  );
}
