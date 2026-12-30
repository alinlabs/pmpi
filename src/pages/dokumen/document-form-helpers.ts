import {
  buildDefaultDailyChecklistTasks,
  getMonthDateBounds,
  mergeDailyChecklistTasks,
  mergeDailyChecklistTasksForRange,
  normalizeDailyChecklistOrientation,
  resolveChecklistDateRange,
  resolveDefaultPeriodMonth,
  type DailyChecklistPdfOrientationSetting,
  type DailyChecklistTaskItem,
} from '../../features/documents/daily-checklist';
import {
  buildDefaultDailyReportEntries,
  mergeDailyReportEntries,
  type DailyReportEntry,
} from '../../features/documents/daily-report';
import type { LeaveAttachmentItem } from '../../features/documents/leave-attachment-helpers';
import {
  buildDefaultNotulensiState,
  createEmptyNotulensiDiscussion,
  sanitizeNotulensiActions,
  sanitizeNotulensiDiscussions,
  sanitizeNotulensiParticipants,
  type NotulensiActionItem,
  type NotulensiDiscussionItem,
  type NotulensiMeetingMedia,
  type NotulensiParticipantItem,
} from '../../features/documents/notulensi';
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
import type {
  DocumentFontFamily,
  DocumentSignatureConfig,
  InternalBroadcastTargetScope,
  IzinSakitApprovalMode,
  LupaAbsenEntry,
} from '../../data/schemas/document-detail-schemas';
import type {
  SubmissionRequest,
  SubmissionStatus,
} from '../../data/schemas/submission-request-schema';
import {
  getDocumentSignatureDefaults,
  resolveEffectiveSignatureFlags,
  type SignatureCityDateAlignment,
} from '../../features/documents/document-signature-config';
import {
  supportsCustomTembusan,
} from '../../features/documents/document-tembusan';
import {
  resolveEffectiveLeaveDates,
  resolveIzinSakitApprovalMode,
} from '../../features/documents/umum-form-helpers';
import { normalizeSelectedLeaveDates } from '../../features/leave-requests/leave-day-calculator';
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
import {
  DEFAULT_SP_HRGA_GUIDANCE_TEXT,
  DEFAULT_SP_HRGA_TEMBUSAN_TEXT,
  DEFAULT_SP_HRGA_VALIDITY_PERIOD,
  resolveSpHrgaRulePreset,
  type SpHrgaRulePresetCode,
} from '../../features/documents/surat-peringatan-hrga-helpers';
import {
  DEFAULT_BIPARTITE_AGENDA,
  DEFAULT_BIPARTITE_PLACE,
  DEFAULT_BIPARTITE_TIME,
} from '../../features/documents/termination-bipartite-helpers';
import {
  compareDateOnly,
  getTodayDateOnly,
  isValidDateOnly,
  parseDateOnly,
} from '../../lib/date-only';

function computeInclusiveCalendarDays(startDate: string, endDate: string): number {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end) return 0;
  const startMs = Date.UTC(start.year, start.month - 1, start.day);
  const endMs = Date.UTC(end.year, end.month - 1, end.day);
  if (endMs < startMs) return 0;
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

export interface DocumentFormValues {
  fullName: string;
  employeeNumber: string;
  position: string;
  department: string;
  typeCode: string;
  requestDate: string;
  issueCity: string;
  fontFamily: DocumentFontFamily | '';
  // Shared dates / ranges
  startDate: string;
  pkwtContractType: 'PKWT' | 'PKWTT';
  pkwtDurationMonths: string;
  endDate: string;
  leaveDates: string[];
  date: string;
  effectiveDate: string;
  joinDate: string;
  eventDate: string;
  targetJoinDate: string;
  incidentDate: string;
  // Shared times
  scheduledStartTime: string;
  scheduledEndTime: string;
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
  letterNoSeqSeparator: LetterNumberSeparator | '';
  letterNoCodeSeparator: LetterNumberSeparator | '';
  letterNoDateSeparator: LetterNumberSeparator | '';
  letterNoMonthSeparator: LetterNumberSeparator | '';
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
  // Surat Peringatan HRGA
  recipientNameOverride: string;
  recipientNik: string;
  recipientSection: string;
  spLabelOverride: string;
  chronology: string;
  violationBasis: string;
  rulePreset: SpHrgaRulePresetCode;
  ruleQuote: string;
  guidanceText: string;
  // Surat Umum HRGA
  broadcastTargetScope: InternalBroadcastTargetScope;
  letterTitle: string;
  letterSubject: string;
  attachmentLabel: string;
  senderUnit: string;
  recipientName: string;
  salutation: string;
  bodyContent: string;
  closingContent: string;
  ccList: string;
  // Form Checklist HRGA
  checklistItems: FormChecklistItem[];
  notes: string;
  // Checklist Daily HRD (1 Bulan)
  dailyPeriodMonth: string;
  dailyIncludeSunday: boolean;
  dailyPdfOrientation: DailyChecklistPdfOrientationSetting;
  dailyChecklistTasks: DailyChecklistTaskItem[];
  // Notulensi & Berita Acara
  notulensiTitle: string;
  notulensiMedia: NotulensiMeetingMedia;
  notulensiDepartmentUnit: string;
  notulensiChairperson: string;
  notulensiReferenceContext: string;
  notulensiBackground: string;
  notulensiParticipants: NotulensiParticipantItem[];
  notulensiDiscussions: NotulensiDiscussionItem[];
  notulensiSummary: string;
  notulensiConclusion: string;
  notulensiActionItems: NotulensiActionItem[];
  notulensiShowParticipantSignatures: boolean;
  // Daily Report HRD
  dailyReportDate: string;
  dailyReportSourceChecklistId: string;
  dailyReportSourceChecklistNumber: string;
  dailyReportSourceChecklistPeriod: string;
  dailyReportEntries: DailyReportEntry[];
  dailyReportSummary: string;
  dailyReportObstacles: string;
  dailyReportNextDayPlan: string;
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
  manualPresensiType: string;
  employeeSignatureDataUrl: string;
  employeeSignatureWidth: number;
  employeeSignatureHeight: number;
  attachmentImageDataUrl: string;
  attachmentImageWidth: number;
  attachmentImageHeight: number;
  // PB Pengakhiran, Risalah Bipartit & Surat Pengunduran Diri
  terminationReasonText: string;
  compensationNote: string;
  meetingTime: string;
  meetingPlace: string;
  meetingAgenda: string;
  companyOpinionNote: string;
  workerOpinionNote: string;
  finalAgreementNote: string;
  recipientTitle: string;
  gratitudeNote: string;
  attachmentImageCropped: boolean;
  lupaAbsenCompanySubtitle: string;
  lupaAbsenDepartmentLabel: string;
  lupaAbsenSupervisorTitle: string;
  lupaAbsenEntries: LupaAbsenEntry[];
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
  leaveDayUnit: 'hk' | 'k';
  leaveAbsenceCode: string;
  leaveAttachments: LeaveAttachmentItem[];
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
  // Konfigurasi TTD Atasan (Menyetujui) & Mengetahui
  sigAlignment: SignatureCityDateAlignment | '';
  sigIncludeApprover: boolean;
  sigApproverLabel: string;
  sigApproverTitle: string;
  sigApproverName: string;
  sigIncludeAck: boolean;
  sigAckLabel: string;
  sigAckTitle: string;
  sigAckName: string;
  sigRepresentativeSignatureDataUrl: string;
  sigRepresentativeSignatureWidth: number;
  sigRepresentativeSignatureHeight: number;
  sigApproverSignatureDataUrl: string;
  sigApproverSignatureWidth: number;
  sigApproverSignatureHeight: number;
}

export type DocumentFieldErrors = Partial<Record<keyof DocumentFormValues, string>>;

export function getCategorySectionTitle(category: SubmissionCategory): string {
  switch (category) {
    case 'surat-pkwt':
      return 'Rincian Perjanjian Kerja';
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
    case 'pb-pengakhiran':
      return 'Rincian Perjanjian Bersama (PB) Pemutusan Hubungan Kerja';
    case 'risalah-bipartite':
      return 'Rincian Risalah Perundingan Bipartit & Daftar Hadir';
    case 'surat-pengunduran-diri':
      return 'Rincian Surat Pengunduran Diri (Tanpa Kop Surat)';
    case 'sk-kerja':
      return 'Rincian Surat Keterangan Kerja (SK Kerja)';
    case 'surat-referensi':
      return 'Rincian Surat Referensi Kerja';
    case 'surat-teguran':
      return 'Rincian Surat Teguran Karyawan';
    case 'surat-peringatan-hrga':
      return 'Rincian Surat Peringatan (HRGA)';
    case 'surat-umum':
      return 'Rincian Surat Umum HRGA';
    case 'internal-memo':
      return 'Rincian Surat Internal Memo';
    case 'surat-pemberitahuan':
      return 'Rincian Surat Pemberitahuan';
    case 'form-checklist':
      return 'Rincian Form Checklist Kelengkapan Dokumen';
    case 'checklist-interview':
      return 'Pelaksanaan Interview';
    case 'checklist-daily':
      return 'Matriks Checklist Daily Operasional HRD';
    case 'notulensi':
      return 'Rincian Notulensi & Berita Acara';
    case 'daily-report':
      return 'Rincian Daily Report Operasional HRD';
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
  const initialSigFlags = resolveEffectiveSignatureFlags(
    categoryCatalog.category,
    initialRecord?.signatureConfig,
  );
  const initialSig = initialRecord?.signatureConfig;
  const initialCcList =
    initialRecord?.category === 'surat-umum' ||
    initialRecord?.category === 'internal-memo' ||
    initialRecord?.category === 'surat-pemberitahuan'
      ? (initialRecord.details.ccList ?? '')
      : (initialRecord?.ccList ?? '');

  const defaultDailyMonth = getTodayDateOnly().slice(0, 7);
  const defaultDailyBounds = getMonthDateBounds(defaultDailyMonth);
  const defaultNotulensi = buildDefaultNotulensiState();

  const base: DocumentFormValues = {
    fullName: initialRecord?.employee.fullName
      ? formatContractPersonName(initialRecord.employee.fullName)
      : '',
    employeeNumber: initialRecord?.employee.employeeNumber ?? '',
    position: initialRecord?.employee.position ?? '',
    department: initialRecord?.employee.department ?? '',
    typeCode: initialRecord?.details.typeCode ?? defaultTypeCode,
    requestDate: initialRecord?.requestDate ?? '',
    issueCity: initialRecord?.issueCity ?? '',
    fontFamily: initialRecord?.fontFamily ?? '',
    startDate:
      categoryCatalog.category === 'checklist-daily' ? defaultDailyBounds.startDate : '',
    pkwtContractType: 'PKWT',
    pkwtDurationMonths: '',
    endDate:
      categoryCatalog.category === 'checklist-daily' ? defaultDailyBounds.endDate : '',
    leaveDates: [''],
    date: '',
    effectiveDate: '',
    joinDate: '',
    eventDate: '',
    targetJoinDate: '',
    incidentDate: '',
    scheduledStartTime: '08:00',
    scheduledEndTime: '17:00',
    arrivalTime: '09:00',
    startTime: categoryCatalog.category === 'notulensi' ? '' : '10:00',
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
    letterNoSeqSeparator: '',
    letterNoCodeSeparator: '',
    letterNoDateSeparator: '',
    letterNoMonthSeparator: '',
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
    recipientNameOverride: '',
    recipientNik: '',
    recipientSection: '',
    spLabelOverride: '',
    chronology: '',
    violationBasis: '',
    rulePreset: 'PP_26_1U',
    ruleQuote: '',
    guidanceText: '',
    broadcastTargetScope: 'all-employees',
    letterTitle: '',
    letterSubject: '',
    attachmentLabel: '',
    senderUnit: '',
    recipientName: '',
    salutation: '',
    bodyContent: '',
    closingContent: '',
    ccList: initialCcList,
    checklistItems: buildDefaultFormChecklistItems(),
    notes: '',
    dailyPeriodMonth: defaultDailyMonth,
    dailyIncludeSunday: false,
    dailyPdfOrientation: 'auto',
    dailyChecklistTasks: buildDefaultDailyChecklistTasks(),
    notulensiTitle: '',
    notulensiMedia: defaultNotulensi.meetingMedia,
    notulensiDepartmentUnit: '',
    notulensiChairperson: '',
    notulensiReferenceContext: '',
    notulensiBackground: '',
    notulensiParticipants: defaultNotulensi.participants,
    notulensiDiscussions: defaultNotulensi.discussionItems,
    notulensiSummary: '',
    notulensiConclusion: '',
    notulensiActionItems: defaultNotulensi.actionItems,
    notulensiShowParticipantSignatures: defaultNotulensi.showParticipantSignatures,
    dailyReportDate: '',
    dailyReportSourceChecklistId: '',
    dailyReportSourceChecklistNumber: '',
    dailyReportSourceChecklistPeriod: '',
    dailyReportEntries: buildDefaultDailyReportEntries(),
    dailyReportSummary: '',
    dailyReportObstacles: '',
    dailyReportNextDayPlan: '',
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
    manualPresensiType: '',
    employeeSignatureDataUrl: '',
    employeeSignatureWidth: 0,
    employeeSignatureHeight: 0,
    attachmentImageDataUrl: '',
    attachmentImageWidth: 0,
    attachmentImageHeight: 0,
    attachmentImageCropped: false,
    terminationReasonText: '',
    compensationNote: '',
    meetingTime: DEFAULT_BIPARTITE_TIME,
    meetingPlace: DEFAULT_BIPARTITE_PLACE,
    meetingAgenda: DEFAULT_BIPARTITE_AGENDA,
    companyOpinionNote: '',
    workerOpinionNote: '',
    finalAgreementNote: '',
    recipientTitle: 'HRGA Department / Pimpinan',
    gratitudeNote: '',
    lupaAbsenCompanySubtitle: 'PT DEXTONE LEMINDO',
    lupaAbsenDepartmentLabel: '',
    lupaAbsenSupervisorTitle: '',
    lupaAbsenEntries: [
      {
        id: 'row-1',
        employeeName: '',
        checkInTime: '',
        checkOutTime: '',
        shift: '',
        keterangan: '',
      },
    ],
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
    leaveDayUnit: 'hk',
    leaveAbsenceCode: '',
    leaveAttachments: [],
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
    sigAlignment: initialSig?.signatureAlignment ?? '',
    sigIncludeApprover: initialSigFlags.includeApprover,
    sigApproverLabel: initialSig?.approverLabel ?? '',
    sigApproverTitle: initialSig?.approverTitle ?? '',
    sigApproverName: initialSig?.approverName
      ? formatContractPersonName(initialSig.approverName)
      : '',
    sigIncludeAck: initialSigFlags.includeAck,
    sigAckLabel: initialSig?.ackLabel ?? '',
    sigAckTitle: initialSig?.ackTitle ?? '',
    sigAckName: initialSig?.ackName
      ? formatContractPersonName(initialSig.ackName)
      : '',
    sigRepresentativeSignatureDataUrl: initialSig?.representativeSignatureDataUrl ?? '',
    sigRepresentativeSignatureWidth: initialSig?.representativeSignatureWidth ?? 0,
    sigRepresentativeSignatureHeight: initialSig?.representativeSignatureHeight ?? 0,
    sigApproverSignatureDataUrl: initialSig?.approverSignatureDataUrl ?? '',
    sigApproverSignatureWidth: initialSig?.approverSignatureWidth ?? 0,
    sigApproverSignatureHeight: initialSig?.approverSignatureHeight ?? 0,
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
    if (categoryCatalog.category === 'surat-peringatan-hrga') {
      const defaultPreset = resolveSpHrgaRulePreset('PP_26_1U');
      return {
        ...base,
        typeCode: defaultTypeCode || 'SP_1',
        rulePreset: 'PP_26_1U',
        ruleReference: defaultPreset?.reference ?? 'Pasal 26 ayat 1U',
        ruleQuote: defaultPreset?.quote ?? '',
        guidanceText: DEFAULT_SP_HRGA_GUIDANCE_TEXT,
        validityPeriod: DEFAULT_SP_HRGA_VALIDITY_PERIOD,
        ccList: DEFAULT_SP_HRGA_TEMBUSAN_TEXT,
      };
    }
    if (categoryCatalog.category === 'dispensasi-karyawan') {
      return {
        ...base,
        scheduledStartTime: '08:00',
        scheduledEndTime: '17:00',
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
        letterNoSeqSeparator: parsed.seqSeparator ?? ('' as const),
        letterNoCodeSeparator: parsed.codeSeparator ?? ('' as const),
        letterNoDateSeparator: parsed.dateSeparator ?? ('' as const),
        letterNoMonthSeparator: parsed.monthSeparator ?? ('' as const),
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
      letterNoSeqSeparator: '' as const,
      letterNoCodeSeparator: '' as const,
      letterNoDateSeparator: '' as const,
      letterNoMonthSeparator: '' as const,
      letterNoMonth: '',
      letterNoYear: '',
    };
  };

  switch (initialRecord.category) {
    case 'surat-pkwt': {
      const exactMonths = initialRecord.details.endDate
        ? detectPkwtExactDurationMonths(
            initialRecord.details.startDate,
            initialRecord.details.endDate,
          )
        : null;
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
        pkwtContractType: initialRecord.details.contractType ?? 'PKWT',
        pkwtDurationMonths: exactMonths !== null ? String(exactMonths) : '',
        endDate: initialRecord.details.endDate ?? '',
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
        employeeSignatureDataUrl: initialRecord.details.employeeSignatureDataUrl ?? '',
        employeeSignatureWidth: initialRecord.details.employeeSignatureWidth ?? 0,
        employeeSignatureHeight: initialRecord.details.employeeSignatureHeight ?? 0,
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
    case 'surat-peringatan-hrga':
      return {
        ...base,
        typeCode: initialRecord.details.typeCode || 'SP_1',
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        recipientNameOverride: initialRecord.details.recipientNameOverride ?? '',
        recipientNik: initialRecord.details.recipientNik ?? '',
        recipientSection: initialRecord.details.recipientSection ?? '',
        spLabelOverride: initialRecord.details.spLabelOverride ?? '',
        chronology: initialRecord.details.chronology,
        violationBasis: initialRecord.details.violationBasis,
        rulePreset: initialRecord.details.rulePreset ?? 'CUSTOM',
        ruleReference: initialRecord.details.ruleReference,
        ruleQuote: initialRecord.details.ruleQuote ?? '',
        guidanceText:
          initialRecord.details.guidanceText ?? DEFAULT_SP_HRGA_GUIDANCE_TEXT,
        validityPeriod:
          initialRecord.details.validityPeriod ?? DEFAULT_SP_HRGA_VALIDITY_PERIOD,
        issuerName: initialRecord.details.issuerName
          ? formatContractPersonName(initialRecord.details.issuerName)
          : '',
        issuerTitle: initialRecord.details.issuerTitle ?? '',
        ccList: initialRecord.ccList ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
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
    case 'internal-memo':
      return {
        ...base,
        broadcastTargetScope:
          initialRecord.details.targetScope ??
          (initialRecord.employee.fullName.trim() ? 'specific-employee' : 'all-employees'),
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        letterTitle: initialRecord.details.letterTitle ?? '',
        letterSubject: initialRecord.details.letterSubject,
        attachmentLabel: initialRecord.details.attachmentLabel ?? '',
        senderUnit: initialRecord.details.senderUnit ?? '',
        recipientName: initialRecord.details.recipientName,
        bodyContent: initialRecord.details.bodyContent,
        closingContent: initialRecord.details.closingContent ?? '',
        ccList: initialRecord.details.ccList ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'surat-pemberitahuan':
      return {
        ...base,
        broadcastTargetScope:
          initialRecord.details.targetScope ??
          (initialRecord.employee.fullName.trim() ? 'specific-employee' : 'all-employees'),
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
    case 'checklist-daily': {
      const range = resolveChecklistDateRange({
        startDate: initialRecord.details.startDate,
        endDate: initialRecord.details.endDate,
        periodMonth: initialRecord.details.periodMonth,
        requestDate: initialRecord.requestDate,
      });
      return {
        ...base,
        startDate: range.startDate,
        endDate: range.endDate,
        dailyPeriodMonth: range.periodMonth,
        dailyIncludeSunday: initialRecord.details.includeSunday ?? true,
        dailyPdfOrientation: normalizeDailyChecklistOrientation(
          initialRecord.details.pdfOrientation,
        ),
        dailyChecklistTasks: mergeDailyChecklistTasksForRange(
          initialRecord.details.tasks,
          range.startDate,
          range.endDate,
        ),
        notes: initialRecord.details.notes ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    }
    case 'notulensi': {
      const hydratedDiscussions =
        initialRecord.details.discussionItems.length > 0
          ? initialRecord.details.discussionItems.map((item) => ({
              id: item.id,
              topic: item.topic,
              notes: item.notes ?? '',
              decision: item.decision ?? '',
              speaker: item.speaker ?? '',
            }))
          : [createEmptyNotulensiDiscussion({ id: 'nd_init_1' })];
      return {
        ...base,
        letterNumber: initialRecord.details.letterNumber ?? '',
        notulensiTitle: initialRecord.details.title ?? '',
        eventDate: initialRecord.details.eventDate ?? initialRecord.requestDate ?? '',
        startTime: initialRecord.details.startTime ?? '',
        endTime: initialRecord.details.endTime ?? '',
        location: initialRecord.details.location ?? '',
        notulensiMedia: initialRecord.details.meetingMedia ?? 'Tatap Muka',
        notulensiDepartmentUnit: initialRecord.details.departmentUnit ?? '',
        notulensiChairperson: initialRecord.details.chairperson ?? '',
        notulensiReferenceContext: initialRecord.details.referenceContext ?? '',
        notulensiBackground: initialRecord.details.background ?? '',
        notulensiParticipants: initialRecord.details.participants.map((p) => ({
          id: p.id,
          name: p.name,
          position: p.position ?? '',
          department: p.department ?? '',
          role: p.role ?? '',
          attendanceStatus: p.attendanceStatus ?? 'HADIR',
        })),
        notulensiDiscussions: hydratedDiscussions,
        notulensiSummary: initialRecord.details.summary ?? '',
        notulensiConclusion: initialRecord.details.conclusion ?? '',
        notulensiActionItems: initialRecord.details.actionItems.map((a) => ({
          id: a.id,
          task: a.task,
          pic: a.pic ?? '',
          dueDate: a.dueDate ?? '',
          status: a.status ?? 'BELUM',
          note: a.note ?? '',
        })),
        attachmentNote: initialRecord.details.attachmentNote ?? '',
        notulensiShowParticipantSignatures:
          initialRecord.details.showParticipantSignatures ?? true,
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    }
    case 'daily-report': {
      return {
        ...base,
        dailyReportDate: initialRecord.details.reportDate ?? initialRecord.requestDate ?? '',
        startDate: initialRecord.details.startDate ?? '',
        endDate: initialRecord.details.endDate ?? '',
        dailyReportSourceChecklistId: initialRecord.details.sourceChecklistId ?? '',
        dailyReportSourceChecklistNumber: initialRecord.details.sourceChecklistNumber ?? '',
        dailyReportSourceChecklistPeriod: initialRecord.details.sourceChecklistPeriod ?? '',
        dailyReportEntries: mergeDailyReportEntries(initialRecord.details.entries),
        dailyReportSummary: initialRecord.details.summary ?? '',
        dailyReportObstacles: initialRecord.details.obstaclesSummary ?? '',
        dailyReportNextDayPlan: initialRecord.details.nextDayPlan ?? '',
        attachmentNote: initialRecord.details.attachmentNote ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    }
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
    case 'pb-pengakhiran':
      return {
        ...base,
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        effectiveDate: initialRecord.details.effectiveDate,
        joinDate: initialRecord.details.joinDate ?? '',
        terminationReasonText: initialRecord.details.terminationReasonText ?? '',
        compensationNote: initialRecord.details.compensationNote ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'risalah-bipartite':
      return {
        ...base,
        letterNumber: initialRecord.details.letterNumber ?? '',
        ...segmentPartsFromNumber(initialRecord.details.letterNumber),
        effectiveDate: initialRecord.details.effectiveDate,
        joinDate: initialRecord.details.joinDate ?? '',
        terminationReasonText: initialRecord.details.terminationReasonText ?? '',
        meetingTime: initialRecord.details.meetingTime ?? DEFAULT_BIPARTITE_TIME,
        meetingPlace: initialRecord.details.meetingPlace ?? DEFAULT_BIPARTITE_PLACE,
        meetingAgenda: initialRecord.details.meetingAgenda ?? DEFAULT_BIPARTITE_AGENDA,
        companyOpinionNote: initialRecord.details.companyOpinionNote ?? '',
        workerOpinionNote: initialRecord.details.workerOpinionNote ?? '',
        finalAgreementNote: initialRecord.details.finalAgreementNote ?? '',
        representativeName: initialRecord.details.representativeName
          ? formatContractPersonName(initialRecord.details.representativeName)
          : '',
        representativeTitle: initialRecord.details.representativeTitle ?? '',
        pkwtEmployeeSnapshot: initialRecord.details.employeeSnapshot,
      };
    case 'surat-pengunduran-diri':
      return {
        ...base,
        recipientTitle: initialRecord.details.recipientTitle ?? 'HRGA Department / Pimpinan',
        effectiveDate: initialRecord.details.effectiveDate,
        reason: initialRecord.details.reason ?? '',
        handoverNote: initialRecord.details.handoverNote ?? '',
        gratitudeNote: initialRecord.details.gratitudeNote ?? '',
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
    case 'permohonan-cuti': {
      const hydratedLeaveDates = resolveEffectiveLeaveDates({
        startDate: initialRecord.details.startDate,
        endDate: initialRecord.details.endDate,
        leaveDates: initialRecord.details.leaveDates,
      });
      return {
        ...base,
        startDate: initialRecord.details.startDate,
        endDate: initialRecord.details.endDate,
        leaveDates: hydratedLeaveDates.length > 0 ? hydratedLeaveDates : [''],
        reason: initialRecord.details.reason,
        contactDuringAbsence: initialRecord.details.contactDuringAbsence ?? '',
        handoverTo: initialRecord.details.handoverTo ?? '',
        handoverNotes: initialRecord.details.handoverNotes ?? '',
        leaveEntitlementYear: initialRecord.details.leaveEntitlementYear ?? '',
        leaveQuotaDays: initialRecord.details.leaveQuotaDays ?? '',
        leaveTakenDays: initialRecord.details.leaveTakenDays ?? '',
        leaveRemainingDays: initialRecord.details.leaveRemainingDays ?? '',
        leaveDayUnit: initialRecord.details.dayUnit === 'k' ? 'k' : 'hk',
        leaveAbsenceCode: initialRecord.details.absenceCode ?? '',
        leaveAttachments: initialRecord.details.attachments
          ? [...initialRecord.details.attachments]
          : [],
        attachmentNote: initialRecord.details.attachmentNote ?? '',
        supervisorName: initialRecord.details.supervisorName ?? '',
        employeeSignatureDataUrl:
          initialRecord.details.employeeSignatureDataUrl ?? '',
        employeeSignatureWidth:
          initialRecord.details.employeeSignatureWidth ?? 0,
        employeeSignatureHeight:
          initialRecord.details.employeeSignatureHeight ?? 0,
      };
    }
    case 'izin-masuk-terlambat':
      return {
        ...base,
        date: initialRecord.details.date,
        scheduledStartTime: initialRecord.details.scheduledStartTime ?? '08:00',
        arrivalTime: initialRecord.details.arrivalTime,
        reason: initialRecord.details.reason,
        workContinuationPlan: initialRecord.details.workContinuationPlan ?? '',
        supervisorName: initialRecord.details.supervisorName ?? '',
        leaveAbsenceCode: initialRecord.details.absenceCode ?? '',
      };
    case 'izin-keluar':
      return {
        ...base,
        date: initialRecord.details.date,
        scheduledEndTime: initialRecord.details.scheduledEndTime ?? '17:00',
        startTime: initialRecord.details.startTime,
        endTime: initialRecord.details.endTime ?? '',
        destination: initialRecord.details.destination ?? '',
        reason: initialRecord.details.reason,
        workContinuationPlan: initialRecord.details.workContinuationPlan ?? '',
        supervisorName: initialRecord.details.supervisorName ?? '',
        leaveAbsenceCode: initialRecord.details.absenceCode ?? '',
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
        leaveAbsenceCode: initialRecord.details.absenceCode ?? '',
      };
    case 'izin-tidak-masuk-kerja': {
      const hydratedDates = resolveEffectiveLeaveDates({
        startDate: initialRecord.details.startDate || initialRecord.details.date,
        endDate: initialRecord.details.endDate || initialRecord.details.date,
        leaveDates: initialRecord.details.leaveDates,
      });
      const fallbackDate = initialRecord.details.date || initialRecord.requestDate || '';
      const resolvedLeaveDates =
        hydratedDates.length > 0 ? hydratedDates : fallbackDate ? [fallbackDate] : [''];
      return {
        ...base,
        requestDate: initialRecord.requestDate,
        date: resolvedLeaveDates[0] || fallbackDate,
        startDate: resolvedLeaveDates[0] || '',
        endDate: resolvedLeaveDates[resolvedLeaveDates.length - 1] || '',
        leaveDates: resolvedLeaveDates,
        leaveDayUnit: initialRecord.details.dayUnit === 'k' ? 'k' : 'hk',
        customReasonLabel: initialRecord.details.customReasonLabel ?? '',
        attachmentNote: initialRecord.details.attachmentNote ?? '',
        leaveAttachments: initialRecord.details.attachments ?? [],
        reason: initialRecord.details.reason,
        contactDuringAbsence: initialRecord.details.contactDuringAbsence ?? '',
        handoverTo: initialRecord.details.handoverTo ?? '',
        handoverNotes: initialRecord.details.handoverNotes ?? '',
        supervisorName: initialRecord.details.supervisorName ?? '',
        leaveAbsenceCode: initialRecord.details.absenceCode ?? '',
        employeeSignatureDataUrl:
          initialRecord.details.employeeSignatureDataUrl ?? '',
        employeeSignatureWidth:
          initialRecord.details.employeeSignatureWidth ?? 0,
        employeeSignatureHeight:
          initialRecord.details.employeeSignatureHeight ?? 0,
      };
    }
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
    case 'lupa-absen': {
      const legacyKet =
        initialRecord.details.typeCode === 'LUPA_ABSEN_MASUK'
          ? 'Tidak Absen Masuk'
          : initialRecord.details.typeCode === 'LUPA_ABSEN_PULANG'
            ? 'Tidak Absen Keluar'
            : initialRecord.details.typeCode === 'LUPA_ABSEN_MASUK_PULANG'
              ? 'Tidak Absen Masuk & Keluar'
              : '';
      const hydratedEntries: LupaAbsenEntry[] = Array.isArray(initialRecord.details.entries)
        ? initialRecord.details.entries.map((entry, idx) => ({
            id: entry.id || `row-${idx + 1}`,
            employeeName: entry.employeeName ?? '',
            checkInTime: entry.checkInTime ?? '',
            checkOutTime: entry.checkOutTime ?? '',
            shift: entry.shift ?? '',
            keterangan: entry.keterangan ?? '',
          }))
        : [
            {
              id: 'row-1',
              employeeName: initialRecord.employee.fullName
                ? formatContractPersonName(initialRecord.employee.fullName)
                : '',
              checkInTime: initialRecord.details.actualInTime ?? '',
              checkOutTime: initialRecord.details.actualOutTime ?? '',
              shift: '',
              keterangan: legacyKet || initialRecord.details.reason || '',
            },
          ];
      return {
        ...base,
        date: initialRecord.details.date,
        lupaAbsenCompanySubtitle:
          initialRecord.details.companySubtitle ?? 'PT DEXTONE LEMINDO',
        lupaAbsenDepartmentLabel:
          initialRecord.details.departmentLabel ?? initialRecord.employee.department ?? '',
        lupaAbsenSupervisorTitle: initialRecord.details.supervisorTitle ?? '',
        lupaAbsenEntries:
          hydratedEntries.length > 0
            ? hydratedEntries
            : [
                {
                  id: 'row-1',
                  employeeName: '',
                  checkInTime: '',
                  checkOutTime: '',
                  shift: '',
                  keterangan: '',
                },
              ],
        actualInTime: initialRecord.details.actualInTime ?? '',
        actualOutTime: initialRecord.details.actualOutTime ?? '',
        witnessName: initialRecord.details.witnessName ?? '',
        reason: initialRecord.details.reason,
      };
    }
    case 'dispensasi-karyawan':
      return {
        ...base,
        requestDate: initialRecord.details.blankDocumentDate
          ? ''
          : initialRecord.requestDate,
        date: initialRecord.details.date,
        scheduledStartTime: initialRecord.details.scheduledStartTime ?? '08:00',
        scheduledEndTime: initialRecord.details.scheduledEndTime ?? '17:00',
        actualInTime: initialRecord.details.actualInTime ?? '',
        actualOutTime: initialRecord.details.actualOutTime ?? '',
        manualPresensiType: initialRecord.details.manualPresensiType ?? '',
        employeeSignatureDataUrl: initialRecord.details.employeeSignatureDataUrl ?? '',
        employeeSignatureWidth: initialRecord.details.employeeSignatureWidth ?? 0,
        employeeSignatureHeight: initialRecord.details.employeeSignatureHeight ?? 0,
        attachmentImageDataUrl: initialRecord.details.attachmentImageDataUrl ?? '',
        attachmentImageWidth: initialRecord.details.attachmentImageWidth ?? 0,
        attachmentImageHeight: initialRecord.details.attachmentImageHeight ?? 0,
        attachmentImageCropped: false,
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
  const isBroadcastAllEmployees =
    (category === 'internal-memo' || category === 'surat-pemberitahuan') &&
    values.broadcastTargetScope === 'all-employees';

  const employee = isBroadcastAllEmployees
    ? {
        fullName: '',
        employeeNumber: '',
        position: '',
        department: '',
      }
    : {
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
        : category === 'lupa-absen'
          ? values.date || values.requestDate
            : category === 'izin-sakit' && values.izinSakitApprovalMode === 'hr-only'
              ? values.requestDate || getTodayDateOnly()
              : category === 'dispensasi-karyawan'
                ? values.requestDate.trim() || getTodayDateOnly()
                : values.requestDate;

  const buildCandidateSignatureConfig = (): DocumentSignatureConfig => {
    const defaults = getDocumentSignatureDefaults(category);
    if (!defaults.supportsSignatureSeekbar) return undefined;
    if (category === 'izin-sakit' && values.izinSakitApprovalMode === 'hr-only') {
      return undefined;
    }

    const approverLabel = values.sigApproverLabel.trim();
    const approverTitle = values.sigApproverTitle.trim();
    const approverName = values.sigApproverName.trim()
      ? formatContractPersonName(values.sigApproverName)
      : '';
    const ackLabel = values.sigAckLabel.trim();
    const ackTitle = values.sigAckTitle.trim();
    const ackName = values.sigAckName.trim()
      ? formatContractPersonName(values.sigAckName)
      : '';

    const sigAlignment =
      category === 'surat-offering'
        ? undefined
        : values.sigAlignment === 'left' ||
            values.sigAlignment === 'center' ||
            values.sigAlignment === 'right'
          ? values.sigAlignment
          : undefined;
    const repSigDataUrl = values.sigRepresentativeSignatureDataUrl.trim();
    const repSigPayload = repSigDataUrl
      ? {
          representativeSignatureDataUrl: repSigDataUrl,
          ...(values.sigRepresentativeSignatureWidth > 0
            ? { representativeSignatureWidth: values.sigRepresentativeSignatureWidth }
            : {}),
          ...(values.sigRepresentativeSignatureHeight > 0
            ? { representativeSignatureHeight: values.sigRepresentativeSignatureHeight }
            : {}),
        }
      : {};
    const approverSigDataUrl = values.sigApproverSignatureDataUrl.trim();
    const approverSigPayload = approverSigDataUrl
      ? {
          approverSignatureDataUrl: approverSigDataUrl,
          ...(values.sigApproverSignatureWidth > 0
            ? { approverSignatureWidth: values.sigApproverSignatureWidth }
            : {}),
          ...(values.sigApproverSignatureHeight > 0
            ? { approverSignatureHeight: values.sigApproverSignatureHeight }
            : {}),
        }
      : {};
    if (defaults.supportsAdditionalSigners === false) {
      if (!sigAlignment && !repSigDataUrl) return undefined;
      return {
        ...(sigAlignment ? { signatureAlignment: sigAlignment } : {}),
        ...repSigPayload,
      };
    }
    const approverChanged = values.sigIncludeApprover !== defaults.defaultIncludeApprover;
    const ackChanged = values.sigIncludeAck !== defaults.defaultIncludeAck;
    const hasCustomText = Boolean(
      approverLabel || approverTitle || approverName || ackLabel || ackTitle || ackName,
    );

    if (
      !sigAlignment &&
      !repSigDataUrl &&
      !approverSigDataUrl &&
      !approverChanged &&
      !ackChanged &&
      !hasCustomText
    ) {
      return undefined;
    }

    return {
      ...(sigAlignment ? { signatureAlignment: sigAlignment } : {}),
      ...repSigPayload,
      ...approverSigPayload,
      includeApproverSignature: values.sigIncludeApprover,
      ...(approverLabel ? { approverLabel } : {}),
      ...(approverTitle ? { approverTitle } : {}),
      ...(approverName ? { approverName } : {}),
      includeAckSignature: values.sigIncludeAck,
      ...(ackLabel ? { ackLabel } : {}),
      ...(ackTitle ? { ackTitle } : {}),
      ...(ackName ? { ackName } : {}),
    };
  };

  const signatureConfig = buildCandidateSignatureConfig();
  const isIzinSakitHrOnly =
    category === 'izin-sakit' && values.izinSakitApprovalMode === 'hr-only';
  const trimmedCcList = values.ccList.trim();
  const shouldIncludeTopLevelCcList =
    category !== 'surat-umum' &&
    category !== 'internal-memo' &&
    category !== 'surat-pemberitahuan' &&
    supportsCustomTembusan(category, isIzinSakitHrOnly) &&
    Boolean(trimmedCcList);

  const base = {
    category,
    employee,
    requestDate: effectiveRequestDate,
    issueCity: values.issueCity.trim(),
    ...(values.fontFamily ? { fontFamily: values.fontFamily } : {}),
    ...(shouldIncludeTopLevelCcList ? { ccList: trimmedCcList } : {}),
    ...(signatureConfig ? { signatureConfig } : {}),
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
          seqSeparator: values.letterNoSeqSeparator || undefined,
          codeSeparator: values.letterNoCodeSeparator || undefined,
          dateSeparator: values.letterNoDateSeparator || undefined,
          monthSeparator: values.letterNoMonthSeparator || undefined,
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
          ...(values.pkwtContractType === 'PKWTT' ? { contractType: 'PKWTT' as const } : {}),
          contractNumber: resolvedContractNumber,
          representativeName: formatContractPersonName(
            values.representativeName || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
          ),
          representativeTitle:
            values.representativeTitle || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle,
          startDate: values.startDate,
          endDate: values.pkwtContractType === 'PKWTT' ? '' : values.endDate,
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
          ...(values.employeeSignatureDataUrl.trim()
            ? {
                employeeSignatureDataUrl: values.employeeSignatureDataUrl.trim(),
                ...(values.employeeSignatureWidth > 0
                  ? { employeeSignatureWidth: values.employeeSignatureWidth }
                  : {}),
                ...(values.employeeSignatureHeight > 0
                  ? { employeeSignatureHeight: values.employeeSignatureHeight }
                  : {}),
              }
            : {}),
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
    case 'pb-pengakhiran':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          letterNumber: resolvedLetterNumber,
          effectiveDate: values.effectiveDate,
          joinDate: values.joinDate,
          terminationReasonText: values.terminationReasonText,
          compensationNote: values.compensationNote,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'risalah-bipartite':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          letterNumber: resolvedLetterNumber,
          effectiveDate: values.effectiveDate,
          joinDate: values.joinDate,
          terminationReasonText: values.terminationReasonText,
          meetingTime: values.meetingTime,
          meetingPlace: values.meetingPlace,
          meetingAgenda: values.meetingAgenda,
          companyOpinionNote: values.companyOpinionNote,
          workerOpinionNote: values.workerOpinionNote,
          finalAgreementNote: values.finalAgreementNote,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    case 'surat-pengunduran-diri':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          recipientTitle: values.recipientTitle,
          effectiveDate: values.effectiveDate,
          reason: values.reason,
          handoverNote: values.handoverNote,
          gratitudeNote: values.gratitudeNote,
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
    case 'surat-peringatan-hrga':
      return {
        ...base,
        details: {
          typeCode: values.typeCode || 'SP_1',
          letterNumber: resolvedLetterNumber,
          recipientNameOverride: values.recipientNameOverride,
          recipientNik: values.recipientNik,
          recipientSection: values.recipientSection,
          spLabelOverride: values.spLabelOverride,
          chronology: values.chronology,
          violationBasis: values.violationBasis,
          rulePreset: values.rulePreset,
          ruleReference: values.ruleReference,
          ruleQuote: values.ruleQuote,
          guidanceText: values.guidanceText,
          validityPeriod: values.validityPeriod || DEFAULT_SP_HRGA_VALIDITY_PERIOD,
          issuerName: formatContractPersonName(values.issuerName),
          issuerTitle: values.issuerTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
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
    case 'internal-memo':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          targetScope: values.broadcastTargetScope,
          letterNumber: resolvedLetterNumber,
          letterTitle: values.letterTitle,
          letterSubject: values.letterSubject,
          attachmentLabel: values.attachmentLabel,
          senderUnit: values.senderUnit,
          recipientName: values.recipientName,
          bodyContent: values.bodyContent,
          closingContent: values.closingContent,
          ccList: values.ccList,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: isBroadcastAllEmployees ? undefined : values.pkwtEmployeeSnapshot,
        },
      };
    case 'surat-pemberitahuan':
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          targetScope: values.broadcastTargetScope,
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
          employeeSnapshot: isBroadcastAllEmployees ? undefined : values.pkwtEmployeeSnapshot,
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
    case 'checklist-daily': {
      const rawStart = values.startDate.trim();
      const rawEnd = values.endDate.trim();
      const hasValidRange =
        isValidDateOnly(rawStart) &&
        isValidDateOnly(rawEnd) &&
        compareDateOnly(rawStart, rawEnd) <= 0;
      const periodMonth = isValidDateOnly(rawStart)
        ? rawStart.slice(0, 7)
        : values.dailyPeriodMonth.trim() || resolveDefaultPeriodMonth(effectiveRequestDate);
      const normalizedTasks = hasValidRange
        ? mergeDailyChecklistTasksForRange(values.dailyChecklistTasks, rawStart, rawEnd)
        : mergeDailyChecklistTasks(values.dailyChecklistTasks, 31);
      return {
        ...base,
        details: {
          typeCode: values.typeCode || 'CHECKLIST_DAILY_HRD',
          periodMonth,
          startDate: rawStart,
          endDate: rawEnd,
          includeSunday: values.dailyIncludeSunday,
          pdfOrientation: normalizeDailyChecklistOrientation(values.dailyPdfOrientation),
          tasks: normalizedTasks.map((item) => ({
            code: item.code,
            category: item.category?.trim() || 'Operasional HRD',
            label: item.label.trim(),
            checkedDays: item.checkedDays,
            ...(item.checkedDates ? { checkedDates: item.checkedDates } : {}),
            note: item.note?.trim() ?? '',
          })),
          notes: values.notes,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    }
    case 'notulensi': {
      return {
        ...base,
        details: {
          typeCode: values.typeCode || 'NOTULENSI_RAPAT',
          letterNumber: values.letterNumber,
          title: values.notulensiTitle,
          eventDate: values.eventDate || effectiveRequestDate,
          startTime: values.startTime,
          endTime: values.endTime,
          location: values.location,
          meetingMedia: values.notulensiMedia || 'Tatap Muka',
          departmentUnit: values.notulensiDepartmentUnit,
          chairperson: values.notulensiChairperson,
          referenceContext: values.notulensiReferenceContext,
          background: values.notulensiBackground,
          participants: sanitizeNotulensiParticipants(values.notulensiParticipants),
          discussionItems: sanitizeNotulensiDiscussions(values.notulensiDiscussions),
          summary: values.notulensiSummary,
          conclusion: values.notulensiConclusion,
          actionItems: sanitizeNotulensiActions(values.notulensiActionItems),
          attachmentNote: values.attachmentNote,
          showParticipantSignatures: values.notulensiShowParticipantSignatures,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    }
    case 'daily-report': {
      const isPeriod = values.typeCode === 'DAILY_REPORT_PERIODE';
      const normalizedEntries = mergeDailyReportEntries(values.dailyReportEntries).map(
        (item) => ({
          code: item.code,
          category: item.category?.trim() || 'Operasional HRD',
          label: item.label.trim(),
          status: item.status,
          detail: item.detail?.trim() ?? '',
          output: item.output?.trim() ?? '',
          obstacle: item.obstacle?.trim() ?? '',
          followUp: item.followUp?.trim() ?? '',
          evidenceNote: item.evidenceNote?.trim() ?? '',
          ...(typeof item.checkedCount === 'number'
            ? { checkedCount: item.checkedCount }
            : {}),
          ...(typeof item.totalTargetDays === 'number'
            ? { totalTargetDays: item.totalTargetDays }
            : {}),
          ...(Array.isArray(item.checkedDates) ? { checkedDates: item.checkedDates } : {}),
          ...(item.fromChecklist ? { fromChecklist: true } : {}),
        }),
      );
      return {
        ...base,
        details: {
          typeCode: values.typeCode || 'DAILY_REPORT_HARIAN',
          reportDate: values.dailyReportDate || effectiveRequestDate,
          startDate: isPeriod ? values.startDate : values.startDate || '',
          endDate: isPeriod ? values.endDate : values.endDate || '',
          sourceChecklistId: values.dailyReportSourceChecklistId,
          sourceChecklistNumber: values.dailyReportSourceChecklistNumber,
          sourceChecklistPeriod: values.dailyReportSourceChecklistPeriod,
          entries: normalizedEntries,
          summary: values.dailyReportSummary,
          obstaclesSummary: values.dailyReportObstacles,
          nextDayPlan: values.dailyReportNextDayPlan,
          attachmentNote: values.attachmentNote,
          representativeName: formatContractPersonName(values.representativeName),
          representativeTitle: values.representativeTitle,
          employeeSnapshot: values.pkwtEmployeeSnapshot,
        },
      };
    }
    case 'permohonan-cuti': {
      const normalizedFromList = normalizeSelectedLeaveDates(values.leaveDates ?? []);
      const effectiveDates =
        normalizedFromList.length > 0
          ? normalizedFromList
          : resolveEffectiveLeaveDates({
              startDate: values.startDate,
              endDate: values.endDate,
            });
      const resolvedStartDate =
        effectiveDates.length > 0 ? effectiveDates[0] : values.startDate.trim();
      const resolvedEndDate =
        effectiveDates.length > 0
          ? effectiveDates[effectiveDates.length - 1]
          : values.endDate.trim() || resolvedStartDate;
      const calendarDays =
        effectiveDates.length > 0
          ? effectiveDates.length
          : computeInclusiveCalendarDays(resolvedStartDate, resolvedEndDate);
      const dayUnit =
        values.typeCode === 'CUTI_TAHUNAN' ? 'hk' : values.leaveDayUnit || 'hk';
      const cleanAbsenceCode = values.leaveAbsenceCode.trim();
      const resolvedAbsenceCode =
        cleanAbsenceCode || (values.typeCode === 'CUTI_TAHUNAN' ? 'AL' : '');
      const cleanAttachmentNote = values.attachmentNote.trim();
      const validAttachments = (values.leaveAttachments ?? []).filter((att) =>
        Boolean(att.dataUrl && att.name),
      );
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          ...(resolvedAbsenceCode ? { absenceCode: resolvedAbsenceCode } : {}),
          startDate: resolvedStartDate,
          endDate: resolvedEndDate,
          ...(effectiveDates.length > 0 ? { leaveDates: effectiveDates } : {}),
          workingDays,
          dayUnit,
          ...(calendarDays > 0 ? { calendarDays } : {}),
          reason: values.reason,
          contactDuringAbsence: values.contactDuringAbsence,
          handoverTo: formatContractPersonName(values.handoverTo),
          handoverNotes: values.handoverNotes,
          leaveEntitlementYear:
            values.typeCode === 'CUTI_TAHUNAN' ? values.leaveEntitlementYear : '',
          leaveQuotaDays:
            values.typeCode === 'CUTI_TAHUNAN' ? values.leaveQuotaDays : '',
          leaveTakenDays:
            values.typeCode === 'CUTI_TAHUNAN' ? values.leaveTakenDays : '',
          leaveRemainingDays:
            values.typeCode === 'CUTI_TAHUNAN' ? values.leaveRemainingDays : '',
          supervisorName: formatContractPersonName(values.supervisorName),
          ...(cleanAttachmentNote ? { attachmentNote: cleanAttachmentNote } : {}),
          ...(validAttachments.length > 0 ? { attachments: validAttachments } : {}),
          ...(values.employeeSignatureDataUrl.trim()
            ? {
                employeeSignatureDataUrl: values.employeeSignatureDataUrl.trim(),
                employeeSignatureWidth:
                  values.employeeSignatureWidth > 0
                    ? values.employeeSignatureWidth
                    : undefined,
                employeeSignatureHeight:
                  values.employeeSignatureHeight > 0
                    ? values.employeeSignatureHeight
                    : undefined,
              }
            : {}),
        },
      };
    }
    case 'izin-masuk-terlambat': {
      const cleanAbsenceCode = values.leaveAbsenceCode.trim();
      const cleanScheduledStart = values.scheduledStartTime.trim();
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          ...(cleanAbsenceCode ? { absenceCode: cleanAbsenceCode } : {}),
          date: values.date,
          ...(cleanScheduledStart ? { scheduledStartTime: cleanScheduledStart } : {}),
          arrivalTime: values.arrivalTime,
          reason: values.reason,
          workContinuationPlan: values.workContinuationPlan,
          supervisorName: formatContractPersonName(values.supervisorName),
        },
      };
    }
    case 'izin-keluar': {
      const cleanAbsenceCode = values.leaveAbsenceCode.trim();
      const cleanScheduledEnd =
        values.typeCode === 'PULANG_AWAL' ? values.scheduledEndTime.trim() : '';
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          ...(cleanAbsenceCode ? { absenceCode: cleanAbsenceCode } : {}),
          date: values.date,
          ...(cleanScheduledEnd ? { scheduledEndTime: cleanScheduledEnd } : {}),
          startTime: values.startTime,
          endTime: values.endTime.trim(),
          durationMinutes,
          destination: values.destination,
          reason: values.reason,
          workContinuationPlan: values.workContinuationPlan,
          supervisorName: formatContractPersonName(values.supervisorName),
        },
      };
    }
    case 'izin-sakit': {
      const isHrOnly = values.izinSakitApprovalMode === 'hr-only';
      const blankHrOnly = isHrOnly && !options?.preserveHrOnlyEmployee;
      const cleanAbsenceCode = values.leaveAbsenceCode.trim();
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
                ...(cleanAbsenceCode ? { absenceCode: cleanAbsenceCode } : {}),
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
    case 'izin-tidak-masuk-kerja': {
      const cleanAbsenceCode = values.leaveAbsenceCode.trim() || 'FD';
      const normalizedFromList = normalizeSelectedLeaveDates(values.leaveDates ?? []);
      const effectiveDates =
        normalizedFromList.length > 0
          ? normalizedFromList
          : values.date.trim()
            ? normalizeSelectedLeaveDates([values.date.trim()])
            : resolveEffectiveLeaveDates({
                startDate: values.startDate,
                endDate: values.endDate,
              });
      const primaryDate =
        effectiveDates.length > 0 ? effectiveDates[0] : values.date.trim();
      const endDate =
        effectiveDates.length > 0
          ? effectiveDates[effectiveDates.length - 1]
          : values.endDate.trim() || primaryDate;
      const calendarDays =
        effectiveDates.length > 0
          ? effectiveDates.length
          : computeInclusiveCalendarDays(primaryDate, endDate);
      const validAttachments = (values.leaveAttachments ?? []).filter((att) =>
        Boolean(att.dataUrl && att.name),
      );
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          absenceCode: cleanAbsenceCode,
          dayUnit: values.leaveDayUnit === 'k' ? 'k' : 'hk',
          customReasonLabel: values.customReasonLabel,
          date: primaryDate,
          ...(primaryDate ? { startDate: primaryDate } : {}),
          ...(endDate ? { endDate } : {}),
          ...(effectiveDates.length > 0 ? { leaveDates: effectiveDates } : {}),
          ...(workingDays > 0 || effectiveDates.length > 0 ? { workingDays } : {}),
          ...(calendarDays > 0 ? { calendarDays } : {}),
          reason: values.reason,
          attachmentNote: values.attachmentNote,
          ...(validAttachments.length > 0 ? { attachments: validAttachments } : {}),
          contactDuringAbsence: values.contactDuringAbsence,
          handoverTo: formatContractPersonName(values.handoverTo),
          handoverNotes: values.handoverNotes,
          supervisorName: formatContractPersonName(values.supervisorName),
          ...(values.employeeSignatureDataUrl.trim()
            ? {
                employeeSignatureDataUrl: values.employeeSignatureDataUrl.trim(),
                employeeSignatureWidth:
                  values.employeeSignatureWidth > 0
                    ? values.employeeSignatureWidth
                    : undefined,
                employeeSignatureHeight:
                  values.employeeSignatureHeight > 0
                    ? values.employeeSignatureHeight
                    : undefined,
              }
            : {}),
        },
      };
    }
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
    case 'lupa-absen': {
      const normalizedEntries = values.lupaAbsenEntries
        .map((entry, idx) => ({
          id: entry.id || `row-${idx + 1}`,
          employeeName: entry.employeeName.trim(),
          checkInTime: entry.checkInTime?.trim() || undefined,
          checkOutTime: entry.checkOutTime?.trim() || undefined,
          shift: entry.shift?.trim() || undefined,
          keterangan: entry.keterangan?.trim() || undefined,
        }))
        .filter(
          (entry) =>
            entry.employeeName ||
            entry.checkInTime ||
            entry.checkOutTime ||
            entry.shift ||
            entry.keterangan,
        );
      const firstNamed = normalizedEntries.find((entry) => entry.employeeName);
      const lupaEmployee = employee.fullName.trim()
        ? employee
        : {
            fullName: firstNamed ? formatContractPersonName(firstNamed.employeeName) : '',
            employeeNumber: '',
            position: '',
            department: values.lupaAbsenDepartmentLabel.trim(),
          };
      return {
        ...base,
        employee: lupaEmployee,
        details: {
          typeCode: values.typeCode || 'LUPA_ABSEN_PULANG',
          date: values.date,
          companySubtitle: values.lupaAbsenCompanySubtitle.trim() || 'PT DEXTONE LEMINDO',
          departmentLabel: values.lupaAbsenDepartmentLabel.trim() || undefined,
          supervisorTitle: values.lupaAbsenSupervisorTitle.trim() || undefined,
          entries: normalizedEntries,
          actualInTime: values.actualInTime,
          actualOutTime: values.actualOutTime,
          witnessName: formatContractPersonName(values.witnessName),
          reason: values.reason,
        },
      };
    }
    case 'dispensasi-karyawan': {
      const isManual = values.typeCode === 'DISPENSASI_MANUAL';
      const isTerlambat = values.typeCode === 'DISPENSASI_TERLAMBAT_DATANG';
      const isPulangCepat = values.typeCode === 'DISPENSASI_PULANG_CEPAT';
      const cleanScheduledStart = isTerlambat ? values.scheduledStartTime.trim() : '';
      const cleanScheduledEnd = isPulangCepat ? values.scheduledEndTime.trim() : '';
      return {
        ...base,
        details: {
          typeCode: values.typeCode,
          date: values.date,
          ...(cleanScheduledStart ? { scheduledStartTime: cleanScheduledStart } : {}),
          ...(cleanScheduledEnd ? { scheduledEndTime: cleanScheduledEnd } : {}),
          actualInTime: values.actualInTime,
          actualOutTime: values.actualOutTime,
          ...(isManual && values.manualPresensiType.trim()
            ? { manualPresensiType: values.manualPresensiType }
            : {}),
          ...(!values.requestDate.trim()
            ? { blankDocumentDate: true }
            : {}),
          witnessName: formatContractPersonName(values.witnessName),
          attachmentNote: values.attachmentNote,
          ...(values.attachmentImageDataUrl.trim()
            ? {
                attachmentImageDataUrl: values.attachmentImageDataUrl.trim(),
                ...(values.attachmentImageWidth > 0
                  ? { attachmentImageWidth: values.attachmentImageWidth }
                  : {}),
                ...(values.attachmentImageHeight > 0
                  ? { attachmentImageHeight: values.attachmentImageHeight }
                  : {}),
              }
            : {}),
          ...(values.employeeSignatureDataUrl.trim()
            ? {
                employeeSignatureDataUrl: values.employeeSignatureDataUrl.trim(),
                ...(values.employeeSignatureWidth > 0
                  ? { employeeSignatureWidth: values.employeeSignatureWidth }
                  : {}),
                ...(values.employeeSignatureHeight > 0
                  ? { employeeSignatureHeight: values.employeeSignatureHeight }
                  : {}),
              }
            : {}),
          reason: values.reason,
        },
      };
    }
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
    issueCity?: string;
    fontFamily?: DocumentFontFamily;
    ccList?: string;
    signatureConfig?: DocumentSignatureConfig;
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
    issueCity: candidate.issueCity,
    ...(candidate.fontFamily ? { fontFamily: candidate.fontFamily } : {}),
    ...(candidate.ccList ? { ccList: candidate.ccList } : {}),
    ...(candidate.signatureConfig ? { signatureConfig: candidate.signatureConfig } : {}),
    status: candidate.status,
    createdAt: initialRecord?.createdAt ?? nowIso,
    updatedAt: nowIso,
    employee: candidate.employee,
    details,
  } as SubmissionRequest;
}
