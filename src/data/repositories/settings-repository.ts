import rawAppSettings from '../json/app-settings.json';
import rawCompanyHolidays from '../json/company-holidays.json';
import rawLeaveTypes from '../json/leave-types.json';
import rawSubmissionTypes from '../json/submission-types.json';
import { appSettingsSchema, type AppSettings } from '../schemas/app-settings-schema';
import {
  companyHolidaysSchema,
  type CompanyHolidays,
} from '../schemas/company-holiday-schema';
import { leaveTypeCatalogSchema, type LeaveType } from '../schemas/leave-type-schema';
import {
  submissionTypeCatalogSchema,
  type SubmissionCategory,
  type SubmissionCategoryCatalogItem,
} from '../schemas/submission-type-schema';
import type { AppSettingsRepository } from './repository-contracts';

let cachedSettings: AppSettings | null = null;
let cachedLeaveTypes: LeaveType[] | null = null;
let cachedSubmissionTypes: SubmissionCategoryCatalogItem[] | null = null;
let cachedHolidays: CompanyHolidays | null = null;

function loadValidatedSettings(): AppSettings {
  if (!cachedSettings) {
    cachedSettings = appSettingsSchema.parse(rawAppSettings);
  }
  return cachedSettings;
}

function loadValidatedLeaveTypes(): LeaveType[] {
  if (!cachedLeaveTypes) {
    cachedLeaveTypes = leaveTypeCatalogSchema.parse(rawLeaveTypes).items;
  }
  return cachedLeaveTypes;
}

function loadValidatedSubmissionTypes(): SubmissionCategoryCatalogItem[] {
  if (!cachedSubmissionTypes) {
    cachedSubmissionTypes = submissionTypeCatalogSchema.parse(rawSubmissionTypes).items;
  }
  return cachedSubmissionTypes;
}

function loadValidatedHolidays(): CompanyHolidays {
  if (!cachedHolidays) {
    cachedHolidays = companyHolidaysSchema.parse(rawCompanyHolidays);
  }
  return cachedHolidays;
}

export class JsonAppSettingsRepository implements AppSettingsRepository {
  async getSettings(): Promise<AppSettings> {
    return structuredClone(loadValidatedSettings());
  }

  async listLeaveTypes(options?: { activeOnly?: boolean }): Promise<LeaveType[]> {
    const items = loadValidatedLeaveTypes();
    const filtered = options?.activeOnly ? items.filter((item) => item.active) : items;
    return structuredClone(filtered);
  }

  async listSubmissionTypes(): Promise<SubmissionCategoryCatalogItem[]> {
    return structuredClone(loadValidatedSubmissionTypes());
  }

  async getSubmissionCategory(
    category: SubmissionCategory,
  ): Promise<SubmissionCategoryCatalogItem | null> {
    const match = loadValidatedSubmissionTypes().find((item) => item.category === category);
    return match ? structuredClone(match) : null;
  }

  async getCompanyHolidays(): Promise<CompanyHolidays> {
    return structuredClone(loadValidatedHolidays());
  }
}
