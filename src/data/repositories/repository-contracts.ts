import type { AppSettings } from '../schemas/app-settings-schema';
import type { CompanyHolidays } from '../schemas/company-holiday-schema';
import type { Department } from '../schemas/department-schema';
import type {
  CreateEmployeeInput,
  EmployeeRecord,
  UpdateEmployeeInput,
} from '../schemas/employee-schema';
import type { JobRole } from '../schemas/job-role-schema';
import type { KpiDefinition } from '../schemas/kpi-definition-schema';
import type {
  KpiGeneralConfig,
  KpiGeneralUpdateInput,
} from '../schemas/kpi-general-schema';
import type {
  CreateKpiRecordInput,
  KpiRecord,
  UpdateKpiRecordInput,
} from '../schemas/kpi-record-schema';
import type {
  CreateLeaveRequestInput,
  LeaveRequest,
  UpdateLeaveRequestInput,
} from '../schemas/leave-request-schema';
import type { LeaveType } from '../schemas/leave-type-schema';
import type { SopDocument, SopScope } from '../schemas/sop-document-schema';
import type {
  CreateSubmissionInput,
  SubmissionRequest,
  UpdateSubmissionInput,
} from '../schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../schemas/submission-type-schema';
import type {
  CreateLetterNumberRegisterInput,
  LetterBookId,
  LetterNumberRegisterEntry,
  UpdateLetterNumberRegisterInput,
} from '../schemas/letter-number-register-schema';

export type StorageErrorCode =
  | 'STORAGE_UNAVAILABLE'
  | 'MALFORMED_DATA'
  | 'VERSION_MISMATCH'
  | 'NOT_FOUND'
  | 'INVALID_STATUS'
  | 'VALIDATION_ERROR'
  | 'WRITE_FAILED';

export class StorageRepositoryError extends Error {
  readonly code: StorageErrorCode;
  readonly rawSnapshot?: string | null;

  constructor(code: StorageErrorCode, message: string, rawSnapshot?: string | null) {
    super(message);
    this.name = 'StorageRepositoryError';
    this.code = code;
    this.rawSnapshot = rawSnapshot;
  }
}

export interface AppSettingsRepository {
  getSettings(): Promise<AppSettings>;
  listLeaveTypes(options?: { activeOnly?: boolean }): Promise<LeaveType[]>;
  listSubmissionTypes(): Promise<SubmissionCategoryCatalogItem[]>;
  getSubmissionCategory(
    category: SubmissionCategory,
  ): Promise<SubmissionCategoryCatalogItem | null>;
  getCompanyHolidays(): Promise<CompanyHolidays>;
}

export interface DepartmentRepository {
  list(): Promise<Department[]>;
  getBySlug(slug: string): Promise<Department | null>;
  getByCode(code: string): Promise<Department | null>;
}

export interface SopRepository {
  list(): Promise<SopDocument[]>;
  listByScope(scope: SopScope): Promise<SopDocument[]>;
  listByDepartmentCode(departmentCode: string): Promise<SopDocument[]>;
  getBySlug(slug: string): Promise<SopDocument | null>;
  listCategories(scope?: SopScope): Promise<string[]>;
}

export interface JobRoleRepository {
  list(): Promise<JobRole[]>;
  listByDepartmentCode(departmentCode: string): Promise<JobRole[]>;
  getBySlug(slug: string): Promise<JobRole | null>;
  getByCode(code: string): Promise<JobRole | null>;
  listDepartments(): Promise<string[]>;
}

export interface KpiRepository {
  list(): Promise<KpiDefinition[]>;
  listByRoleCode(roleCode: string): Promise<KpiDefinition[]>;
  getByCode(code: string): Promise<KpiDefinition | null>;
}

export interface KpiGeneralRepository {
  getDefaults(): Promise<KpiGeneralConfig>;
  getConfig(): Promise<KpiGeneralConfig>;
  saveConfig(input: KpiGeneralUpdateInput): Promise<KpiGeneralConfig>;
  resetToDefaults(): Promise<KpiGeneralConfig>;
}

export interface KpiRecordExportBundle {
  schemaVersion: 1;
  exportedAt: string;
  source: 'local-browser-storage';
  items: KpiRecord[];
}

export interface KpiRecordRepository {
  list(): Promise<KpiRecord[]>;
  listByRoleCode(roleCode: string): Promise<KpiRecord[]>;
  getById(id: string): Promise<KpiRecord | null>;
  create(input: CreateKpiRecordInput): Promise<KpiRecord>;
  updateDraft(id: string, input: UpdateKpiRecordInput): Promise<KpiRecord>;
  deleteDraft(id: string): Promise<void>;
  exportAll(roleCode?: string): Promise<KpiRecordExportBundle>;
  inspectRawSnapshot(): string | null;
  clearCorruptedStorage(): Promise<void>;
}

export interface LeaveRequestExportBundle {
  schemaVersion: 1;
  exportedAt: string;
  source: 'local-browser-storage';
  items: LeaveRequest[];
}

export interface LeaveRequestRepository {
  list(): Promise<LeaveRequest[]>;
  getById(id: string): Promise<LeaveRequest | null>;
  create(input: CreateLeaveRequestInput): Promise<LeaveRequest>;
  updateDraft(id: string, input: UpdateLeaveRequestInput): Promise<LeaveRequest>;
  deleteDraft(id: string): Promise<void>;
  exportAll(): Promise<LeaveRequestExportBundle>;
  inspectRawSnapshot(): string | null;
  clearCorruptedStorage(): Promise<void>;
}

export interface SubmissionExportBundle {
  schemaVersion: 2 | 3;
  exportedAt: string;
  source: 'local-browser-storage';
  items: SubmissionRequest[];
}

export interface SubmissionRepository {
  list(): Promise<SubmissionRequest[]>;
  listByCategory(category: SubmissionCategory): Promise<SubmissionRequest[]>;
  getById(id: string): Promise<SubmissionRequest | null>;
  create(input: CreateSubmissionInput): Promise<SubmissionRequest>;
  updateDraft(id: string, input: UpdateSubmissionInput): Promise<SubmissionRequest>;
  deleteDraft(id: string): Promise<void>;
  exportAll(category?: SubmissionCategory): Promise<SubmissionExportBundle>;
  inspectRawSnapshot(): string | null;
  clearCorruptedStorage(): Promise<void>;
}

export interface EmployeeExportBundle {
  schemaVersion: 2 | 3 | 4;
  exportedAt: string;
  source: 'local-browser-storage';
  items: EmployeeRecord[];
}

export interface EmployeeRepository {
  list(): Promise<EmployeeRecord[]>;
  getById(id: string): Promise<EmployeeRecord | null>;
  create(input: CreateEmployeeInput): Promise<EmployeeRecord>;
  update(id: string, input: UpdateEmployeeInput): Promise<EmployeeRecord>;
  delete(id: string): Promise<void>;
  exportAll(): Promise<EmployeeExportBundle>;
  inspectRawSnapshot(): string | null;
  clearCorruptedStorage(): Promise<void>;
}

export interface LetterNumberRegisterExportBundle {
  schemaVersion: 1;
  exportedAt: string;
  source: 'local-browser-storage';
  items: LetterNumberRegisterEntry[];
}

export interface BulkCreateLetterNumberRegisterResult {
  created: LetterNumberRegisterEntry[];
  skippedDuplicates: number;
}

export interface LetterNumberRegisterRepository {
  list(): Promise<LetterNumberRegisterEntry[]>;
  listByCategory(category: SubmissionCategory): Promise<LetterNumberRegisterEntry[]>;
  listByBook?(book: LetterBookId): Promise<LetterNumberRegisterEntry[]>;
  getById(id: string): Promise<LetterNumberRegisterEntry | null>;
  create(input: CreateLetterNumberRegisterInput): Promise<LetterNumberRegisterEntry>;
  bulkCreate(
    inputs: readonly CreateLetterNumberRegisterInput[],
  ): Promise<BulkCreateLetterNumberRegisterResult>;
  update(
    id: string,
    input: UpdateLetterNumberRegisterInput,
  ): Promise<LetterNumberRegisterEntry>;
  delete(id: string): Promise<void>;
  exportAll(category?: SubmissionCategory): Promise<LetterNumberRegisterExportBundle>;
  inspectRawSnapshot(): string | null;
  clearCorruptedStorage(): Promise<void>;
}

export interface RepositoryRegistry {
  settings: AppSettingsRepository;
  departments: DepartmentRepository;
  sop: SopRepository;
  jobRoles: JobRoleRepository;
  kpi: KpiRepository;
  kpiGeneral: KpiGeneralRepository;
  kpiRecords: KpiRecordRepository;
  leaveRequests: LeaveRequestRepository;
  submissions: SubmissionRepository;
  employees: EmployeeRepository;
  letterNumberRegisters: LetterNumberRegisterRepository;
}
