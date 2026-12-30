import { FormField, TextInput } from '../../../components/form-field';
import type { KpiRecordEntry, KpiScoringInputMode } from '../../../data/schemas/kpi-record-schema';
import {
  computeUnifiedEntryContribution,
  score100ToRating5,
  type KpiEvaluationResult,
  type KpiSectionScoreSummary,
} from '../../../features/kpi/kpi-calculator';
import {
  formatKpiDirectionLabel,
  formatKpiFrequencyLabel,
} from '../../../lib/formatters';
import { formatRating5Id, KpiRatingInput } from './kpi-rating-input';

export interface EditableKpiEntryState extends KpiRecordEntry {
  targetInput: string;
  actualInput: string;
  ratingScore: number | null;
}

function formatScoreDisplay(value: number | null): string {
  if (value === null) return '—';
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatWeightDisplay(value: number): string {
  return Number.isInteger(value)
    ? `${value}%`
    : `${value.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;
}

function formatAchievementPercent(evaluation: KpiEvaluationResult | undefined): string {
  if (!evaluation || evaluation.achievementRatio === null) {
    return '—';
  }
  return `${Math.round(evaluation.achievementRatio * 1000) / 10}%`;
}

export interface KpiRecordEntryGroupProps {
  section: 'general' | 'role';
  groupTitle: string;
  groupSubtitle: string;
  sharePercent: number;
  contributionScore: number;
  inputMode: KpiScoringInputMode;
  entries: readonly EditableKpiEntryState[];
  sectionEvaluation: KpiSectionScoreSummary;
  onUpdateEntry: (index: number, patch: Partial<EditableKpiEntryState>) => void;
}

export function KpiRecordEntryGroup({
  section,
  groupTitle,
  groupSubtitle,
  sharePercent,
  contributionScore,
  inputMode,
  entries,
  sectionEvaluation,
  onUpdateEntry,
}: KpiRecordEntryGroupProps) {
  const isRatingMode = inputMode === 'rating-scale' || inputMode === 'seekbar';

  return (
    <div className="divide-y divide-border-base">
      <div className="px-5 py-3.5 sm:px-6 bg-surface-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">{groupTitle}</h3>
          <p className="text-xs text-ink-muted mt-0.5">{groupSubtitle}</p>
        </div>
        <div className="text-left sm:text-right text-xs tabular-nums">
          <p className="font-semibold text-ink">
            Skor Kelompok: {formatScoreDisplay(contributionScore)} / {sharePercent}
          </p>
          <p className="text-ink-muted">
            Bobot {sharePercent}% · {sectionEvaluation.evaluatedCount}/
            {sectionEvaluation.totalCount} indikator terisi
          </p>
        </div>
      </div>

      {entries.map((entry, index) => {
        const entryEval = sectionEvaluation.entries[index]?.evaluation;
        const effectiveWeight =
          sectionEvaluation.totalWeight > 0 &&
          Math.abs(sectionEvaluation.totalWeight - sharePercent) > 1e-6
            ? Math.round((entry.weight / sectionEvaluation.totalWeight) * sharePercent * 100) / 100
            : entry.weight;
        const directScore = computeUnifiedEntryContribution({
          weightedScore: entryEval?.weightedScore ?? null,
          sectionTotalWeight: sectionEvaluation.totalWeight,
          sectionSharePercent: sharePercent,
        });

        const targetId = `${section}-target-${index}`;
        const actualId = `${section}-actual-${index}`;
        const notesId = `${section}-notes-${index}`;

        return (
          <div key={entry.code} className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-mono text-ink-muted tabular-nums">
                  {entry.code} · {formatKpiFrequencyLabel(entry.frequency)} · Satuan: {entry.unit}
                </p>
                <h4 className="mt-0.5 text-sm font-semibold text-ink leading-snug">
                  {entry.title}
                </h4>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {formatKpiDirectionLabel(entry.direction)} · Sumber: {entry.dataSource}
                </p>
              </div>

              <div className="shrink-0 sm:text-right text-xs tabular-nums">
                <p className="font-semibold text-ink">Bobot: {formatWeightDisplay(effectiveWeight)}</p>
                <p className="text-ink-muted">
                  {isRatingMode ? (
                    <>
                      Rating:{' '}
                      <span className="font-medium text-ink">
                        {formatRating5Id(score100ToRating5(entry.ratingScore))} / 5
                      </span>{' '}
                      · Skor:{' '}
                      <span className="font-medium text-ink">
                        {formatScoreDisplay(directScore)} / {effectiveWeight}
                      </span>
                    </>
                  ) : (
                    <>
                      Capaian: {formatAchievementPercent(entryEval)} · Skor:{' '}
                      <span className="font-medium text-ink">
                        {formatScoreDisplay(directScore)} / {effectiveWeight}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {isRatingMode ? (
              <div className="space-y-3">
                <KpiRatingInput
                  idPrefix={`${section}-rating-${index}`}
                  mode={inputMode === 'seekbar' ? 'seekbar' : 'rating-scale'}
                  value={entry.ratingScore}
                  indicatorTitle={entry.title}
                  onChange={(nextScore) => onUpdateEntry(index, { ratingScore: nextScore })}
                />

                <FormField
                  id={notesId}
                  label="Catatan Bukti / Keterangan"
                  optionalText="opsional"
                >
                  <TextInput
                    id={notesId}
                    value={entry.notes}
                    onChange={(event) => onUpdateEntry(index, { notes: event.target.value })}
                    placeholder="Ringkasan bukti pencapaian atau kendala..."
                  />
                </FormField>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <FormField
                  id={targetId}
                  label={`Target (${entry.unit})`}
                  required
                  className="sm:col-span-3"
                >
                  <TextInput
                    id={targetId}
                    type="number"
                    min={0}
                    step="any"
                    value={entry.targetInput}
                    onChange={(event) =>
                      onUpdateEntry(index, { targetInput: event.target.value })
                    }
                    placeholder="Isi target"
                    className="tabular-nums"
                  />
                </FormField>

                <FormField
                  id={actualId}
                  label={`Realisasi (${entry.unit})`}
                  required
                  className="sm:col-span-3"
                >
                  <TextInput
                    id={actualId}
                    type="number"
                    min={0}
                    step="any"
                    value={entry.actualInput}
                    onChange={(event) =>
                      onUpdateEntry(index, { actualInput: event.target.value })
                    }
                    placeholder="Isi realisasi"
                    className="tabular-nums"
                  />
                </FormField>

                <FormField
                  id={notesId}
                  label="Catatan Bukti / Keterangan"
                  optionalText="opsional"
                  className="sm:col-span-6"
                >
                  <TextInput
                    id={notesId}
                    value={entry.notes}
                    onChange={(event) => onUpdateEntry(index, { notes: event.target.value })}
                    placeholder="Ringkasan bukti pencapaian atau kendala..."
                  />
                </FormField>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
