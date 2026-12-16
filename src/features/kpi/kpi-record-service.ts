import type {
  KpiGeneralRepository,
  KpiRecordExportBundle,
  KpiRecordRepository,
} from '../../data/repositories/repository-contracts';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { KpiDefinition } from '../../data/schemas/kpi-definition-schema';
import type {
  KpiGeneralConfig,
  KpiGeneralUpdateInput,
} from '../../data/schemas/kpi-general-schema';
import type {
  CreateKpiRecordInput,
  KpiRecord,
  KpiRecordEntry,
  KpiRecordStatus,
  UpdateKpiRecordInput,
} from '../../data/schemas/kpi-record-schema';
import { getRepositories } from '../../data/services/repository-factory';
import { evaluateKpiRecord } from './kpi-calculator';

export interface KpiRecordFilterCriteria {
  query?: string;
  status?: KpiRecordStatus | '';
}

export function buildDefaultEntriesFromGeneralConfig(
  config: KpiGeneralConfig,
): KpiRecordEntry[] {
  if (config.generalSharePercent <= 0) {
    return [];
  }
  return config.items
    .filter((item) => item.active)
    .map((item) => ({
      code: item.code,
      title: item.title,
      unit: item.unit,
      direction: item.direction,
      frequency: item.frequency,
      weight: item.weight,
      dataSource: item.dataSource,
      targetValue: item.suggestedTarget,
      actualValue: null,
      ratingScore: null,
      notes: '',
    }));
}

export function buildDefaultEntriesFromRoleKpis(
  kpis: readonly KpiDefinition[],
): KpiRecordEntry[] {
  return kpis.map((item) => ({
    code: item.code,
    title: item.title,
    unit: item.unit,
    direction: item.direction,
    frequency: item.frequency,
    weight: item.weight,
    dataSource: item.dataSource,
    targetValue: item.suggestedTarget,
    actualValue: null,
    ratingScore: null,
    notes: '',
  }));
}

export function filterKpiRecords(
  records: readonly KpiRecord[],
  criteria: KpiRecordFilterCriteria,
): KpiRecord[] {
  const normalizedQuery = (criteria.query ?? '').trim().toLocaleLowerCase('id-ID');
  const statusFilter = criteria.status ?? '';

  return records.filter((record) => {
    if (statusFilter && record.status !== statusFilter) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    return [
      record.documentNumber,
      record.employee.fullName,
      record.employee.employeeNumber,
      record.employee.evaluatorName,
      record.period.periodLabel,
      record.roleTitle,
      record.summaryNotes,
    ].some((part) => part.toLocaleLowerCase('id-ID').includes(normalizedQuery));
  });
}

export function buildInitialRecordDraftValues(params: {
  role: JobRole;
  departmentCode: string;
  departmentName: string;
  roleKpis: readonly KpiDefinition[];
  generalConfig: KpiGeneralConfig;
  todayIso: string;
  defaultPeriodLabel: string;
  defaultEvaluatorName?: string;
  defaultEvaluatorTitle?: string;
}): CreateKpiRecordInput {
  const generalEntries = buildDefaultEntriesFromGeneralConfig(params.generalConfig);
  const effectiveGeneralShare =
    generalEntries.length > 0 ? params.generalConfig.generalSharePercent : 0;

  return {
    status: 'draft',
    inputMode: 'rating-scale',
    roleCode: params.role.code,
    roleSlug: params.role.slug,
    roleTitle: params.role.title,
    departmentCode: params.departmentCode,
    departmentName: params.departmentName,
    employee: {
      fullName: '',
      employeeNumber: '',
      evaluatorName: params.defaultEvaluatorName ?? '',
      evaluatorTitle: params.defaultEvaluatorTitle ?? '',
    },
    period: {
      periodType: 'monthly',
      periodLabel: params.defaultPeriodLabel,
      evaluationDate: params.todayIso,
    },
    composition: {
      generalSharePercent: effectiveGeneralShare,
      roleSharePercent: Math.round((100 - effectiveGeneralShare) * 100) / 100,
    },
    generalEntries,
    roleEntries: buildDefaultEntriesFromRoleKpis(params.roleKpis),
    summaryNotes: '',
  };
}

export function isRecordUsingRatingMode(
  record: Pick<CreateKpiRecordInput, 'inputMode'>,
): boolean {
  return record.inputMode === 'rating-scale' || record.inputMode === 'seekbar';
}

export function getRecordEvaluation(
  record: Pick<
    CreateKpiRecordInput,
    'generalEntries' | 'roleEntries' | 'composition' | 'inputMode'
  >,
) {
  return evaluateKpiRecord({
    generalEntries: record.generalEntries,
    roleEntries: record.roleEntries,
    generalSharePercent: record.composition.generalSharePercent,
    scoringMethod: isRecordUsingRatingMode(record) ? 'rating' : 'target-actual',
  });
}

export class KpiRecordService {
  private readonly generalRepository: KpiGeneralRepository;
  private readonly recordRepository: KpiRecordRepository;

  constructor(
    generalRepository: KpiGeneralRepository = getRepositories().kpiGeneral,
    recordRepository: KpiRecordRepository = getRepositories().kpiRecords,
  ) {
    this.generalRepository = generalRepository;
    this.recordRepository = recordRepository;
  }

  async getGeneralConfig(): Promise<KpiGeneralConfig> {
    return this.generalRepository.getConfig();
  }

  async getGeneralDefaults(): Promise<KpiGeneralConfig> {
    return this.generalRepository.getDefaults();
  }

  async saveGeneralConfig(input: KpiGeneralUpdateInput): Promise<KpiGeneralConfig> {
    return this.generalRepository.saveConfig(input);
  }

  async resetGeneralConfig(): Promise<KpiGeneralConfig> {
    return this.generalRepository.resetToDefaults();
  }

  async listRecordsByRole(roleCode: string): Promise<KpiRecord[]> {
    return this.recordRepository.listByRoleCode(roleCode);
  }

  async getRecordById(id: string): Promise<KpiRecord | null> {
    return this.recordRepository.getById(id);
  }

  async createRecord(input: CreateKpiRecordInput): Promise<KpiRecord> {
    return this.recordRepository.create(input);
  }

  async updateDraftRecord(id: string, input: UpdateKpiRecordInput): Promise<KpiRecord> {
    return this.recordRepository.updateDraft(id, input);
  }

  async deleteDraftRecord(id: string): Promise<void> {
    return this.recordRepository.deleteDraft(id);
  }

  async exportBackup(roleCode?: string): Promise<KpiRecordExportBundle> {
    return this.recordRepository.exportAll(roleCode);
  }

  inspectRawSnapshot(): string | null {
    return this.recordRepository.inspectRawSnapshot();
  }

  async clearCorruptedStorage(): Promise<void> {
    return this.recordRepository.clearCorruptedStorage();
  }
}

export const kpiRecordService = new KpiRecordService();
