import type {
  EmployeeRepository,
  KpiGeneralRepository,
  KpiRecordRepository,
  LeaveRequestRepository,
  LetterNumberRegisterRepository,
  RepositoryRegistry,
} from '../repositories/repository-contracts';
import type { SubmissionRepository } from '../repositories/repository-contracts';
import type { EnqueueSyncMutationInput, SyncOutboxEntry } from './offline-sync-types';

export interface SyncMutationRecorder {
  enqueueMutation(input: EnqueueSyncMutationInput): Promise<SyncOutboxEntry>;
  enqueueMutations(
    inputs: readonly EnqueueSyncMutationInput[],
  ): Promise<SyncOutboxEntry[]>;
}

function wrapEmployeeRepository(
  inner: EmployeeRepository,
  recorder: SyncMutationRecorder,
): EmployeeRepository {
  return {
    list: () => inner.list(),
    getById: (id) => inner.getById(id),
    async create(input) {
      const created = await inner.create(input);
      await recorder.enqueueMutation({
        entityType: 'employees',
        entityId: created.id,
        operation: 'upsert',
        payload: created,
        localUpdatedAt: created.updatedAt,
      });
      return created;
    },
    async update(id, input) {
      const updated = await inner.update(id, input);
      await recorder.enqueueMutation({
        entityType: 'employees',
        entityId: updated.id,
        operation: 'upsert',
        payload: updated,
        localUpdatedAt: updated.updatedAt,
      });
      return updated;
    },
    async delete(id) {
      await inner.delete(id);
      await recorder.enqueueMutation({
        entityType: 'employees',
        entityId: id,
        operation: 'delete',
        payload: null,
      });
    },
    exportAll: () => inner.exportAll(),
    inspectRawSnapshot: () => inner.inspectRawSnapshot(),
    clearCorruptedStorage: () => inner.clearCorruptedStorage(),
  };
}

function wrapSubmissionRepository(
  inner: SubmissionRepository,
  recorder: SyncMutationRecorder,
): SubmissionRepository {
  return {
    list: () => inner.list(),
    listByCategory: (category) => inner.listByCategory(category),
    getById: (id) => inner.getById(id),
    async create(input) {
      const created = await inner.create(input);
      await recorder.enqueueMutation({
        entityType: 'submissions',
        entityId: created.id,
        operation: 'upsert',
        payload: created,
        localUpdatedAt: created.updatedAt,
      });
      return created;
    },
    async updateDraft(id, input) {
      const updated = await inner.updateDraft(id, input);
      await recorder.enqueueMutation({
        entityType: 'submissions',
        entityId: updated.id,
        operation: 'upsert',
        payload: updated,
        localUpdatedAt: updated.updatedAt,
      });
      return updated;
    },
    async deleteDraft(id) {
      await inner.deleteDraft(id);
      await recorder.enqueueMutation({
        entityType: 'submissions',
        entityId: id,
        operation: 'delete',
        payload: null,
      });
    },
    exportAll: (category) => inner.exportAll(category),
    inspectRawSnapshot: () => inner.inspectRawSnapshot(),
    clearCorruptedStorage: () => inner.clearCorruptedStorage(),
  };
}

function wrapKpiRecordRepository(
  inner: KpiRecordRepository,
  recorder: SyncMutationRecorder,
): KpiRecordRepository {
  return {
    list: () => inner.list(),
    listByRoleCode: (roleCode) => inner.listByRoleCode(roleCode),
    getById: (id) => inner.getById(id),
    async create(input) {
      const created = await inner.create(input);
      await recorder.enqueueMutation({
        entityType: 'kpiRecords',
        entityId: created.id,
        operation: 'upsert',
        payload: created,
        localUpdatedAt: created.updatedAt,
      });
      return created;
    },
    async updateDraft(id, input) {
      const updated = await inner.updateDraft(id, input);
      await recorder.enqueueMutation({
        entityType: 'kpiRecords',
        entityId: updated.id,
        operation: 'upsert',
        payload: updated,
        localUpdatedAt: updated.updatedAt,
      });
      return updated;
    },
    async deleteDraft(id) {
      await inner.deleteDraft(id);
      await recorder.enqueueMutation({
        entityType: 'kpiRecords',
        entityId: id,
        operation: 'delete',
        payload: null,
      });
    },
    exportAll: (roleCode) => inner.exportAll(roleCode),
    inspectRawSnapshot: () => inner.inspectRawSnapshot(),
    clearCorruptedStorage: () => inner.clearCorruptedStorage(),
  };
}

function wrapKpiGeneralRepository(
  inner: KpiGeneralRepository,
  recorder: SyncMutationRecorder,
): KpiGeneralRepository {
  return {
    getDefaults: () => inner.getDefaults(),
    getConfig: () => inner.getConfig(),
    async saveConfig(input) {
      const saved = await inner.saveConfig(input);
      await recorder.enqueueMutation({
        entityType: 'kpiGeneral',
        entityId: 'default',
        operation: 'upsert',
        payload: saved,
        localUpdatedAt: saved.updatedAt ?? undefined,
      });
      return saved;
    },
    async resetToDefaults() {
      const defaults = await inner.resetToDefaults();
      await recorder.enqueueMutation({
        entityType: 'kpiGeneral',
        entityId: 'default',
        operation: 'delete',
        payload: null,
      });
      return defaults;
    },
  };
}

function wrapLeaveRequestRepository(
  inner: LeaveRequestRepository,
  recorder: SyncMutationRecorder,
): LeaveRequestRepository {
  return {
    list: () => inner.list(),
    getById: (id) => inner.getById(id),
    async create(input) {
      const created = await inner.create(input);
      await recorder.enqueueMutation({
        entityType: 'leaveRequests',
        entityId: created.id,
        operation: 'upsert',
        payload: created,
        localUpdatedAt: created.updatedAt,
      });
      return created;
    },
    async updateDraft(id, input) {
      const updated = await inner.updateDraft(id, input);
      await recorder.enqueueMutation({
        entityType: 'leaveRequests',
        entityId: updated.id,
        operation: 'upsert',
        payload: updated,
        localUpdatedAt: updated.updatedAt,
      });
      return updated;
    },
    async deleteDraft(id) {
      await inner.deleteDraft(id);
      await recorder.enqueueMutation({
        entityType: 'leaveRequests',
        entityId: id,
        operation: 'delete',
        payload: null,
      });
    },
    exportAll: () => inner.exportAll(),
    inspectRawSnapshot: () => inner.inspectRawSnapshot(),
    clearCorruptedStorage: () => inner.clearCorruptedStorage(),
  };
}

function wrapLetterNumberRegisterRepository(
  inner: LetterNumberRegisterRepository,
  recorder: SyncMutationRecorder,
): LetterNumberRegisterRepository {
  return {
    list: () => inner.list(),
    listByCategory: (category) => inner.listByCategory(category),
    listByBook: inner.listByBook ? (book) => inner.listByBook!(book) : undefined,
    getById: (id) => inner.getById(id),
    async create(input) {
      const created = await inner.create(input);
      await recorder.enqueueMutation({
        entityType: 'letterNumberRegisters',
        entityId: created.id,
        operation: 'upsert',
        payload: created,
        localUpdatedAt: created.updatedAt,
      });
      return created;
    },
    async bulkCreate(inputs) {
      const result = await inner.bulkCreate(inputs);
      if (result.created.length > 0) {
        await recorder.enqueueMutations(
          result.created.map((entry) => ({
            entityType: 'letterNumberRegisters' as const,
            entityId: entry.id,
            operation: 'upsert' as const,
            payload: entry,
            localUpdatedAt: entry.updatedAt,
          })),
        );
      }
      return result;
    },
    async update(id, input) {
      const updated = await inner.update(id, input);
      await recorder.enqueueMutation({
        entityType: 'letterNumberRegisters',
        entityId: updated.id,
        operation: 'upsert',
        payload: updated,
        localUpdatedAt: updated.updatedAt,
      });
      return updated;
    },
    async delete(id) {
      await inner.delete(id);
      await recorder.enqueueMutation({
        entityType: 'letterNumberRegisters',
        entityId: id,
        operation: 'delete',
        payload: null,
      });
    },
    exportAll: (category) => inner.exportAll(category),
    inspectRawSnapshot: () => inner.inspectRawSnapshot(),
    clearCorruptedStorage: () => inner.clearCorruptedStorage(),
  };
}

export function wrapRepositoriesWithOfflineSync(
  registry: RepositoryRegistry,
  recorder: SyncMutationRecorder,
): RepositoryRegistry {
  return {
    settings: registry.settings,
    departments: registry.departments,
    sop: registry.sop,
    jobRoles: registry.jobRoles,
    kpi: registry.kpi,
    kpiGeneral: wrapKpiGeneralRepository(registry.kpiGeneral, recorder),
    kpiRecords: wrapKpiRecordRepository(registry.kpiRecords, recorder),
    leaveRequests: wrapLeaveRequestRepository(registry.leaveRequests, recorder),
    submissions: wrapSubmissionRepository(registry.submissions, recorder),
    employees: wrapEmployeeRepository(registry.employees, recorder),
    letterNumberRegisters: wrapLetterNumberRegisterRepository(
      registry.letterNumberRegisters,
      recorder,
    ),
  };
}
