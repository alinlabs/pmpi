import { Settings } from 'lucide-react';
import { TextInput } from '../../components/form-field';
import {
  resolveSegmentedLetterNumber,
  type OfficialLetterNumberParts,
} from '../../features/documents/hrga-letter-number';
import type {
  LetterDateFormat,
  LetterNumberSeparator,
} from '../../features/documents/letter-number-format-settings';

export type LetterNumberSegmentKey = 'seq' | 'code' | 'day' | 'month' | 'year';

export interface LetterNumberSegmentedInputProps {
  idPrefix: string;
  label: string;
  seq: string;
  code: string;
  day?: string;
  includeDate?: boolean | null;
  dateFormat?: LetterDateFormat | '';
  separator?: LetterNumberSeparator;
  month: string;
  year: string;
  autoParts: OfficialLetterNumberParts;
  error?: string;
  formatCustomized?: boolean;
  onOpenFormatSettings?: () => void;
  onSegmentChange: (segment: LetterNumberSegmentKey, value: string) => void;
}

export function LetterNumberSegmentedInput({
  idPrefix,
  label,
  seq,
  code,
  day = '',
  includeDate = null,
  dateFormat = '',
  separator,
  month,
  year,
  autoParts,
  error,
  formatCustomized = false,
  onOpenFormatSettings,
  onSegmentChange,
}: LetterNumberSegmentedInputProps) {
  const resolved = resolveSegmentedLetterNumber(
    {
      seq,
      code,
      day,
      includeDate,
      dateFormat: dateFormat || undefined,
      separator,
      month,
      year,
    },
    autoParts,
  );
  const sep = resolved.effectiveSeparator;

  return (
    <fieldset className="min-w-0 w-full space-y-2">
      <legend className="sr-only">{label}</legend>

      <div
        className={
          resolved.effectiveIncludeDate
            ? 'grid grid-cols-2 sm:grid-cols-[minmax(64px,0.7fr)_auto_minmax(120px,1.4fr)_auto_minmax(60px,0.6fr)_auto_minmax(68px,0.75fr)_auto_minmax(120px,1.05fr)] items-end gap-x-2 gap-y-2.5'
            : 'grid grid-cols-2 sm:grid-cols-[minmax(80px,0.75fr)_auto_minmax(140px,1.5fr)_auto_minmax(84px,0.8fr)_auto_minmax(128px,1.1fr)] items-end gap-x-2 gap-y-2.5'
        }
      >
        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-seq`}
            className="block text-xs font-medium text-ink-secondary"
          >
            Nomor
          </label>
          <TextInput
            id={`${idPrefix}-seq`}
            name="letterNoSeq"
            value={seq}
            onChange={(event) => onSegmentChange('seq', event.target.value)}
            placeholder={autoParts.seq}
            hasError={Boolean(error)}
            className="tabular-nums"
          />
        </div>

        <span
          data-testid="letter-number-separator"
          className="hidden sm:flex items-center justify-center h-10 text-ink-muted font-mono font-semibold select-none"
          aria-hidden="true"
        >
          {sep}
        </span>

        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-code`}
            className="block text-xs font-medium text-ink-secondary"
          >
            Code
          </label>
          <TextInput
            id={`${idPrefix}-code`}
            name="letterNoCode"
            value={code}
            onChange={(event) => onSegmentChange('code', event.target.value)}
            placeholder={autoParts.code}
            hasError={Boolean(error)}
            className="tabular-nums"
          />
        </div>

        {resolved.effectiveIncludeDate ? (
          <>
            <span
              data-testid="letter-number-separator"
              className="hidden sm:flex items-center justify-center h-10 text-ink-muted font-mono font-semibold select-none"
              aria-hidden="true"
            >
              {sep}
            </span>

            <div className="space-y-1">
              <label
                htmlFor={`${idPrefix}-day`}
                className="block text-xs font-medium text-ink-secondary"
              >
                Tanggal
              </label>
              <TextInput
                id={`${idPrefix}-day`}
                name="letterNoDay"
                value={day}
                onChange={(event) => onSegmentChange('day', event.target.value)}
                placeholder={resolved.effectiveDayPlaceholder}
                hasError={Boolean(error)}
                className="tabular-nums"
                inputMode={resolved.effectiveDateFormat === 'roman' ? 'text' : 'numeric'}
              />
            </div>
          </>
        ) : null}

        <span
          data-testid="letter-number-separator"
          className="hidden sm:flex items-center justify-center h-10 text-ink-muted font-mono font-semibold select-none"
          aria-hidden="true"
        >
          {sep}
        </span>

        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-month`}
            className="block text-xs font-medium text-ink-secondary"
          >
            Bulan
          </label>
          <TextInput
            id={`${idPrefix}-month`}
            name="letterNoMonth"
            value={month}
            onChange={(event) => onSegmentChange('month', event.target.value)}
            placeholder={autoParts.month}
            hasError={Boolean(error)}
            className="tabular-nums"
          />
        </div>

        <span
          data-testid="letter-number-separator"
          className="hidden sm:flex items-center justify-center h-10 text-ink-muted font-mono font-semibold select-none"
          aria-hidden="true"
        >
          {sep}
        </span>

        <div
          className={
            resolved.effectiveIncludeDate
              ? 'col-span-2 sm:col-span-1 space-y-1'
              : 'space-y-1'
          }
        >
          <label
            htmlFor={`${idPrefix}-year`}
            className="block text-xs font-medium text-ink-secondary"
          >
            Tahun
          </label>
          <div className="flex items-center gap-2 min-w-0">
            <TextInput
              id={`${idPrefix}-year`}
              name="letterNoYear"
              value={year}
              onChange={(event) => onSegmentChange('year', event.target.value)}
              placeholder={autoParts.year}
              hasError={Boolean(error)}
              className="tabular-nums flex-1 min-w-0"
            />
            {onOpenFormatSettings ? (
              <button
                type="button"
                data-testid={`${idPrefix}-format-settings-btn`}
                onClick={onOpenFormatSettings}
                aria-label={`Atur format ${label}`}
                title="Atur format nomor surat"
                className={`inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                  formatCustomized
                    ? 'border-brand/50 bg-brand-soft/60 text-brand hover:bg-brand-soft'
                    : 'border-border-base bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink hover:border-border-strong'
                }`}
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-danger leading-snug">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
