import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import { Clock, X } from 'lucide-react';
import { FloatingPopover } from './floating-popover';
import {
  TIME_HOURS_24,
  TIME_MINUTES_60,
  clampTimeToRange,
  isHourDisabled,
  isMinuteDisabledForHour,
  isTimeDisabled,
  parseManualTimeInput,
  parseTimeParts,
  resolveInitialTimePreview,
  stepWrappedValue,
} from './time-picker-utils';

export interface CustomTimePickerProps {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  hasError?: boolean;
  clearable?: boolean;
  presets?: readonly string[];
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'data-testid'?: string;
  onValueChange?: (nextValue: string) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
}

function createSyntheticTimeEvent(
  nextValue: string,
  name?: string,
  id?: string,
): ChangeEvent<HTMLInputElement> {
  const target = {
    value: nextValue,
    name: name ?? '',
    id: id ?? '',
    type: 'time',
  } as HTMLInputElement;

  return {
    target,
    currentTarget: target,
    type: 'change',
    bubbles: true,
    cancelable: false,
    defaultPrevented: false,
    eventPhase: 0,
    isTrusted: false,
    nativeEvent: new Event('change'),
    timeStamp: Date.now(),
    isDefaultPrevented: () => false,
    isPropagationStopped: () => false,
    persist: () => {},
    preventDefault: () => {},
    stopPropagation: () => {},
  } as ChangeEvent<HTMLInputElement>;
}

function centerItemInScrollContainer(
  container: HTMLDivElement | null,
  selector: string,
) {
  if (!container) return;
  const item = container.querySelector<HTMLElement>(selector);
  if (!item) return;
  const targetTop =
    item.offsetTop - container.clientHeight / 2 + item.clientHeight / 2;
  container.scrollTop = Math.max(0, targetTop);
}

export function CustomTimePicker({
  id,
  name,
  value,
  defaultValue = '',
  min,
  max,
  placeholder = 'HH:MM',
  disabled = false,
  required = false,
  hasError = false,
  clearable = true,
  className = '',
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'data-testid': dataTestId,
  onValueChange,
  onChange,
  onBlur,
  onFocus,
}: CustomTimePickerProps) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const clockButtonRef = useRef<HTMLButtonElement | null>(null);
  const clearButtonRef = useRef<HTMLButtonElement | null>(null);
  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minuteListRef = useRef<HTMLDivElement | null>(null);

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(() => {
    const parsed = parseTimeParts(defaultValue);
    return parsed ? parsed.formatted : defaultValue;
  });
  const currentValue = isControlled ? value : internalValue;

  const prevValueRef = useRef(currentValue);
  const skipSyncForInvalidRef = useRef(false);

  const dialogId = useId();
  const formatErrorId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [inputText, setInputText] = useState<string>(() => {
    const parsed = parseTimeParts(currentValue);
    return parsed ? parsed.formatted : currentValue;
  });
  const [formatError, setFormatError] = useState<string | null>(null);

  useEffect(() => {
    if (currentValue === prevValueRef.current) return;
    prevValueRef.current = currentValue;

    if (skipSyncForInvalidRef.current && currentValue === '') {
      skipSyncForInvalidRef.current = false;
      return;
    }

    skipSyncForInvalidRef.current = false;
    const parsed = parseTimeParts(currentValue);
    setInputText(parsed ? parsed.formatted : currentValue);
    setFormatError(null);
  }, [currentValue]);

  useEffect(() => {
    if (disabled) {
      setIsOpen(false);
      setFormatError(null);
    }
  }, [disabled]);

  const emitChange = useCallback(
    (nextValue: string) => {
      if (!isControlled) {
        setInternalValue(nextValue);
      }
      onValueChange?.(nextValue);
      if (onChange) {
        onChange(createSyntheticTimeEvent(nextValue, name, id));
      }
    },
    [isControlled, onValueChange, onChange, name, id],
  );

  const commitInputText = useCallback(
    (rawOverride?: string): string => {
      const text = rawOverride ?? inputText;
      const trimmed = text.trim();

      if (!trimmed) {
        skipSyncForInvalidRef.current = false;
        setInputText('');
        setFormatError(null);
        if (currentValue !== '') {
          emitChange('');
        }
        return '';
      }

      const parsedTime = parseManualTimeInput(trimmed);
      if (!parsedTime) {
        setFormatError(
          'Format jam tidak valid (gunakan 24 jam, contoh: 08:00 atau 14:30).',
        );
        if (currentValue !== '') {
          skipSyncForInvalidRef.current = true;
          emitChange('');
        }
        return '';
      }

      if (isTimeDisabled(parsedTime, min, max)) {
        const rangeParts = [min ? `min ${min}` : '', max ? `maks ${max}` : '']
          .filter(Boolean)
          .join(', ');
        setFormatError(`Waktu di luar batas yang diizinkan (${rangeParts}).`);
        return '';
      }

      skipSyncForInvalidRef.current = false;
      setFormatError(null);
      setInputText(parsedTime);
      if (inputRef.current) {
        inputRef.current.value = parsedTime;
      }
      if (parsedTime !== currentValue) {
        emitChange(parsedTime);
      }
      return parsedTime;
    },
    [inputText, currentValue, min, max, emitChange],
  );

  const closePopover = useCallback((restoreFocus: 'clock' | 'input' | false = false) => {
    setIsOpen(false);
    if (restoreFocus === 'clock') {
      requestAnimationFrame(() => {
        clockButtonRef.current?.focus();
      });
    } else if (restoreFocus === 'input') {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, []);

  const parsedCurrent = useMemo(() => {
    const fromVal = parseTimeParts(currentValue);
    if (fromVal) return fromVal;
    const manual = parseManualTimeInput(inputText);
    return manual ? parseTimeParts(manual) : null;
  }, [currentValue, inputText]);

  const activePreview = useMemo(
    () =>
      resolveInitialTimePreview(
        parsedCurrent?.formatted ?? '',
        '08:00',
        min,
        max,
      ),
    [parsedCurrent, min, max],
  );

  const scrollColumnsToSelection = useCallback(
    (hourStr: string, minuteStr: string) => {
      requestAnimationFrame(() => {
        centerItemInScrollContainer(
          hourListRef.current,
          `[data-time-hour="${hourStr}"]`,
        );
        centerItemInScrollContainer(
          minuteListRef.current,
          `[data-time-minute="${minuteStr}"]`,
        );
      });
    },
    [],
  );

  const wasOpenRef = useRef(false);

  const openPopover = useCallback(() => {
    if (disabled) return;
    setIsOpen(true);
  }, [disabled]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      scrollColumnsToSelection(activePreview.hourStr, activePreview.minuteStr);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, activePreview.hourStr, activePreview.minuteStr, scrollColumnsToSelection]);

  const applySelectedTime = useCallback(
    (nextTime: string, closeAfter = false) => {
      if (isTimeDisabled(nextTime, min, max)) return;
      skipSyncForInvalidRef.current = false;
      setFormatError(null);
      setInputText(nextTime);
      if (inputRef.current) {
        inputRef.current.value = nextTime;
      }
      emitChange(nextTime);
      if (closeAfter) {
        closePopover('clock');
      }
    },
    [min, max, emitChange, closePopover],
  );

  const handleSelectHour = useCallback(
    (hourIdx: number) => {
      if (isHourDisabled(hourIdx, min, max)) return;
      const baseMinute = parsedCurrent ? parsedCurrent.minute : 0;
      const next = clampTimeToRange(hourIdx, baseMinute, min, max);
      applySelectedTime(next.formatted, false);
    },
    [min, max, parsedCurrent, applySelectedTime],
  );

  const handleSelectMinute = useCallback(
    (minuteIdx: number) => {
      const targetHour = parsedCurrent ? parsedCurrent.hour : activePreview.hour;
      if (isMinuteDisabledForHour(targetHour, minuteIdx, min, max)) return;
      const next = clampTimeToRange(targetHour, minuteIdx, min, max);
      applySelectedTime(next.formatted, false);
    },
    [parsedCurrent, activePreview.hour, min, max, applySelectedTime],
  );

  const handleClear = useCallback(() => {
    skipSyncForInvalidRef.current = false;
    setFormatError(null);
    setInputText('');
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    if (currentValue !== '') {
      emitChange('');
    }
    setIsOpen(false);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [emitChange, currentValue]);

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    setInputText(raw);
    if (formatError) {
      setFormatError(null);
    }

    if (!raw.trim()) {
      skipSyncForInvalidRef.current = false;
      if (currentValue !== '') {
        emitChange('');
      }
      return;
    }

    // Live-sync strict HH:MM as user completes typing 4+ chars (e.g., "08:30" or "14.30")
    const strictSepMatch = /^([01]\d|2[0-3])[:.]([0-5]\d)$/.exec(raw.trim());
    if (strictSepMatch) {
      const normalized = `${strictSepMatch[1]}:${strictSepMatch[2]}`;
      if (!isTimeDisabled(normalized, min, max) && normalized !== currentValue) {
        emitChange(normalized);
      }
    }
  }

  function handleInputFocus(event: FocusEvent<HTMLInputElement>) {
    setIsFocused(true);
    onFocus?.(event);
  }

  function handleInputBlur(event: FocusEvent<HTMLInputElement>) {
    setIsFocused(false);
    if (clearButtonRef.current && event.relatedTarget === clearButtonRef.current) {
      return;
    }
    commitInputText();
    onBlur?.(event);
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      commitInputText();
      if (isOpen) {
        closePopover('input');
      }
      return;
    }
    if (event.key === 'ArrowDown' && !isOpen) {
      event.preventDefault();
      commitInputText();
      openPopover();
      return;
    }
    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        closePopover('input');
      } else {
        skipSyncForInvalidRef.current = false;
        setFormatError(null);
        const parsed = parseTimeParts(currentValue);
        setInputText(parsed ? parsed.formatted : currentValue);
      }
    }
  }

  function handleHourKeyDown(event: KeyboardEvent<HTMLButtonElement>, hourIdx: number) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      for (let step = 1; step <= 24; step++) {
        const candidate = stepWrappedValue(hourIdx, delta * step, 24);
        if (!isHourDisabled(candidate, min, max)) {
          const btn = hourListRef.current?.querySelector<HTMLButtonElement>(
            `[data-time-hour="${String(candidate).padStart(2, '0')}"]`,
          );
          btn?.focus();
          break;
        }
      }
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      const btn = minuteListRef.current?.querySelector<HTMLButtonElement>(
        `[data-time-minute="${activePreview.minuteStr}"]`,
      );
      btn?.focus();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      handleSelectHour(hourIdx);
      closePopover('clock');
    }
  }

  function handleMinuteKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    minuteIdx: number,
  ) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const targetHour = parsedCurrent ? parsedCurrent.hour : activePreview.hour;
      for (let step = 1; step <= 60; step++) {
        const candidate = stepWrappedValue(minuteIdx, delta * step, 60);
        if (!isMinuteDisabledForHour(targetHour, candidate, min, max)) {
          const btn = minuteListRef.current?.querySelector<HTMLButtonElement>(
            `[data-time-minute="${String(candidate).padStart(2, '0')}"]`,
          );
          btn?.focus();
          break;
        }
      }
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const btn = hourListRef.current?.querySelector<HTMLButtonElement>(
        `[data-time-hour="${activePreview.hourStr}"]`,
      );
      btn?.focus();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      handleSelectMinute(minuteIdx);
      closePopover('clock');
    }
  }

  const showInlineClear =
    !disabled && !required && clearable && (Boolean(currentValue) || Boolean(inputText));

  const effectiveHasError = hasError || Boolean(formatError);
  const borderTone =
    isOpen || isFocused
      ? effectiveHasError
        ? 'border-danger ring-2 ring-danger/15'
        : 'border-brand ring-2 ring-brand/15'
      : effectiveHasError
        ? 'border-danger focus:border-danger'
        : 'border-border-strong hover:border-ink-muted/60';

  const describedBy =
    [ariaDescribedBy, formatError ? formatErrorId : undefined]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <div className="w-full">
      <div ref={anchorRef} className="relative w-full">
        {name ? <input type="hidden" name={name} value={currentValue} /> : null}

        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          data-testid={dataTestId}
          value={inputText}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          aria-invalid={effectiveHasError || undefined}
          aria-label={ariaLabel}
          aria-describedby={describedBy}
          onFocus={handleInputFocus}
          onBlur={handleInputBlur}
          onChange={handleInputChange}
          onKeyDown={handleInputKeyDown}
          onClick={() => {
            if (!disabled && !isOpen) {
              openPopover();
            }
          }}
          className={`w-full min-h-10 px-2.5 sm:px-3 py-2 text-sm text-ink placeholder:text-ink-muted bg-surface border rounded-lg tabular-nums transition-all duration-150 focus:outline-none disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed ${showInlineClear ? 'pr-14' : 'pr-9'} ${borderTone} ${className}`.trim()}
        />

        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {showInlineClear ? (
            <button
              ref={clearButtonRef}
              type="button"
              aria-label="Hapus waktu"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleClear}
              className="h-6 w-6 rounded-md inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}

          <button
            ref={clockButtonRef}
            type="button"
            disabled={disabled}
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-controls={isOpen ? dialogId : undefined}
            aria-label={ariaLabel ? `Buka pemilih waktu ${ariaLabel}` : 'Buka pemilih waktu'}
            onClick={() => {
              if (isOpen) {
                commitInputText();
                closePopover(false);
              } else {
                commitInputText();
                openPopover();
              }
            }}
            className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
              isOpen
                ? 'text-brand bg-brand-soft'
                : 'text-ink-muted hover:text-ink hover:bg-surface-subtle'
            }`}
          >
            <Clock className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <FloatingPopover
          open={isOpen}
          anchorRef={anchorRef}
          onClose={() => {
            commitInputText();
            closePopover(false);
          }}
          minWidth={264}
          maxWidth={304}
          estimatedHeight={272}
          className="p-3 select-none"
        >
          <div
            id={dialogId}
            data-time-dialog={dialogId}
            data-testid="custom-time-popover"
            role="dialog"
            aria-modal="false"
            aria-label="Pilih jam dan menit"
            className="space-y-2.5"
          >
            {/* Dual Columns: Jam | Menit */}
            <div className="grid grid-cols-2 divide-x divide-border-base border border-border-base rounded-lg overflow-hidden bg-surface">
              {/* Hour Column */}
              <div className="min-w-0">
                <div className="px-2.5 py-1.5 bg-surface-subtle border-b border-border-base text-[11px] font-semibold text-ink-muted text-center">
                  Jam
                </div>
                <div
                  ref={hourListRef}
                  role="listbox"
                  aria-label="Pilih jam 24 jam"
                  data-testid="custom-time-hours-list"
                  className="relative h-48 overflow-y-auto custom-scrollbar p-1 space-y-0.5"
                >
                  {TIME_HOURS_24.map((hourStr, hourIdx) => {
                    const hourDisabled = isHourDisabled(hourIdx, min, max);
                    const isSelected = parsedCurrent
                      ? parsedCurrent.hour === hourIdx
                      : false;
                    const isPreviewed = !parsedCurrent && activePreview.hour === hourIdx;

                    return (
                      <button
                        key={hourStr}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-time-hour={hourStr}
                        disabled={hourDisabled}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => handleSelectHour(hourIdx)}
                        onDoubleClick={() => {
                          handleSelectHour(hourIdx);
                          closePopover('clock');
                        }}
                        onKeyDown={(event) => handleHourKeyDown(event, hourIdx)}
                        className={`h-8 w-full rounded-md text-xs sm:text-sm tabular-nums flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring ${
                          hourDisabled
                            ? 'text-ink-muted/35 cursor-not-allowed'
                            : isSelected
                              ? 'bg-brand text-white font-semibold cursor-pointer'
                              : isPreviewed
                                ? 'bg-brand-soft text-brand font-semibold cursor-pointer'
                                : 'text-ink hover:bg-surface-subtle font-medium cursor-pointer'
                        }`}
                      >
                        {hourStr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Minute Column */}
              <div className="min-w-0">
                <div className="px-2.5 py-1.5 bg-surface-subtle border-b border-border-base text-[11px] font-semibold text-ink-muted text-center">
                  Menit
                </div>
                <div
                  ref={minuteListRef}
                  role="listbox"
                  aria-label="Pilih menit"
                  data-testid="custom-time-minutes-list"
                  className="relative h-48 overflow-y-auto custom-scrollbar p-1 space-y-0.5"
                >
                  {TIME_MINUTES_60.map((minuteStr, minuteIdx) => {
                    const targetHour = parsedCurrent
                      ? parsedCurrent.hour
                      : activePreview.hour;
                    const minuteDisabled = isMinuteDisabledForHour(
                      targetHour,
                      minuteIdx,
                      min,
                      max,
                    );
                    const isSelected = parsedCurrent
                      ? parsedCurrent.minute === minuteIdx
                      : false;
                    const isPreviewed =
                      !parsedCurrent && activePreview.minute === minuteIdx;
                    const isFiveStep = minuteIdx % 5 === 0;

                    return (
                      <button
                        key={minuteStr}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-time-minute={minuteStr}
                        disabled={minuteDisabled}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => handleSelectMinute(minuteIdx)}
                        onDoubleClick={() => {
                          handleSelectMinute(minuteIdx);
                          closePopover('clock');
                        }}
                        onKeyDown={(event) => handleMinuteKeyDown(event, minuteIdx)}
                        className={`h-8 w-full rounded-md text-xs sm:text-sm tabular-nums flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring ${
                          minuteDisabled
                            ? 'text-ink-muted/35 cursor-not-allowed'
                            : isSelected
                              ? 'bg-brand text-white font-semibold cursor-pointer'
                              : isPreviewed
                                ? 'bg-brand-soft text-brand font-semibold cursor-pointer'
                                : isFiveStep
                                  ? 'text-ink font-medium hover:bg-surface-subtle cursor-pointer'
                                  : 'text-ink-secondary font-normal hover:text-ink hover:bg-surface-subtle cursor-pointer'
                        }`}
                      >
                        {minuteStr}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer Readout & Apply Action */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span
                data-testid="custom-time-readout"
                className="px-1 text-base font-bold tracking-tight text-ink tabular-nums"
              >
                {parsedCurrent ? parsedCurrent.formatted : '--:--'}
              </span>

              <button
                type="button"
                data-testid="custom-time-done-btn"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (!parsedCurrent) {
                    applySelectedTime(activePreview.formatted, true);
                  } else {
                    closePopover('clock');
                  }
                }}
                className="h-8 px-3 rounded-lg bg-brand text-white text-xs font-semibold hover:bg-brand-hover transition-colors cursor-pointer"
              >
                Terapkan
              </button>
            </div>
          </div>
        </FloatingPopover>
      </div>

      {!hasError && formatError ? (
        <p id={formatErrorId} role="alert" className="mt-1.5 text-xs text-danger leading-snug">
          {formatError}
        </p>
      ) : null}
    </div>
  );
}

export const TimeInput = CustomTimePicker;
