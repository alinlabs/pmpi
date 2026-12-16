import {
  buildDefaultFormChecklistItems,
  mergeFormChecklistItems,
  type FormChecklistItem,
} from '../../features/documents/form-checklist';
import {
  buildDefaultInterviewCompensationItems,
  buildDefaultInterviewCriteriaItems,
  buildDefaultInterviewHandoverItems,
  mergeInterviewCompensationItems,
  mergeInterviewCriteriaItems,
  mergeInterviewHandoverItems,
  type InterviewCompensationItem,
  type InterviewCriterionItem,
  type InterviewHandoverItem,
  type InterviewHrRecommendation,
  type InterviewMethod,
} from '../../features/documents/interview-checklist';
import {
  PMPI_OFFICIAL_ENTITY,
  type HrgaEmployeeSnapshot,
} from '../../features/documents/hrga-legal-helpers';
import {
  DEFAULT_SURAT_TEGURAN_CONFIRMATION_DEADLINE,
  DEFAULT_SURAT_TEGURAN_VALIDITY_PERIOD,
} from '../../features/documents/hrga-summon-helpers';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import {
  computeAutoLetterNumberParts,
  formatOfficialLetterNumber,
  parseOfficialLetterNumber,
  resolveSegmentedLetterNumber,
  supportsSegmentedLetterNumber,
  type OfficialLetterNumberParts,
} from '../../features/documents/hrga-letter-number';
import type {
  LetterDateFormat,
  LetterNumberSeparator,
} from '../../features/documents/letter-number-format-settings';
import type { IzinSakitApprovalMode } from '../../data/schemas/document-detail-schemas';
import type {
  SubmissionRequest,
  SubmissionStatus,
} from '../../data/schemas/submission-request-schema';
import { resolveIzinSakitApprovalMode } from '../../features/documents/umum-form-helpers';
import { detectPkwtExactDurationMonths } from '../../features/documents/pkwt-duration';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../../data/schemas/submission-type-schema';
import {
  buildSuratTeguranTemplateSummary,
  createEmptyTeguranIncidentRow,
  getSuratTeguranTemplateMeta,
  resolveSuratTeguranPrimaryIncidentDate,
  sanitizeSuratTeguranIncidentEntries,
  type SuratTeguranIncidentDraftRow,
  type SuratTeguranTemplateCode,
} from '../../features/documents/surat-teguran-helpers';
import { getTodayDateOnly } from '../../lib/date-only';

export interface DocumentFormValues {
  fullName: string;
  employeeNumber: string;
  position: string;
  department: string;
  typeCode: string;
  requestDate: string;
  // Shared dates / ranges
  startDate: string;
  pkwtDurationMonths: string;
  endDate: string;
  date: string;
  effectiveDate: string;
  joinDate: string;
  eventDate: string;
  targetJoinDate: string;
  incidentDate: string;
  // Shared times
  arrivalTime: string;
  startTime: string;
  endTime: string;
  actualInTime: string;
  actualOutTime: string;
  // Shared descriptions & notes
  reason: string;
  attachmentNote: string;
  contactDuringAbsence: string;
  handoverTo: string;
  handoverNotes: string;
  workContinuationPlan: string;
  // HRGA shared & specific
  letterNumber: string;
  contractNumber: string;
  letterNoSeq: string;
  letterNoCode: string;
  letterNoDay: string;
  letterNoIncludeDate: boolean | null;
  letterNoDateFormat: LetterDateFormat | '';
  letterNoSeparator: LetterNumberSeparator | '';
  letterNoMonth: string;
  letterNoYear: string;
  pkwtEmployeeSnapshot?: HrgaEmployeeSnapshot;
  representativeEmployeeNumber: string;
  representativeName: string;
  representativeTitle: string;
  statementScope: string;
  workLocation: string;
  responseDeadline: string;
  compensationSummary: string;
  handoverNote: string;
  purpose: string;
  // Offering Letter structured fields
  recipientAddress: string;
  employmentStatusText: string;
  grade: string;
  directSupervisor: string;
  workingDaysSchedule: string;
  resignationNoticeDays: string;
  baseSalary: string;
  incentive: string;
  thrNote: string;
  healthBenefit: string;
  pph21Note: string;
  jhtNote: string;
  jpNote: string;
  bpjsHealthDeductionNote: string;
  socialSecurityNote: string;
  signerName: string;
  signerTitle: string;
  // PB Kompensasi & PB PHK structured fields
  pkwtNumber: string;
  pkwtDate: string;
  compensationAmount: string;
  // SK Kerja & Referensi bilingual
  reasonForLeaving: string;
  reasonForLeavingEn: string;
  // Perjanjian Kerahasiaan (NDA)
  confidentialityScope: string;
  postEmploymentYears: string;
  // Surat Teguran HRGA
  teguranTemplate: SuratTeguranTemplateCode;
  teguranScheduleTime: string;
  teguranIncidentEntries: SuratTeguranIncidentDraftRow[];
  teguranIncludeAttachment: boolean;
  violationSummary: string;
  ruleReference: string;
  correctiveExpectation: string;
  validityPeriod: string;
  priorSpLevel: '' | 'NONE' | 'SP_1' | 'SP_2';
  confirmationDeadline: string;
  // Surat Umum HRGA
  letterTitle: string;
  letterSubject: string;
  attachmentLabel: string;
  recipientName: string;
  salutation: string;
  bodyContent: string;
  closingContent: string;
  ccList: string;
  // Form Checklist HRGA
  checklistItems: FormChecklistItem[];
  notes: string;
  // Form Checklist Hasil Interview HR
  interviewMethod: InterviewMethod;
  lastCompany: string;
  lastPosition: string;
  candidateEducation: string;
  interviewerName: string;
  interviewerTitle: string;
  interviewCriteriaItems: InterviewCriterionItem[];
  interviewCompensationItems: InterviewCompensationItem[];
  interviewHandoverItems: InterviewHandoverItem[];
  hrRecommendation: InterviewHrRecommendation;
  strengthsSummary: string;
  clarificationNotes: string;
  followUpNote: string;
  // Umum specific
  destination: string;
  recipientRelation: string;
  requestedAmount: string;
  witnessName: string;
  issuerName: string;
  issuerTitle: string;
  location: string;
  transportNote: string;
  requestedPosition: string;
  targetDepartment: string;
  division: string;
  headcount: string;
  qualifications: string;
  newPosition: string;
  newDepartment: string;
  requesterName: string;
  correctiveAction: string;
  // Pemanggilan menghadap HRGA (Surat Teguran & SP)
  summonToHrga: boolean;
  summonScheduleNote: string;
  // Umum official form extra optional fields
  leaveEntitlementYear: string;
  leaveQuotaDays: string;
  leaveTakenDays: string;
  leaveRemainingDays: string;
  supervisorName: string;
  customReasonLabel: string;
  izinSakitApprovalMode: IzinSakitApprovalMode;
  hasDoctorNote: boolean;
  isInpatient: boolean;
  attachedDocs: string[];
  replacedEmployeeName: string;
  replacedEmployeeResignDate: string;
  currentHeadcount: string;
  shiftCount: string;
  isMpp: boolean;
  mppNote: string;
  employmentType: '' | 'TETAP' | 'KONTRAK' | 'ALIH_DAYA' | 'MAGANG';
  education: string;
  experience: string;
  skills: string;
  employeeCategory: '' | 'INTERNAL' | 'ALIH_DAYA';
  currentSite: string;
  newSite: string;
  currentSubDepartment: string;
  newSubDepartment: string;
  currentGrade: string;
  newGrade: string;
  currentStatus: string;
  newStatus: string;
  evaluationResult: string;
}

export type DocumentFieldErrors = Partial<Record<keyof DocumentFormValues, string>>;

export function getCategorySectionTitle(category: SubmissionCategory): string {
  switch (category) {
    case 'surat-pkwt':
      return 'Rincian Perjanjian Kerja (PKWT)';
    case 'surat-offering':
      return 'Rincian Penawaran Kerja (Offering)';
    case 'pakta-integritas':
      return 'Rincian Pakta Integritas';
    case 'perjanjian-kerahasiaan':
      return 'Rincian Perjanjian Kerahasiaan (NDA)';
    case 'pb-kompensasi':
      return 'Rincian Perjanjian Bersama (PB) Berakhirnya Perjanjian Kerja';
    case 'surat-phk':
      return 'Rincian Perjanjian Bersama (PB) Pengakhiran Hubungan Kerja';
    case 'sk-kerja':
      return 'Rincian Surat Keterangan Kerja (SK Kerja)';
    case 'surat-referensi':
      return 'Rincian Surat Referensi Kerja';
    case 'surat-teguran':
      return 'Rincian Surat Teguran Karyawan';
    case 'surat-umum':
      return 'Rincian Surat Umum HRGA';
    case 'form-checklist':
      return 'Rincian Form Checklist Kelengkapan Dokumen';
    case 'checklist-interview':
      return 'Pelaksanaan Interview';
    case 'permohonan-cuti':
      return 'Rincian Permohonan Cuti';
    case 'izin-masuk-terlambat':
      return 'Rincian Izin Masuk Terlambat';
    case 'izin-keluar':
      return 'Rincian Izin Keluar';
    case 'izin-sakit':
      return 'Rincian Izin Sakit';
    case 'izin-tidak-masuk-kerja':
      return 'Rincian Izin Tidak Masuk Kerja';
    case 'pengajuan-tali-asih':
      return 'Rincian Pengajuan Tali Asih';
    case 'lupa-absen':
      return 'Rincian Klarifikasi Lupa Tidak Absen';
    case 'dispensasi-karyawan':
      return 'Rincian Dispensasi Karyawan';
    case 'surat-perintah':
      return 'Rincian Surat Perintah';
    case 'permohonan-tenaga-kerja':
      return 'Rincian Permohonan Tenaga Kerja';
    case 'mutasi-demosi':
      return 'Rincian Pengajuan Mutasi / Promosi / Demosi';
    case 'surat-peringatan':
      return 'Rincian Permintaan Surat Peringatan';
  }
}

export function buildInitialDocumentValues(
  categoryCatalog: SubmissionCategoryCatalogItem,
  initialRecord?: SubmissionRequest | null,
): DocumentFormValues {
  const activeSubtypes = categoryCatalog.subtypes.filter((item) => item.active);
  const defaultTypeCode = activeSubtypes[0]?.code ?? '';

  const base: DocumentFormValues = {
    fullName: initialRecord?.employee.fullName
      ? formatContractPersonName(initialRecord.employee.fullName)
      : '',
    employeeNumber: initialRecord?.employee.employeeNumber ?? '',
    position: initialRecord?.employee.position ?? '',
    department: initialRecord?.employee.department ?? '',
    typeCode: initialRecord?.details.typeCode ?? defaultTypeCode,
    requestDate: initialRecord?.requestDate ?? '',
    startDate: '',
    pkwtDurationMonths: '',
    endDate: '',
    date: '',
    effectiveDate: '',
    joinDate: '',
    eventDate: '',
    targetJoinDate: '',
    incidentDate: '',
    arrivalTime: '09:00',
    startTime: '10:00',
    endTime: '',
    actualInTime: '08:00',
    actualOutTime: '17:00',
    reason: '',
    attachmentNote: '',
    contactDuringAbsence: '',
    handoverTo: '',
    handoverNotes: '',
    workContinuationPlan: '',
    letterNumber: '',
    contractNumber: '',
    letterNoSeq: '',
    letterNoCode: '',
    letterNoDay: '',
    letterNoIncludeDate: null,
    letterNoDateFormat: '',
    letterNoSeparator: '',
    letterNoMonth: '',
    letterNoYear: '',
    pkwtEmployeeSnapshot: undefined,
    representativeEmployeeNumber: '',
    representativeName: '',
    representativeTitle: '',
    statementScope: '',
    workLocation: '',
    responseDeadline: '',
    compensationSummary: '',
    handoverNote: '',
    purpose: '',
    recipientAddress: '',
    employmentStatusText: '',
    grade: '',
    directSupervisor: '',
    workingDaysSchedule: '',
    resignationNoticeDays: '',
    baseSalary: '',
    incentive: '',
    thrNote: '',
    healthBenefit: '',
    pph21Note: '',
    jhtNote: '',
    jpNote: '',
    bpjsHealthDeductionNote: '',
    socialSecurityNote: '',
    signerName: '',
    signerTitle: '',
    pkwtNumber: '',
    pkwtDate: '',
    compensationAmount: '',
    reasonForLeaving: '',
    reasonForLeavingEn: '',
    confidentialityScope: '',
    postEmploymentYears: '',
    teguranTemplate: 'UMUM',
    teguranScheduleTime: '08:00',
    teguranIncidentEntries: [],
    teguranIncludeAttachment: false,
    violationSummary: '',
    ruleReference: '',
    correctiveExpectation: '',
    validityPeriod: '',
    priorSpLevel: '',
    confirmationDeadline: '',
    letterTitle: '',
    letterSubject: '',
    attachmentLabel: '',
    recipientName: '',
    salutation: '',
    bodyContent: '',
    closingContent: '',
    ccList: '',
    checklistItems: buildDefaultFormChecklistItems(),
    notes: '',
    interviewMethod: 'Tatap Muka',
    lastCompany: '',
    lastPosition: '',
    candidateEducation: '',
    interviewerName: '',
    interviewerTitle: '',
    interviewCriteriaItems: buildDefaultInterviewCriteriaItems(),
    interviewCompensationItems: buildDefaultInterviewCompensationItems(),
    interviewHandoverItems: buildDefaultInterviewHandoverItems(),
    hrRecommendation: '',
    strengthsSummary: '',
    clarificationNotes: '',
    followUpNote: '',
    destination: '',
    recipientRelation: '',
    requestedAmount: '',
    witnessName: '',
    issuerName: '',
    issuerTitle: '',
    location: '',
    transportNote: '',
    requestedPosition: '',
    targetDepartment: '',
    division: '',
    headcount: '1',
    qualifications: '',
    newPosition: '',
    newDepartment: '',
    requesterName: '',
    correctiveAction: '',
    summonToHrga: false,
    summonScheduleNote: '',
    leaveEntitlementYear: '',
    leaveQuotaDays: '',
    leaveTakenDays: '',
    leaveRemainingDays: '',
    supervisorName: '',
    customReasonLabel: '',
    izinSakitApprovalMode: 'with-supervisor',
    hasDoctorNote: categoryCatalog.category === 'izin-sakit',
    isInpatient: false,
    attachedDocs: [],
    replacedEmployeeName: '',
    replacedEmployeeResignDate: '',
    currentHeadcount: '',
    shiftCount: '',
    isMpp: true,
    mppNote: '',
    employmentType: '',
    education: '',
    experience: '',
    skills: '',
    employeeCategory: 'INTERNAL',
    currentSite: '',
    newSite: '',
    currentSubDepartment: '',
    newSubDepartment: '',
    currentGrade: '',
    newGrade: '',
    currentStatus: '',
    newStatus: '',
    evaluationResult: '',
  };

  if (!initialRecord) {
    if (categoryCatalog.category === 'surat-teguran') {
      const defaultMeta = getSuratTeguranTemplateMeta('KETERLAMBATAN');
      return {
        ...base,
        teguranTemplate: 'KETERLAMBATAN',
        teguranScheduleTime: '08:00',
        teguranIncidentEntries: [createEmptyTeguranIncidentRow('stg-1', '08:00')],
        teguranIncludeAttachment: defaultMeta.defaultIncludeAttachment,
        ruleReference: defaultMeta.ruleReference,
        violationSummary: buildSuratTeguranTemplateSummary('KETERLAMBATAN', 0),
        correctiveExpectation: defaultMeta.correctiveExpectation,
        validityPeriod: DEFAULT_SURAT_TEGURAN_VALIDITY_PERIOD,
        confirmationDeadline: DEFAULT_SURAT_TEGURAN_CONFIRMATION_DEADLINE,
      };
    }
    if (categoryCatalog.category === 'dispensasi-karyawan') {
      return {
        ...base,
        actualInTime: '09:00',
        actualOutTime: '',
      };
    }
    return base;
  }

  const segmentPartsFromNumber = (raw?: string) => {
    const parsed = parseOfficialLetterNumber(raw);
    if (parsed) {
      return {
        letterNoSeq: parsed.seq,
        letterNoCode: parsed.code,
        letterNoDay: parsed.day ?? '',
        letterNoIncludeDate: Boolean(parsed.includeDate),
        letterNoDateFormat: parsed.dateFormat ?? ('' as const),
        letterNoSeparator: parsed.separator ?? ('' as const),
        letterNoMonth: parsed.month,
        letterNoYear: parsed.year,
      };
    }
    const clean = raw?.trim() ?? '';
    return {
      letterNoSeq: clean,
      letterNoCode: '',
      letterNoDay: '',
      letterNoIncludeDate: null,
      letterNoDateFormat: '' as const,
      letterNoSeparator: '' as const,
      letterNoMonth: '',
      letterNoYear: '',
    };
  };

  switch (initialRecord.category) {
    case 'surat-pkwt': {
      const exactMonths = detectPkwtExactDurationMonths(
        initialRecord.details.startDate,
        initialRecord.details.endDate,
      );
      return {
        ...base,
        typeCode: 'PKWT_BARU',
        requestDate: initialRecord.details.startDate || initialRecord.requestDate,
        contractNumber: initialRecord.details.contractNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.contractNumber),
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        startDate: initialRecord.details.startDate,
        pkwtDurationMonths: exactMonths !== null ? String(exactMonths) : '',
        endDate: initialRecord.details.endDate,
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    }
    case 'surat-offering':
      return {
        ...base,
        typeCode: 'OFFERING_PKWT',
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        targetJoinDate: initialRecord.details.targetJoinDate,
        responseDeadline: initialRecord.details.responseDeadline ?? '',
        recipientAddress: initialRecord.details.recipientAddress ?? '',
        employmentStatusText: initialRecord.details.employmentStatusText ?? '',
        grade: initialRecord.details.grade ?? '',
        directSupervisor: initialRecord.details.directSupervisor ?? '',
        workingDaysSchedule: initialRecord.details.workingDaysSchedule ?? '',
        resignationNoticeDays: initialRecord.details.resignationNoticeDays ?? '',
        baseSalary: initialRecord.details.baseSalary ?? '',
        incentive: initialRecord.details.incentive ?? '',
        thrNote: initialRecord.details.thrNote ?? '',
        healthBenefit: initialRecord.details.healthBenefit ?? '',
        pph21Note: initialRecord.details.pph21Note ?? '',
        jhtNote: initialRecord.details.jhtNote ?? '',
        jpNote: initialRecord.details.jpNote ?? '',
        bpjsHealthDeductionNote: initialRecord.details.bpjsHealthDeductionNote ?? '',
        socialSecurityNote: initialRecord.details.socialSecurityNote ?? '',
        signerName: initialRecord.details.signerName
          ? formatContractPersonName(initialRecord.details.signerName)
          : '',
        signerTitle: initialRecord.details.signerTitle ?? '',
        workLocation: initialRecord.details.workLocation ?? '',
        compensationSummary: initialRecord.details.compensationSummary ?? '',
        reason: initialRecord.details.reason ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'pakta-integritas':
      return {
        ...base,
        requestDate: initialRecord.details.effectiveDate || initialRecord.requestDate,
        letterNumber: initialRecord.details.letterNumber ?? '',
        effectiveDate: initialRecord.details.effectiveDate,
        statementScope: '',
        reason: '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'pb-kompensasi':
      return {
        ...base,
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        effectiveDate: initialRecord.details.effectiveDate,
        joinDate: initialRecord.details.joinDate ?? '',
        pkwtNumber: initialRecord.details.pkwtNumber ?? '',
        pkwtDate: initialRecord.details.pkwtDate ?? '',
        compensationAmount: initialRecord.details.compensationAmount ?? '',
        compensationSummary: initialRecord.details.compensationSummary ?? '',
        handoverNote: initialRecord.details.handoverNote ?? '',
        reason: initialRecord.details.reason ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'perjanjian-kerahasiaan':
      return {
        ...base,
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        effectiveDate: initialRecord.details.effectiveDate,
        confidentialityScope: initialRecord.details.confidentialityScope ?? '',
        postEmploymentYears: initialRecord.details.postEmploymentYears ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'surat-teguran': {
      const savedEntries = initialRecord.details.incidentEntries ?? [];
      const inferredTemplate: SuratTeguranTemplateCode =
        initialRecord.details.teguranTemplate ?? 'UMUM';
      const inferredSchedule =
        savedEntries.find((entry) => entry.scheduledTime?.trim())?.scheduledTime?.trim() ||
        '08:00';
      const hydratedRows: SuratTeguranIncidentDraftRow[] =
        savedEntries.length > 0
          ? savedEntries.map((entry, idx) => ({
              id: `stg-${idx + 1}`,
              date: entry.date,
              scheduledTime: entry.scheduledTime?.trim() || inferredSchedule,
              actualTime: entry.actualTime?.trim() || '',
              lateMinutes:
                typeof entry.lateMinutes === 'number' ? String(entry.lateMinutes) : '',
              note:
                inferredTemplate === 'KETERLAMBATAN'
                  ? ''
                  : entry.note?.trim() || '',
            }))
          : [
              createEmptyTeguranIncidentRow(
                'stg-1',
                inferredSchedule,
                initialRecord.details.incidentDate || '',
              ),
            ];
      return {
        ...base,
        typeCode: 'SURAT_TEGURAN',
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        teguranTemplate: inferredTemplate,
        teguranScheduleTime: inferredSchedule,
        teguranIncidentEntries: hydratedRows,
        teguranIncludeAttachment:
          initialRecord.details.includeAttachment ?? savedEntries.length > 0,
        incidentDate: initialRecord.details.incidentDate,
        violationSummary: initialRecord.details.violationSummary,
        ruleReference: initialRecord.details.ruleReference ?? '',
        correctiveExpectation: initialRecord.details.correctiveExpectation ?? '',
        validityPeriod:
          initialRecord.details.validityPeriod || DEFAULT_SURAT_TEGURAN_VALIDITY_PERIOD,
        priorSpLevel: initialRecord.details.priorSpLevel ?? '',
        directSupervisor: initialRecord.details.directSupervisor ?? '',
        confirmationDeadline:
          initialRecord.details.confirmationDeadline ??
          initialRecord.details.summonScheduleNote ??
          DEFAULT_SURAT_TEGURAN_CONFIRMATION_DEADLINE,
        summonToHrga: Boolean(initialRecord.details.summonToHrga),
        summonScheduleNote: initialRecord.details.summonScheduleNote ?? '',
        representativeEmployeeNumber:
          initialRecord.details.representativeEmployeeNumber ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    }
    case 'surat-umum':
      return {
        ...base,
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        letterTitle: initialRecord.details.letterTitle ?? '',
        letterSubject: initialRecord.details.letterSubject,
        attachmentLabel: initialRecord.details.attachmentLabel ?? '',
        recipientName: initialRecord.details.recipientName,
        recipientAddress: initialRecord.details.recipientAddress ?? '',
        salutation: initialRecord.details.salutation ?? '',
        bodyContent: initialRecord.details.bodyContent,
        closingContent: initialRecord.details.closingContent ?? '',
        ccList: initialRecord.details.ccList ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'form-checklist':
      return {
        ...base,
        joinDate: initialRecord.details.joinDate,
        checklistItems: mergeFormChecklistItems(initialRecord.details.checklistItems),
        notes: initialRecord.details.notes ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'checklist-interview':
      return {
        ...base,
        interviewMethod: initialRecord.details.interviewMethod ?? 'Tatap Muka',
        lastCompany: initialRecord.details.lastCompany ?? '',
        lastPosition: initialRecord.details.lastPosition ?? '',
        candidateEducation: initialRecord.details.candidateEducation ?? '',
        interviewerName: initialRecord.details.interviewerName
          ? formatContractPersonName(initialRecord.details.interviewerName)
          : '',
        interviewerTitle: initialRecord.details.interviewerTitle ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        interviewCriteriaItems: mergeInterviewCriteriaItems(
          initialRecord.details.criteriaItems,
        ),
        interviewCompensationItems: mergeInterviewCompensationItems(
          initialRecord.details.compensationItems,
        ),
        interviewHandoverItems: mergeInterviewHandoverItems(
          initialRecord.details.handoverItems,
        ),
        hrRecommendation: initialRecord.details.hrRecommendation ?? '',
        strengthsSummary: initialRecord.details.strengthsSummary ?? '',
        clarificationNotes: initialRecord.details.clarificationNotes ?? '',
        followUpNote: initialRecord.details.followUpNote ?? '',
      };
    case 'surat-phk':
      return {
        ...base,
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        effectiveDate: initialRecord.details.effectiveDate,
        joinDate: initialRecord.details.joinDate ?? '',
        pkwtNumber: initialRecord.details.pkwtNumber ?? '',
        pkwtDate: initialRecord.details.pkwtDate ?? '',
        compensationSummary: initialRecord.details.compensationSummary ?? '',
        handoverNote: initialRecord.details.handoverNote ?? '',
        reason: initialRecord.details.reason ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'sk-kerja':
      return {
        ...base,
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        joinDate: initialRecord.details.joinDate,
        endDate: initialRecord.details.endDate ?? '',
        reasonForLeaving: initialRecord.details.reasonForLeaving ?? '',
        reasonForLeavingEn: initialRecord.details.reasonForLeavingEn ?? '',
        purpose: initialRecord.details.purpose,
        reason: initialRecord.details.reason ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'surat-referensi':
      return {
        ...base,
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        joinDate: initialRecord.details.joinDate,
        endDate: initialRecord.details.endDate,
        purpose: initialRecord.details.purpose ?? '',
        reasonForLeavingEn: initialRecord.details.reasonForLeavingEn ?? '',
        reason: initialRecord.details.reason,
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'permohonan-cuti':
      return {
        ...base,
        startDate: initialRecord.details.startDate,
        endDate: initialRecord.details.endDate,
        reason: initialRecord.details.reason,
        contactDuringAbsence: initialRecord.details.contactDuringAbsence ?? '',
        handoverTo: initialRecord.details.handoverTo ?? '',
        handoverNotes: initialRecord.details.handoverNotes ?? '',
        leaveEntitlementYear: initialRecord.details.leaveEntitlementYear ?? '',
        leaveQuotaDays: initialRecord.details.leaveQuotaDays ?? '',
        leaveTakenDays: initialRecord.details.leaveTakenDays ?? '',
        leaveRemainingDays: initialRecord.details.leaveRemainingDays ?? '',
        supervisorName: initialRecord.details.supervisorName ?? '',
      };
    case 'izin-masuk-terlambat':
      return {
        ...base,
        date: initialRecord.details.date,
        arrivalTime: initialRecord.details.arrivalTime,
        reason: initialRecord.details.reason,
        workContinuationPlan: initialRecord.details.workContinuationPlan ?? '',
        supervisorName: initialRecord.details.supervisorName ?? '',
      };
    case 'izin-keluar':
      return {
        ...base,
        date: initialRecord.details.date,
        startTime: initialRecord.details.startTime,
        endTime: initialRecord.details.endTime ?? '',
        destination: initialRecord.details.destination ?? '',
        reason: initialRecord.details.reason,
        workContinuationPlan: initialRecord.details.workContinuationPlan ?? '',
        supervisorName: initialRecord.details.supervisorName ?? '',
      };
    case 'izin-sakit':
      return {
        ...base,
        startDate: initialRecord.details.startDate,
        endDate: initialRecord.details.endDate,
        izinSakitApprovalMode: resolveIzinSakitApprovalMode(
          initialRecord.details.approvalMode,
        ),
        hasDoctorNote:
          initialRecord.details.hasDoctorNote ??
          (initialRecord.details.typeCode === 'SAKIT_SURAT_DOKTER' ||
            initialRecord.details.typeCode === 'SAKIT_RAWAT_INAP'),
        isInpatient:
          initialRecord.details.isInpatient ??
          initialRecord.details.typeCode === 'SAKIT_RAWAT_INAP',
        attachmentNote: initialRecord.details.attachmentNote ?? '',
        reason: initialRecord.details.reason,
        contactDuringAbsence: initialRecord.details.contactDuringAbsence ?? '',
        handoverTo: initialRecord.details.handoverTo ?? '',
        handoverNotes: initialRecord.details.handoverNotes ?? '',
      };
    case 'izin-tidak-masuk-kerja':
      return {
        ...base,
        requestDate: initialRecord.details.date || initialRecord.requestDate,
        date: initialRecord.details.date || initialRecord.requestDate,
        customReasonLabel: initialRecord.details.customReasonLabel ?? '',
        attachmentNote: initialRecord.details.attachmentNote ?? '',
        reason: initialRecord.details.reason,
        contactDuringAbsence: initialRecord.details.contactDuringAbsence ?? '',
        handoverTo: initialRecord.details.handoverTo ?? '',
        handoverNotes: initialRecord.details.handoverNotes ?? '',
        supervisorName: initialRecord.details.supervisorName ?? '',
      };
    case 'pengajuan-tali-asih':
      return {
        ...base,
        eventDate: initialRecord.details.eventDate,
        recipientRelation: initialRecord.details.recipientRelation,
        requestedAmount: initialRecord.details.requestedAmount ?? '',
        attachedDocs: initialRecord.details.attachedDocs ?? [],
        attachmentNote: initialRecord.details.attachmentNote ?? '',
        reason: initialRecord.details.reason,
      };
    case 'lupa-absen':
      return {
        ...base,
        date: initialRecord.details.date,
        actualInTime: initialRecord.details.actualInTime ?? '',
        actualOutTime: initialRecord.details.actualOutTime ?? '',
        witnessName: initialRecord.details.witnessName ?? '',
        reason: initialRecord.details.reason,
      };
    case 'dispensasi-karyawan':
      return {
        ...base,
        date: initialRecord.details.date,
        actualInTime: initialRecord.details.actualInTime ?? '',
        actualOutTime: initialRecord.details.actualOutTime ?? '',
        witnessName: initialRecord.details.witnessName ?? '',
        attachmentNote: initialRecord.details.attachmentNote ?? '',
        reason: initialRecord.details.reason,
      };
    case 'surat-perintah':
      return {
        ...base,
        issuerName: initialRecord.details.issuerName,
        issuerTitle: initialRecord.details.issuerTitle ?? '',
        startDate: initialRecord.details.startDate,
        endDate: initialRecord.details.endDate,
        startTime: initialRecord.details.startTime ?? '',
        endTime: initialRecord.details.endTime ?? '',
        location: initialRecord.details.location,
        reason: initialRecord.details.reason,
        transportNote: initialRecord.details.transportNote ?? '',
      };
    case 'permohonan-tenaga-kerja':
      return {
        ...base,
        requestedPosition: initialRecord.details.requestedPosition,
        targetDepartment: initialRecord.details.targetDepartment,
        division: initialRecord.details.division ?? '',
        headcount: String(initialRecord.details.headcount),
        targetJoinDate: initialRecord.details.targetJoinDate,
        grade: initialRecord.details.grade ?? '',
        workLocation: initialRecord.details.workLocation ?? '',
        employmentType: initialRecord.details.employmentType ?? '',
        replacedEmployeeName: initialRecord.details.replacedEmployeeName ?? '',
        replacedEmployeeResignDate: initialRecord.details.replacedEmployeeResignDate ?? '',
        currentHeadcount: initialRecord.details.currentHeadcount ?? '',
        shiftCount: initialRecord.details.shiftCount ?? '',
        isMpp: initialRecord.details.isMpp ?? true,
        mppNote: initialRecord.details.mppNote ?? '',
        education: initialRecord.details.education ?? '',
        experience: initialRecord.details.experience ?? '',
        skills: initialRecord.details.skills ?? '',
        qualifications: initialRecord.details.qualifications ?? '',
        reason: initialRecord.details.reason,
      };
    case 'mutasi-demosi':
      return {
        ...base,
        employeeCategory: initialRecord.details.employeeCategory ?? 'INTERNAL',
        effectiveDate: initialRecord.details.effectiveDate,
        newPosition: initialRecord.details.newPosition,
        newDepartment: initialRecord.details.newDepartment,
        currentSite: initialRecord.details.currentSite ?? '',
        newSite: initialRecord.details.newSite ?? '',
        currentSubDepartment: initialRecord.details.currentSubDepartment ?? '',
        newSubDepartment: initialRecord.details.newSubDepartment ?? '',
        currentGrade: initialRecord.details.currentGrade ?? '',
        newGrade: initialRecord.details.newGrade ?? '',
        currentStatus: initialRecord.details.currentStatus ?? '',
        newStatus: initialRecord.details.newStatus ?? '',
        evaluationResult: initialRecord.details.evaluationResult ?? '',
        reason: initialRecord.details.reason,
      };
    case 'surat-peringatan':
      return {
        ...base,
        incidentDate: initialRecord.details.incidentDate,
        effectiveDate: initialRecord.details.effectiveDate ?? '',
        requesterName: initialRecord.details.requesterName ?? '',
        reason: initialRecord.details.reason,
        correctiveAction: initialRecord.details.correctiveAction ?? '',
        summonToHrga: Boolean(initialRecord.details.summonToHrga),
        summonScheduleNote: initialRecord.details.summonScheduleNote ?? '',
      };
  }
}

export interface BuildCandidatePayloadOptions {
  preserveHrOnlyEmployee?: boolean;
  forceSubmitAutoLetterNumber?: boolean;
}

export function buildCandidateDocumentPayload(
  category: SubmissionCategory,
  values: DocumentFormValues,
  targetStatus: SubmissionStatus,
  workingDays: number,
  durationMinutes?: number,
  autoLetterParts?: OfficialLetterNumberParts,
  options?: BuildCandidatePayloadOptions,
): unknown {
  const employee = {
    fullName: formatContractPersonName(values.fullName),
    employeeNumber: values.employeeNumber,
    position: values.position,
    department: values.department,
  };

  const effectiveRequestDate =
    category === 'surat-pkwt'
      ? values.startDate
      : category === 'pakta-integritas'
        ? values.effectiveDate
        : category === 'izin-tidak-masuk-kerja'
          ? values.requestDate || values.date
          : category === 'izin-sakit' && values.izinSakitApprovalMode === 'hr-only'
            ? values.requestDate || getTodayDateOnly()
            : values.requestDate;

  const base = {
    category,
    employee,
    requestDate: effectiveRequestDate,
    status: targetStatus,
  };

  const resolvedAutoParts =
    supportsSegmentedLetterNumber(category)
      ? (autoLetterParts ??
        computeAutoLetterNumberParts({
          category,
          dateIso: effectiveRequestDate,
        }))
      : undefined;

  const resolvedSegmented = resolvedAutoParts
    ? resolveSegmentedLetterNumber(
        {
          seq: values.letterNoSeq,
          code: values.letterNoCode,
          day: values.letterNoDay,
          includeDate: values.letterNoIncludeDate,
          dateFormat: values.letterNoDateFormat || undefined,
          separator: values.letterNoSeparator || undefined,
          month: values.letterNoMonth,
          year: values.letterNoYear,
        },
        resolvedAutoParts,
      )
    : undefined;

  const resolvedSegmentedValue = resolvedSegmented
    ? resolvedSegmented.submittedValue ||
      (options?.forceSubmitAutoLetterNumber ? resolvedSegmented.previewNumber : '')
    : '';

  const resolvedContractNumber =
    resolvedSegmentedValue || values.contractNumber;
  const resolvedLetterNumber =
    resolvedSegmentedValue || values.letterNumber;

  switch (category) {
    case 'surat-pkwt':
      return {
        ...base,
        details: {
          typeCode: 'PKWT_BARU',
          contractNumber: resolvedContractNumber,
          representativeName: formatContractPersonName(
            values.representativeName || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
          ),
          representativeTitle:
            values.representativeTitle || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle,
          startDate: values.startDate,
          endDate: values.endDate,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'surat-offering':
      return {
        ...base,
        details: {
          typeCode: 'OFFERING_PKWT',
          letterNumber: resolvedLetterNumber,
          targetJoinDate: values.targetJoinDate,
          responseDeadline: values.responseDeadline,
          recipientAddress: values.recipientAddress,
          employmentStatusText: values.employmentStatusText,
          grade: values.grade,
          directSupervisor: values.directSupervisor,
          workingDaysSchedule: values.workingDaysSchedule,
          resignationNoticeDays: values.resignationNoticeDays,
          baseSalary: values.baseSalary,
          incentive: values.incentive,
          thrNote: values.thrNote,
          healthBenefit: values.healthBenefit,
          pph21Note: values.pph21Note,
          jhtNote: values.jhtNote,
          jpNote: values.jpNote,
          bpjsHealthDeductionNote: values.bpjsHealthDeductionNote,
          socialSecurityNote: values.socialSecurityNote,
          signerName: formatContractPersonName(values.signerName),
          signerTitle: values.signerTitle,
          workLocation: values.workLocation,
          compensationSummary: values.compensationSummary,
          reason: values.reason,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'pakta-integritas':
      return {
        ...base,
        details: {
          typeCode: values.typeCode || 'PAKTA_KARYAWAN',
          letterNumber: values.letterNumber,
          effectiveDate: values.effectiveDate,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'pb-kompensasi':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          letterNumber: resolvedLetterNumber,
          effectiveDate: values.effectiveDate,
          joinDate: values.joinDate,
          pkwtNumber: values.pkwtNumber,
          pkwtDate: values.pkwtDate,
          compensationAmount: values.compensationAmount,
          compensationSummary: values.compensationSummary,
          handoverNote: values.handoverNote,
          reason: values.reason,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'surat-phk':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          letterNumber: resolvedLetterNumber,
          effectiveDate: values.effectiveDate,
          joinDate: values.joinDate,
          pkwtNumber: values.pkwtNumber,
          pkwtDate: values.pkwtDate,
          compensationSummary: values.compensationSummary,
          handoverNote: values.handoverNote,
          reason: values.reason,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'sk-kerja':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          letterNumber: resolvedLetterNumber,
          joinDate: values.joinDate,
          endDate: values.endDate,
          reasonForLeaving: values.reasonForLeaving,
          reasonForLeavingEn: values.reasonForLeavingEn,
          purpose: values.purpose,
          reason: values.reason,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'surat-referensi':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          letterNumber: resolvedLetterNumber,
          joinDate: values.joinDate,
          endDate: values.endDate,
          purpose: values.purpose,
          reasonForLeavingEn: values.reasonForLeavingEn,
          reason: values.reason,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'perjanjian-kerahasiaan':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          letterNumber: resolvedLetterNumber,
          effectiveDate: values.effectiveDate,
          confidentialityScope: values.confidentialityScope,
          postEmploymentYears: values.postEmploymentYears,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'surat-teguran': {
      const sanitizedEntries = sanitizeSuratTeguranIncidentEntries(
        values.teguranIncidentEntries,
        values.teguranTemplate,
      );
      const resolvedIncidentDate = resolveSuratTeguranPrimaryIncidentDate(
        sanitizedEntries,
        values.incidentDate,
      );
      const includeAttachment =
        sanitizedEntries.length > 0 && Boolean(values.teguranIncludeAttachment);
      return {
        ...base,
        details: {
          typeCode: 'SURAT_TEGURAN',
          letterNumber: resolvedLetterNumber,
          teguranTemplate: values.teguranTemplate,
          incidentDate: resolvedIncidentDate,
          ...(sanitizedEntries.length > 0 ? { incidentEntries: sanitizedEntries } : {}),
          ...(includeAttachment ? { includeAttachment: true } : {}),
          violationSummary: values.violationSummary,
          ruleReference: values.ruleReference,
          correctiveExpectation: values.correctiveExpectation,
          validityPeriod: values.validityPeriod,
          priorSpLevel: values.priorSpLevel || undefined,
          directSupervisor: values.directSupervisor,
          confirmationDeadline: values.confirmationDeadline,
          representativeEmployeeNumber: values.representativeEmployeeNumber,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    }
    case 'surat-umum':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          letterNumber: resolvedLetterNumber,
          letterTitle: values.letterTitle,
          letterSubject: values.letterSubject,
          attachmentLabel: values.attachmentLabel,
          recipientName: values.recipientName,
          recipientAddress: values.recipientAddress,
          salutation: values.salutation,
          bodyContent: values.bodyContent,
          closingContent: values.closingContent,
          ccList: values.ccList,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'form-checklist':
      return {
        ...base,
        details: {
          typeCode: values.typeCode || 'FORM_CHECKLIST',
          joinDate: values.joinDate,
          checklistItems: mergeFormChecklistItems(values.checklistItems).map((item) => ({
            code: item.code,
            label: item.label,
            checked: Boolean(item.checked),
            note: item.note?.trim() ?? '',
          })),
          notes: values.notes,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'checklist-interview':
      return {
        ...base,
        details: {
          typeCode: values.typeCode || 'INTERVIEW_HR_STAFF',
          interviewMethod: values.interviewMethod || 'Tatap Muka',
          lastCompany: values.lastCompany,
          lastPosition: values.lastPosition,
          candidateEducation: values.candidateEducation,
          interviewerName: formatContractPersonName(values.interviewerName),
          interviewerTitle: values.interviewerTitle,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          criteriaItems: mergeInterviewCriteriaItems(values.interviewCriteriaItems).map(
            (item) => ({
              code: item.code,
              section: item.section,
              label: item.label,
              score: item.score,
              note: item.note?.trim() ?? '',
            }),
          ),
          compensationItems: mergeInterviewCompensationItems(
            values.interviewCompensationItems,
          ).map((item) => ({
            code: item.code,
            label: item.label,
            expectedValue: item.expectedValue?.trim() ?? '',
            status: item.status,
            note: item.note?.trim() ?? '',
          })),
          handoverItems: mergeInterviewHandoverItems(values.interviewHandoverItems).map(
            (item) => ({
              code: item.code,
              label: item.label,
              checked: Boolean(item.checked),
              note: item.note?.trim() ?? '',
            }),
          ),
          hrRecommendation: values.hrRecommendation,
          strengthsSummary: values.strengthsSummary,
          clarificationNotes: values.clarificationNotes,
          followUpNote: values.followUpNote,
        },
      };
    case 'permohonan-cuti':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          startDate: values.startDate,
          endDate: values.endDate,
          workingDays,
          reason: values.reason,
          contactDuringAbsence: values.contactDuringAbsence,
          handoverTo: formatContractPersonName(values.handoverTo),
          handoverNotes: values.handoverNotes,
          leaveEntitlementYear: values.leaveEntitlementYear,
          leaveQuotaDays: values.leaveQuotaDays,
          leaveTakenDays: values.leaveTakenDays,
          leaveRemainingDays: values.leaveRemainingDays,
          supervisorName: formatContractPersonName(values.supervisorName),
        },
      };
    case 'izin-masuk-terlambat':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          date: values.date,
          arrivalTime: values.arrivalTime,
          reason: values.reason,
          workContinuationPlan: values.workContinuationPlan,
          supervisorName: formatContractPersonName(values.supervisorName),
        },
      };
    case 'izin-keluar':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          date: values.date,
          startTime: values.startTime,
          endTime: values.endTime.trim(),
          durationMinutes,
          destination: values.destination,
          reason: values.reason,
          workContinuationPlan: values.workContinuationPlan,
          supervisorName: formatContractPersonName(values.supervisorName),
        },
      };
    case 'izin-sakit': {
      const isHrOnly = values.izinSakitApprovalMode === 'hr-only';
      const blankHrOnly = isHrOnly && !options?.preserveHrOnlyEmployee;
      return {
        ...base,
        ...(blankHrOnly
          ? {
              employee: {
                fullName: '',
                employeeNumber: '',
                position: '',
                department: '',
              },
              details: {
                typeCode: values.typeCode || 'SAKIT_SURAT_DOKTER',
                approvalMode: 'hr-only' as const,
                startDate: '',
                endDate: '',
                workingDays: 0,
                hasDoctorNote: false,
                isInpatient: false,
                attachmentNote: '',
                reason: '',
                contactDuringAbsence: '',
                handoverTo: '',
                handoverNotes: '',
              },
            }
          : {
              details: {
                typeCode: values.typeCode,
                approvalMode: values.izinSakitApprovalMode,
                startDate: values.startDate,
                endDate: values.endDate,
                workingDays,
                hasDoctorNote: values.hasDoctorNote,
                isInpatient: values.isInpatient,
                attachmentNote: values.attachmentNote,
                reason: values.reason,
                contactDuringAbsence: values.contactDuringAbsence,
                handoverTo: formatContractPersonName(values.handoverTo),
                handoverNotes: values.handoverNotes,
              },
            }),
      };
    }
    case 'izin-tidak-masuk-kerja':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          customReasonLabel: values.customReasonLabel,
          date: effectiveRequestDate,
          reason: values.reason,
          attachmentNote: values.attachmentNote,
          contactDuringAbsence: values.contactDuringAbsence,
          handoverTo: formatContractPersonName(values.handoverTo),
          handoverNotes: values.handoverNotes,
          supervisorName: formatContractPersonName(values.supervisorName),
        },
      };
    case 'pengajuan-tali-asih':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          eventDate: values.eventDate,
          recipientRelation: values.recipientRelation,
          requestedAmount: values.requestedAmount,
          attachedDocs: values.attachedDocs.length > 0 ? values.attachedDocs : undefined,
          attachmentNote: values.attachmentNote,
          reason: values.reason,
        },
      };
    case 'lupa-absen':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          date: values.date,
          actualInTime: values.actualInTime,
          actualOutTime: values.actualOutTime,
          witnessName: formatContractPersonName(values.witnessName),
          reason: values.reason,
        },
      };
    case 'dispensasi-karyawan':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          date: values.date,
          actualInTime: values.actualInTime,
          actualOutTime: values.actualOutTime,
          witnessName: formatContractPersonName(values.witnessName),
          attachmentNote: values.attachmentNote,
          reason: values.reason,
        },
      };
    case 'surat-perintah':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          issuerName: formatContractPersonName(values.issuerName),
          issuerTitle: values.issuerTitle,
          startDate: values.startDate,
          endDate: values.endDate,
          startTime: values.startTime,
          endTime: values.endTime,
          workingDays,
          location: values.location,
          reason: values.reason,
          transportNote: values.transportNote,
        },
      };
    case 'permohonan-tenaga-kerja': {
      const parsedCount = Number(values.headcount);
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          requestedPosition: values.requestedPosition,
          targetDepartment: values.targetDepartment,
          division: values.division,
          headcount: Number.isFinite(parsedCount) ? parsedCount : 0,
          targetJoinDate: values.targetJoinDate,
          grade: values.grade,
          workLocation: values.workLocation,
          employmentType: values.employmentType || undefined,
          replacedEmployeeName: formatContractPersonName(values.replacedEmployeeName),
          replacedEmployeeResignDate: values.replacedEmployeeResignDate,
          currentHeadcount: values.currentHeadcount,
          shiftCount: values.shiftCount,
          isMpp: values.isMpp,
          mppNote: values.mppNote,
          education: values.education,
          experience: values.experience,
          skills: values.skills,
          qualifications: values.qualifications,
          reason: values.reason,
        },
      };
    }
    case 'mutasi-demosi':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          employeeCategory: values.employeeCategory || undefined,
          effectiveDate: values.effectiveDate,
          newPosition: values.newPosition,
          newDepartment: values.newDepartment,
          currentSite: values.currentSite,
          newSite: values.newSite,
          currentSubDepartment: values.currentSubDepartment,
          newSubDepartment: values.newSubDepartment,
          currentGrade: values.currentGrade,
          newGrade: values.newGrade,
          currentStatus: values.currentStatus,
          newStatus: values.newStatus,
          evaluationResult: values.evaluationResult,
          reason: values.reason,
        },
      };
    case 'surat-peringatan':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          incidentDate: values.incidentDate,
          effectiveDate: values.effectiveDate,
          requesterName: formatContractPersonName(values.requesterName),
          reason: values.reason,
          correctiveAction: values.correctiveAction,
          summonToHrga: values.summonToHrga,
          summonScheduleNote: values.summonToHrga ? values.summonScheduleNote : '',
        },
      };
  }
}

export function buildUnsavedPreviewSubmissionRequest(params: {
  categoryCatalog: SubmissionCategoryCatalogItem;
  values: DocumentFormValues;
  workingDays: number;
  durationMinutes?: number;
  autoLetterParts?: OfficialLetterNumberParts;
  initialRecord?: SubmissionRequest | null;
  preserveHrOnlyEmployee?: boolean;
  forceSubmitAutoLetterNumber?: boolean;
}): SubmissionRequest {
  const {
    categoryCatalog,
    values,
    workingDays,
    durationMinutes,
    autoLetterParts,
    initialRecord,
    preserveHrOnlyEmployee,
    forceSubmitAutoLetterNumber,
  } = params;
  const activeSubtypes = categoryCatalog.subtypes.filter((item) => item.active);
  const fallbackTypeCode =
    values.typeCode || activeSubtypes[0]?.code || categoryCatalog.subtypes[0]?.code || '';

  const candidate = buildCandidateDocumentPayload(
    categoryCatalog.category,
    {
      ...values,
      typeCode: fallbackTypeCode,
    },
    initialRecord?.status ?? 'draft',
    workingDays,
    durationMinutes,
    autoLetterParts,
    { preserveHrOnlyEmployee, forceSubmitAutoLetterNumber },
  ) as {
    category: SubmissionCategory;
    employee: SubmissionRequest['employee'];
    requestDate: string;
    status: SubmissionStatus;
    details: Record<string, unknown>;
  };

  const details = { ...candidate.details };
  if (autoLetterParts) {
    const autoNumber = formatOfficialLetterNumber(autoLetterParts);
    if (candidate.category === 'surat-pkwt' && !details.contractNumber) {
      details.contractNumber = autoNumber;
    } else if (
      candidate.category !== 'surat-pkwt' &&
      supportsSegmentedLetterNumber(candidate.category) &&
      !details.letterNumber
    ) {
      details.letterNumber = autoNumber;
    }
  }

  const nowIso = initialRecord?.updatedAt ?? new Date().toISOString();
  const previewDocNumber =
    initialRecord?.documentNumber ?? `${categoryCatalog.documentPrefix}-PRATINJAU`;

  return {
    id: initialRecord?.id ?? 'preview-unsaved',
    documentNumber: previewDocNumber,
    schemaVersion: 3,
    category: candidate.category,
    requestDate: candidate.requestDate,
    status: candidate.status,
    createdAt: initialRecord?.createdAt ?? nowIso,
    updatedAt: nowIso,
    employee: candidate.employee,
    details,
  } as SubmissionRequest;
}
