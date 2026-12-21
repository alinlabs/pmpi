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
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  addDaysToDateOnly,
  formatDateOnlyId,
  getTodayDateOnly,
  parseDateOnly,
} from '../lib/date-only';
import {
  INDONESIAN_MONTHS_LONG,
  INDONESIAN_MONTHS_SHORT,
  INDONESIAN_WEEKDAYS_SHORT,
  buildCalendarGrid,
  clampViewMonth,
  formatDateInputDisplay,
  getYearPageRange,
  isDateDisabled,
  parseManualDateInput,
  resolveCalendarPreviewIso,
  resolveInitialViewMonth,
  shiftViewMonth,
  type CalendarMonthYear,
} from './calendar-utils';
import { FloatingPopover } from './floating-popover';

type CalendarViewMode = 'days' | 'months' | 'years';

export interface CustomCalendarProps {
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
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'data-testid'?: string;
  onValueChange?: (nextValue: string) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
}

function createSyntheticDateEvent(
  nextValue: string,
  name?: string,
  id?: string,
): ChangeEvent<HTMLInputElement> {
  const target = {
    value: nextValue,
    name: name ?? '',
    id: id ?? '',
    type: 'date',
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

export function CustomCalendar({
  id,
  name,
  value,
  defaultValue = '',
  min,
  max,
  placeholder = '',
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
}: CustomCalendarProps) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const calendarButtonRef = useRef<HTMLButtonElement | null>(null);
  const clearButtonRef = useRef<HTMLButtonElement | null>(null);

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(() => {
    const parsed = parseDateOnly(defaultValue);
    return parsed ? defaultValue : '';
  });
  const currentValue = isControlled ? value : internalValue;

  const prevValueRef = useRef(currentValue);
  const skipSyncForInvalidRef = useRef(false);

  const dialogId = useId();
  const formatErrorId = useId();
  const prefersReducedMotion = useReducedMotion();

  const todayIso = useMemo(() => getTodayDateOnly(), []);
  const [isOpen, setIsOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [inputText, setInputText] = useState<string>(() =>
    formatDateInputDisplay(currentValue),
  );
  const [formatError, setFormatError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('days');
  const [viewMonth, setViewMonth] = useState<CalendarMonthYear>(() =>
    resolveInitialViewMonth(currentValue, todayIso, min),
  );
  const [yearAnchor, setYearAnchor] = useState<number>(() => viewMonth.year);

  useEffect(() => {
    if (currentValue === prevValueRef.current) return;
    prevValueRef.current = currentValue;

    if (skipSyncForInvalidRef.current && currentValue === '') {
      skipSyncForInvalidRef.current = false;
      return;
    }

    skipSyncForInvalidRef.current = false;
    setInputText(formatDateInputDisplay(currentValue));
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
        onChange(createSyntheticDateEvent(nextValue, name, id));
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

      const parsedIso = parseManualDateInput(trimmed);
      if (!parsedIso) {
        setFormatError(
          'Format tanggal tidak valid (contoh: 01/01/2001 atau 01012001).',
        );
        if (currentValue !== '') {
          skipSyncForInvalidRef.current = true;
          emitChange('');
        }
        return '';
      }

      if (isDateDisabled(parsedIso, min, max)) {
        const rangeParts = [
          min ? `min ${formatDateInputDisplay(min) || min}` : '',
          max ? `maks ${formatDateInputDisplay(max) || max}` : '',
        ]
          .filter(Boolean)
          .join(', ');
        setFormatError(`Tanggal di luar batas yang diizinkan (${rangeParts}).`);
        return '';
      }

      skipSyncForInvalidRef.current = false;
      setFormatError(null);
      setInputText(formatDateInputDisplay(parsedIso));
      if (parsedIso !== currentValue) {
        emitChange(parsedIso);
      }
      return parsedIso;
    },
    [inputText, currentValue, min, max, emitChange],
  );

  const closePopover = useCallback(
    (restoreFocus: 'calendar' | 'input' | false = false) => {
      setIsOpen(false);
      if (restoreFocus === 'calendar') {
        requestAnimationFrame(() => {
          calendarButtonRef.current?.focus();
        });
      } else if (restoreFocus === 'input') {
        requestAnimationFrame(() => {
          inputRef.current?.focus();
        });
      }
    },
    [],
  );

  const openPopover = useCallback(
    (resolvedIso?: string) => {
      if (disabled) return;
      const targetIso =
        resolvedIso !== undefined
          ? resolvedIso
          : resolveCalendarPreviewIso(currentValue, inputText);
      const initial = resolveInitialViewMonth(targetIso, todayIso, min);
      setViewMonth(initial);
      setYearAnchor(initial.year);
      setViewMode('days');
      setIsOpen(true);
    },
    [disabled, currentValue, inputText, todayIso, min],
  );

  const handleSelectDate = useCallback(
    (iso: string) => {
      if (isDateDisabled(iso, min, max)) return;
      skipSyncForInvalidRef.current = false;
      setFormatError(null);
      setInputText(formatDateInputDisplay(iso));
      emitChange(iso);
      closePopover('input');
    },
    [min, max, emitChange, closePopover],
  );

  const handleClear = useCallback(() => {
    skipSyncForInvalidRef.current = false;
    setFormatError(null);
    setInputText('');
    if (currentValue !== '') {
      emitChange('');
    }
    setIsOpen(false);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [emitChange, currentValue]);

  const calendarCells = useMemo(
    () => buildCalendarGrid(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month],
  );

  const yearPage = useMemo(() => getYearPageRange(yearAnchor), [yearAnchor]);

  const showInlineClear =
    !disabled && !required && clearable && (Boolean(currentValue) || Boolean(inputText));

  const previewIso = useMemo(
    () => resolveCalendarPreviewIso(currentValue, inputText),
    [currentValue, inputText],
  );
  const parsedValue = parseDateOnly(previewIso);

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

    const liveParsedIso = parseManualDateInput(raw);
    if (liveParsedIso) {
      const parts = parseDateOnly(liveParsedIso);
      if (parts) {
        setViewMonth({ year: parts.year, month: parts.month });
        setYearAnchor(parts.year);
        setViewMode('days');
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
      const resolvedIso = commitInputText();
      openPopover(resolvedIso);
      return;
    }
    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        closePopover('input');
      } else {
        skipSyncForInvalidRef.current = false;
        setFormatError(null);
        setInputText(formatDateInputDisplay(currentValue));
      }
    }
  }

  function handleDayKeyDown(event: KeyboardEvent<HTMLButtonElement>, iso: string) {
    let deltaDays = 0;
    if (event.key === 'ArrowLeft') deltaDays = -1;
    else if (event.key === 'ArrowRight') deltaDays = 1;
    else if (event.key === 'ArrowUp') deltaDays = -7;
    else if (event.key === 'ArrowDown') deltaDays = 7;

    if (deltaDays === 0) return;
    event.preventDefault();
    const targetIso = addDaysToDateOnly(iso, deltaDays);
    const nextParts = parseDateOnly(targetIso);
    if (!nextParts) return;

    if (
      nextParts.year !== viewMonth.year ||
      nextParts.month !== viewMonth.month
    ) {
      setViewMonth({ year: nextParts.year, month: nextParts.month });
      setYearAnchor(nextParts.year);
    }

    requestAnimationFrame(() => {
      const nextBtn = document.querySelector<HTMLButtonElement>(
        `[data-calendar-dialog="${dialogId}"] button[data-calendar-date="${targetIso}"]`,
      );
      nextBtn?.focus();
    });
  }

  function handlePrevHeader() {
    if (viewMode === 'days') {
      setViewMonth((prev) => shiftViewMonth(prev, -1));
    } else if (viewMode === 'months') {
      setViewMonth((prev) => clampViewMonth(prev.year - 1, prev.month));
    } else {
      setYearAnchor((prev) => Math.max(1900, prev - 12));
    }
  }

  function handleNextHeader() {
    if (viewMode === 'days') {
      setViewMonth((prev) => shiftViewMonth(prev, 1));
    } else if (viewMode === 'months') {
      setViewMonth((prev) => clampViewMonth(prev.year + 1, prev.month));
    } else {
      setYearAnchor((prev) => Math.min(2199, prev + 12));
    }
  }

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
          inputMode="text"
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
          className={`w-full min-h-10 px-3 py-2 text-sm text-ink placeholder:text-ink-muted bg-surface border rounded-lg tabular-nums transition-all duration-150 focus:outline-none disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed ${showInlineClear ? 'pr-16' : 'pr-10'} ${borderTone} ${className}`.trim()}
        />

        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {showInlineClear ? (
            <button
              ref={clearButtonRef}
              type="button"
              aria-label="Hapus tanggal"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleClear}
              className="h-7 w-7 rounded-md inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}

          <button
            ref={calendarButtonRef}
            type="button"
            disabled={disabled}
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-controls={isOpen ? dialogId : undefined}
            aria-label={ariaLabel ? `Buka kalender ${ariaLabel}` : 'Buka kalender'}
            onClick={() => {
              if (isOpen) {
                commitInputText();
                closePopover(false);
              } else {
                const resolvedIso = commitInputText();
                openPopover(resolvedIso);
              }
            }}
            className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
              isOpen
                ? 'text-brand bg-brand-soft'
                : 'text-ink-muted hover:text-ink hover:bg-surface-subtle'
            }`}
          >
            <Calendar className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <FloatingPopover
          open={isOpen}
          anchorRef={anchorRef}
          onClose={() => {
            commitInputText();
            closePopover(false);
          }}
          minWidth={296}
          maxWidth={324}
          estimatedHeight={296}
          className="p-3.5 select-none"
        >
        <div
          id={dialogId}
          data-calendar-dialog={dialogId}
          data-testid="custom-calendar-popover"
          role="dialog"
          aria-modal="false"
          aria-label="Pilih tanggal pada kalender"
        >
          {/* Calendar Header */}
          <div className="flex items-center justify-between gap-1.5 mb-3">
            <button
              type="button"
              aria-label={
                viewMode === 'days'
                  ? 'Bulan sebelumnya'
                  : viewMode === 'months'
                    ? 'Tahun sebelumnya'
                    : 'Rentang tahun sebelumnya'
              }
              onMouseDown={(event) => event.preventDefault()}
              onClick={handlePrevHeader}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1 min-w-0">
              {viewMode !== 'years' ? (
                <button
                  type="button"
                  aria-label="Pilih bulan"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() =>
                    setViewMode((prev) => (prev === 'months' ? 'days' : 'months'))
                  }
                  className={`px-2 py-1 rounded-lg text-sm font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    viewMode === 'months'
                      ? 'bg-brand-soft text-brand'
                      : 'text-ink hover:bg-surface-subtle'
                  }`}
                >
                  <span>{INDONESIAN_MONTHS_LONG[viewMonth.month - 1]}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      viewMode === 'months' ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              ) : null}

              <button
                type="button"
                aria-label="Pilih tahun"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setYearAnchor(viewMonth.year);
                  setViewMode((prev) => (prev === 'years' ? 'days' : 'years'));
                }}
                className={`px-2 py-1 rounded-lg text-sm font-semibold tabular-nums inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === 'years'
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink hover:bg-surface-subtle'
                }`}
              >
                <span>
                  {viewMode === 'years'
                    ? `${yearPage.startYear}–${yearPage.endYear}`
                    : viewMonth.year}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    viewMode === 'years' ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            <button
              type="button"
              aria-label={
                viewMode === 'days'
                  ? 'Bulan berikutnya'
                  : viewMode === 'months'
                    ? 'Tahun berikutnya'
                    : 'Rentang tahun berikutnya'
              }
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleNextHeader}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Animated View Switcher */}
          <AnimatePresence mode="wait" initial={false}>
            {viewMode === 'days' ? (
              <motion.div
                key={`days-${viewMonth.year}-${viewMonth.month}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: prefersReducedMotion ? 0.01 : 0.12 }}
              >
                <div className="grid grid-cols-7 gap-1 mb-1.5" role="row">
                  {INDONESIAN_WEEKDAYS_SHORT.map((dayName) => (
                    <div
                      key={dayName}
                      role="columnheader"
                      className="h-7 flex items-center justify-center text-[11px] font-semibold text-ink-muted"
                    >
                      {dayName}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1" role="grid">
                  {calendarCells.map((cell) => {
                    const isSelected = cell.iso === previewIso;
                    const isToday = cell.iso === todayIso;
                    const cellDisabled = isDateDisabled(cell.iso, min, max);

                    let cellStyle = '';
                    if (cellDisabled) {
                      cellStyle =
                        'text-ink-muted/35 cursor-not-allowed';
                    } else if (isSelected) {
                      cellStyle =
                        'bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer';
                    } else if (isToday) {
                      cellStyle =
                        'bg-brand-soft text-brand font-semibold ring-1 ring-inset ring-brand/35 hover:bg-brand/15 cursor-pointer';
                    } else if (cell.inCurrentMonth) {
                      cellStyle =
                        'text-ink hover:bg-surface-subtle cursor-pointer';
                    } else {
                      cellStyle =
                        'text-ink-muted/45 hover:bg-surface-subtle hover:text-ink-secondary cursor-pointer';
                    }

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        data-calendar-date={cell.iso}
                        disabled={cellDisabled}
                        aria-label={formatDateOnlyId(cell.iso)}
                        aria-pressed={isSelected}
                        aria-current={isToday ? 'date' : undefined}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => handleSelectDate(cell.iso)}
                        onKeyDown={(event) => handleDayKeyDown(event, cell.iso)}
                        className={`h-9 w-full rounded-lg text-[13px] tabular-nums inline-flex items-center justify-center transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring ${cellStyle}`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            ) : viewMode === 'months' ? (
              <motion.div
                key={`months-${viewMonth.year}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                transition={{ duration: prefersReducedMotion ? 0.01 : 0.12 }}
                className="grid grid-cols-3 gap-1.5 py-2"
              >
                {INDONESIAN_MONTHS_SHORT.map((shortLabel, idx) => {
                  const monthNumber = idx + 1;
                  const isCurrentView = monthNumber === viewMonth.month;
                  const isSelectedMonth =
                    parsedValue?.year === viewMonth.year &&
                    parsedValue?.month === monthNumber;

                  return (
                    <button
                      key={shortLabel}
                      type="button"
                      aria-label={`${INDONESIAN_MONTHS_LONG[idx]} ${viewMonth.year}`}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setViewMonth((prev) => ({ ...prev, month: monthNumber }));
                        setViewMode('days');
                      }}
                      className={`h-10 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                        isSelectedMonth
                          ? 'bg-brand text-white font-semibold'
                          : isCurrentView
                            ? 'bg-brand-soft text-brand font-semibold'
                            : 'text-ink hover:bg-surface-subtle'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </motion.div>
            ) : (
              <motion.div
                key={`years-${yearPage.startYear}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                transition={{ duration: prefersReducedMotion ? 0.01 : 0.12 }}
                className="grid grid-cols-3 gap-1.5 py-2"
              >
                {yearPage.years.map((yearOption) => {
                  const isCurrentViewYear = yearOption === viewMonth.year;
                  const isSelectedYear = parsedValue?.year === yearOption;

                  return (
                    <button
                      key={yearOption}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setViewMonth((prev) =>
                          clampViewMonth(yearOption, prev.month),
                        );
                        setViewMode('days');
                      }}
                      className={`h-10 rounded-lg text-sm font-medium tabular-nums transition-colors cursor-pointer ${
                        isSelectedYear
                          ? 'bg-brand text-white font-semibold'
                          : isCurrentViewYear
                            ? 'bg-brand-soft text-brand font-semibold'
                            : 'text-ink hover:bg-surface-subtle'
                      }`}
                    >
                      {yearOption}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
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

export const DateInput = CustomCalendar;
