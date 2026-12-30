import { migrateEmployeeStartDateToJoinDate } from '../../features/employees/employee-join-date-migration';
import { applyEmployeeSeedCorrections } from '../../features/employees/employee-seed-corrections';
import { mergeOsSeedEmployees } from '../../features/employees/os-employee-csv-parser';
import {
  normalizeDepartmentName,
  normalizeEmployeeRecordCasing,
  simplifyCityName,
  simplifyProvinceName,
} from '../../features/employees/employee-proper-case';
import { normalizeNpwpToCanonical } from '../../features/employees/npwp-format';
import { generateId } from '../../lib/id';
import {
  LOCAL_DB_STORES,
  resolveBrowserIndexedDb,
  type LocalDatabaseDriver,
  type LocalDbMetaRecord,
} from '../../lib/indexed-db';
import { loadDefaultJsonEmployees } from '../json/database-karyawan-seed';
import {
  createEmployeeInputSchema,
  employeeRecordSchema,
  employeeStorageListSchema,
  updateEmployeeInputSchema,
  type CreateEmployeeInput,
  type EmployeeAddress,
  type EmployeeDomicileAddress,
  type EmployeeRecord,
  type UpdateEmployeeInput,
} from '../schemas/employee-schema';
import { CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION } from './local-storage-employee-repository';
import {
  StorageRepositoryError,
  type EmployeeExportBundle,
  type EmployeeRepository,
} from './repository-contracts';

export const INDEXED_EMPLOYEES_META_KEY = 'employees:meta';
export const LEGACY_CSV_EMPLOYEES_SEED_TAG = 'csv-data-karyawan-v1';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V1 = 'database-karyawan-json-v1';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V2 = 'database-karyawan-json-v2';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V3 = 'database-karyawan-json-v3';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V4 = 'database-karyawan-json-v4';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V5 = 'database-karyawan-json-v5';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V6 = 'database-karyawan-json-v6';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V7 = 'database-karyawan-json-v7';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V8 = 'database-karyawan-json-v8';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V9 = 'database-karyawan-json-v9';
export const LEGACY_JSON_EMPLOYEES_SEED_TAG_V10 = 'database-karyawan-json-v10';
export const DEFAULT_EMPLOYEES_SEED_TAG = 'database-karyawan-json-v11';
export const CSV_EMPLOYEES_SEED_TAG = DEFAULT_EMPLOYEES_SEED_TAG;

const SUPPORTED_EMPLOYEE_SCHEMA_VERSIONS = new Set<unknown>([
  1,
  2,
  3,
  CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
]);

export interface IndexedDbEmployeeRepositoryOptions {
  db?: LocalDatabaseDriver | null;
  now?: () => Date;
  idGenerator?: () => string;
  seedDefaults?: boolean;
  seedProvider?: () => EmployeeRecord[];
}

function normalizeIdentityKey(value: string): string {
  return value.trim().toLocaleLowerCase('id-ID');
}

function normalizeKtpAddress(address: EmployeeAddress): EmployeeAddress {
  return {
    ...address,
    province: simplifyProvinceName(address.province),
    city: simplifyCityName(address.city),
  };
}

function normalizeDomicileAddress(
  address: EmployeeDomicileAddress,
): EmployeeDomicileAddress {
  return {
    ...address,
    province: simplifyProvinceName(address.province),
    city: simplifyCityName(address.city),
  };
}

function normalizeOptionalKtpAddress(
  address?: EmployeeAddress,
): EmployeeAddress | undefined {
  return address ? normalizeKtpAddress(address) : undefined;
}

function normalizeOptionalDomicileAddress(
  address?: EmployeeDomicileAddress,
): EmployeeDomicileAddress | undefined {
  return address ? normalizeDomicileAddress(address) : undefined;
}

function normalizeEmployeeRecordForStorage(record: EmployeeRecord): EmployeeRecord {
  const department = normalizeDepartmentName(record.department);
  const category = record.category?.trim() || undefined;
  const taxId = record.taxId ? normalizeNpwpToCanonical(record.taxId) || undefined : undefined;
  const taxIdCity = record.taxIdCity?.trim() || undefined;
  const bankAccountNumber = record.bankAccountNumber
    ? record.bankAccountNumber.replace(/\D/g, '') || undefined
    : undefined;
  const employmentEndDate =
    record.employmentStatus === 'tetap' && record.employmentEndDate
      ? undefined
      : record.employmentEndDate;

  if (record.schemaVersion === 2 || record.schemaVersion === 3) {
    return {
      ...record,
      taxId,
      taxIdCity,
      bankAccountNumber,
      department,
      category,
      ktpAddress: normalizeKtpAddress(record.ktpAddress),
      domicileAddress: normalizeDomicileAddress(record.domicileAddress),
      employmentEndDate,
    };
  }

  return {
    ...record,
    taxId,
    taxIdCity,
    bankAccountNumber,
    department,
    category,
    ktpAddress: normalizeOptionalKtpAddress(record.ktpAddress),
    domicileAddress: normalizeOptionalDomicileAddress(record.domicileAddress),
    employmentEndDate,
  };
}

function assertUniqueIdentifiers(
  existing: readonly EmployeeRecord[],
  candidate: CreateEmployeeInput,
  excludeId?: string,
): void {
  const targetCode = normalizeIdentityKey(candidate.employeeCode);
  const targetNik = normalizeIdentityKey(candidate.nationalId);

  for (const item of existing) {
    if (excludeId && item.id === excludeId) {
      continue;
    }
    if (targetCode && normalizeIdentityKey(item.employeeCode) === targetCode) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        `ID Karyawan "${candidate.employeeCode}" sudah terdaftar atas nama ${item.fullName}.`,
      );
    }
    if (targetNik && normalizeIdentityKey(item.nationalId) === targetNik) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        `NIK "${candidate.nationalId}" sudah terdaftar atas nama ${item.fullName}.`,
      );
    }
  }
}

export class IndexedDbEmployeeRepository implements EmployeeRepository {
  private readonly db: LocalDatabaseDriver | null;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;
  private readonly seedDefaults: boolean;
  private readonly seedProvider: () => EmployeeRecord[];
  private initPromise: Promise<void> | null = null;
  private lastRawSnapshot: string | null = null;

  constructor(options: IndexedDbEmployeeRepositoryOptions = {}) {
    this.db = options.db === undefined ? resolveBrowserIndexedDb() : options.db;
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? generateId;
    this.seedDefaults = options.seedDefaults ?? true;
    this.seedProvider = options.seedProvider ?? loadDefaultJsonEmployees;
  }

  private requireDb(): LocalDatabaseDriver {
    if (!this.db) {
      throw new StorageRepositoryError(
        'STORAGE_UNAVAILABLE',
        'IndexedDB browser tidak tersedia atau diblokir pada perangkat ini.',
      );
    }
    return this.db;
  }

  private buildMeta(
    recordCount: number,
    timestamp: string,
    seedTag?: string,
  ): LocalDbMetaRecord {
    return {
      key: INDEXED_EMPLOYEES_META_KEY,
      schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
      updatedAt: timestamp,
      recordCount,
      seedTag,
    };
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.runInitialization().catch((error) => {
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  private async runInitialization(): Promise<void> {
    const db = this.requireDb();
    const existingMeta = await db.get<LocalDbMetaRecord>(
      LOCAL_DB_STORES.meta,
      INDEXED_EMPLOYEES_META_KEY,
    );

    if (existingMeta) {
      if (!SUPPORTED_EMPLOYEE_SCHEMA_VERSIONS.has(existingMeta.schemaVersion)) {
        const rawItems = await db.getAll<unknown>(LOCAL_DB_STORES.employees);
        this.lastRawSnapshot = JSON.stringify(rawItems, null, 2);
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Versi data database karyawan pada IndexedDB tidak cocok dengan versi aplikasi saat ini.',
          this.lastRawSnapshot,
        );
      }
      if (this.seedDefaults && existingMeta.seedTag === LEGACY_CSV_EMPLOYEES_SEED_TAG) {
        const seeded = employeeStorageListSchema.parse(this.seedProvider());
        await db.replaceAllWithMeta(
          LOCAL_DB_STORES.employees,
          seeded,
          this.buildMeta(
            seeded.length,
            this.now().toISOString(),
            DEFAULT_EMPLOYEES_SEED_TAG,
          ),
        );
      } else if (
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V1 ||
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V2 ||
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V3 ||
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V4 ||
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V5 ||
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V6 ||
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V7 ||
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V8 ||
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V9 ||
        existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V10
      ) {
        const currentRaw = await db.getAll<unknown>(LOCAL_DB_STORES.employees);
        const validated = employeeStorageListSchema.safeParse(currentRaw);
        if (validated.success) {
          const normalized = validated.data.map((record) => {
            const cased =
              existingMeta.seedTag === LEGACY_JSON_EMPLOYEES_SEED_TAG_V1
                ? normalizeEmployeeRecordCasing(record)
                : normalizeEmployeeRecordForStorage(record);
            return migrateEmployeeStartDateToJoinDate(cased);
          });
          const corrected = this.seedDefaults
            ? applyEmployeeSeedCorrections(normalized)
            : normalized;
          const merged = this.seedDefaults
            ? mergeOsSeedEmployees(
                corrected,
                employeeStorageListSchema.parse(this.seedProvider()),
              )
            : corrected;
          await db.replaceAllWithMeta(
            LOCAL_DB_STORES.employees,
            merged,
            this.buildMeta(
              merged.length,
              this.now().toISOString(),
              DEFAULT_EMPLOYEES_SEED_TAG,
            ),
          );
        }
      }
      return;
    }

    const existingRecords = await db.getAll<unknown>(LOCAL_DB_STORES.employees);
    const timestamp = this.now().toISOString();

    if (existingRecords.length > 0) {
      const validated = employeeStorageListSchema.safeParse(existingRecords);
      if (!validated.success) {
        this.lastRawSnapshot = JSON.stringify(existingRecords, null, 2);
        throw new StorageRepositoryError(
          'MALFORMED_DATA',
          'Struktur data karyawan pada IndexedDB tidak valid dan tetap dipertahankan.',
          this.lastRawSnapshot,
        );
      }
      await db.put(
        LOCAL_DB_STORES.meta,
        this.buildMeta(validated.data.length, timestamp, CSV_EMPLOYEES_SEED_TAG),
      );
      return;
    }

    if (this.seedDefaults) {
      const seeded = employeeStorageListSchema.parse(this.seedProvider());
      await db.replaceAllWithMeta(
        LOCAL_DB_STORES.employees,
        seeded,
        this.buildMeta(seeded.length, timestamp, CSV_EMPLOYEES_SEED_TAG),
      );
      return;
    }

    await db.put(LOCAL_DB_STORES.meta, this.buildMeta(0, timestamp));
  }

  private async readAllValidated(): Promise<EmployeeRecord[]> {
    await this.ensureInitialized();
    const db = this.requireDb();

    const meta = await db.get<LocalDbMetaRecord>(
      LOCAL_DB_STORES.meta,
      INDEXED_EMPLOYEES_META_KEY,
    );
    if (meta && !SUPPORTED_EMPLOYEE_SCHEMA_VERSIONS.has(meta.schemaVersion)) {
      const rawItems = await db.getAll<unknown>(LOCAL_DB_STORES.employees);
      this.lastRawSnapshot = JSON.stringify(rawItems, null, 2);
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Versi data database karyawan pada IndexedDB tidak cocok dengan versi aplikasi saat ini.',
        this.lastRawSnapshot,
      );
    }

    const rawRecords = await db.getAll<unknown>(LOCAL_DB_STORES.employees);
    const hasForeignVersion = rawRecords.some(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        'schemaVersion' in entry &&
        !SUPPORTED_EMPLOYEE_SCHEMA_VERSIONS.has(
          (entry as { schemaVersion?: unknown }).schemaVersion,
        ),
    );
    if (hasForeignVersion) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Sebagian data karyawan di IndexedDB memiliki versi format berbeda dan tetap dipertahankan.',
        this.lastRawSnapshot,
      );
    }

    const validated = employeeStorageListSchema.safeParse(rawRecords);
    if (!validated.success) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data database karyawan pada IndexedDB tidak valid dan tetap dipertahankan.',
        this.lastRawSnapshot,
      );
    }

    this.lastRawSnapshot = null;
    return validated.data.map((record) => normalizeEmployeeRecordForStorage(record));
  }

  async list(): Promise<EmployeeRecord[]> {
    const items = await this.readAllValidated();
    return structuredClone(
      [...items].sort((a, b) =>
        (a.employeeCode || a.fullName).localeCompare(
          b.employeeCode || b.fullName,
          'id-ID',
          { numeric: true },
        ),
      ),
    );
  }

  async getById(id: string): Promise<EmployeeRecord | null> {
    await this.ensureInitialized();
    const db = this.requireDb();
    const raw = await db.get<unknown>(LOCAL_DB_STORES.employees, id);
    if (!raw) return null;

    const validated = employeeRecordSchema.safeParse(raw);
    if (!validated.success) {
      this.lastRawSnapshot = JSON.stringify(raw, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Data karyawan pada IndexedDB rusak dan tidak dapat dibaca.',
        this.lastRawSnapshot,
      );
    }

    return structuredClone(normalizeEmployeeRecordForStorage(validated.data));
  }

  async create(input: CreateEmployeeInput): Promise<EmployeeRecord> {
    const parsedInput = createEmployeeInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Data karyawan tidak valid.',
      );
    }

    const existing = await this.readAllValidated();
    assertUniqueIdentifiers(existing, parsedInput.data);

    const timestamp = this.now().toISOString();
    const record = employeeRecordSchema.parse({
      id: this.idGenerator(),
      schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
      ...parsedInput.data,
      department: normalizeDepartmentName(parsedInput.data.department),
      ktpAddress: normalizeOptionalKtpAddress(parsedInput.data.ktpAddress),
      domicileAddress: normalizeOptionalDomicileAddress(parsedInput.data.domicileAddress),
      employmentEndDate:
        parsedInput.data.employmentStatus === 'tetap'
          ? undefined
          : parsedInput.data.employmentEndDate,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.employees,
        record,
        this.buildMeta(existing.length + 1, timestamp, CSV_EMPLOYEES_SEED_TAG),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan data karyawan ke IndexedDB lokal.',
      );
    }

    return structuredClone(record);
  }

  async update(id: string, input: UpdateEmployeeInput): Promise<EmployeeRecord> {
    const parsedInput = updateEmployeeInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Perubahan data karyawan tidak valid.',
      );
    }

    const existing = await this.readAllValidated();
    const current = existing.find((item) => item.id === id);
    if (!current) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Data karyawan yang ingin diperbarui tidak ditemukan.',
      );
    }

    assertUniqueIdentifiers(existing, parsedInput.data, id);

    const timestamp = this.now().toISOString();
    const updated = employeeRecordSchema.parse({
      ...current,
      ...parsedInput.data,
      department: normalizeDepartmentName(parsedInput.data.department),
      ktpAddress: normalizeOptionalKtpAddress(parsedInput.data.ktpAddress),
      domicileAddress: normalizeOptionalDomicileAddress(parsedInput.data.domicileAddress),
      employmentEndDate:
        parsedInput.data.employmentStatus === 'tetap'
          ? undefined
          : parsedInput.data.employmentEndDate,
      schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
      updatedAt: timestamp,
    });

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.employees,
        updated,
        this.buildMeta(existing.length, timestamp, CSV_EMPLOYEES_SEED_TAG),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal memperbarui data karyawan pada IndexedDB lokal.',
      );
    }

    return structuredClone(updated);
  }

  async delete(id: string): Promise<void> {
    const existing = await this.readAllValidated();
    const exists = existing.some((item) => item.id === id);
    if (!exists) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Data karyawan yang ingin dihapus tidak ditemukan.',
      );
    }

    const timestamp = this.now().toISOString();
    const db = this.requireDb();
    try {
      await db.deleteRecordWithMeta(
        LOCAL_DB_STORES.employees,
        id,
        this.buildMeta(Math.max(0, existing.length - 1), timestamp, CSV_EMPLOYEES_SEED_TAG),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menghapus data karyawan dari IndexedDB lokal.',
      );
    }
  }

  async exportAll(): Promise<EmployeeExportBundle> {
    const items = await this.list();
    return {
      schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
      exportedAt: this.now().toISOString(),
      source: 'local-browser-storage',
      items,
    };
  }

  inspectRawSnapshot(): string | null {
    return this.lastRawSnapshot;
  }

  async clearCorruptedStorage(): Promise<void> {
    const db = this.requireDb();
    await db.clearStoreAndMeta(LOCAL_DB_STORES.employees, INDEXED_EMPLOYEES_META_KEY);
    this.initPromise = null;
    this.lastRawSnapshot = null;
  }

  async resetToCsvSeed(): Promise<EmployeeRecord[]> {
    const db = this.requireDb();
    const timestamp = this.now().toISOString();
    const seeded = employeeStorageListSchema.parse(this.seedProvider());
    await db.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      seeded,
      this.buildMeta(seeded.length, timestamp, CSV_EMPLOYEES_SEED_TAG),
    );
    this.initPromise = Promise.resolve();
    this.lastRawSnapshot = null;
    return this.list();
  }
}
