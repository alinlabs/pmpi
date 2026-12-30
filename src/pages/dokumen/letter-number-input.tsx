import { Settings } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { FloatingPopover } from '../../components/floating-popover';
import { TextInput } from '../../components/form-field';
import { OptionCheckCircle } from '../../components/option-check-circle';
import {
  joinLetterCodeParts,
  resolveSegmentedLetterNumber,
  splitLetterCodeParts,
  type OfficialLetterNumberParts,
} from '../../features/documents/hrga-letter-number';
import type {
  LetterDateFormat,
  LetterNumberSeparator,
} from '../../features/documents/letter-number-format-settings';

export type LetterNumberSegmentKey = 'seq' | 'code' | 'day' | 'month' | 'year';
export type LetterNumberSeparatorKey =
  | 'seqSeparator'
  | 'codeSeparator'
  | 'dateSeparator'
  | 'monthSeparator';

const SEPARATOR_OPTIONS: ReadonlyArray<{
  value: LetterNumberSeparator;
  label: string;
}> = [
  { value: '/', label: 'Garis miring' },
  { value: '.', label: 'Titik' },
  { value: '-', label: 'Strip' },
];

interface InlineSeparatorControlProps {
  id: string;
  testId: string;
  ariaLabel: string;
  value: LetterNumberSeparator;
  onChange?: (value: LetterNumberSeparator) => void;
  className?: string;
}

function InlineSeparatorControl({
  id,
  testId,
  ariaLabel,
  value,
  onChange,
  className = '',
}: InlineSeparatorControlProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listboxId = useId();
  const [open, setOpen] = useState(false);

  if (!onChange) {
    return (
      <span
        data-testid={testId}
        className={`inline-flex items-center justify-center h-10 w-6 text-ink-muted font-mono font-semibold select-none shrink-0 ${className}`.trim()}
        aria-hidden="true"
      >
        {value}
      </span>
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const currentIdx = SEPARATOR_OPTIONS.findIndex((item) => item.value === value);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const nextIdx =
        (currentIdx + step + SEPARATOR_OPTIONS.length) % SEPARATOR_OPTIONS.length;
      onChange?.(SEPARATOR_OPTIONS[nextIdx].value);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        title={ariaLabel}
        data-testid={testId}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`inline-flex items-center justify-center font-mono font-semibold text-sm bg-surface text-ink border rounded-lg cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring shrink-0 h-10 w-8 px-0 ${
          open
            ? 'border-brand ring-2 ring-brand/15'
            : 'border-border-strong hover:border-brand/60 hover:bg-surface-subtle'
        } ${className}`.trim()}
      >
        <span>{value}</span>
      </button>

      <FloatingPopover
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpen(false)}
        minWidth={156}
        maxWidth={190}
        estimatedHeight={132}
        className="overflow-hidden"
      >
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          data-testid={`${testId}-popover`}
          className="p-1.5 space-y-0.5"
        >
          {SEPARATOR_OPTIONS.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-testid={`separator-option-${option.value === '/' ? 'slash' : option.value === '.' ? 'dot' : 'dash'}`}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  requestAnimationFrame(() => triggerRef.current?.focus());
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-md text-left text-xs transition-colors duration-100 cursor-pointer ${
                  isSelected
                    ? 'bg-brand-soft/80 text-ink font-medium'
                    : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded border border-border-base bg-surface font-mono font-bold text-sm text-ink shrink-0">
                    {option.value}
                  </span>
                  <span className="truncate">{option.label}</span>
                </span>
                <OptionCheckCircle selected={isSelected} size="sm" />
              </button>
            );
          })}
        </div>
      </FloatingPopover>
    </>
  );
}

export interface LetterNumberSegmentedInputProps {
  idPrefix: string;
  label: string;
  leadingField?: import('react').ReactNode;
  issueCity?: string;
  issueCityError?: string;
  onIssueCityChange?: (value: string) => void;
  seq: string;
  code: string;
  day?: string;
  includeDate?: boolean | null;
  dateFormat?: LetterDateFormat | '';
  separator?: LetterNumberSeparator;
  seqSeparator?: LetterNumberSeparator;
  codeSeparator?: LetterNumberSeparator;
  dateSeparator?: LetterNumberSeparator;
  monthSeparator?: LetterNumberSeparator;
  month: string;
  year: string;
  autoParts: OfficialLetterNumberParts;
  error?: string;
  formatCustomized?: boolean;
  onOpenFormatSettings?: () => void;
  onSegmentChange: (segment: LetterNumberSegmentKey, value: string) => void;
  onSeparatorChange?: (key: LetterNumberSeparatorKey, value: LetterNumberSeparator) => void;
}

export function LetterNumberSegmentedInput({
  idPrefix,
  label,
  leadingField,
  issueCity,
  issueCityError,
  onIssueCityChange,
  seq,
  code,
  day = '',
  includeDate = null,
  dateFormat = '',
  separator,
  seqSeparator,
  codeSeparator,
  dateSeparator,
  monthSeparator,
  month,
  year,
  autoParts,
  error,
  formatCustomized = false,
  onOpenFormatSettings,
  onSegmentChange,
  onSeparatorChange,
}: LetterNumberSegmentedInputProps) {
  const resolved = resolveSegmentedLetterNumber(
    {
      seq,
      code,
      day,
      includeDate,
      dateFormat: dateFormat || undefined,
      separator,
      seqSeparator,
      codeSeparator,
      dateSeparator,
      monthSeparator,
      month,
      year,
    },
    autoParts,
  );
  const seps = resolved.resolvedSeparators;
  const autoCodeParts = splitLetterCodeParts(autoParts.code, '-');
  const hasCustomCode = code.trim().length > 0;
  const customCodeParts = hasCustomCode
    ? splitLetterCodeParts(code, autoCodeParts.companySeparator)
    : {
        docCode: '',
        companySeparator: autoCodeParts.companySeparator,
        companyCode: '',
      };

  const companyFallbackCode = autoCodeParts.companyCode || 'PMPI';

  function emitComposedCode(
    nextDocRaw: string,
    nextSep: LetterNumberSeparator,
    nextCompanyRaw: string,
  ) {
    const nextDoc = nextDocRaw.trim();
    const nextCompany = nextCompanyRaw.trim();
    if (
      !nextDoc &&
      !nextCompany &&
      nextSep === autoCodeParts.companySeparator
    ) {
      onSegmentChange('code', '');
      return;
    }
    const effectiveDoc = nextDoc || autoCodeParts.docCode;
    const effectiveCompany = nextCompany || autoCodeParts.companyCode;
    if (
      effectiveDoc === autoCodeParts.docCode &&
      effectiveCompany === autoCodeParts.companyCode &&
      nextSep === autoCodeParts.companySeparator
    ) {
      onSegmentChange('code', '');
      return;
    }
    onSegmentChange(
      'code',
      joinLetterCodeParts({
        docCode: effectiveDoc,
        companySeparator: nextSep,
        companyCode: effectiveCompany,
      }),
    );
  }

  const resolvedLeadingNode =
    leadingField ??
    (onIssueCityChange ? (
      <div className="space-y-1">
        <label
          htmlFor="doc-issue-city"
          className="block text-xs font-medium text-ink-secondary"
        >
          Kota Pembuatan
        </label>
        <TextInput
          id="doc-issue-city"
          name="issueCity"
          value={issueCity ?? ''}
          onChange={(event) => onIssueCityChange(event.target.value)}
          placeholder="Jakarta"
          title="Kota pembuatan dokumen (kosongkan untuk default Jakarta)"
          hasError={Boolean(issueCityError)}
        />
      </div>
    ) : null);

  return (
    <fieldset className="min-w-0 w-full space-y-2">
      <legend className="sr-only">{label}</legend>

      <div className="w-full flex flex-wrap sm:flex-nowrap items-end gap-x-1.5 lg:gap-x-2 gap-y-2.5 min-w-0">
        {resolvedLeadingNode ? (
          <div className="w-full sm:w-auto sm:flex-[1.85] sm:min-w-[116px] sm:mr-1">
            {resolvedLeadingNode}
          </div>
        ) : null}

        <div className="flex-[0.85] min-w-[54px] space-y-1">
          <label
            htmlFor={`${idPrefix}-seq`}
            className="block text-xs font-medium text-ink-secondary truncate"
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
            className="tabular-nums text-center !px-2"
          />
        </div>

        <InlineSeparatorControl
          id={`${idPrefix}-sep-seq`}
          testId="letter-number-separator"
          ariaLabel="Pemisah antara nomor dan kode"
          value={seps.seq}
          onChange={onSeparatorChange ? (v) => onSeparatorChange('seqSeparator', v) : undefined}
        />

        <div className="flex-[1.05] min-w-[68px] space-y-1">
          <label
            htmlFor={`${idPrefix}-code`}
            className="block text-xs font-medium text-ink-secondary truncate"
          >
            Code
          </label>
          <TextInput
            id={`${idPrefix}-code`}
            name="letterNoCode"
            value={customCodeParts.docCode}
            onChange={(event) =>
              emitComposedCode(
                event.target.value,
                customCodeParts.companySeparator,
                customCodeParts.companyCode,
              )
            }
            placeholder={autoCodeParts.docCode}
            hasError={Boolean(error)}
            className="tabular-nums text-center !px-2"
          />
        </div>

        <InlineSeparatorControl
          id={`${idPrefix}-sep-company`}
          testId="letter-number-company-separator"
          ariaLabel="Pemisah antara kode dan perusahaan"
          value={customCodeParts.companySeparator}
          onChange={(nextSep) =>
            emitComposedCode(
              customCodeParts.docCode,
              nextSep,
              customCodeParts.companyCode,
            )
          }
        />

        <div className="flex-[1] min-w-[68px] space-y-1">
          <label
            htmlFor={`${idPrefix}-company`}
            className="block text-xs font-medium text-ink-secondary truncate"
          >
            Perusahaan
          </label>
          <TextInput
            id={`${idPrefix}-company`}
            name="letterNoCompany"
            value={customCodeParts.companyCode}
            onChange={(event) =>
              emitComposedCode(
                customCodeParts.docCode,
                customCodeParts.companySeparator,
                event.target.value,
              )
            }
            placeholder={companyFallbackCode}
            hasError={Boolean(error)}
            className="tabular-nums text-center !px-2"
          />
        </div>

        {resolved.effectiveIncludeDate ? (
          <>
            <InlineSeparatorControl
              id={`${idPrefix}-sep-code`}
              testId="letter-number-separator"
              ariaLabel="Pemisah antara perusahaan dan tanggal"
              value={seps.code}
              onChange={
                onSeparatorChange ? (v) => onSeparatorChange('codeSeparator', v) : undefined
              }
            />

            <div className="flex-[0.75] min-w-[52px] space-y-1">
              <label
                htmlFor={`${idPrefix}-day`}
                className="block text-xs font-medium text-ink-secondary truncate"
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
                className="tabular-nums text-center !px-2"
                inputMode={resolved.effectiveDateFormat === 'roman' ? 'text' : 'numeric'}
              />
            </div>

            <InlineSeparatorControl
              id={`${idPrefix}-sep-date`}
              testId="letter-number-separator"
              ariaLabel="Pemisah antara tanggal dan bulan"
              value={seps.date}
              onChange={
                onSeparatorChange ? (v) => onSeparatorChange('dateSeparator', v) : undefined
              }
            />
          </>
        ) : (
          <InlineSeparatorControl
            id={`${idPrefix}-sep-code`}
            testId="letter-number-separator"
            ariaLabel="Pemisah antara perusahaan dan bulan"
            value={seps.code}
            onChange={
              onSeparatorChange ? (v) => onSeparatorChange('codeSeparator', v) : undefined
            }
          />
        )}

        <div className="flex-[0.7] min-w-[48px] space-y-1">
          <label
            htmlFor={`${idPrefix}-month`}
            className="block text-xs font-medium text-ink-secondary truncate"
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
            className="tabular-nums text-center !px-2"
          />
        </div>

        <InlineSeparatorControl
          id={`${idPrefix}-sep-month`}
          testId="letter-number-separator"
          ariaLabel="Pemisah antara bulan dan tahun"
          value={seps.month}
          onChange={
            onSeparatorChange ? (v) => onSeparatorChange('monthSeparator', v) : undefined
          }
        />

        <div className="flex-[1.1] min-w-[104px] space-y-1">
          <label
            htmlFor={`${idPrefix}-year`}
            className="block text-xs font-medium text-ink-secondary truncate"
          >
            Tahun
          </label>
          <div className="flex items-center gap-1.5 w-full min-w-0">
            <TextInput
              id={`${idPrefix}-year`}
              name="letterNoYear"
              value={year}
              onChange={(event) => onSegmentChange('year', event.target.value)}
              placeholder={autoParts.year}
              hasError={Boolean(error)}
              className="tabular-nums text-center !px-2 min-w-0 flex-1"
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
                    : 'border-border-strong bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink hover:border-brand/60'
                }`}
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {issueCityError ? (
        <p role="alert" className="text-xs text-danger leading-snug">
          {issueCityError}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs text-danger leading-snug">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
