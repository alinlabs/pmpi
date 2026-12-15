import { useMemo } from 'react';
import { Button } from '../../../components/button';
import { EmptyState } from '../../../components/empty-state';
import { COMPANY_NAME } from '../../../components/navigation-items';
import { useHeaderSearchOpen } from '../../../components/page-header-context';
import type { KpiFrequency } from '../../../data/schemas/kpi-definition-schema';
import type { KpiGeneralConfig } from '../../../data/schemas/kpi-general-schema';
import type { KpiRoleScorecardDetail } from '../../../features/kpi/kpi-service';
import {
  formatContentStatusLabel,
  formatKpiDirectionLabel,
  formatKpiFrequencyLabel,
} from '../../../lib/formatters';
import { KpiTargetDisplay } from './kpi-target-display';

export type UnifiedKpiGroupFilter = 'all' | 'general' | 'role';

export const KPI_FREQUENCIES: readonly KpiFrequency[] = [
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'annual',
];

export interface KpiRoleScorecardProps {
  scorecard: KpiRoleScorecardDetail;
  generalConfig?: KpiGeneralConfig | null;
  searchQuery?: string;
  groupFilter?: UnifiedKpiGroupFilter;
  frequencyFilter?: KpiFrequency | '';
  onResetFilters?: () => void;
  onCreateRecord?: () => void;
  onConfigureGeneral?: () => void;
}

interface UnifiedKpiRow {
  group: 'general' | 'role';
  code: string;
  title: string;
  outcome: string;
  formulaDescription: string;
  dataSource: string;
  unit: string;
  direction: 'higher-is-better' | 'lower-is-better';
  frequency: KpiFrequency;
  suggestedTarget: number | null;
  weight: number;
}

function formatPercentValue(value: number): string {
  return Number.isInteger(value)
    ? `${value}%`
    : `${value.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;
}

export function KpiRoleScorecard({
  scorecard,
  generalConfig,
  searchQuery = '',
  groupFilter = 'all',
  frequencyFilter = '',
  onResetFilters,
  onCreateRecord,
  onConfigureGeneral,
}: KpiRoleScorecardProps) {
  const { role, items, weightSummary } = scorecard;
  const isSearchMode = useHeaderSearchOpen();

  const activeGeneralItems = useMemo(
    () => (generalConfig ? generalConfig.items.filter((item) => item.active) : []),
    [generalConfig],
  );

  const generalSharePercent =
    generalConfig && activeGeneralItems.length > 0 ? generalConfig.generalSharePercent : 0;
  const roleSharePercent = Math.round((100 - generalSharePercent) * 100) / 100;

  const generalRows = useMemo<UnifiedKpiRow[]>(() => {
    if (generalSharePercent <= 0) return [];
    const rawSum = activeGeneralItems.reduce((sum, item) => sum + item.weight, 0);
    return activeGeneralItems.map((item) => ({
      group: 'general',
      code: item.code,
      title: item.title,
      outcome: item.outcome,
      formulaDescription: item.formulaDescription,
      dataSource: item.dataSource,
      unit: item.unit,
      direction: item.direction,
      frequency: item.frequency,
      suggestedTarget: item.suggestedTarget,
      weight:
        rawSum > 0 && Math.abs(rawSum - generalSharePercent) > 1e-6
          ? Math.round((item.weight / rawSum) * generalSharePercent * 100) / 100
          : item.weight,
    }));
  }, [activeGeneralItems, generalSharePercent]);

  const roleRows = useMemo<UnifiedKpiRow[]>(() => {
    const rawSum = weightSummary.totalWeight;
    return items.map((item) => ({
      group: 'role',
      code: item.code,
      title: item.title,
      outcome: item.outcome,
      formulaDescription: item.formulaDescription,
      dataSource: item.dataSource,
      unit: item.unit,
      direction: item.direction,
      frequency: item.frequency,
      suggestedTarget: item.suggestedTarget,
      weight:
        rawSum > 0 && Math.abs(rawSum - roleSharePercent) > 1e-6
          ? Math.round((item.weight / rawSum) * roleSharePercent * 100) / 100
          : item.weight,
    }));
  }, [items, weightSummary.totalWeight, roleSharePercent]);

  const allRows = useMemo(() => [...generalRows, ...roleRows], [generalRows, roleRows]);

  const generalTotalWeight = useMemo(
    () => Math.round(generalRows.reduce((acc, item) => acc + item.weight, 0) * 100) / 100,
    [generalRows],
  );
  const roleTotalWeight = useMemo(
    () => Math.round(roleRows.reduce((acc, item) => acc + item.weight, 0) * 100) / 100,
    [roleRows],
  );
  const combinedTotalWeight = Math.round((generalTotalWeight + roleTotalWeight) * 100) / 100;

  const filteredRows = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase('id-ID');
    return allRows.filter((item) => {
      if (groupFilter !== 'all' && item.group !== groupFilter) {
        return false;
      }
      if (frequencyFilter && item.frequency !== frequencyFilter) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      return [
        item.code,
        item.title,
        item.outcome,
        item.formulaDescription,
        item.dataSource,
      ].some((text) => text.toLocaleLowerCase('id-ID').includes(normalizedQuery));
    });
  }, [allRows, groupFilter, frequencyFilter, searchQuery]);

  const filteredGeneralRows = useMemo(
    () => filteredRows.filter((item) => item.group === 'general'),
    [filteredRows],
  );
  const filteredRoleRows = useMemo(
    () => filteredRows.filter((item) => item.group === 'role'),
    [filteredRows],
  );

  const hasDraftItems = items.some((item) => item.contentStatus === 'proposed-draft');

  function resetFilters() {
    onResetFilters?.();
  }

  function renderDesktopRows(rows: readonly UnifiedKpiRow[]) {
    return rows.map((item) => (
      <tr key={`${item.group}-${item.code}`} className="align-top">
        <td className="py-3.5 px-4 min-w-[220px]">
          <p className="text-xs font-mono text-ink-muted tabular-nums">{item.code}</p>
          <p className="mt-0.5 font-semibold text-ink leading-snug">{item.title}</p>
          <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
            Hasil: {item.outcome}
          </p>
        </td>
        <td className="py-3.5 px-4 min-w-[220px]">
          <p className="text-xs sm:text-[0.8125rem] text-ink leading-relaxed">
            {item.formulaDescription}
          </p>
          <p className="mt-1.5 text-xs text-ink-muted leading-snug">
            Sumber bukti: {item.dataSource}
          </p>
        </td>
        <td className="py-3.5 px-4 w-44">
          <p className="text-xs font-medium text-ink">Satuan: {item.unit}</p>
          <p className="mt-1 text-xs text-ink-secondary leading-snug">
            {formatKpiDirectionLabel(item.direction)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Frekuensi: {formatKpiFrequencyLabel(item.frequency)}
          </p>
        </td>
        <td className="py-3.5 px-4 w-44">
          {item.group === 'general' ? (
            item.suggestedTarget !== null ? (
              <p className="text-sm font-medium text-ink tabular-nums">
                {item.suggestedTarget} {item.unit}
              </p>
            ) : (
              <p className="text-sm font-medium text-ink">Ditetapkan HRD</p>
            )
          ) : (
            <KpiTargetDisplay suggestedTarget={item.suggestedTarget} unit={item.unit} />
          )}
        </td>
        <td className="py-3.5 px-4 w-20 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
          {formatPercentValue(item.weight)}
        </td>
      </tr>
    ));
  }

  function renderMobileCards(rows: readonly UnifiedKpiRow[]) {
    return rows.map((item) => (
      <section key={`${item.group}-${item.code}`} className="avoid-break p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-mono text-ink-muted tabular-nums">{item.code}</p>
            <h3 className="mt-0.5 text-sm font-semibold text-ink leading-snug">{item.title}</h3>
          </div>
          <p className="text-sm font-semibold text-ink tabular-nums shrink-0">
            Bobot {formatPercentValue(item.weight)}
          </p>
        </div>

        <p className="text-sm text-ink-secondary leading-relaxed">{item.outcome}</p>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-border-base text-xs">
          <div>
            <dt className="text-ink-muted">Satuan &amp; Arah</dt>
            <dd className="text-ink mt-0.5">
              {item.unit} · {formatKpiDirectionLabel(item.direction)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Frekuensi</dt>
            <dd className="text-ink mt-0.5">{formatKpiFrequencyLabel(item.frequency)}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-ink-muted">Rumus Pengukuran</dt>
            <dd className="text-ink mt-0.5 leading-relaxed">{item.formulaDescription}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-ink-muted">Target</dt>
            <dd className="mt-0.5">
              {item.group === 'general' ? (
                item.suggestedTarget !== null ? (
                  <p className="text-sm font-medium text-ink tabular-nums">
                    {item.suggestedTarget} {item.unit}
                  </p>
                ) : (
                  <p className="text-sm font-medium text-ink">Ditetapkan HRD</p>
                )
              ) : (
                <KpiTargetDisplay suggestedTarget={item.suggestedTarget} unit={item.unit} />
              )}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-ink-muted">Sumber Bukti / Data</dt>
            <dd className="text-ink mt-0.5 leading-snug">{item.dataSource}</dd>
          </div>
        </dl>
      </section>
    ));
  }

  return (
    <article className="print-document bg-surface border border-border-base rounded-lg p-6 sm:p-8 lg:p-10">
      <header className="pb-6 border-b border-border-base">
        <p className="text-xs font-medium text-ink-muted">{COMPANY_NAME}</p>
        <h1 className="mt-1.5 text-2xl sm:text-[1.75rem] font-semibold text-ink leading-tight">
          Standar &amp; Kartu Skor KPI — {role.title}
        </h1>
        <p className="mt-2.5 text-sm sm:text-[0.9375rem] text-ink-secondary max-w-[68ch] leading-relaxed">
          Satu kesatuan acuan penilaian kinerja staff {role.title} yang menggabungkan KPI Umum
          perusahaan ({formatPercentValue(generalSharePercent)}) dan KPI Khusus Posisi (
          {formatPercentValue(roleSharePercent)}) dengan total bobot {formatPercentValue(combinedTotalWeight)}.
        </p>

        <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3 pt-4 border-t border-border-base text-sm">
          <div className="space-y-0.5">
            <dt className="text-xs text-ink-muted">Departemen &amp; Kode</dt>
            <dd className="font-medium text-ink tabular-nums">
              {role.department} · <span className="font-mono">{role.code}</span>
            </dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-xs text-ink-muted">KPI Umum (HRD)</dt>
            <dd className="font-medium text-ink tabular-nums">
              {generalRows.length} KPI · Total bobot {formatPercentValue(generalTotalWeight)}
            </dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-xs text-ink-muted">KPI Khusus Posisi</dt>
            <dd className="font-medium text-ink tabular-nums">
              {roleRows.length} KPI · Total bobot {formatPercentValue(roleTotalWeight)}
            </dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-xs text-ink-muted">Total Skor Gabungan Staff</dt>
            <dd className="font-medium text-ink tabular-nums">
              {allRows.length} KPI · {formatPercentValue(combinedTotalWeight)} (
              {formatContentStatusLabel(role.contentStatus)})
            </dd>
          </div>
        </dl>
      </header>

      {hasDraftItems || role.contentStatus === 'proposed-draft' ? (
        <div className="mt-6 rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm text-ink-secondary leading-relaxed">
          Catatan: Acuan indikator ini merupakan model usulan awal untuk ditinjau manajemen{' '}
          {COMPANY_NAME}. Seluruh bobot KPI Umum ({formatPercentValue(generalSharePercent)}) dan
          KPI Khusus Posisi ({formatPercentValue(roleSharePercent)}) langsung dijumlahkan menjadi{' '}
          {formatPercentValue(combinedTotalWeight)} skor KPI staff.
        </div>
      ) : null}

      <section aria-label="Daftar indikator skor KPI gabungan staff" className="mt-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-border-base">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Daftar Indikator Penilaian Staff ({allRows.length} KPI)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
              KPI Umum {formatPercentValue(generalTotalWeight)} + KPI Posisi{' '}
              {formatPercentValue(roleTotalWeight)} = Total {formatPercentValue(combinedTotalWeight)}
            </p>
          </div>

          <div className="screen-only flex items-center gap-2 flex-wrap self-start sm:self-auto">
            {onConfigureGeneral ? (
              <Button variant="secondary" size="sm" onClick={onConfigureGeneral}>
                Atur KPI Umum ({formatPercentValue(generalSharePercent)})
              </Button>
            ) : null}
            {onCreateRecord ? (
              <Button variant="primary" size="sm" onClick={onCreateRecord}>
                Isi Record KPI
              </Button>
            ) : null}
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="Indikator KPI tidak ditemukan"
              description="Tidak ada indikator KPI yang sesuai dengan kata kunci, kelompok, atau frekuensi yang dipilih."
              action={
                onResetFilters ? (
                  <Button variant="secondary" onClick={resetFilters}>
                    Tampilkan Semua KPI
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="print-table-wrap mt-4 hidden lg:block border border-border-base rounded-lg overflow-x-auto overflow-y-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-base bg-surface-subtle text-xs font-semibold text-ink-secondary">
                    <th scope="col" className="py-3 px-4">
                      Kode &amp; Indikator
                    </th>
                    <th scope="col" className="py-3 px-4">
                      Metode / Rumus &amp; Sumber Data
                    </th>
                    <th scope="col" className="py-3 px-4">
                      Satuan, Arah &amp; Frekuensi
                    </th>
                    <th scope="col" className="py-3 px-4">
                      Target
                    </th>
                    <th scope="col" className="py-3 px-4 text-right">
                      Bobot
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-base text-sm">
                  {isSearchMode ? (
                    renderDesktopRows(filteredRows)
                  ) : (
                    <>
                      {filteredGeneralRows.length > 0 ? (
                        <>
                          <tr className="bg-surface-subtle">
                            <td colSpan={4} className="py-2.5 px-4 text-xs font-semibold text-ink">
                              Bagian A · KPI Umum Perusahaan (Standar HRD)
                            </td>
                            <td className="py-2.5 px-4 text-right text-xs font-semibold text-ink tabular-nums whitespace-nowrap">
                              {formatPercentValue(generalTotalWeight)}
                            </td>
                          </tr>
                          {renderDesktopRows(filteredGeneralRows)}
                        </>
                      ) : null}

                      {filteredRoleRows.length > 0 ? (
                        <>
                          <tr className="bg-surface-subtle">
                            <td colSpan={4} className="py-2.5 px-4 text-xs font-semibold text-ink">
                              Bagian B · KPI Khusus Posisi ({role.title})
                            </td>
                            <td className="py-2.5 px-4 text-right text-xs font-semibold text-ink tabular-nums whitespace-nowrap">
                              {formatPercentValue(roleTotalWeight)}
                            </td>
                          </tr>
                          {renderDesktopRows(filteredRoleRows)}
                        </>
                      ) : null}
                    </>
                  )}
                </tbody>
                <tfoot>
                  <tr className="avoid-break border-t border-border-strong bg-surface-subtle text-sm font-semibold text-ink">
                    <td colSpan={4} className="py-3 px-4 text-right">
                      Total Bobot Skor KPI Staff (Umum {formatPercentValue(generalTotalWeight)} +
                      Posisi {formatPercentValue(roleTotalWeight)})
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                      {formatPercentValue(combinedTotalWeight)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="mt-4 lg:hidden border border-border-base rounded-lg divide-y divide-border-base">
              {isSearchMode ? (
                renderMobileCards(filteredRows)
              ) : (
                <>
                  {filteredGeneralRows.length > 0 ? (
                    <>
                      <div className="p-3.5 bg-surface-subtle flex items-center justify-between text-xs font-semibold text-ink">
                        <span>Bagian A · KPI Umum (HRD)</span>
                        <span className="tabular-nums">{formatPercentValue(generalTotalWeight)}</span>
                      </div>
                      {renderMobileCards(filteredGeneralRows)}
                    </>
                  ) : null}

                  {filteredRoleRows.length > 0 ? (
                    <>
                      <div className="p-3.5 bg-surface-subtle flex items-center justify-between text-xs font-semibold text-ink">
                        <span>Bagian B · KPI Khusus Posisi ({role.title})</span>
                        <span className="tabular-nums">{formatPercentValue(roleTotalWeight)}</span>
                      </div>
                      {renderMobileCards(filteredRoleRows)}
                    </>
                  ) : null}
                </>
              )}

              <div className="avoid-break p-4 bg-surface-subtle flex items-center justify-between text-sm font-semibold text-ink">
                <span>Total Bobot Skor KPI Staff</span>
                <span className="tabular-nums">{formatPercentValue(combinedTotalWeight)}</span>
              </div>
            </div>
          </>
        )}
      </section>

      <footer className="mt-10 pt-4 border-t border-border-base text-xs text-ink-muted flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
        <span>{COMPANY_NAME} — HR PMPI</span>
        <span>Standar skor KPI staff terpadu (Umum 40% + Posisi 60%)</span>
      </footer>
    </article>
  );
}
