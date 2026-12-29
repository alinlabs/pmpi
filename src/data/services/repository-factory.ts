import { resolveBrowserIndexedDb } from '../../lib/indexed-db';
import { JsonDepartmentRepository } from '../repositories/department-repository';
import { IndexedDbEmployeeRepository } from '../repositories/indexed-db-employee-repository';
import { IndexedDbKpiGeneralRepository } from '../repositories/indexed-db-kpi-general-repository';
import { IndexedDbKpiRecordRepository } from '../repositories/indexed-db-kpi-record-repository';
import { IndexedDbLeaveRequestRepository } from '../repositories/indexed-db-leave-request-repository';
import { IndexedDbLetterNumberRegisterRepository } from '../repositories/indexed-db-letter-number-register-repository';
import { IndexedDbSubmissionRepository } from '../repositories/indexed-db-submission-repository';
import { JsonJobRoleRepository } from '../repositories/job-role-repository';
import { JsonKpiRepository } from '../repositories/kpi-repository';
import { LocalStorageEmployeeRepository } from '../repositories/local-storage-employee-repository';
import { LocalStorageKpiGeneralRepository } from '../repositories/local-storage-kpi-general-repository';
import { LocalStorageKpiRecordRepository } from '../repositories/local-storage-kpi-record-repository';
import { LocalStorageLeaveRequestRepository } from '../repositories/local-storage-leave-request-repository';
import { LocalStorageLetterNumberRegisterRepository } from '../repositories/local-storage-letter-number-register-repository';
import { LocalStorageSubmissionRepository } from '../repositories/local-storage-submission-repository';
import type { RepositoryRegistry } from '../repositories/repository-contracts';
import { JsonAppSettingsRepository } from '../repositories/settings-repository';
import { JsonSopRepository } from '../repositories/sop-repository';
import { offlineSyncCoordinator } from '../sync/offline-sync-engine';
import { wrapRepositoriesWithOfflineSync } from '../sync/synced-repositories';

let defaultRegistry: RepositoryRegistry | null = null;

/**
 * Creates the active repository registry.
 * Uses browser IndexedDB per-record storage by default, with localStorage fallback
 * when IndexedDB is unavailable, and records every local mutation in the offline sync outbox.
 */
export function createLocalRepositoryRegistry(): RepositoryRegistry {
  const indexedDb = resolveBrowserIndexedDb();

  if (indexedDb) {
    const letterNumberRegisters = new IndexedDbLetterNumberRegisterRepository({
      db: indexedDb,
    });
    return wrapRepositoriesWithOfflineSync(
      {
        settings: new JsonAppSettingsRepository(),
        departments: new JsonDepartmentRepository(),
        sop: new JsonSopRepository(),
        jobRoles: new JsonJobRoleRepository(),
        kpi: new JsonKpiRepository(),
        kpiGeneral: new IndexedDbKpiGeneralRepository({ db: indexedDb }),
        kpiRecords: new IndexedDbKpiRecordRepository({ db: indexedDb }),
        leaveRequests: new IndexedDbLeaveRequestRepository({ db: indexedDb }),
        submissions: new IndexedDbSubmissionRepository({
          db: indexedDb,
          listRegisterEntries: () => letterNumberRegisters.list(),
        }),
        employees: new IndexedDbEmployeeRepository({ db: indexedDb }),
        letterNumberRegisters,
      },
      offlineSyncCoordinator,
    );
  }

  const letterNumberRegisters = new LocalStorageLetterNumberRegisterRepository();
  return wrapRepositoriesWithOfflineSync(
    {
      settings: new JsonAppSettingsRepository(),
      departments: new JsonDepartmentRepository(),
      sop: new JsonSopRepository(),
      jobRoles: new JsonJobRoleRepository(),
      kpi: new JsonKpiRepository(),
      kpiGeneral: new LocalStorageKpiGeneralRepository(),
      kpiRecords: new LocalStorageKpiRecordRepository(),
      leaveRequests: new LocalStorageLeaveRequestRepository(),
      submissions: new LocalStorageSubmissionRepository({
        listRegisterEntries: () => letterNumberRegisters.list(),
      }),
      employees: new LocalStorageEmployeeRepository(),
      letterNumberRegisters,
    },
    offlineSyncCoordinator,
  );
}

export function getRepositories(): RepositoryRegistry {
  if (!defaultRegistry) {
    defaultRegistry = createLocalRepositoryRegistry();
  }
  return defaultRegistry;
}
