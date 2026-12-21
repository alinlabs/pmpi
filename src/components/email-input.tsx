import {
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import {
  DEFAULT_EMAIL_DOMAINS,
  applyEmailDomainSuggestion,
  getEmailDomainSuggestions,
} from './email-domain-utils';
import { FloatingPopover } from './floating-popover';

export interface EmailInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'inputMode' | 'value' | 'defaultValue'
  > {
  value?: string;
  defaultValue?: string;
  hasError?: boolean;
  domains?: readonly string[];
  onValueChange?: (nextValue: string) => void;
}

const INPUT_BASE =
  'w-full text-sm text-ink placeholder:text-ink-muted bg-surface border rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed min-h-10 px-3 py-2';

function createSyntheticInputChangeEvent(
  nextValue: string,
  name?: string,
  id?: string,
): ChangeEvent<HTMLInputElement> {
  const target = {
    value: nextValue,
    name: name ?? '',
    id: id ?? '',
    type: 'email',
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

export function EmailInput({
  value,
  defaultValue = '',
  hasError = false,
  disabled = false,
  className = '',
  domains = DEFAULT_EMAIL_DOMAINS,
  id,
  name,
  onValueChange,
  onChange,
  onFocus,
  onBlur,
  onKeyDown,
  ...rest
}: EmailInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listboxId = useId();

  const [internalValue, setInternalValue] = useState(defaultValue);
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const [isFocused, setIsFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const match = useMemo(
    () => getEmailDomainSuggestions(currentValue, domains),
    [currentValue, domains],
  );

  const isOpen = isFocused && !disabled && !dismissed && match.shouldOpen;
  const resolvedActiveIndex =
    match.suggestions.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), match.suggestions.length - 1);

  function emitValue(nextValue: string) {
    if (!isControlled) {
      setInternalValue(nextValue);
    }
    onValueChange?.(nextValue);
    if (onChange) {
      onChange(createSyntheticInputChangeEvent(nextValue, name, id));
    }
  }

  function handleSelectDomain(domain: string) {
    const nextValue = applyEmailDomainSuggestion(currentValue, domain);
    setDismissed(true);
    emitValue(nextValue);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextValue = event.target.value;
    setDismissed(false);
    setActiveIndex(0);
    if (!isControlled) {
      setInternalValue(nextValue);
    }
    onValueChange?.(nextValue);
    onChange?.(event);
  }

  function handleInputFocus(event: FocusEvent<HTMLInputElement>) {
    setIsFocused(true);
    setDismissed(false);
    setActiveIndex(0);
    onFocus?.(event);
  }

  function handleInputBlur(event: FocusEvent<HTMLInputElement>) {
    setIsFocused(false);
    onBlur?.(event);
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || !isOpen) return;

    const count = match.suggestions.length;
    if (count === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % count);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + count) % count);
      return;
    }

    if (event.key === 'Enter' && resolvedActiveIndex >= 0) {
      event.preventDefault();
      handleSelectDomain(match.suggestions[resolvedActiveIndex]);
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      setDismissed(true);
    }
  }

  const borderClass = hasError
    ? 'border-danger focus:border-danger'
    : 'border-border-strong focus:border-brand';

  return (
    <>
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="email"
        inputMode="email"
        disabled={disabled}
        value={currentValue}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={
          isOpen && resolvedActiveIndex >= 0
            ? `${listboxId}-opt-${resolvedActiveIndex}`
            : undefined
        }
        aria-invalid={hasError || undefined}
        onChange={handleInputChange}
        onFocus={handleInputFocus}
        onBlur={handleInputBlur}
        onKeyDown={handleInputKeyDown}
        autoComplete="off"
        className={`${INPUT_BASE} ${borderClass} ${className}`.trim()}
        {...rest}
      />

      <FloatingPopover
        open={isOpen}
        anchorRef={inputRef}
        onClose={() => setDismissed(true)}
        matchAnchorWidth
        minWidth={200}
        estimatedHeight={156}
        className="p-1"
      >
        <div
          id={listboxId}
          role="listbox"
          aria-label="Saran domain email"
          className="space-y-0.5"
        >
          {match.suggestions.map((domain, idx) => {
            const isActive = idx === resolvedActiveIndex;
            return (
              <button
                key={domain}
                id={`${listboxId}-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={isActive}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelectDomain(domain)}
                className={`w-full text-left px-3 py-2 text-sm flex items-center rounded-lg transition-colors duration-100 cursor-pointer min-h-9 ${
                  isActive
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink hover:bg-surface-subtle'
                }`}
              >
                <span className="truncate">
                  {match.localPart ? (
                    <span className={isActive ? 'text-brand/75' : 'text-ink-muted'}>
                      {match.localPart}
                    </span>
                  ) : null}
                  <span className="font-medium">@{domain}</span>
                </span>
              </button>
            );
          })}
        </div>
      </FloatingPopover>
    </>
  );
}
