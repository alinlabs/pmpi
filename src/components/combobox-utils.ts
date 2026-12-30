import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';

export interface ComboboxOption {
  value: string;
  label: string;
  eyebrow?: string;
  subtitle?: string;
  trailingText?: string;
  trailingMono?: boolean;
  showTrailingInTrigger?: boolean;
  preserveFullLabel?: boolean;
  group?: string;
  disabled?: boolean;
  keywords?: string;
}

export interface ExtractedComboboxOptions {
  options: ComboboxOption[];
  placeholder?: string;
}

function extractTextContent(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') {
    return '';
  }
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextContent).join('');
  }
  if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode };
    return extractTextContent(props.children);
  }
  return '';
}

interface OptionProps {
  value?: string | number;
  disabled?: boolean;
  children?: ReactNode;
}

interface OptGroupProps {
  label?: string;
  disabled?: boolean;
  children?: ReactNode;
}

export function extractOptionsFromChildren(children: ReactNode): ExtractedComboboxOptions {
  const options: ComboboxOption[] = [];
  let placeholder: string | undefined;

  function visit(node: ReactNode, currentGroup?: string, groupDisabled = false) {
    Children.forEach(node, (child) => {
      if (child === null || child === undefined || typeof child === 'boolean') {
        return;
      }
      if (!isValidElement(child)) {
        return;
      }

      if (child.type === Fragment) {
        const fragProps = child.props as { children?: ReactNode };
        visit(fragProps.children, currentGroup, groupDisabled);
        return;
      }

      if (child.type === 'optgroup') {
        const groupProps = (child as ReactElement<OptGroupProps>).props;
        visit(groupProps.children, groupProps.label, Boolean(groupProps.disabled));
        return;
      }

      if (child.type === 'option') {
        const optProps = (child as ReactElement<OptionProps>).props;
        const label = extractTextContent(optProps.children).trim();
        const rawValue = optProps.value !== undefined ? String(optProps.value) : label;
        const disabled = groupDisabled || Boolean(optProps.disabled);

        if (rawValue === '' && disabled) {
          if (!placeholder && label) {
            placeholder = label;
          }
          return;
        }

        if (rawValue === '' && !placeholder && label) {
          placeholder = label;
        }

        options.push({
          value: rawValue,
          label: label || rawValue,
          group: currentGroup,
          disabled,
        });
        return;
      }

      const genericProps = child.props as { children?: ReactNode } | null;
      if (genericProps && 'children' in genericProps) {
        visit(genericProps.children, currentGroup, groupDisabled);
      }
    });
  }

  visit(children);
  return { options, placeholder };
}

export function filterComboboxOptions(
  options: readonly ComboboxOption[],
  query: string,
): ComboboxOption[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return [...options];
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return options.filter((option) => {
    const haystack = [
      option.eyebrow ?? '',
      option.label,
      option.subtitle ?? '',
      option.trailingText ?? '',
      option.group ?? '',
      option.keywords ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export interface GroupedComboboxSection {
  group: string | null;
  items: Array<{
    option: ComboboxOption;
    flatIndex: number;
  }>;
}

export function groupComboboxOptions(
  options: readonly ComboboxOption[],
): GroupedComboboxSection[] {
  const sections: GroupedComboboxSection[] = [];

  options.forEach((option, flatIndex) => {
    const groupName = option.group ?? null;
    const lastSection = sections[sections.length - 1];
    if (lastSection && lastSection.group === groupName) {
      lastSection.items.push({ option, flatIndex });
    } else {
      sections.push({
        group: groupName,
        items: [{ option, flatIndex }],
      });
    }
  });

  return sections;
}

export function findNextEnabledIndex(
  options: readonly ComboboxOption[],
  currentIndex: number,
  direction: 1 | -1,
): number {
  if (options.length === 0) return -1;
  let idx = currentIndex;
  for (let step = 0; step < options.length; step++) {
    idx = (idx + direction + options.length) % options.length;
    if (!options[idx]?.disabled) {
      return idx;
    }
  }
  return -1;
}

export function findFirstEnabledIndex(options: readonly ComboboxOption[]): number {
  return options.findIndex((option) => !option.disabled);
}

export function resolveComboboxOptionsWithCustomEntry(
  baseOptions: readonly ComboboxOption[],
  filteredOptions: readonly ComboboxOption[],
  query: string,
  allowCustomValue: boolean,
  customEntryLabelPrefix = 'Gunakan',
): ComboboxOption[] {
  if (!allowCustomValue) {
    return [...filteredOptions];
  }
  const trimmed = query.trim();
  if (!trimmed) {
    return [...filteredOptions];
  }
  const lower = trimmed.toLowerCase();
  const hasExactMatch = baseOptions.some(
    (option) =>
      option.value.trim().toLowerCase() === lower ||
      option.label.trim().toLowerCase() === lower,
  );
  if (hasExactMatch) {
    return [...filteredOptions];
  }
  return [
    ...filteredOptions,
    {
      value: trimmed,
      label: `${customEntryLabelPrefix}: "${trimmed}"`,
      keywords: trimmed,
    },
  ];
}

export function resolveCustomValueOnCommit(
  baseOptions: readonly ComboboxOption[],
  query: string,
  allowCustomValue: boolean,
): string | null {
  if (!allowCustomValue) {
    return null;
  }
  const trimmed = query.trim();
  if (!trimmed) {
    return null;
  }
  const lower = trimmed.toLowerCase();
  const exactMatch = baseOptions.find(
    (option) =>
      !option.disabled &&
      (option.value.trim().toLowerCase() === lower ||
        option.label.trim().toLowerCase() === lower),
  );
  return exactMatch ? exactMatch.value : trimmed;
}

export function limitDisplayWords(text: string, maxWords = 2): string {
  const trimmed = text.trim();
  if (!trimmed || maxWords <= 0) {
    return trimmed;
  }
  const suffixMatch = trimmed.match(/(\s+(?:\[[^\]]+\]|\([^)]+\)))$/);
  const suffix = suffixMatch ? suffixMatch[1] : '';
  const base = suffix ? trimmed.slice(0, -suffix.length).trim() : trimmed;
  const words = base.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) {
    return trimmed;
  }
  return `${words.slice(0, maxWords).join(' ')}${suffix}`;
}

