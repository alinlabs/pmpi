import { Button } from '../../../components/button';
import { LoadingState } from '../../../components/loading-state';
import type { JobRole } from '../../../data/schemas/job-role-schema';
import type { KpiDefinition, KpiFrequency } from '../../../data/schemas/kpi-definition-schema';
import type { KpiGeneralConfig } from '../../../data/schemas/kpi-general-schema';
import type { WeightValidationResult } from '../../../features/kpi/kpi-calculator';
import { KpiGeneralSettingsEditor } from './kpi-general-settings-editor';
import { KpiRoleScorecard, type UnifiedKpiGroupFilter } from './kpi-role-scorecard';

export type KpiWorkspaceView = 'standar' | 'hrd';

export interface KpiWorkspaceProps {
  view: KpiWorkspaceView;
  onChangeView: (view: KpiWorkspaceView) => void;
  onCreateRecord: () => void;
  role: JobRole;
  roleKpis: readonly KpiDefinition[];
  weightSummary: WeightValidationResult;
  generalConfig: KpiGeneralConfig | null;
  generalLoading: boolean;
  feedbackMessage: string | null;
  onDismissFeedback: () => void;
  onGeneralConfigSaved: (nextConfig: KpiGeneralConfig, notice: string) => void;
  searchQuery?: string;
  groupFilter?: UnifiedKpiGroupFilter;
  frequencyFilter?: KpiFrequency | '';
  onResetSearchFilters?: () => void;
}

export function KpiWorkspace({
  view,
  onChangeView,
  onCreateRecord,
  role,
  roleKpis,
  weightSummary,
  generalConfig,
  generalLoading,
  feedbackMessage,
  onDismissFeedback,
  onGeneralConfigSaved,
  searchQuery,
  groupFilter,
  frequencyFilter,
  onResetSearchFilters,
}: KpiWorkspaceProps) {
  return (
    <div className="space-y-5 print:space-y-0">
      {feedbackMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="screen-only rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm text-ink flex items-start sm:items-center justify-between gap-3"
        >
          <p className="leading-relaxed">{feedbackMessage}</p>
          <Button variant="tertiary" size="sm" onClick={onDismissFeedback}>
            Tutup
          </Button>
        </div>
      ) : null}

      {view === 'hrd' ? (
        generalLoading || !generalConfig ? (
          <LoadingState label="Memuat pengaturan standar KPI Umum..." rows={4} />
        ) : (
          <KpiGeneralSettingsEditor
            config={generalConfig}
            onSaved={(nextConfig, notice) => {
              onGeneralConfigSaved(nextConfig, notice);
              onChangeView('standar');
            }}
            onCancel={() => onChangeView('standar')}
          />
        )
      ) : generalLoading ? (
        <LoadingState label="Memuat standar KPI staff..." rows={4} />
      ) : (
        <KpiRoleScorecard
          scorecard={{
            role,
            items: [...roleKpis],
            weightSummary,
          }}
          generalConfig={generalConfig}
          searchQuery={searchQuery}
          groupFilter={groupFilter}
          frequencyFilter={frequencyFilter}
          onResetFilters={onResetSearchFilters}
          onCreateRecord={onCreateRecord}
          onConfigureGeneral={() => onChangeView('hrd')}
        />
      )}
    </div>
  );
}
