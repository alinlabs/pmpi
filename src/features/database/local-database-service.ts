import { loadDefaultJsonEmployees } from '../../data/json/database-karyawan-seed';
import {
  DEFAULT_EMPLOYEES_SEED_TAG,
  INDEXED_EMPLOYEES_META_KEY,
} from '../../data/repositories/indexed-db-employee-repository';
import {
  INDEXED_KPI_GENERAL_META_KEY,
  INDEXED_KPI_GENERAL_RECORD_KEY,
} from '../../data/repositories/indexed-db-kpi-general-repository';
import { INDEXED_KPI_RECORDS_META_KEY } from '../../data/repositories/indexed-db-kpi-record-repository';
import { INDEXED_LEAVE_REQUESTS_META_KEY } from '../../data/repositories/indexed-db-leave-request-repository';
import { INDEXED_LETTER_NUMBER_REGISTERS_META_KEY } from '../../data/repositories/indexed-db-letter-number-register-repository';
import { INDEXED_SUBMISSIONS_META_KEY } from '../../data/repositories/indexed-db-submission-repository';
import {
  CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
  EMPLOYEES_STORAGE_KEY,
  EMPLOYEES_STORAGE_META_KEY,
} from '../../data/repositories/local-storage-employee-repository';
import {
  CURRENT_KPI_GENERAL_SCHEMA_VERSION,
  KPI_GENERAL_CONFIG_STORAGE_KEY,
} from '../../data/repositories/local-storage-kpi-general-repository';
import {
  CURRENT_KPI_RECORD_SCHEMA_VERSION,
  KPI_RECORDS_STORAGE_KEY,
  KPI_RECORDS_STORAGE_META_KEY,
} from '../../data/repositories/local-storage-kpi-record-repository';
import {
  CURRENT_STORAGE_SCHEMA_VERSION as CURRENT_LEAVE_SCHEMA_VERSION,
  LEAVE_REQUESTS_STORAGE_KEY,
  STORAGE_META_KEY as LEAVE_REQUESTS_STORAGE_META_KEY,
} from '../../data/repositories/local-storage-leave-request-repository';
import {
  CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION,
  LETTER_NUMBER_REGISTER_STORAGE_KEY,
  LETTER_NUMBER_REGISTER_STORAGE_META_KEY,
} from '../../data/repositories/local-storage-letter-number-register-repository';
import {
  CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
  SUBMISSIONS_STORAGE_KEY,
  SUBMISSIONS_STORAGE_META_KEY,
} from '../../data/repositories/local-storage-submission-repository';
import type { RepositoryRegistry } from '../../data/repositories/repository-contracts';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { KpiGeneralConfig } from '../../data/schemas/kpi-general-schema';
import type { LetterNumberRegisterEntry } from '../../data/schemas/letter-number-register-schema';
import { getRepositories } from '../../data/services/repository-factory';
import { offlineSyncCoordinator } from '../../data/sync/offline-sync-engine';
import type { SyncMutationRecorder } from '../../data/sync/synced-repositories';
import type { EnqueueSyncMutationInput } from '../../data/sync/offline-sync-types';
import {
  LOCAL_DB_STORES,
  resolveBrowserIndexedDb,
  type LocalDatabaseDriver,
} from '../../lib/indexed-db';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  mergeDocumentLikeRecords,
  mergeEmployeeRecords,
  mergeLetterNumberRegisters,
  serializeEmployeesCsv,
  serializeFullDatabaseCsv,
  type DatabaseImportMode,
  type FullDatabaseBackupBundle,
  type ParsedDatabaseImport,
} from './database-transfer';

export interface DatabaseOverview {
  storageEngine: 'indexeddb' | 'localstorage';
  employeesCount: number;
  submissionsCount: number;
  kpiRecordsCount: number;
  leaveRequestsCount: number;
  letterNumberRegistersCount: number;
  kpiGeneralUpdatedAt: string | null;
}

export interface ExportFilePayload {
  filename: string;
  content: string;
  mimeType: string;
  recordCount: number;
}

export interface ImportExecutionResult {
  formatLabel: string;
  mode: DatabaseImportMode;
  employeesAdded: number;
  employeesUpdated: number;
  submissionsAdded: number;
  submissionsUpdated: number;
  kpiRecordsAdded: number;
  kpiRecordsUpdated: number;
  leaveRequestsAdded: number;
  leaveRequestsUpdated: number;
  letterNumberRegistersAdded: number;
  letterNumberRegistersUpdated: number;
  kpiGeneralUpdated: boolean;
  warnings: string[];
}

export interface LocalDatabaseServiceDeps {
  db?: LocalDatabaseDriver | null;
  legacyStorage?: StorageLike | null;
  repositories?: RepositoryRegistry;
  syncCoordinator?: SyncMutationRecorder | null;
  now?: () => Date;
}

export function createLocalDatabaseService(deps: LocalDatabaseServiceDeps = {}) {
  const resolveDb = () =>
    deps.db === undefined ? resolveBrowserIndexedDb() : deps.db;
  const resolveStorage = () =>
    deps.legacyStorage === undefined
      ? resolveBrowserLocalStorage()
      : deps.legacyStorage;
  const resolveRepos = () => deps.repositories ?? getRepositories();
  const resolveSync = () =>
    deps.syncCoordinator !== undefined
      ? deps.syncCoordinator
      : deps.repositories
        ? null
        : offlineSyncCoordinator;
  const now = deps.now ?? (() => new Date());

  async function getOverview(): Promise<DatabaseOverview> {
    const repos = resolveRepos();
    const db = resolveDb();
    const [
      employees,
      submissions,
      kpiRecords,
      leaveRequests,
      letterNumberRegisters,
      kpiGeneral,
    ] = await Promise.all([
      repos.employees.list(),
      repos.submissions.list(),
      repos.kpiRecords.list(),
      repos.leaveRequests.list(),
      repos.letterNumberRegisters.list(),
      repos.kpiGeneral.getConfig(),
    ]);

    return {
      storageEngine: db ? 'indexeddb' : 'localstorage',
      employeesCount: employees.length,
      submissionsCount: submissions.length,
      kpiRecordsCount: kpiRecords.length,
      leaveRequestsCount: leaveRequests.length,
      letterNumberRegistersCount: letterNumberRegisters.length,
      kpiGeneralUpdatedAt: kpiGeneral.updatedAt ?? null,
    };
  }

  async function exportFullBundle(): Promise<FullDatabaseBackupBundle> {
    const repos = resolveRepos();
    const [
      employees,
      submissions,
      kpiRecords,
      leaveRequests,
      letterNumberRegisters,
      kpiGeneral,
    ] = await Promise.all([
      repos.employees.list(),
      repos.submissions.list(),
      repos.kpiRecords.list(),
      repos.leaveRequests.list(),
      repos.letterNumberRegisters.list(),
      repos.kpiGeneral.getConfig(),
    ]);

    return {
      format: 'my-pmpi-full-backup',
      schemaVersion: 1,
      exportedAt: now().toISOString(),
      source: 'local-browser-storage',
      stores: {
        employees,
        submissions,
        kpiRecords,
        kpiGeneral,
        leaveRequests,
        letterNumberRegisters,
      },
    };
  }

  async function exportEmployeesJson(): Promise<ExportFilePayload> {
    const bundle = await resolveRepos().employees.exportAll();
    const dateTag = bundle.exportedAt.slice(0, 10);
    return {
      filename: `my-pmpi-database-karyawan-${dateTag}.json`,
      content: JSON.stringify(bundle, null, 2),
      mimeType: 'application/json;charset=utf-8',
      recordCount: bundle.items.length,
    };
  }

  async function exportEmployeesCsv(): Promise<ExportFilePayload> {
    const employees = await resolveRepos().employees.list();
    const dateTag = now().toISOString().slice(0, 10);
    return {
      filename: `my-pmpi-database-karyawan-${dateTag}.csv`,
      content: serializeEmployeesCsv(employees),
      mimeType: 'text/csv;charset=utf-8',
      recordCount: employees.length,
    };
  }

  async function exportFullJson(): Promise<ExportFilePayload> {
    const bundle = await exportFullBundle();
    const dateTag = bundle.exportedAt.slice(0, 10);
    const totalCount =
      bundle.stores.employees.length +
      bundle.stores.submissions.length +
      bundle.stores.kpiRecords.length +
      bundle.stores.leaveRequests.length +
      bundle.stores.letterNumberRegisters.length +
      (bundle.stores.kpiGeneral ? 1 : 0);

    return {
      filename: `my-pmpi-database-menyeluruh-${dateTag}.json`,
      content: JSON.stringify(bundle, null, 2),
      mimeType: 'application/json;charset=utf-8',
      recordCount: totalCount,
    };
  }

  async function exportFullCsv(): Promise<ExportFilePayload> {
    const bundle = await exportFullBundle();
    const dateTag = bundle.exportedAt.slice(0, 10);
    const totalCount =
      bundle.stores.employees.length +
      bundle.stores.submissions.length +
      bundle.stores.kpiRecords.length +
      bundle.stores.leaveRequests.length +
      bundle.stores.letterNumberRegisters.length +
      (bundle.stores.kpiGeneral ? 1 : 0);

    return {
      filename: `my-pmpi-database-menyeluruh-${dateTag}.csv`,
      content: serializeFullDatabaseCsv(bundle),
      mimeType: 'text/csv;charset=utf-8',
      recordCount: totalCount,
    };
  }

  async function writeEmployeesStore(
    records: readonly EmployeeRecord[],
    timestamp: string,
  ): Promise<void> {
    const db = resolveDb();
    if (db) {
      await db.replaceAllWithMeta(LOCAL_DB_STORES.employees, records, {
        key: INDEXED_EMPLOYEES_META_KEY,
        schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
        updatedAt: timestamp,
        recordCount: records.length,
        seedTag: DEFAULT_EMPLOYEES_SEED_TAG,
      });
      return;
    }

    const storage = resolveStorage();
    if (!storage) {
      throw new Error('Penyimpanan lokal browser tidak tersedia.');
    }
    storage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(records));
    storage.setItem(
      EMPLOYEES_STORAGE_META_KEY,
      JSON.stringify({
        schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
        updatedAt: timestamp,
        recordCount: records.length,
      }),
    );
  }

  async function applyImport(
    parsed: ParsedDatabaseImport,
    mode: DatabaseImportMode,
  ): Promise<ImportExecutionResult> {
    const repos = resolveRepos();
    const db = resolveDb();
    const storage = resolveStorage();
    const timestamp = now().toISOString();

    const result: ImportExecutionResult = {
      formatLabel: parsed.formatLabel,
      mode,
      employeesAdded: 0,
      employeesUpdated: 0,
      submissionsAdded: 0,
      submissionsUpdated: 0,
      kpiRecordsAdded: 0,
      kpiRecordsUpdated: 0,
      leaveRequestsAdded: 0,
      leaveRequestsUpdated: 0,
      letterNumberRegistersAdded: 0,
      letterNumberRegistersUpdated: 0,
      kpiGeneralUpdated: false,
      warnings: [...parsed.warnings],
    };

    // 1. Prepare all merges BEFORE writing so validation errors abort cleanly
    let nextEmployees: EmployeeRecord[] | null = null;
    if (parsed.hasEmployees) {
      const existingEmployees = await repos.employees.list();
      const merged = mergeEmployeeRecords(
        existingEmployees,
        parsed.stores.employees,
        mode,
        timestamp,
      );
      nextEmployees = merged.nextRecords;
      result.employeesAdded = merged.addedCount;
      result.employeesUpdated = merged.updatedCount;
    }

    let nextSubmissions = null;
    if (parsed.hasSubmissions) {
      const existingSubs = await repos.submissions.list();
      const merged = mergeDocumentLikeRecords(
        existingSubs,
        parsed.stores.submissions,
        mode,
      );
      nextSubmissions = merged.nextRecords;
      result.submissionsAdded = merged.addedCount;
      result.submissionsUpdated = merged.updatedCount;
    }

    let nextKpiRecords = null;
    if (parsed.hasKpiRecords) {
      const existingKpi = await repos.kpiRecords.list();
      const merged = mergeDocumentLikeRecords(
        existingKpi,
        parsed.stores.kpiRecords,
        mode,
      );
      nextKpiRecords = merged.nextRecords;
      result.kpiRecordsAdded = merged.addedCount;
      result.kpiRecordsUpdated = merged.updatedCount;
    }

    let nextLeaveRequests = null;
    if (parsed.hasLeaveRequests) {
      const existingLeave = await repos.leaveRequests.list();
      const merged = mergeDocumentLikeRecords(
        existingLeave,
        parsed.stores.leaveRequests,
        mode,
      );
      nextLeaveRequests = merged.nextRecords;
      result.leaveRequestsAdded = merged.addedCount;
      result.leaveRequestsUpdated = merged.updatedCount;
    }

    let nextLetterNumberRegisters: LetterNumberRegisterEntry[] | null = null;
    if (parsed.hasLetterNumberRegisters) {
      const existingRegisters = await repos.letterNumberRegisters.list();
      const merged = mergeLetterNumberRegisters(
        existingRegisters,
        parsed.stores.letterNumberRegisters,
        mode,
      );
      nextLetterNumberRegisters = merged.nextRecords;
      result.letterNumberRegistersAdded = merged.addedCount;
      result.letterNumberRegistersUpdated = merged.updatedCount;
    }

    const nextKpiGeneral: KpiGeneralConfig | null = parsed.hasKpiGeneral
      ? parsed.stores.kpiGeneral
      : null;

    // 2. Commit writes to IndexedDB or LocalStorage fallback
    if (nextEmployees !== null) {
      await writeEmployeesStore(nextEmployees, timestamp);
    }

    if (nextSubmissions !== null) {
      if (db) {
        await db.replaceAllWithMeta(LOCAL_DB_STORES.submissions, nextSubmissions, {
          key: INDEXED_SUBMISSIONS_META_KEY,
          schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
          updatedAt: timestamp,
          recordCount: nextSubmissions.length,
        });
      } else if (storage) {
        storage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify(nextSubmissions));
        storage.setItem(
          SUBMISSIONS_STORAGE_META_KEY,
          JSON.stringify({
            schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
            updatedAt: timestamp,
            recordCount: nextSubmissions.length,
          }),
        );
      }
    }

    if (nextKpiRecords !== null) {
      if (db) {
        await db.replaceAllWithMeta(LOCAL_DB_STORES.kpiRecords, nextKpiRecords, {
          key: INDEXED_KPI_RECORDS_META_KEY,
          schemaVersion: CURRENT_KPI_RECORD_SCHEMA_VERSION,
          updatedAt: timestamp,
          recordCount: nextKpiRecords.length,
        });
      } else if (storage) {
        storage.setItem(KPI_RECORDS_STORAGE_KEY, JSON.stringify(nextKpiRecords));
        storage.setItem(
          KPI_RECORDS_STORAGE_META_KEY,
          JSON.stringify({
            schemaVersion: CURRENT_KPI_RECORD_SCHEMA_VERSION,
            updatedAt: timestamp,
            recordCount: nextKpiRecords.length,
          }),
        );
      }
    }

    if (nextLeaveRequests !== null) {
      if (db) {
        await db.replaceAllWithMeta(LOCAL_DB_STORES.leaveRequests, nextLeaveRequests, {
          key: INDEXED_LEAVE_REQUESTS_META_KEY,
          schemaVersion: CURRENT_LEAVE_SCHEMA_VERSION,
          updatedAt: timestamp,
          recordCount: nextLeaveRequests.length,
        });
      } else if (storage) {
        storage.setItem(LEAVE_REQUESTS_STORAGE_KEY, JSON.stringify(nextLeaveRequests));
        storage.setItem(
          LEAVE_REQUESTS_STORAGE_META_KEY,
          JSON.stringify({
            schemaVersion: CURRENT_LEAVE_SCHEMA_VERSION,
            updatedAt: timestamp,
            recordCount: nextLeaveRequests.length,
          }),
        );
      }
    }

    if (nextKpiGeneral !== null) {
      if (db) {
        await db.putRecordWithMeta(
          LOCAL_DB_STORES.kpiGeneral,
          { ...nextKpiGeneral, key: INDEXED_KPI_GENERAL_RECORD_KEY },
          {
            key: INDEXED_KPI_GENERAL_META_KEY,
            schemaVersion: CURRENT_KPI_GENERAL_SCHEMA_VERSION,
            updatedAt: nextKpiGeneral.updatedAt ?? timestamp,
            recordCount: 1,
          },
        );
      } else if (storage) {
        storage.setItem(KPI_GENERAL_CONFIG_STORAGE_KEY, JSON.stringify(nextKpiGeneral));
      }
      result.kpiGeneralUpdated = true;
    }

    if (nextLetterNumberRegisters !== null) {
      if (db) {
        await db.replaceAllWithMeta(
          LOCAL_DB_STORES.letterNumberRegisters,
          nextLetterNumberRegisters,
          {
            key: INDEXED_LETTER_NUMBER_REGISTERS_META_KEY,
            schemaVersion: CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION,
            updatedAt: timestamp,
            recordCount: nextLetterNumberRegisters.length,
          },
        );
      } else if (storage) {
        storage.setItem(
          LETTER_NUMBER_REGISTER_STORAGE_KEY,
          JSON.stringify(nextLetterNumberRegisters),
        );
        storage.setItem(
          LETTER_NUMBER_REGISTER_STORAGE_META_KEY,
          JSON.stringify({
            schemaVersion: CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION,
            updatedAt: timestamp,
            recordCount: nextLetterNumberRegisters.length,
          }),
        );
      }
    }

    const syncRecorder = resolveSync();
    if (syncRecorder) {
      const bulkMutations: EnqueueSyncMutationInput[] = [];
      if (nextEmployees !== null) {
        bulkMutations.push({
          entityType: 'employees',
          entityId: '__replace_all__',
          operation: 'replace-all',
          payload: nextEmployees,
          localUpdatedAt: timestamp,
        });
      }
      if (nextSubmissions !== null) {
        bulkMutations.push({
          entityType: 'submissions',
          entityId: '__replace_all__',
          operation: 'replace-all',
          payload: nextSubmissions,
          localUpdatedAt: timestamp,
        });
      }
      if (nextKpiRecords !== null) {
        bulkMutations.push({
          entityType: 'kpiRecords',
          entityId: '__replace_all__',
          operation: 'replace-all',
          payload: nextKpiRecords,
          localUpdatedAt: timestamp,
        });
      }
      if (nextLeaveRequests !== null) {
        bulkMutations.push({
          entityType: 'leaveRequests',
          entityId: '__replace_all__',
          operation: 'replace-all',
          payload: nextLeaveRequests,
          localUpdatedAt: timestamp,
        });
      }
      if (nextKpiGeneral !== null) {
        bulkMutations.push({
          entityType: 'kpiGeneral',
          entityId: 'default',
          operation: 'upsert',
          payload: nextKpiGeneral,
          localUpdatedAt: nextKpiGeneral.updatedAt ?? timestamp,
        });
      }
      if (nextLetterNumberRegisters !== null) {
        bulkMutations.push({
          entityType: 'letterNumberRegisters',
          entityId: '__replace_all__',
          operation: 'replace-all',
          payload: nextLetterNumberRegisters,
          localUpdatedAt: timestamp,
        });
      }
      if (bulkMutations.length > 0) {
        await syncRecorder.enqueueMutations(bulkMutations);
      }
    }

    return result;
  }

  async function resetEmployeesToDefaultCsv(): Promise<EmployeeRecord[]> {
    const timestamp = now().toISOString();
    const seeded = loadDefaultJsonEmployees();
    await writeEmployeesStore(seeded, timestamp);
    const syncRecorder = resolveSync();
    if (syncRecorder) {
      await syncRecorder.enqueueMutation({
        entityType: 'employees',
        entityId: '__replace_all__',
        operation: 'replace-all',
        payload: seeded,
        localUpdatedAt: timestamp,
      });
    }
    return resolveRepos().employees.list();
  }

  return {
    getOverview,
    exportFullBundle,
    exportEmployeesJson,
    exportEmployeesCsv,
    exportFullJson,
    exportFullCsv,
    applyImport,
    resetEmployeesToDefaultCsv,
  };
}

export const localDatabaseService = createLocalDatabaseService();
