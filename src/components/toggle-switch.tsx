export interface ToggleSwitchProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (nextChecked: boolean) => void;
  label?: string;
  ariaLabel?: string;
  onLabel?: string;
  offLabel?: string;
  showStatusText?: boolean;
  size?: 'sm' | 'md';
  disabled?: boolean;
  testId?: string;
  className?: string;
}

/**
 * Accessible ON/OFF switch (seekbar toggle) using native `<button role="switch">`
 * with compositor-only thumb transform and explicit text state label.
 */
export function ToggleSwitch({
  id,
  checked,
  onCheckedChange,
  label,
  ariaLabel,
  onLabel = 'Aktif',
  offLabel = 'Nonaktif',
  showStatusText = true,
  size = 'md',
  disabled = false,
  testId,
  className = '',
}: ToggleSwitchProps) {
  const isSmall = size === 'sm';
  const trackSizeClass = isSmall ? 'h-[18px] w-8' : 'h-6 w-11';
  const thumbSizeClass = isSmall ? 'h-3.5 w-3.5' : 'h-5 w-5';
  const thumbTranslateClass = isSmall
    ? checked
      ? 'translate-x-[15px]'
      : 'translate-x-[1px]'
    : checked
      ? 'translate-x-[20px]'
      : 'translate-x-[1px]';

  return (
    <div
      className={`inline-flex items-center ${
        isSmall ? 'gap-1.5' : 'gap-2.5 min-h-[40px]'
      } ${className}`.trim()}
    >
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel ?? (label ? undefined : checked ? onLabel : offLabel)}
        disabled={disabled}
        data-testid={testId}
        onClick={() => {
          if (!disabled) {
            onCheckedChange(!checked);
          }
        }}
        className={`relative inline-flex ${trackSizeClass} shrink-0 items-center rounded-full border border-transparent transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer before:content-[''] before:absolute before:-inset-1.5 ${
          checked ? 'bg-brand' : 'bg-border-strong'
        }`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none inline-block ${thumbSizeClass} rounded-full bg-white shadow-sm transition-transform duration-150 motion-reduce:transition-none ${thumbTranslateClass}`}
        />
      </button>

      {label ? (
        <label
          htmlFor={id}
          className={`text-sm font-medium leading-snug select-none ${
            disabled ? 'text-ink-muted cursor-not-allowed' : 'text-ink cursor-pointer'
          }`}
        >
          {label}
        </label>
      ) : null}

      {showStatusText ? (
        <span
          className={`text-xs font-medium tabular-nums select-none ${
            checked ? 'text-brand' : 'text-ink-muted'
          }`}
        >
          {checked ? onLabel : offLabel}
        </span>
      ) : null}
    </div>
  );
}
