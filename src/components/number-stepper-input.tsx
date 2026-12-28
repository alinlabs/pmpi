import { Minus, Plus } from 'lucide-react';
import type { InputHTMLAttributes, KeyboardEvent } from 'react';
import {
  canStepIntegerValue,
  parseIntegerStepperValue,
  sanitizeIntegerStepperInput,
  stepIntegerValue,
} from './number-stepper-utils';

export interface NumberStepperInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'inputMode' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'step'
  > {
  value: string;
  min?: number;
  max?: number;
  step?: number;
  hasError?: boolean;
  onValueChange: (nextValue: string) => void;
  decrementLabel?: string;
  incrementLabel?: string;
  decrementTestId?: string;
  incrementTestId?: string;
}

export function NumberStepperInput({
  value,
  min = 1,
  max = 60,
  step = 1,
  hasError = false,
  disabled = false,
  className = '',
  onValueChange,
  onKeyDown,
  decrementLabel = 'Kurangi 1',
  incrementLabel = 'Tambah 1',
  decrementTestId,
  incrementTestId,
  ...rest
}: NumberStepperInputProps) {
  const bounds = { min, max, step };
  const parsedValue = parseIntegerStepperValue(value);
  const canDecrement = !disabled && canStepIntegerValue(value, -1, bounds);
  const canIncrement = !disabled && canStepIntegerValue(value, 1, bounds);

  function handleStep(delta: -1 | 1) {
    if (disabled) return;
    if (delta < 0 && !canDecrement) return;
    if (delta > 0 && !canIncrement) return;
    onValueChange(stepIntegerValue(value, delta, bounds));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || disabled) return;

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      handleStep(1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      handleStep(-1);
    }
  }

  const borderClass = hasError
    ? 'border-danger focus-within:border-danger'
    : 'border-border-strong focus-within:border-brand';

  return (
    <div
      className={`w-full min-h-[44px] flex items-stretch rounded-lg border bg-surface transition-colors duration-150 overflow-hidden focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-focus-ring ${
        disabled ? 'bg-surface-subtle text-ink-muted cursor-not-allowed' : ''
      } ${borderClass} ${className}`.trim()}
    >
      <button
        type="button"
        data-testid={decrementTestId}
        aria-label={decrementLabel}
        title={decrementLabel}
        disabled={!canDecrement}
        onClick={() => handleStep(-1)}
        className="w-10 sm:w-11 shrink-0 inline-flex items-center justify-center border-r border-border-base bg-slate-100 text-ink-secondary hover:text-ink hover:bg-slate-200/80 active:bg-slate-200 transition-colors duration-100 cursor-pointer disabled:bg-slate-100/70 disabled:text-ink-muted/60 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-slate-100/70 disabled:hover:text-ink-muted/60 focus-visible:outline-none focus-visible:bg-slate-200/80"
      >
        <Minus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
      </button>

      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        role="spinbutton"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={parsedValue ?? undefined}
        aria-invalid={hasError || undefined}
        disabled={disabled}
        value={value}
        onChange={(event) =>
          onValueChange(sanitizeIntegerStepperInput(event.target.value))
        }
        onKeyDown={handleKeyDown}
        className="flex-1 w-full min-w-0 bg-transparent px-2.5 py-2 text-center text-sm font-medium text-ink placeholder:text-ink-muted placeholder:font-normal tabular-nums focus:outline-none disabled:cursor-not-allowed disabled:text-ink-muted"
        {...rest}
      />

      <button
        type="button"
        data-testid={incrementTestId}
        aria-label={incrementLabel}
        title={incrementLabel}
        disabled={!canIncrement}
        onClick={() => handleStep(1)}
        className="w-10 sm:w-11 shrink-0 inline-flex items-center justify-center border-l border-border-base bg-slate-100 text-ink-secondary hover:text-ink hover:bg-slate-200/80 active:bg-slate-200 transition-colors duration-100 cursor-pointer disabled:bg-slate-100/70 disabled:text-ink-muted/60 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-slate-100/70 disabled:hover:text-ink-muted/60 focus-visible:outline-none focus-visible:bg-slate-200/80"
      >
        <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}
