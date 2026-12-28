import assert from 'node:assert/strict';
import test from 'node:test';
import { MemoryLocalDatabaseDriver } from '../../lib/indexed-db';
import { MemoryStorage } from '../../lib/storage';
import { IndexedDbEmployeeRepository } from '../repositories/indexed-db-employee-repository';
import { IndexedDbKpiGeneralRepository } from '../repositories/indexed-db-kpi-general-repository';
import { IndexedDbKpiRecordRepository } from '../repositories/indexed-db-kpi-record-repository';
import { IndexedDbLeaveRequestRepository } from '../repositories/indexed-db-leave-request-repository';
import { IndexedDbLetterNumberRegisterRepository } from '../repositories/indexed-db-letter-number-register-repository';
import { IndexedDbSubmissionRepository } from '../repositories/indexed-db-submission-repository';
import { JsonAppSettingsRepository } from '../repositories/settings-repository';
import { JsonDepartmentRepository } from '../repositories/department-repository';
import { JsonJobRoleRepository } from '../repositories/job-role-repository';
import { JsonKpiRepository } from '../repositories/kpi-repository';
import { JsonSopRepository } from '../repositories/sop-repository';
import {
  createHttpSqlSyncTransport,
  createOfflineSyncCoordinator,
} from './offline-sync-engine';
import { OfflineSyncQueue, SYNC_OUTBOX_STORAGE_KEY } from './offline-sync-queue';
import type { RemoteSqlSyncTransport, SqlSyncPushRequest } from './offline-sync-types';
import { wrapRepositoriesWithOfflineSync } from './synced-repositories';

test('OfflineSyncQueue persists in IndexedDB across reloads, coalesces edits, and respects sequence', async () => {
  const db = new MemoryLocalDatabaseDriver();
  const storage = new MemoryStorage();
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 11, 15, 10, 0, ++tick));

  const queue1 = new OfflineSyncQueue({ db, storage, now });

  await queue1.enqueue({
    entityType: 'employees',
    entityId: 'emp-1',
    operation: 'upsert',
    payload: { id: 'emp-1', fullName: 'Budi Awal' },
  });
  await queue1.enqueue({
    entityType: 'employees',
    entityId: 'emp-2',
    operation: 'upsert',
    payload: { id: 'emp-2', fullName: 'Sari' },
  });
  // Second edit to emp-1 should coalesce onto the same entry id and advance sequence
  await queue1.enqueue({
    entityType: 'employees',
    entityId: 'emp-1',
    operation: 'upsert',
    payload: { id: 'emp-1', fullName: 'Budi Revisi' },
  });
  // Deleting emp-2 supersedes its earlier upsert
  await queue1.enqueue({
    entityType: 'employees',
    entityId: 'emp-2',
    operation: 'delete',
    payload: null,
  });

  // Simulate app reload with fresh queue instance against same IndexedDB
  const queue2 = new OfflineSyncQueue({ db, storage, now });
  const entries = await queue2.list();

  assert.equal(entries.length, 2);
  assert.equal(entries[0].id, 'employees:emp-1');
  assert.equal(entries[0].operation, 'upsert');
  assert.deepEqual(entries[0].payload, { id: 'emp-1', fullName: 'Budi Revisi' });

  assert.equal(entries[1].id, 'employees:emp-2');
  assert.equal(entries[1].operation, 'delete');
  assert.equal(entries[1].payload, null);
  assert.ok(entries[1].sequence > entries[0].sequence);

  // replace-all supersedes prior entries of that entityType only
  await queue2.enqueue({
    entityType: 'submissions',
    entityId: 'sub-1',
    operation: 'upsert',
    payload: { id: 'sub-1' },
  });
  await queue2.enqueue({
    entityType: 'employees',
    entityId: 'bulk-import',
    operation: 'replace-all',
    payload: [{ id: 'emp-3' }],
  });

  const afterBulk = await queue2.list();
  assert.deepEqual(
    afterBulk.map((item) => item.id),
    ['submissions:sub-1', 'employees:bulk-import'],
  );
});

test('OfflineSyncQueue falls back cleanly to localStorage when IndexedDB is unavailable', async () => {
  const storage = new MemoryStorage();
  const queue1 = new OfflineSyncQueue({ db: null, storage });

  await queue1.enqueue({
    entityType: 'leaveRequests',
    entityId: 'leave-9',
    operation: 'upsert',
    payload: { id: 'leave-9', status: 'draft' },
  });

  assert.ok(storage.getItem(SYNC_OUTBOX_STORAGE_KEY));

  const queue2 = new OfflineSyncQueue({ db: null, storage });
  const listed = await queue2.list();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].entityId, 'leave-9');

  await queue2.removeAcked(['leaveRequests:leave-9']);
  assert.equal((await queue2.list()).length, 0);
});

test('createOfflineSyncCoordinator stays idle without SQL transport, queues offline, and flushes on reconnect', async () => {
  const db = new MemoryLocalDatabaseDriver();
  const storage = new MemoryStorage();
  let online = false;

  const coordinator = createOfflineSyncCoordinator({
    db,
    storage,
    isOnline: () => online,
    batchSize: 2,
  });

  await coordinator.enqueueMutation({
    entityType: 'employees',
    entityId: 'emp-10',
    operation: 'upsert',
    payload: { id: 'emp-10' },
  });
  await coordinator.enqueueMutation({
    entityType: 'submissions',
    entityId: 'sub-20',
    operation: 'upsert',
    payload: { id: 'sub-20' },
  });
  await coordinator.enqueueMutation({
    entityType: 'kpiRecords',
    entityId: 'kpi-30',
    operation: 'upsert',
    payload: { id: 'kpi-30' },
  });

  const offlineFlush = await coordinator.flushPending();
  assert.equal(offlineFlush.status, 'offline');
  assert.equal(offlineFlush.remainingCount, 3);

  // Device goes online, still no SQL backend wired yet -> remains safely queued
  online = true;
  const noSqlFlush = await coordinator.flushPending();
  assert.equal(noSqlFlush.status, 'no-remote-transport');
  assert.equal(noSqlFlush.remainingCount, 3);

  // Later, SQL backend transport is attached and succeeds in batches of 2
  const pushedRequests: SqlSyncPushRequest[] = [];
  const transport: RemoteSqlSyncTransport = {
    name: 'mock-sql-api',
    isConfigured: () => true,
    async pushBatch(request) {
      pushedRequests.push(request);
      return {
        ackIds: request.operations.map((op) => op.id),
      };
    },
  };

  coordinator.setTransport(transport);
  // Allow background flush triggered by setTransport or call flushPending explicitly
  const syncedResult = await coordinator.flushPending();
  assert.equal(syncedResult.remainingCount, 0);
  assert.equal(pushedRequests.length, 2);
  assert.equal(pushedRequests[0].operations.length, 2);
  assert.equal(pushedRequests[1].operations.length, 1);

  const snapshot = coordinator.getSnapshot();
  assert.equal(snapshot.remoteConfigured, true);
  assert.equal(snapshot.pendingCount, 0);
  assert.equal(snapshot.failedCount, 0);
  assert.ok(snapshot.lastSyncedAt);
});

test('createOfflineSyncCoordinator marks failed operations and retries cleanly when server recovers', async () => {
  const db = new MemoryLocalDatabaseDriver();
  const storage = new MemoryStorage();
  let shouldFail = true;

  const transport: RemoteSqlSyncTransport = {
    name: 'flaky-sql',
    isConfigured: () => true,
    async pushBatch(request) {
      if (shouldFail) {
        throw new Error('Koneksi SQL terputus sementara');
      }
      return { ackIds: request.operations.map((op) => op.id) };
    },
  };

  const coordinator = createOfflineSyncCoordinator({
    db,
    storage,
    transport,
    isOnline: () => false,
  });

  await coordinator.enqueueMutation({
    entityType: 'employees',
    entityId: 'emp-retry',
    operation: 'upsert',
    payload: { id: 'emp-retry' },
  });

  const coordinatorOnline = createOfflineSyncCoordinator({
    db,
    storage,
    transport,
    isOnline: () => true,
  });

  const failedRes = await coordinatorOnline.flushPending();
  assert.equal(failedRes.status, 'partial-error');
  assert.equal(failedRes.failedCount, 1);
  assert.equal(failedRes.remainingCount, 1);
  assert.equal(coordinatorOnline.getSnapshot().entries[0].attempts, 1);
  assert.equal(
    coordinatorOnline.getSnapshot().entries[0].lastError,
    'Koneksi SQL terputus sementara',
  );

  // Server recovers
  shouldFail = false;
  const recoveredRes = await coordinatorOnline.flushPending();
  assert.equal(recoveredRes.status, 'synced');
  assert.equal(recoveredRes.syncedCount, 1);
  assert.equal(recoveredRes.remainingCount, 0);
});

test('createHttpSqlSyncTransport posts JSON payload and parses ackIds/failed cleanly', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedBody = '';

  globalThis.fetch = (async (input, init) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? 'GET';
    capturedBody = typeof init?.body === 'string' ? init.body : '';
    return new Response(
      JSON.stringify({
        ackIds: ['employees:e1'],
        failed: [{ id: 'employees:e2', error: 'Conflict version' }],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }) as typeof fetch;

  try {
    const transport = createHttpSqlSyncTransport('https://api.pmpi.example/api/sync/push');
    assert.equal(transport.isConfigured(), true);
    const result = await transport.pushBatch({
      clientId: 'client-1',
      sentAt: '2026-12-15T10:00:00.000Z',
      operations: [
        {
          id: 'employees:e1',
          entityType: 'employees',
          entityId: 'e1',
          operation: 'upsert',
          payload: { id: 'e1' },
          localUpdatedAt: '2026-12-15T09:59:00.000Z',
          queuedAt: '2026-12-15T09:59:00.000Z',
          attempts: 0,
          status: 'pending',
          lastError: null,
          sequence: 1,
        },
      ],
    });
    assert.equal(capturedUrl, 'https://api.pmpi.example/api/sync/push');
    assert.equal(capturedMethod, 'POST');
    assert.ok(capturedBody.includes('"clientId":"client-1"'));
    assert.deepEqual(result.ackIds, ['employees:e1']);
    assert.deepEqual(result.failed, [{ id: 'employees:e2', error: 'Conflict version' }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('wrapRepositoriesWithOfflineSync captures offline mutations across all persistent repositories', async () => {
  const db = new MemoryLocalDatabaseDriver();
  const storage = new MemoryStorage();
  const coordinator = createOfflineSyncCoordinator({
    db,
    storage,
    isOnline: () => false,
  });

  const letterNumberRegisters = new IndexedDbLetterNumberRegisterRepository({ db });
  const registry = wrapRepositoriesWithOfflineSync(
    {
      settings: new JsonAppSettingsRepository(),
      departments: new JsonDepartmentRepository(),
      sop: new JsonSopRepository(),
      jobRoles: new JsonJobRoleRepository(),
      kpi: new JsonKpiRepository(),
      kpiGeneral: new IndexedDbKpiGeneralRepository({ db }),
      kpiRecords: new IndexedDbKpiRecordRepository({ db }),
      leaveRequests: new IndexedDbLeaveRequestRepository({ db }),
      submissions: new IndexedDbSubmissionRepository({
        db,
        listRegisterEntries: () => letterNumberRegisters.list(),
      }),
      employees: new IndexedDbEmployeeRepository({ db }),
      letterNumberRegisters,
    },
    coordinator,
  );

  // Create an employee offline
  const createdEmp = await registry.employees.create({
    employeeCode: '201260999',
    nationalId: '3171011205950001',
    fullName: 'Andi Offline',
    department: 'Operasional',
    position: 'Staff Gudang',
    employmentStatus: 'tetap',
    isActive: true,
    employmentStartDate: '2026-01-01',
  });
  await registry.employees.update(createdEmp.id, {
    employeeCode: createdEmp.employeeCode,
    nationalId: createdEmp.nationalId,
    fullName: 'Andi Offline Updated',
    department: createdEmp.department,
    position: createdEmp.position,
    employmentStatus: 'tetap',
    isActive: true,
    employmentStartDate: '2026-01-01',
  });

  // Create & delete a submission draft offline
  const createdSub = await registry.submissions.create({
    category: 'pakta-integritas',
    employee: {
      fullName: 'Andi Offline Updated',
      employeeNumber: '201260999',
      position: 'Staff Gudang',
      department: 'Operasional',
    },
    requestDate: '2026-12-15',
    status: 'draft',
    details: {
      typeCode: 'PAKTA_KARYAWAN',
      effectiveDate: '2026-12-15',
      statementScope: 'Kepatuhan Etika',
    },
  });
  await registry.submissions.deleteDraft(createdSub.id);

  // Bulk create letter number register offline
  await registry.letterNumberRegisters.bulkCreate([
    {
      category: 'surat-peringatan',
      letterBook: 'sp',
      letterNumber: '001/HRGA-PMPI/SP/XII/2026',
      letterDate: '2026-12-15',
      recipientName: 'Andi Offline',
      notes: 'Uji offline',
    },
  ]);

  const outbox = await coordinator.queue.list();
  const empEntry = outbox.find((item) => item.id === `employees:${createdEmp.id}`);
  assert.ok(empEntry);
  assert.equal(empEntry.operation, 'upsert');
  assert.equal((empEntry.payload as { fullName: string }).fullName, 'Andi Offline Updated');

  const subEntry = outbox.find((item) => item.id === `submissions:${createdSub.id}`);
  assert.ok(subEntry);
  assert.equal(subEntry.operation, 'delete');

  const regEntries = outbox.filter((item) => item.entityType === 'letterNumberRegisters');
  assert.equal(regEntries.length, 1);
  assert.equal(regEntries[0].operation, 'upsert');
});
