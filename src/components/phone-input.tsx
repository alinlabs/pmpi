import {
  useLayoutEffect,
  useRef,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import {
  extractLocalIndonesianPhoneDigits,
  formatLocalIndonesianPhoneInput,
} from '../features/employees/phone-format';

export interface PhoneInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'inputMode' | 'value' | 'defaultValue' | 'onChange'
  > {
  value: string;
  hasError?: boolean;
  onValueChange: (formattedLocalValue: string) => void;
}

function findCaretPositionForDigitCount(formatted: string, digitCount: number): number {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    if (/\d/.test(formatted[i])) {
      seen += 1;
      if (seen === digitCount) {
        return i + 1;
      }
    }
  }
  return formatted.length;
}

export function PhoneInput({
  value,
  hasError = false,
  disabled = false,
  className = '',
  onValueChange,
  onKeyDown,
  ...rest
}: PhoneInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaretDigitRef = useRef<number | null>(null);

  const formattedValue = formatLocalIndonesianPhoneInput(value);

  useLayoutEffect(() => {
    const targetDigits = pendingCaretDigitRef.current;
    if (targetDigits === null) return;
    pendingCaretDigitRef.current = null;
    const inputEl = inputRef.current;
    if (!inputEl || document.activeElement !== inputEl) return;
    const nextPos = findCaretPositionForDigitCount(formattedValue, targetDigits);
    inputEl.setSelectionRange(nextPos, nextPos);
  }, [formattedValue]);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const rawValue = event.target.value;
    const caretPos = event.target.selectionStart ?? rawValue.length;

    const allDigitsCount = rawValue.replace(/\D/g, '').length;
    const localDigits = extractLocalIndonesianPhoneDigits(rawValue);
    const strippedLeadingDigits = Math.max(0, allDigitsCount - localDigits.length);
    const digitsBeforeCaret = rawValue.slice(0, caretPos).replace(/\D/g, '').length;

    pendingCaretDigitRef.current = Math.max(
      0,
      Math.min(localDigits.length, digitsBeforeCaret - strippedLeadingDigits),
    );
    onValueChange(formatLocalIndonesianPhoneInput(rawValue));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || disabled) return;

    const inputEl = inputRef.current;
    if (
      event.key === 'Backspace' &&
      inputEl &&
      inputEl.selectionStart !== null &&
      inputEl.selectionStart === inputEl.selectionEnd
    ) {
      const pos = inputEl.selectionStart;
      if (pos > 1 && formattedValue[pos - 1] === '-') {
        event.preventDefault();
        const digitsBeforeHyphen = formattedValue
          .slice(0, pos - 1)
          .replace(/\D/g, '').length;
        const nextRaw =
          formattedValue.slice(0, pos - 2) + formattedValue.slice(pos);
        pendingCaretDigitRef.current = Math.max(0, digitsBeforeHyphen - 1);
        onValueChange(formatLocalIndonesianPhoneInput(nextRaw));
      }
    }
  }

  const wrapperBorder = hasError
    ? 'border-danger focus-within:border-danger'
    : 'border-border-strong focus-within:border-brand';

  return (
    <div
      className={`w-full min-h-10 flex items-stretch overflow-hidden rounded-lg border transition-colors duration-150 focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-focus-ring ${
        disabled ? 'bg-surface-subtle text-ink-muted cursor-not-allowed' : 'bg-surface text-ink'
      } ${wrapperBorder} ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        onMouseDown={(event) => {
          if (disabled) return;
          event.preventDefault();
          inputRef.current?.focus();
        }}
        className={`inline-flex items-center justify-center px-3 border-r text-sm font-medium tabular-nums select-none shrink-0 ${
          hasError
            ? 'border-danger/30 bg-danger-soft text-danger'
            : disabled
              ? 'border-border-base bg-slate-100/80 text-ink-muted'
              : 'border-border-base bg-slate-100 text-ink-secondary'
        }`}
      >
        +62
      </span>
      <input
        ref={inputRef}
        type="tel"
        inputMode="tel"
        disabled={disabled}
        aria-invalid={hasError || undefined}
        value={formattedValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm text-ink placeholder:text-ink-muted tabular-nums focus:outline-none disabled:bg-transparent disabled:text-ink-muted disabled:cursor-not-allowed"
        {...rest}
      />
    </div>
  );
}
