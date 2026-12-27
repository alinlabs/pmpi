import rawDefaults from '../json/kpi-general-defaults.json';
import { validateRoleWeights } from '../../features/kpi/kpi-calculator';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  kpiGeneralConfigSchema,
  kpiGeneralUpdateInputSchema,
  type KpiGeneralConfig,
  type KpiGeneralUpdateInput,
} from '../schemas/kpi-general-schema';
import { StorageRepositoryError, type KpiGeneralRepository } from './repository-contracts';

export const KPI_GENERAL_CONFIG_STORAGE_KEY = 'my-pmpi:v1:kpi-general-config';
export const CURRENT_KPI_GENERAL_SCHEMA_VERSION = 1;

let cachedDefaultConfig: KpiGeneralConfig | null = null;

function loadDefaultGeneralConfig(): KpiGeneralConfig {
  if (!cachedDefaultConfig) {
    cachedDefaultConfig = kpiGeneralConfigSchema.parse(rawDefaults);
  }
  return cachedDefaultConfig;
}

export interface LocalStorageKpiGeneralRepositoryOptions {
  storage?: StorageLike | null;
  now?: () => Date;
}

export class LocalStorageKpiGeneralRepository implements KpiGeneralRepository {
  private readonly storage: StorageLike | null;
  private readonly now: () => Date;

  constructor(options: LocalStorageKpiGeneralRepositoryOptions = {}) {
    this.storage =
      options.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
    this.now = options.now ?? (() => new Date());
  }

  async getDefaults(): Promise<KpiGeneralConfig> {
    return structuredClone(loadDefaultGeneralConfig());
  }

  async getConfig(): Promise<KpiGeneralConfig> {
    if (!this.storage) {
      return structuredClone(loadDefaultGeneralConfig());
    }

    const raw = this.storage.getItem(KPI_GENERAL_CONFIG_STORAGE_KEY);
    if (raw === null) {
      return structuredClone(loadDefaultGeneralConfig());
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Pengaturan standar KPI Umum HRD di browser tidak dapat dibaca.',
        raw,
      );
    }

    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'schemaVersion' in parsed &&
      (parsed as { schemaVersion?: unknown }).schemaVersion !==
        CURRENT_KPI_GENERAL_SCHEMA_VERSION
    ) {
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Versi pengaturan KPI Umum HRD pada browser tidak cocok dengan versi saat ini.',
        raw,
      );
    }

    const validated = kpiGeneralConfigSchema.safeParse(parsed);
    if (!validated.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur pengaturan standar KPI Umum HRD pada browser tidak valid.',
        raw,
      );
    }

    return structuredClone(validated.data);
  }

  async saveConfig(input: KpiGeneralUpdateInput): Promise<KpiGeneralConfig> {
    if (!this.storage) {
      throw new StorageRepositoryError(
        'STORAGE_UNAVAILABLE',
        'Penyimpanan lokal browser tidak tersedia atau diblokir pada perangkat ini.',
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

    const nextConfig = kpiGeneralConfigSchema.parse({
      schemaVersion: CURRENT_KPI_GENERAL_SCHEMA_VERSION,
      ...parsedInput.data,
      updatedAt: this.now().toISOString(),
    });

    try {
      this.storage.setItem(KPI_GENERAL_CONFIG_STORAGE_KEY, JSON.stringify(nextConfig));
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan standar KPI Umum HRD ke penyimpanan browser.',
      );
    }

    return structuredClone(nextConfig);
  }

  async resetToDefaults(): Promise<KpiGeneralConfig> {
    if (this.storage) {
      this.storage.removeItem(KPI_GENERAL_CONFIG_STORAGE_KEY);
    }
    return structuredClone(loadDefaultGeneralConfig());
  }
}
