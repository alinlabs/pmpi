import rawKpiCatalog from '../json/kpi-definitions.json';
import { kpiCatalogSchema, type KpiDefinition } from '../schemas/kpi-definition-schema';
import type { KpiRepository } from './repository-contracts';

let cachedKpiDefinitions: KpiDefinition[] | null = null;

function loadValidatedKpiDefinitions(): KpiDefinition[] {
  if (!cachedKpiDefinitions) {
    cachedKpiDefinitions = kpiCatalogSchema.parse(rawKpiCatalog).items;
  }
  return cachedKpiDefinitions;
}

export class JsonKpiRepository implements KpiRepository {
  async list(): Promise<KpiDefinition[]> {
    return structuredClone(loadValidatedKpiDefinitions());
  }

  async listByRoleCode(roleCode: string): Promise<KpiDefinition[]> {
    const matches = loadValidatedKpiDefinitions().filter((item) =>
      item.roleCodes.includes(roleCode),
    );
    return structuredClone(matches);
  }

  async getByCode(code: string): Promise<KpiDefinition | null> {
    const match = loadValidatedKpiDefinitions().find((item) => item.code === code);
    return match ? structuredClone(match) : null;
  }
}
