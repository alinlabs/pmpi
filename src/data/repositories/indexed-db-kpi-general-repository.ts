import rawDefaults from '../json/kpi-general-defaults.json';
import { validateRoleWeights } from '../../features/kpi/kpi-calculator';
import {
  LOCAL_DB_STORES,
  resolveBrowserIndexedDb,
  type LocalDatabaseDriver,
} from '../../lib/indexed-db';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  kpiGeneralConfigSchema,
  kpiGeneralUpdateInputSchema,
  type KpiGeneralConfig,
  type KpiGeneralUpdateInput,
} from '../schemas/kpi-general-schema';
import {
  CURRENT_KPI_GENERAL_SCHEMA_VERSION,
  KPI_GENERAL_CONFIG_STORAGE_KEY,
} from './local-storage-kpi-general-repository';
import { StorageRepositoryError, type KpiGeneralRepository } from './repository-contracts';

export const INDEXED_KPI_GENERAL_RECORD_KEY = 'default';
export const INDEXED_KPI_GENERAL_META_KEY = 'kpiGeneral:meta';

type StoredKpiGeneralEntry = KpiGeneralConfig & { key: string };

let cachedDefaultConfig: KpiGeneralConfig | null = null;

function loadDefaultGeneralConfig(): KpiGeneralConfig {
  if (!cachedDefaultConfig) {
    cachedDefaultConfig = kpiGeneralConfigSchema.parse(rawDefaults);
  }
  return cachedDefaultConfig;
}

export interface IndexedDbKpiGeneralRepositoryOptions {
  db?: LocalDatabaseDriver | null;
  legacyStorage?: StorageLike | null;
  now?: () => Date;
}

export class IndexedDbKpiGeneralRepository implements KpiGeneralRepository {
  private readonly db: LocalDatabaseDriver | null;
  private readonly legacyStorage: StorageLike | null;
  private readonly now: () => Date;

  constructor(options: IndexedDbKpiGeneralRepositoryOptions = {}) {
    this.db = options.db === undefined ? resolveBrowserIndexedDb() : options.db;
    this.legacyStorage =
      options.legacyStorage === undefined
        ? resolveBrowserLocalStorage()
        : options.legacyStorage;
    this.now = options.now ?? (() => new Date());
  }

  private readLegacyConfig(): KpiGeneralConfig | null {
    if (!this.legacyStorage) return null;
    const raw = this.legacyStorage.getItem(KPI_GENERAL_CONFIG_STORAGE_KEY);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw);
      const validated = kpiGeneralConfigSchema.safeParse(parsed);
      return validated.success ? validated.data : null;
    } catch {
      return null;
    }
  }

  async getDefaults(): Promise<KpiGeneralConfig> {
    return structuredClone(loadDefaultGeneralConfig());
  }

  async getConfig(): Promise<KpiGeneralConfig> {
    if (!this.db) {
      return structuredClone(loadDefaultGeneralConfig());
    }

    const stored = await this.db.get<StoredKpiGeneralEntry>(
      LOCAL_DB_STORES.kpiGeneral,
      INDEXED_KPI_GENERAL_RECORD_KEY,
    );

    if (!stored) {
      const migrated = this.readLegacyConfig();
      if (migrated) {
        const entry: StoredKpiGeneralEntry = {
          ...migrated,
          key: INDEXED_KPI_GENERAL_RECORD_KEY,
        };
        await this.db.putRecordWithMeta(LOCAL_DB_STORES.kpiGeneral, entry, {
          key: INDEXED_KPI_GENERAL_META_KEY,
          schemaVersion: CURRENT_KPI_GENERAL_SCHEMA_VERSION,
          updatedAt: migrated.updatedAt ?? this.now().toISOString(),
          recordCount: 1,
        });
        return structuredClone(migrated);
      }
      return structuredClone(loadDefaultGeneralConfig());
    }

    if (
      'schemaVersion' in stored &&
      stored.schemaVersion !== CURRENT_KPI_GENERAL_SCHEMA_VERSION
    ) {
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Versi pengaturan KPI Umum HRD pada IndexedDB tidak cocok dengan versi saat ini.',
        JSON.stringify(stored, null, 2),
      );
    }

    const validated = kpiGeneralConfigSchema.safeParse(stored);
    if (!validated.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur pengaturan standar KPI Umum HRD pada IndexedDB tidak valid.',
        JSON.stringify(stored, null, 2),
      );
    }

    return structuredClone(validated.data);
  }

  async saveConfig(input: KpiGeneralUpdateInput): Promise<KpiGeneralConfig> {
    if (!this.db) {
      throw new StorageRepositoryError(
        'STORAGE_UNAVAILABLE',
        'IndexedDB browser tidak tersedia atau diblokir pada perangkat ini.',
      );
    }

    const parsedInput = kpiGeneralUpdateInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Pengaturan KPI Umum HRD tidak valid.',
      );
    }

    const activeItems = parsedInput.data.items.filter((item) => item.active);
    if (parsedInput.data.generalSharePercent > 0) {
      if (activeItems.length === 0) {
        throw new StorageRepositoryError(
          'VALIDATION_ERROR',
          'Aktifkan minimal 1 indikator KPI Umum HRD jika porsi bobot KPI Umum lebih dari 0%.',
        );
      }
      const weightSummary = validateRoleWeights(
        activeItems.map((item) => item.weight),
        parsedInput.data.generalSharePercent,
      );
      if (!weightSummary.isComplete) {
        throw new StorageRepositoryError(
          'VALIDATION_ERROR',
          `Total bobot indikator KPI Umum HRD yang aktif harus tepat ${parsedInput.data.generalSharePercent}% (saat ini ${weightSummary.totalWeight}%).`,
        );
      }
    }

    const timestamp = this.now().toISOString();
    const nextConfig = kpiGeneralConfigSchema.parse({
      schemaVersion: CURRENT_KPI_GENERAL_SCHEMA_VERSION,
      ...parsedInput.data,
      updatedAt: timestamp,
    });

    try {
      const entry: StoredKpiGeneralEntry = {
        ...nextConfig,
        key: INDEXED_KPI_GENERAL_RECORD_KEY,
      };
      await this.db.putRecordWithMeta(LOCAL_DB_STORES.kpiGeneral, entry, {
        key: INDEXED_KPI_GENERAL_META_KEY,
        schemaVersion: CURRENT_KPI_GENERAL_SCHEMA_VERSION,
        updatedAt: timestamp,
        recordCount: 1,
      });
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan standar KPI Umum HRD ke IndexedDB lokal.',
      );
    }

    return structuredClone(nextConfig);
  }

  async resetToDefaults(): Promise<KpiGeneralConfig> {
    if (this.db) {
      await this.db.clearStoreAndMeta(
        LOCAL_DB_STORES.kpiGeneral,
        INDEXED_KPI_GENERAL_META_KEY,
      );
    }
    return structuredClone(loadDefaultGeneralConfig());
  }
}
