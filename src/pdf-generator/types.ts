import type {
  AttendanceNoteItem,
  AttendanceRecapEntry,
} from '../data/schemas/attendance-recap-schema';
import type { DocumentFontFamily } from '../data/schemas/document-detail-schemas';
import type { EmployeeRecord } from '../data/schemas/employee-schema';
import type { JobRole } from '../data/schemas/job-role-schema';
import type { KpiGeneralConfig } from '../data/schemas/kpi-general-schema';
import type { CreateKpiRecordInput } from '../data/schemas/kpi-record-schema';
import type {
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../data/schemas/letter-number-register-schema';
import type { SopDocument } from '../data/schemas/sop-document-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../data/schemas/submission-type-schema';
import type { LetterNumberFormatSettings } from '../features/documents/letter-number-format-settings';
import type { CombinedLetterNumberItem } from '../features/documents/letter-number-register-service';
import type { KpiRoleScorecardDetail } from '../features/kpi/kpi-service';

export interface SubmissionDocumentPdfPayload {
  kind: 'submission-document';
  request: SubmissionRequest;
  categoryCatalog: SubmissionCategoryCatalogItem;
  companyName: string;
  subtypeLabel: string;
  requiresAttachment?: boolean;
  workWeek?: readonly number[];
  holidays?: readonly string[];
  workWeekSummary: string;
  employeeRecord?: EmployeeRecord | null;
  representativeRecord?: EmployeeRecord | null;
  supervisorName?: string | null;
  supervisorPosition?: string | null;
  employees?: readonly EmployeeRecord[];
  jobRoles?: readonly JobRole[];
  fontFamily?: DocumentFontFamily;
}

export interface KpiRecordPdfPayload {
  kind: 'kpi-record';
  record: CreateKpiRecordInput;
  companyName: string;
  fontFamily?: DocumentFontFamily;
}

export interface SopDocumentPdfPayload {
  kind: 'sop-document';
  document: SopDocument;
  companyName: string;
  fontFamily?: DocumentFontFamily;
}

export interface JobDeskPdfPayload {
  kind: 'job-desk';
  role: JobRole;
  companyName: string;
  supervisorTitle?: string | null;
  subordinateTitles?: readonly string[];
  fontFamily?: DocumentFontFamily;
}

export interface KpiScorecardPdfPayload {
  kind: 'kpi-scorecard';
  scorecard: KpiRoleScorecardDetail;
  generalConfig?: KpiGeneralConfig | null;
  companyName: string;
  fontFamily?: DocumentFontFamily;
}

export interface LetterRegisterPdfPayload {
  kind: 'letter-register';
  companyName: string;
  scope: 'active' | 'all';
  activeBook: LetterBookId;
  viewMode: 'register' | 'combined';
  registerEntries?: readonly LetterNumberRegisterEntry[];
  combinedItems?: readonly CombinedLetterNumberItem[];
  categoryLabelMap?: ReadonlyMap<SubmissionCategory, string>;
  formatSettings?: LetterNumberFormatSettings;
  activeFilterLabel?: string;
  printedDateIso?: string;
  fontFamily?: DocumentFontFamily;
}

export interface AttendanceRecapPdfPayload {
  kind: 'attendance-recap';
  companyName: string;
  date: string;
  entries: readonly AttendanceRecapEntry[];
  generalNotes: string;
  noteItems?: readonly AttendanceNoteItem[];
  totalActiveEmployees?: number;
  printedDateIso?: string;
  fontFamily?: DocumentFontFamily;
}

export type PdfPrintablePayload =
  | SubmissionDocumentPdfPayload
  | KpiRecordPdfPayload
  | SopDocumentPdfPayload
  | JobDeskPdfPayload
  | KpiScorecardPdfPayload
  | LetterRegisterPdfPayload
  | AttendanceRecapPdfPayload;

export interface BatchDocumentPdfPayload {
  kind: 'batch-documents';
  requests: readonly SubmissionRequest[];
  categoryCatalog: SubmissionCategoryCatalogItem;
  companyName: string;
  workWeekSummary: string;
  employees?: readonly EmployeeRecord[];
  jobRoles?: readonly JobRole[];
  filename?: string;
  title?: string;
  fontFamily?: DocumentFontFamily;
}

export interface ExternalPdfSource {
  kind: 'external-pdf';
  url: string;
  title: string;
  filename?: string;
  fetchOptions?: PdfResourceFetchOptions;
}

export type PdfViewerSource =
  | PdfPrintablePayload
  | BatchDocumentPdfPayload
  | ExternalPdfSource;

export interface GeneratedPdfDocument {
  bytes: Uint8Array;
  blob: Blob;
  filename: string;
  mimeType: 'application/pdf';
  pageCount: number;
  title: string;
}

export interface PdfCorsConfig {
  allowedOrigins?: readonly string[];
  allowCredentials?: boolean;
  allowedMethods?: readonly string[];
  allowedHeaders?: readonly string[];
  exposedHeaders?: readonly string[];
  maxAgeSeconds?: number;
}

export type PdfCorsHeaders = Record<string, string>;

export interface PdfPreflightResult {
  allowed: boolean;
  status: number;
  headers: PdfCorsHeaders;
}

export interface PdfResourceFetchOptions {
  allowedOrigins?: readonly string[];
  timeoutMs?: number;
  maxBytes?: number;
  expectedMimePrefixes?: readonly string[];
  verifyPdfSignature?: boolean;
}

export interface PdfResourceFetchResult {
  bytes: Uint8Array;
  contentType: string;
  url: string;
}
