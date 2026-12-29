import { Star } from 'lucide-react';
import type { KpiScoringInputMode } from '../../../data/schemas/kpi-record-schema';
import {
  rating5ToScore100,
  score100ToRating5,
} from '../../../features/kpi/kpi-calculator';

const RATING_LEVELS = [
  { level: 1, label: 'Kurang Sekali', score100: 20 },
  { level: 2, label: 'Kurang', score100: 40 },
  { level: 3, label: 'Cukup', score100: 60 },
  { level: 4, label: 'Baik', score100: 80 },
  { level: 5, label: 'Sangat Baik', score100: 100 },
] as const;

const SEEKBAR_TICKS = [
  { score100: 0, rating5: 0 },
  { score100: 20, rating5: 1 },
  { score100: 40, rating5: 2 },
  { score100: 60, rating5: 3 },
  { score100: 80, rating5: 4 },
  { score100: 100, rating5: 5 },
] as const;

export function formatRating5Id(rating5: number | null): string {
  if (rating5 === null) return '—';
  return rating5.toLocaleString('id-ID', {
    minimumFractionDigits: Number.isInteger(rating5) ? 0 : 1,
    maximumFractionDigits: 2,
  });
}

export function formatScore100Id(score100: number | null): string {
  if (score100 === null) return '—';
  return score100.toLocaleString('id-ID', {
    maximumFractionDigits: 2,
  });
}

export interface KpiScoringModeSwitchProps {
  value: KpiScoringInputMode;
  onChange: (nextMode: KpiScoringInputMode) => void;
}

const MODE_OPTIONS: Array<{
  id: KpiScoringInputMode;
  label: string;
}> = [
  { id: 'rating-scale', label: 'Rating (1–5)' },
  { id: 'seekbar', label: 'Seekbar' },
  { id: 'target-actual', label: 'Target & Realisasi' },
];

export function KpiScoringModeSwitch({ value, onChange }: KpiScoringModeSwitchProps) {
  return (
    <div className="bg-surface border border-border-base rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-ink">Metode Input Penilaian KPI</p>
        <p className="text-xs text-ink-secondary mt-0.5">
          Gunakan rating skala 1–5, atur nilai dengan seekbar (0–100 / 0–5), atau isi angka target &amp; realisasi.
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Metode input penilaian KPI"
        className="inline-flex items-center rounded-lg border border-border-base bg-surface-subtle p-1 shrink-0 self-start sm:self-auto"
      >
        {MODE_OPTIONS.map((option) => {
          const isSelected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(option.id)}
              className={[
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 cursor-pointer whitespace-nowrap',
                isSelected
                  ? 'bg-surface text-brand font-semibold border border-border-base shadow-xs'
                  : 'text-ink-secondary hover:text-ink border border-transparent',
              ].join(' ')}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface KpiRatingInputProps {
  idPrefix: string;
  mode: 'rating-scale' | 'seekbar';
  value: number | null;
  onChange: (nextScore100: number | null) => void;
  indicatorTitle: string;
}

export function KpiRatingInput({
  idPrefix,
  mode,
  value,
  onChange,
  indicatorTitle,
}: KpiRatingInputProps) {
  const rating5 = score100ToRating5(value);
  const sliderId = `${idPrefix}-seekbar`;
  const numericId = `${idPrefix}-numeric`;

  const exactLevelMatch =
    value !== null
      ? RATING_LEVELS.find((item) => item.score100 === value)?.level ?? null
      : null;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <label
          htmlFor={mode === 'seekbar' ? sliderId : undefined}
          className="text-xs font-medium text-ink-secondary"
        >
          Rating Penilaian (100 / 5)
          <span className="text-danger ml-0.5" aria-hidden="true">
            *
          </span>
        </label>

        <p className="text-xs tabular-nums text-ink-secondary">
          {value !== null ? (
            <>
              <span className="font-semibold text-ink">{formatScore100Id(value)} / 100</span>
              <span className="mx-1.5 text-ink-muted">·</span>
              <span className="font-semibold text-brand">{formatRating5Id(rating5)} / 5</span>
            </>
          ) : (
            <span className="text-ink-muted">Belum dinilai</span>
          )}
        </p>
      </div>

      {mode === 'rating-scale' ? (
        <div className="space-y-2">
          <div
            role="radiogroup"
            aria-label={`Rating untuk ${indicatorTitle}`}
            className="grid grid-cols-5 gap-2"
          >
            {RATING_LEVELS.map((item) => {
              const isSelected = exactLevelMatch === item.level;
              const isFilledStar = rating5 !== null && item.level <= Math.round(rating5);
              return (
                <button
                  key={item.level}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`Rating ${item.level} dari 5 (${item.score100} dari 100 — ${item.label})`}
                  onClick={() => onChange(rating5ToScore100(item.level))}
                  className={[
                    'min-h-[44px] px-2 py-2 rounded-lg border text-center transition-colors duration-150 cursor-pointer flex flex-col items-center justify-center gap-0.5',
                    isSelected
                      ? 'border-brand bg-brand-soft text-brand font-semibold'
                      : 'border-border-base bg-surface text-ink hover:bg-surface-subtle',
                  ].join(' ')}
                >
                  <span className="inline-flex items-center gap-1 text-sm tabular-nums leading-none">
                    <Star
                      className={`w-3.5 h-3.5 ${
                        isSelected || isFilledStar
                          ? 'fill-brand text-brand'
                          : 'text-ink-muted'
                      }`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>{item.level}/5</span>
                  </span>
                  <span className="text-[11px] text-ink-muted tabular-nums leading-tight">
                    {item.score100}/100
                  </span>
                </button>
              );
            })}
          </div>

          {value !== null && exactLevelMatch === null ? (
            <p className="text-xs text-ink-muted tabular-nums">
              Nilai saat ini {formatScore100Id(value)} / 100 ({formatRating5Id(rating5)} / 5) dari
              seekbar. Pilih 1–5 atau ubah kembali lewat Seekbar.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <input
              id={sliderId}
              type="range"
              min={0}
              max={100}
              step={1}
              value={value ?? 0}
              aria-label={`Seekbar penilaian untuk ${indicatorTitle}`}
              onChange={(event) => onChange(Number(event.target.value))}
              className="flex-1 min-w-0 h-2 bg-surface-subtle rounded-lg cursor-pointer accent-brand"
            />
            <div className="w-24 shrink-0">
              <label htmlFor={numericId} className="sr-only">
                Nilai skor 0 sampai 100 untuk {indicatorTitle}
              </label>
              <input
                id={numericId}
                type="number"
                min={0}
                max={100}
                step={1}
                value={value === null ? '' : value}
                placeholder="0–100"
                onChange={(event) => {
                  const raw = event.target.value.trim();
                  if (raw === '') {
                    onChange(null);
                    return;
                  }
                  const num = Number(raw);
                  if (Number.isFinite(num)) {
                    onChange(Math.max(0, Math.min(100, num)));
                  }
                }}
                className="w-full min-h-[38px] rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink text-right tabular-nums focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 text-[11px] tabular-nums">
            {SEEKBAR_TICKS.map((tick) => {
              const isTickActive = value === tick.score100;
              return (
                <button
                  key={tick.score100}
                  type="button"
                  onClick={() => onChange(tick.score100)}
                  className={[
                    'px-1.5 py-0.5 rounded transition-colors cursor-pointer',
                    isTickActive
                      ? 'text-brand font-semibold bg-brand-soft'
                      : 'text-ink-muted hover:text-ink hover:bg-surface-subtle',
                  ].join(' ')}
                >
                  {tick.score100} ({tick.rating5}/5)
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
