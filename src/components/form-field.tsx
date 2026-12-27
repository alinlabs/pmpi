import { HelpCircle } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { syncTextareaHeight } from './textarea-autosize';
import { CustomCalendar, DateInput, type CustomCalendarProps } from './custom-calendar';
import { Combobox, CustomSelect, type ComboboxOption, type CustomSelectProps } from './custom-select';
import {
  CustomTimePicker,
  TimeInput,
  type CustomTimePickerProps,
} from './custom-time-picker';
import { EmailInput, type EmailInputProps } from './email-input';
import { FloatingPopover } from './floating-popover';
import { NpwpInput, type NpwpInputProps } from './npwp-input';
import {
  NumberStepperInput,
  type NumberStepperInputProps,
} from './number-stepper-input';
import { PhoneInput, type PhoneInputProps } from './phone-input';

export {
  Combobox,
  CustomCalendar,
  CustomSelect,
  CustomTimePicker,
  DateInput,
  EmailInput,
  NpwpInput,
  NumberStepperInput,
  PhoneInput,
  TimeInput,
  type ComboboxOption,
  type CustomCalendarProps,
  type CustomSelectProps,
  type CustomTimePickerProps,
  type EmailInputProps,
  type NpwpInputProps,
  type NumberStepperInputProps,
  type PhoneInputProps,
};

function formatTopOptionalTag(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export interface FieldInfoButtonProps {
  label: string;
  infoId?: string;
  children: ReactNode;
}

export function FieldInfoButton({ label, infoId, children }: FieldInfoButtonProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [clickOpen, setClickOpen] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);

  const isOpen = clickOpen || hoverOpen;

  function clearCloseTimer() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function scheduleHoverClose() {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHoverOpen(false);
      closeTimerRef.current = null;
    }, 120);
  }

  useEffect(() => clearCloseTimer, []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Informasi ${label}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? infoId : undefined}
        onClick={() => {
          clearCloseTimer();
          setHoverOpen(false);
          setClickOpen((prev) => !prev);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return;
          clearCloseTimer();
          setHoverOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'mouse') return;
          scheduleHoverClose();
        }}
        className={`w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-ring cursor-pointer ${
          isOpen
            ? 'text-brand bg-brand-soft'
            : 'text-ink-muted hover:text-brand hover:bg-brand-soft'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      <FloatingPopover
        open={isOpen}
        anchorRef={triggerRef}
        onClose={() => {
          clearCloseTimer();
          setClickOpen(false);
          setHoverOpen(false);
        }}
        minWidth={220}
        maxWidth={300}
        estimatedHeight={110}
        className="p-3"
        onMouseEnter={() => {
          clearCloseTimer();
        }}
        onMouseLeave={() => {
          scheduleHoverClose();
        }}
      >
        <div
          id={infoId}
          role="tooltip"
          className="text-xs text-ink-secondary leading-relaxed space-y-1.5 [overflow-wrap:anywhere]"
        >
          {children}
        </div>
      </FloatingPopover>
    </>
  );
}

export interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  optionalText?: string;
  helperText?: ReactNode;
  labelAction?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function FormField({
  id,
  label,
  required = false,
  optionalText,
  helperText,
  labelAction,
  error,
  children,
  className = '',
}: FormFieldProps) {
  const fallbackInfoId = useId();
  const helperId = helperText ? `${id}-helper-${fallbackInfoId}` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const formattedOptional =
    !required && optionalText ? formatTopOptionalTag(optionalText) : '';

  return (
    <div className={`space-y-1.5 ${className}`.trim()}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 min-h-[20px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <label
            htmlFor={id}
            className={`text-xs font-medium leading-snug transition-colors duration-150 ${
              error ? 'text-danger' : 'text-ink-secondary'
            }`}
          >
            <span>{label}</span>
            {required ? (
              <span className="text-danger ml-0.5" aria-hidden="true">
                *
              </span>
            ) : null}
          </label>
          {helperText ? (
            <FieldInfoButton label={label} infoId={helperId}>
              {helperText}
            </FieldInfoButton>
          ) : null}
        </div>

        {labelAction ? (
          <div className="max-w-full shrink-0 ml-auto flex items-center justify-end text-right">
            {labelAction}
          </div>
        ) : formattedOptional ? (
          <span className="text-xs font-normal text-ink-muted text-right shrink-0 ml-auto">
            {formattedOptional}
          </span>
        ) : null}
      </div>

      {children}

      {error ? (
        <p id={errorId} role="alert" className="text-xs text-danger leading-snug">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const CONTROL_BASE =
  'w-full text-sm text-ink placeholder:text-ink-muted bg-surface border rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed';

function controlBorder(hasError?: boolean): string {
  return hasError
    ? 'border-danger focus:border-danger'
    : 'border-border-strong focus:border-brand';
}

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export function TextInput({
  hasError = false,
  className = '',
  type,
  ...rest
}: TextInputProps) {
  if (type === 'date') {
    const stringValue =
      typeof rest.value === 'string' ? rest.value : undefined;
    const defaultStringValue =
      typeof rest.defaultValue === 'string' ? rest.defaultValue : undefined;
    const dataTestId = (rest as Record<string, unknown>)['data-testid'] as
      | string
      | undefined;
    return (
      <CustomCalendar
        id={rest.id}
        name={rest.name}
        value={stringValue}
        defaultValue={defaultStringValue}
        min={typeof rest.min === 'string' ? rest.min : undefined}
        max={typeof rest.max === 'string' ? rest.max : undefined}
        placeholder={rest.placeholder}
        disabled={rest.disabled}
        required={rest.required}
        hasError={hasError}
        className={className}
        aria-label={rest['aria-label']}
        aria-describedby={rest['aria-describedby']}
        data-testid={dataTestId}
        onChange={rest.onChange}
        onBlur={rest.onBlur}
        onFocus={rest.onFocus}
      />
    );
  }

  if (type === 'time') {
    const stringValue =
      typeof rest.value === 'string' ? rest.value : undefined;
    const defaultStringValue =
      typeof rest.defaultValue === 'string' ? rest.defaultValue : undefined;
    const dataTestId = (rest as Record<string, unknown>)['data-testid'] as
      | string
      | undefined;
    return (
      <CustomTimePicker
        id={rest.id}
        name={rest.name}
        value={stringValue}
        defaultValue={defaultStringValue}
        min={typeof rest.min === 'string' ? rest.min : undefined}
        max={typeof rest.max === 'string' ? rest.max : undefined}
        placeholder={rest.placeholder}
        disabled={rest.disabled}
        required={rest.required}
        hasError={hasError}
        className={className}
        aria-label={rest['aria-label']}
        aria-describedby={rest['aria-describedby']}
        data-testid={dataTestId}
        onChange={rest.onChange}
        onBlur={rest.onBlur}
        onFocus={rest.onFocus}
      />
    );
  }

  if (type === 'email') {
    const stringValue =
      typeof rest.value === 'string' ? rest.value : undefined;
    const defaultStringValue =
      typeof rest.defaultValue === 'string' ? rest.defaultValue : undefined;
    return (
      <EmailInput
        {...rest}
        value={stringValue}
        defaultValue={defaultStringValue}
        hasError={hasError}
        className={className}
      />
    );
  }

  return (
    <input
      type={type}
      aria-invalid={hasError || undefined}
      className={`${CONTROL_BASE} min-h-10 px-3 py-2 ${controlBorder(hasError)} ${className}`.trim()}
      {...rest}
    />
  );
}

export interface SelectInputProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'defaultValue' | 'onChange' | 'onBlur'> {
  hasError?: boolean;
  value?: string | number | readonly string[];
  defaultValue?: string | number | readonly string[];
  options?: readonly ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowCustomValue?: boolean;
  clearable?: boolean;
  customOptionLabelPrefix?: string;
  onValueChange?: (nextValue: string) => void;
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void;
  onBlur?: () => void;
  onSearchStateChange?: CustomSelectProps['onSearchStateChange'];
}

function normalizeSelectValue(
  val: string | number | readonly string[] | undefined,
): string | undefined {
  if (val === undefined) return undefined;
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) return val[0] ?? '';
  return String(val);
}

export function SelectInput({
  hasError = false,
  className = '',
  value,
  defaultValue,
  options,
  placeholder,
  searchPlaceholder,
  emptyText,
  allowCustomValue,
  clearable,
  customOptionLabelPrefix,
  disabled,
  required,
  id,
  name,
  onValueChange,
  onChange,
  onBlur,
  onSearchStateChange,
  children,
  ...rest
}: SelectInputProps) {
  return (
    <CustomSelect
      id={id}
      name={name}
      value={normalizeSelectValue(value)}
      defaultValue={normalizeSelectValue(defaultValue)}
      options={options}
      placeholder={placeholder}
      searchPlaceholder={searchPlaceholder}
      emptyText={emptyText}
      allowCustomValue={allowCustomValue}
      clearable={clearable}
      customOptionLabelPrefix={customOptionLabelPrefix}
      disabled={disabled}
      required={required}
      hasError={hasError}
      className={className}
      aria-label={rest['aria-label']}
      aria-describedby={rest['aria-describedby']}
      onValueChange={onValueChange}
      onChange={onChange}
      onBlur={onBlur}
      onSearchStateChange={onSearchStateChange}
    >
      {children}
    </CustomSelect>
  );
}

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
  minLines?: number;
  maxLines?: number;
  ref?: Ref<HTMLTextAreaElement>;
}

export function TextArea({
  hasError = false,
  className = '',
  minLines = 1,
  maxLines = 3,
  rows: _ignoredRows,
  value,
  defaultValue,
  onInput,
  onChange,
  ref,
  ...rest
}: TextAreaProps) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);
  const lastWidthRef = useRef<number>(-1);

  function assignRef(node: HTMLTextAreaElement | null) {
    innerRef.current = node;
    if (typeof ref === 'function') {
      ref(node);
    } else if (ref && typeof ref === 'object') {
      ref.current = node;
    }
  }

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    syncTextareaHeight(el, minLines, maxLines);
  }, [value, defaultValue, minLines, maxLines, className]);

  useEffect(() => {
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    lastWidthRef.current = el.clientWidth;
    let rafId = 0;

    const observer = new ResizeObserver(() => {
      if (el.clientWidth === lastWidthRef.current) return;
      lastWidthRef.current = el.clientWidth;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        syncTextareaHeight(el, minLines, maxLines);
      });
    });
    observer.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [minLines, maxLines]);

  function handleInput(event: InputEvent<HTMLTextAreaElement>) {
    syncTextareaHeight(event.currentTarget, minLines, maxLines);
    onInput?.(event);
  }

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    syncTextareaHeight(event.currentTarget, minLines, maxLines);
    onChange?.(event);
  }

  return (
    <textarea
      ref={assignRef}
      rows={minLines}
      value={value}
      defaultValue={defaultValue}
      onInput={handleInput}
      onChange={handleChange}
      aria-invalid={hasError || undefined}
      className={`${CONTROL_BASE} resize-none textarea-scrollbar min-h-10 px-3 py-2 leading-[22px] ${controlBorder(hasError)} ${className}`.trim()}
      {...rest}
    />
  );
}
