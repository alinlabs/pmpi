import { Check } from 'lucide-react';

export interface OptionCheckCircleProps {
  selected: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
}

export function getOptionCheckCircleClassName(
  selected: boolean,
  disabled = false,
  size: 'sm' | 'md' = 'md',
): string {
  const boxSize = size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]';
  const tone = selected
    ? disabled
      ? 'border-brand/50 bg-brand/50 text-white'
      : 'border-brand bg-brand text-white'
    : disabled
      ? 'border-border-base bg-surface-subtle'
      : 'border-border-strong bg-surface';

  return `inline-flex items-center justify-center rounded-full border shrink-0 transition-colors duration-100 ${boxSize} ${tone}`;
}

export function OptionCheckCircle({
  selected,
  disabled = false,
  size = 'md',
}: OptionCheckCircleProps) {
  const iconSize = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';

  return (
    <span
      data-testid="option-check-circle"
      data-selected={selected ? 'true' : 'false'}
      aria-hidden="true"
      className={getOptionCheckCircleClassName(selected, disabled, size)}
    >
      {selected ? <Check className={iconSize} strokeWidth={2.75} /> : null}
    </span>
  );
}
