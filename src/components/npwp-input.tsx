import {
  useLayoutEffect,
  useRef,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import {
  extractNpwpDigits,
  formatNpwpInput,
} from '../features/employees/npwp-format';

export interface NpwpInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'inputMode' | 'value' | 'defaultValue' | 'onChange'
  > {
  value: string;
  hasError?: boolean;
  onValueChange: (formattedValue: string) => void;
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

function isNpwpSeparator(ch: string | undefined): boolean {
  return ch === '.' || ch === '-' || ch === ' ';
}

export function NpwpInput({
  value,
  hasError = false,
  disabled = false,
  className = '',
  onValueChange,
  onKeyDown,
  ...rest
}: NpwpInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaretDigitRef = useRef<number | null>(null);

  const formattedValue = formatNpwpInput(value);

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

    const digits = extractNpwpDigits(rawValue);
    const digitsBeforeCaret = rawValue.slice(0, caretPos).replace(/\D/g, '').length;

    pendingCaretDigitRef.current = Math.max(
      0,
      Math.min(digits.length, digitsBeforeCaret),
    );
    onValueChange(formatNpwpInput(digits));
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
      if (pos > 0 && isNpwpSeparator(formattedValue[pos - 1])) {
        let removePos = pos - 1;
        while (removePos > 0 && isNpwpSeparator(formattedValue[removePos - 1])) {
          removePos -= 1;
        }
        if (removePos > 0) {
          event.preventDefault();
          const digitsBeforeRemoved = formattedValue
            .slice(0, removePos)
            .replace(/\D/g, '').length;
          const nextRaw =
            formattedValue.slice(0, removePos - 1) + formattedValue.slice(pos);
          pendingCaretDigitRef.current = Math.max(0, digitsBeforeRemoved - 1);
          onValueChange(formatNpwpInput(nextRaw));
        }
      }
    }
  }

  const borderClass = hasError
    ? 'border-danger focus:border-danger'
    : 'border-border-strong focus:border-brand';

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      aria-invalid={hasError || undefined}
      disabled={disabled}
      value={formattedValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      className={`w-full text-sm text-ink placeholder:text-ink-muted bg-surface border rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed min-h-10 px-3 py-2 tabular-nums ${borderClass} ${className}`.trim()}
      {...rest}
    />
  );
}
