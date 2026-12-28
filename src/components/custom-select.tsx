import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { ChevronDown, X } from 'lucide-react';
import {
  extractOptionsFromChildren,
  filterComboboxOptions,
  findFirstEnabledIndex,
  findNextEnabledIndex,
  groupComboboxOptions,
  limitDisplayWords,
  resolveCustomValueOnCommit,
  type ComboboxOption,
} from './combobox-utils';
import { FloatingPopover } from './floating-popover';
import { scrollOptionIntoContainer } from './floating-popover-utils';
import { OptionCheckCircle } from './option-check-circle';

export type { ComboboxOption };

export interface CustomSelectProps {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  options?: readonly ComboboxOption[];
  children?: ReactNode;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowCustomValue?: boolean;
  clearable?: boolean;
  customOptionLabelPrefix?: string;
  disabled?: boolean;
  required?: boolean;
  hasError?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  onValueChange?: (nextValue: string) => void;
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void;
  onBlur?: () => void;
  onSearchStateChange?: (state: {
    isOpen: boolean;
    query: string;
    matchedCount: number;
  }) => void;
}

function createSyntheticSelectEvent(
  nextValue: string,
  name?: string,
  id?: string,
): ChangeEvent<HTMLSelectElement> {
  const target = {
    value: nextValue,
    name: name ?? '',
    id: id ?? '',
    type: 'select-one',
  } as HTMLSelectElement;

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
  } as ChangeEvent<HTMLSelectElement>;
}

export function CustomSelect({
  id,
  name,
  value,
  defaultValue = '',
  options: optionsProp,
  children,
  placeholder,
  searchPlaceholder,
  emptyText = 'Tidak ada pilihan yang cocok.',
  allowCustomValue = false,
  clearable = false,
  customOptionLabelPrefix = 'Gunakan',
  disabled = false,
  required = false,
  hasError = false,
  className = '',
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  onValueChange,
  onChange,
  onBlur,
  onSearchStateChange,
}: CustomSelectProps) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const generatedId = useId();
  const listboxId = `${generatedId}-listbox`;

  const [internalValue, setInternalValue] = useState(defaultValue);
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);

  const parsedOptions = useMemo(() => {
    if (optionsProp) {
      return {
        options: [...optionsProp],
        placeholder,
      };
    }
    const extracted = extractOptionsFromChildren(children);
    return {
      options: extracted.options,
      placeholder: placeholder !== undefined ? placeholder : extracted.placeholder,
    };
  }, [optionsProp, children, placeholder]);

  const resolvedPlaceholder = parsedOptions.placeholder ?? 'Pilih opsi';

  const selectedOption = useMemo(
    () => parsedOptions.options.find((opt) => opt.value === currentValue),
    [parsedOptions.options, currentValue],
  );

  const baseFilteredOptions = useMemo(
    () => filterComboboxOptions(parsedOptions.options, searchQuery),
    [parsedOptions.options, searchQuery],
  );

  const filteredOptions = baseFilteredOptions;
  const shouldShowPopover = isOpen && (!allowCustomValue || filteredOptions.length > 0);
  void customOptionLabelPrefix;

  useEffect(() => {
    onSearchStateChange?.({
      isOpen,
      query: searchQuery,
      matchedCount: baseFilteredOptions.length,
    });
  }, [onSearchStateChange, isOpen, searchQuery, baseFilteredOptions.length]);

  const groupedSections = useMemo(
    () => groupComboboxOptions(filteredOptions),
    [filteredOptions],
  );

  const emitValueChange = useCallback(
    (nextValue: string) => {
      if (!isControlled) {
        setInternalValue(nextValue);
      }
      onValueChange?.(nextValue);
      if (onChange) {
        onChange(createSyntheticSelectEvent(nextValue, name, id));
      }
    },
    [isControlled, onValueChange, onChange, name, id],
  );

  const openCombobox = useCallback(() => {
    if (disabled) return;
    setSearchQuery('');
    const selectedIdx = parsedOptions.options.findIndex(
      (opt) => opt.value === currentValue && !opt.disabled,
    );
    setActiveIndex(
      selectedIdx >= 0
        ? selectedIdx
        : findFirstEnabledIndex(parsedOptions.options),
    );
    setIsOpen(true);
  }, [disabled, parsedOptions.options, currentValue]);

  const closeCombobox = useCallback(
    (restoreFocus = false, commitTyped = false) => {
      if (commitTyped && allowCustomValue) {
        const committed = resolveCustomValueOnCommit(
          parsedOptions.options,
          searchQuery,
          allowCustomValue,
        );
        if (committed !== null && committed !== currentValue) {
          emitValueChange(committed);
        }
      }
      setIsOpen(false);
      setSearchQuery('');
      setActiveIndex(-1);
      onBlur?.();
      if (restoreFocus) {
        requestAnimationFrame(() => {
          triggerRef.current?.focus();
        });
      }
    },
    [allowCustomValue, parsedOptions.options, searchQuery, currentValue, emitValueChange, onBlur],
  );

  useEffect(() => {
    if (disabled && isOpen) {
      setIsOpen(false);
      setSearchQuery('');
      setActiveIndex(-1);
    }
  }, [disabled, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    requestAnimationFrame(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || shouldShowPopover) return;
    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (target && anchorRef.current?.contains(target)) {
        return;
      }
      closeCombobox(false, true);
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
    };
  }, [isOpen, shouldShowPopover, closeCombobox]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    const optionEl = listRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    scrollOptionIntoContainer(listRef.current, optionEl ?? null);
  }, [isOpen, activeIndex]);

  const selectOption = useCallback(
    (option: ComboboxOption) => {
      if (option.disabled) return;
      emitValueChange(option.value);
      closeCombobox(true, false);
    },
    [emitValueChange, closeCombobox],
  );

  function handleClosedKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (
      event.key === 'Enter' ||
      event.key === ' ' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp'
    ) {
      event.preventDefault();
      openCombobox();
      return;
    }

    // Typing a printable character directly starts searching seamlessly
    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      setIsOpen(true);
      setSearchQuery(event.key);
      setActiveIndex(0);
    }
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) =>
        findNextEnabledIndex(filteredOptions, prev, 1),
      );
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) =>
        findNextEnabledIndex(
          filteredOptions,
          prev < 0 ? 0 : prev,
          -1,
        ),
      );
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const targetOption =
        (activeIndex >= 0 ? filteredOptions[activeIndex] : undefined) ??
        filteredOptions.find((opt) => !opt.disabled);
      if (targetOption && !targetOption.disabled) {
        selectOption(targetOption);
      } else if (allowCustomValue) {
        closeCombobox(true, true);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      closeCombobox(true, false);
      return;
    }

    if (event.key === 'Tab') {
      closeCombobox(false, true);
    }
  }

  const hasCustomSelection = allowCustomValue && currentValue.trim() !== '';
  const hasSelection = currentValue !== '' && (Boolean(selectedOption) || hasCustomSelection);
  const showInlineClear = !isOpen && !disabled && !required && clearable && hasSelection;
  const displayLabel = selectedOption
    ? selectedOption.label
    : hasCustomSelection
      ? currentValue
      : resolvedPlaceholder;
  const isShowingPlaceholder = !hasSelection;

  const closedBorderTone = hasError
    ? 'border-danger focus-visible:border-danger'
    : 'border-border-strong hover:border-ink-muted/60 focus-visible:border-brand';

  const activeOptionId =
    isOpen && activeIndex >= 0 && filteredOptions[activeIndex]
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  const activeSearchPlaceholder =
    searchPlaceholder !== undefined
      ? searchPlaceholder
      : selectedOption && selectedOption.value !== ''
        ? `${selectedOption.label} · ketik untuk mencari...`
        : hasCustomSelection
          ? `${currentValue} · pilih atau ketik baru...`
          : allowCustomValue
            ? 'Pilih opsi atau ketik teks khusus...'
            : 'Ketik untuk mencari opsi...';

  return (
    <div ref={anchorRef} className="relative w-full">
      {name ? <input type="hidden" name={name} value={currentValue} /> : null}

      {isOpen ? (
        <div
          className={`w-full min-h-10 px-3 py-1.5 bg-surface border border-brand ring-2 ring-brand/15 rounded-lg flex items-center gap-2 transition-colors duration-150 ${className}`.trim()}
        >
          <input
            ref={searchInputRef}
            id={id}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={true}
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            aria-required={required || undefined}
            aria-invalid={hasError || undefined}
            aria-label={ariaLabel}
            aria-describedby={ariaDescribedBy}
            value={searchQuery}
            onChange={(event) => {
              const nextQuery = event.target.value;
              setSearchQuery(nextQuery);
              const nextFiltered = filterComboboxOptions(
                parsedOptions.options,
                nextQuery,
              );
              setActiveIndex(findFirstEnabledIndex(nextFiltered));
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder={activeSearchPlaceholder}
            autoComplete="off"
            className="w-full min-w-0 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none py-0.5"
          />

          <div className="flex items-center gap-0.5 shrink-0">
            {searchQuery ? (
              <button
                type="button"
                tabIndex={-1}
                aria-label="Hapus kata kunci pencarian"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setSearchQuery('');
                  setActiveIndex(findFirstEnabledIndex(parsedOptions.options));
                  searchInputRef.current?.focus();
                }}
                className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : null}

            <button
              type="button"
              tabIndex={-1}
              aria-label="Tutup daftar opsi"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => closeCombobox(true, true)}
              className="p-1 rounded-md text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <ChevronDown
                className="w-4 h-4 rotate-180 transition-transform duration-150"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      ) : (
        <div className="relative w-full">
          <button
            ref={triggerRef}
            id={id}
            type="button"
            disabled={disabled}
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={false}
            aria-required={required || undefined}
            aria-invalid={hasError || undefined}
            aria-label={ariaLabel}
            aria-describedby={ariaDescribedBy}
            onClick={openCombobox}
            onKeyDown={handleClosedKeyDown}
            className={`w-full min-h-10 px-3 py-2 text-sm text-left bg-surface border rounded-lg transition-colors duration-150 flex items-center justify-between gap-2 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring disabled:bg-surface-subtle disabled:text-ink-muted disabled:border-border-base disabled:hover:border-border-base disabled:cursor-not-allowed cursor-pointer ${closedBorderTone} ${className}`.trim()}
          >
            <span className="flex items-center justify-between gap-2 min-w-0 flex-1">
              <span
                className={`truncate min-h-5 ${showInlineClear ? 'pr-7' : ''} ${
                  disabled || isShowingPlaceholder ? 'text-ink-muted' : 'text-ink'
                }`}
              >
                {displayLabel}
              </span>
              {selectedOption?.trailingText &&
              (selectedOption.showTrailingInTrigger || selectedOption.trailingMono) &&
              hasSelection ? (
                <span
                  className={`text-xs tabular-nums shrink-0 ${
                    showInlineClear ? 'mr-6' : ''
                  } ${
                    selectedOption.trailingMono
                      ? 'font-mono font-semibold text-brand bg-brand-soft px-1.5 py-0.5 rounded'
                      : 'font-normal text-ink-muted'
                  }`}
                >
                  {selectedOption.trailingText}
                </span>
              ) : null}
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                disabled ? 'text-ink-muted/60' : 'text-ink-muted'
              }`}
              aria-hidden="true"
            />
          </button>

          {showInlineClear ? (
            <button
              type="button"
              aria-label={`Hapus ${ariaLabel ?? 'pilihan'}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                emitValueChange('');
                requestAnimationFrame(() => {
                  triggerRef.current?.focus();
                });
              }}
              className="absolute right-8 top-1/2 -translate-y-1/2 h-6 w-6 rounded-md inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      )}

      <FloatingPopover
        open={shouldShowPopover}
        anchorRef={anchorRef}
        onClose={(reason) => closeCombobox(reason === 'escape', reason !== 'escape')}
        matchAnchorWidth
        minWidth={220}
        estimatedHeight={272}
        className="overflow-hidden"
      >
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel ?? resolvedPlaceholder}
          data-testid="custom-combobox-popover"
          className="max-h-64 overflow-y-auto custom-scrollbar p-1.5 space-y-0.5"
        >
          {filteredOptions.length === 0 ? (
            <div className="py-6 px-3 text-center space-y-2">
              <p className="text-xs text-ink-muted leading-relaxed">
                {searchQuery.trim()
                  ? `Tidak ada opsi yang cocok untuk "${searchQuery.trim()}".`
                  : emptyText}
              </p>
              {searchQuery.trim() ? (
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setSearchQuery('');
                    setActiveIndex(findFirstEnabledIndex(parsedOptions.options));
                    searchInputRef.current?.focus();
                  }}
                  className="text-xs font-medium text-brand hover:text-brand-hover hover:underline cursor-pointer"
                >
                  Hapus pencarian
                </button>
              ) : null}
            </div>
          ) : (
            groupedSections.map((section, sectionIndex) => (
              <div
                key={`${section.group ?? 'ungrouped'}-${sectionIndex}`}
                className={
                  sectionIndex > 0
                    ? 'mt-1 pt-1 border-t border-border-base/80'
                    : undefined
                }
              >
                {section.group ? (
                  <div
                    role="presentation"
                    className="px-2.5 pt-1 pb-1 text-[11px] font-semibold text-ink-muted"
                  >
                    {section.group}
                  </div>
                ) : null}

                {section.items.map(({ option, flatIndex }) => {
                  const isSelected = option.value === currentValue;
                  const isHighlighted = flatIndex === activeIndex;

                  return (
                    <button
                      key={`${section.group ?? 'root'}-${option.value}-${flatIndex}`}
                      id={`${listboxId}-opt-${flatIndex}`}
                      type="button"
                      role="option"
                      data-option-index={flatIndex}
                      aria-selected={isSelected}
                      disabled={option.disabled}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => {
                        if (!option.disabled) {
                          setActiveIndex(flatIndex);
                        }
                      }}
                      onClick={() => selectOption(option)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-sm flex items-center justify-between gap-3 transition-colors duration-100 ${
                        option.disabled
                          ? 'opacity-45 cursor-not-allowed text-ink-muted'
                          : isSelected
                            ? 'bg-brand-soft text-brand font-medium cursor-pointer'
                            : isHighlighted
                              ? 'bg-surface-subtle text-ink cursor-pointer'
                              : 'text-ink hover:bg-surface-subtle cursor-pointer'
                      }`}
                    >
                      {option.eyebrow ? (
                        <span className="min-w-0 flex flex-col justify-center">
                          <span
                            className={`text-[11px] font-normal leading-tight truncate ${
                              isSelected ? 'text-brand/75' : 'text-ink-muted'
                            }`}
                          >
                            {option.eyebrow}
                          </span>
                          <span
                            className={`${
                              option.preserveFullLabel ? 'text-sm font-semibold' : 'text-[15px] font-bold'
                            } leading-snug truncate ${
                              isSelected ? 'text-brand' : 'text-ink'
                            }`}
                          >
                            {option.preserveFullLabel
                              ? option.label
                              : limitDisplayWords(option.label, 2)}
                          </span>
                        </span>
                      ) : option.subtitle ? (
                        <span className="min-w-0 flex flex-col justify-center">
                          <span
                            className={`text-[15px] font-bold leading-snug truncate ${
                              isSelected ? 'text-brand' : 'text-ink'
                            }`}
                          >
                            {option.preserveFullLabel
                              ? option.label
                              : limitDisplayWords(option.label, 2)}
                          </span>
                          <span
                            className={`text-[11px] font-normal leading-tight truncate ${
                              isSelected ? 'text-brand/75' : 'text-ink-muted'
                            }`}
                          >
                            {option.subtitle}
                          </span>
                        </span>
                      ) : (
                        <span className="truncate min-w-0">{option.label}</span>
                      )}
                      <span className="ml-auto flex items-center gap-2.5 shrink-0 self-center">
                        {option.trailingText ? (
                          <span
                            className={`text-xs tabular-nums ${
                              option.trailingMono
                                ? `font-mono font-semibold px-1.5 py-0.5 rounded ${
                                    isSelected
                                      ? 'bg-brand/15 text-brand'
                                      : 'bg-surface-subtle text-ink-secondary'
                                  }`
                                : option.eyebrow
                                  ? `font-medium ${
                                      isSelected ? 'text-brand/85' : 'text-ink-muted'
                                    }`
                                  : `font-normal ${
                                      isSelected ? 'text-brand/85' : 'text-ink-muted'
                                    }`
                            }`}
                          >
                            {option.trailingText}
                          </span>
                        ) : null}
                        <OptionCheckCircle
                          selected={isSelected}
                          disabled={Boolean(option.disabled)}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </FloatingPopover>
    </div>
  );
}

export const Combobox = CustomSelect;
