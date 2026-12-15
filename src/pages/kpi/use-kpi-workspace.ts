import { useCallback, useEffect, useState } from 'react';
import type { KpiGeneralConfig } from '../../data/schemas/kpi-general-schema';
import { kpiRecordService } from '../../features/kpi/kpi-record-service';

export function getDefaultMonthYearLabel(
  timeZone = 'Asia/Jakarta',
  now: Date = new Date(),
): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone,
    month: 'long',
    year: 'numeric',
  }).format(now);
}

export function useKpiWorkspaceState(roleCode: string | undefined) {
  const [generalConfig, setGeneralConfig] = useState<KpiGeneralConfig | null>(null);
  const [generalLoading, setGeneralLoading] = useState(true);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    if (!roleCode) {
      setGeneralConfig(null);
      setGeneralLoading(false);
      return;
    }

    setGeneralLoading(true);
    try {
      const config = await kpiRecordService.getGeneralConfig();
      setGeneralConfig(config);
    } catch {
      const defaults = await kpiRecordService.getGeneralDefaults();
      setGeneralConfig(defaults);
    } finally {
      setGeneralLoading(false);
    }
  }, [roleCode]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  return {
    generalConfig,
    setGeneralConfig,
    generalLoading,
    feedbackMessage,
    setFeedbackMessage,
  };
}
