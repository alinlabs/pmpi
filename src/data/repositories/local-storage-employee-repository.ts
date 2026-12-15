import {
  normalizeDepartmentName,
  simplifyCityName,
  simplifyProvinceName,
} from '../../features/employees/employee-proper-case';
import { normalizeNpwpToCanonical } from '../../features/employees/npwp-format';
import { loadDefaultJsonEmployees } from '../json/database-karyawan-seed';
import { generateId } from '../../lib/id';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  createEmployeeInputSchema,
  employeeRecordSchema,
  employeeStorageListSchema,
  employeeStorageMetaSchema,
  updateEmployeeInputSchema,
  type CreateEmployeeInput,
  type EmployeeAddress,
  type EmployeeDomicileAddress,
  type EmployeeRecord,
  type EmployeeStorageMeta,
  type UpdateEmployeeInput,
} from '../schemas/employee-schema';
import {
  StorageRepositoryError,
  type EmployeeExportBundle,
  type EmployeeRepository,
} from './repository-contracts';

export const EMPLOYEES_STORAGE_KEY = 'my-pmpi:v1:employees';
export const EMPLOYEES_STORAGE_META_KEY = 'my-pmpi:v1:employees-meta';
export const CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION = 4;

let cachedSampleEmployeesById: Map<string, EmployeeRecord> | null = null;

export function loadSampleEmployees(): EmployeeRecord[] {
  return loadDefaultJsonEmployees();
}

function getSampleEmployeeById(id: string): EmployeeRecord | undefined {
  if (!cachedSampleEmployeesById) {
    const items = loadSampleEmployees();
    cachedSampleEmployeesById = new Map(items.map((item) => [item.id, item]));
  }
  return cachedSampleEmployeesById.get(id);
}

export interface LocalStorageEmployeeRepositoryOptions {
  storage?: StorageLike | null;
  now?: () => Date;
  idGenerator?: () => string;
  seedDefaults?: boolean;
}

function normalizeIdentityKey(value: string): string {
  return value.trim().toLocaleLowerCase('id-ID');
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

export class LocalStorageEmployeeRepository implements EmployeeRepository {
  private readonly storage: StorageLike | null;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;
  private readonly seedDefaults: boolean;

  constructor(options: LocalStorageEmployeeRepositoryOptions = {}) {
    this.storage =
      options.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? generateId;
    this.seedDefaults = options.seedDefaults ?? options.storage === undefined;
  }

  private requireStorage(): StorageLike {
    if (!this.storage) {
      throw new StorageRepositoryError(
        'STORAGE_UNAVAILABLE',
        'Penyimpanan lokal browser tidak tersedia atau diblokir pada perangkat ini.',
      );
    }
    return this.storage;
  }

  private assertMetaVersion(storage: StorageLike): void {
    const rawMeta = storage.getItem(EMPLOYEES_STORAGE_META_KEY);
    if (rawMeta === null) {
      return;
    }

    let parsedMeta: unknown;
    try {
      parsedMeta = JSON.parse(rawMeta);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Metadata database karyawan pada browser rusak dan tidak dapat dibaca. Data lama tetap dipertahankan.',
        storage.getItem(EMPLOYEES_STORAGE_KEY),
      );
    }

    if (
      typeof parsedMeta === 'object' &&
      parsedMeta !== null &&
      'schemaVersion' in parsedMeta &&
      (parsedMeta as { schemaVersion?: unknown }).schemaVersion !== 1 &&
      (parsedMeta as { schemaVersion?: unknown }).schemaVersion !== 2 &&
      (parsedMeta as { schemaVersion?: unknown }).schemaVersion !== 3 &&
      (parsedMeta as { schemaVersion?: unknown }).schemaVersion !==
        CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION
    ) {
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Versi data database karyawan di browser tidak cocok dengan versi aplikasi saat ini.',
        storage.getItem(EMPLOYEES_STORAGE_KEY),
      );
    }

    const validatedMeta = employeeStorageMetaSchema.safeParse(parsedMeta);
    if (!validatedMeta.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Format metadata database karyawan di browser tidak valid.',
        storage.getItem(EMPLOYEES_STORAGE_KEY),
      );
    }
  }

  private readAllOrThrow(): EmployeeRecord[] {
    const storage = this.requireStorage();
    this.assertMetaVersion(storage);

    const raw = storage.getItem(EMPLOYEES_STORAGE_KEY);
    if (raw === null) {
      if (this.seedDefaults) {
        const seeded = loadSampleEmployees();
        this.writeAllAtomically(seeded, this.now().toISOString());
        return seeded;
      }
      return [];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Data database karyawan yang tersimpan di browser rusak dan tidak ditimpa otomatis.',
        raw,
      );
    }

    if (Array.isArray(parsed)) {
      const hasForeignVersion = parsed.some(
        (entry) =>
          typeof entry === 'object' &&
          entry !== null &&
          'schemaVersion' in entry &&
          (entry as { schemaVersion?: unknown }).schemaVersion !== 1 &&
          (entry as { schemaVersion?: unknown }).schemaVersion !== 2 &&
          (entry as { schemaVersion?: unknown }).schemaVersion !== 3 &&
          (entry as { schemaVersion?: unknown }).schemaVersion !==
            CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
      );
      if (hasForeignVersion) {
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Sebagian data karyawan memiliki versi format yang berbeda dan tetap dipertahankan agar tidak hilang.',
          raw,
        );
      }
    }

    const validated = employeeStorageListSchema.safeParse(parsed);
    if (!validated.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data database karyawan pada browser tidak valid dan tetap dipertahankan.',
        raw,
      );
    }

    return validated.data.map((record): EmployeeRecord => {
      const normalizedDepartment = normalizeDepartmentName(record.department);
      const normalizedTaxId = record.taxId
        ? normalizeNpwpToCanonical(record.taxId) || undefined
        : undefined;
      const normalizeKtp = (addr: EmployeeAddress): EmployeeAddress => ({
        ...addr,
        province: simplifyProvinceName(addr.province),
        city: simplifyCityName(addr.city),
      });
      const normalizeDomicile = (
        addr: EmployeeDomicileAddress,
      ): EmployeeDomicileAddress => ({
        ...addr,
        province: simplifyProvinceName(addr.province),
        city: simplifyCityName(addr.city),
      });

      if (record.schemaVersion === 1 || record.schemaVersion === 4) {
        const ktpAddress = record.ktpAddress ? normalizeKtp(record.ktpAddress) : undefined;
        const domicileAddress = record.domicileAddress
          ? normalizeDomicile(record.domicileAddress)
          : undefined;
        if (record.employmentStatus === 'tetap' && record.employmentEndDate) {
          return {
            ...record,
            taxId: normalizedTaxId,
            department: normalizedDepartment,
            ktpAddress,
            domicileAddress,
            employmentEndDate: undefined,
          };
        }
        return {
          ...record,
          taxId: normalizedTaxId,
          department: normalizedDepartment,
          ktpAddress,
          domicileAddress,
        };
      }

      const ktpAddress = normalizeKtp(record.ktpAddress);
      const domicileAddress = normalizeDomicile(record.domicileAddress);

      if (record.schemaVersion === 3 && !record.employmentStatus) {
        const sampleMatch = getSampleEmployeeById(record.id);
        if (sampleMatch && sampleMatch.employmentStatus) {
          return {
            ...record,
            taxId: normalizedTaxId,
            department: normalizedDepartment,
            ktpAddress,
            domicileAddress,
            schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
            employmentStatus: sampleMatch.employmentStatus,
            employmentStartDate:
              sampleMatch.employmentStartDate ?? record.employmentStartDate ?? '2026-01-01',
            employmentEndDate:
              sampleMatch.employmentStatus === 'tetap'
                ? undefined
                : sampleMatch.employmentEndDate,
            referenceNumber: sampleMatch.referenceNumber,
          };
        }
      }
      if (record.employmentStatus === 'tetap' && record.employmentEndDate) {
        return {
          ...record,
          taxId: normalizedTaxId,
          department: normalizedDepartment,
          ktpAddress,
          domicileAddress,
          employmentEndDate: undefined,
        };
      }
      return {
        ...record,
        taxId: normalizedTaxId,
        department: normalizedDepartment,
        ktpAddress,
        domicileAddress,
      };
    });
  }

  private writeAllAtomically(items: EmployeeRecord[], timestamp: string): void {
    const storage = this.requireStorage();
    const validatedItems = employeeStorageListSchema.parse(items);
    const meta: EmployeeStorageMeta = employeeStorageMetaSchema.parse({
      schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
      updatedAt: timestamp,
      recordCount: validatedItems.length,
    });

    const serializedItems = JSON.stringify(validatedItems);
    const serializedMeta = JSON.stringify(meta);

    try {
      storage.setItem(EMPLOYEES_STORAGE_KEY, serializedItems);
      storage.setItem(EMPLOYEES_STORAGE_META_KEY, serializedMeta);
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan database karyawan ke penyimpanan browser. Periksa sisa kapasitas penyimpanan perangkat.',
      );
    }
  }

  async list(): Promise<EmployeeRecord[]> {
    const items = this.readAllOrThrow();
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
    const items = this.readAllOrThrow();
    const match = items.find((item) => item.id === id);
    return match ? structuredClone(match) : null;
  }

  async create(input: CreateEmployeeInput): Promise<EmployeeRecord> {
    const parsedInput = createEmployeeInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Data karyawan tidak valid.',
      );
    }

    const existing = this.readAllOrThrow();
    assertUniqueIdentifiers(existing, parsedInput.data);

    const timestamp = this.now().toISOString();
    const record = employeeRecordSchema.parse({
      id: this.idGenerator(),
      schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
      ...parsedInput.data,
      employmentEndDate:
        parsedInput.data.employmentStatus === 'tetap'
          ? undefined
          : parsedInput.data.employmentEndDate,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    this.writeAllAtomically([...existing, record], timestamp);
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

    const existing = this.readAllOrThrow();
    const index = existing.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Data karyawan yang ingin diperbarui tidak ditemukan.',
      );
    }

    assertUniqueIdentifiers(existing, parsedInput.data, id);

    const timestamp = this.now().toISOString();
    const current = existing[index];
    const updated = employeeRecordSchema.parse({
      ...current,
      ...parsedInput.data,
      employmentEndDate:
        parsedInput.data.employmentStatus === 'tetap'
          ? undefined
          : parsedInput.data.employmentEndDate,
      schemaVersion: CURRENT_EMPLOYEE_STORAGE_SCHEMA_VERSION,
      updatedAt: timestamp,
    });

    const next = [...existing];
    next[index] = updated;
    this.writeAllAtomically(next, timestamp);
    return structuredClone(updated);
  }

  async delete(id: string): Promise<void> {
    const existing = this.readAllOrThrow();
    const exists = existing.some((item) => item.id === id);
    if (!exists) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Data karyawan yang ingin dihapus tidak ditemukan.',
      );
    }

    const next = existing.filter((item) => item.id !== id);
    this.writeAllAtomically(next, this.now().toISOString());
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
    if (!this.storage) return null;
    try {
      return this.storage.getItem(EMPLOYEES_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  async clearCorruptedStorage(): Promise<void> {
    const storage = this.requireStorage();
    storage.removeItem(EMPLOYEES_STORAGE_KEY);
    storage.removeItem(EMPLOYEES_STORAGE_META_KEY);
  }
}
