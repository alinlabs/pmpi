import type { LetterBookId } from '../../data/schemas/letter-number-register-schema';
import {
  areBookFormatsEqual,
  resolveEffectiveBookFormat,
  type LetterBookFormatConfig,
  type LetterDateFormat,
  type LetterNumberFormatSettings,
  type LetterNumberSeparator,
} from './letter-number-format-settings';

export interface LetterSegmentFormFields {
  letterNoSeq: string;
  letterNoCode: string;
  letterNoDay: string;
  letterNoIncludeDate: boolean | null;
  letterNoDateFormat: LetterDateFormat | '';
  letterNoSeparator: LetterNumberSeparator | '';
  letterNoSeqSeparator?: LetterNumberSeparator | '';
  letterNoCodeSeparator?: LetterNumberSeparator | '';
  letterNoDateSeparator?: LetterNumberSeparator | '';
  letterNoMonthSeparator?: LetterNumberSeparator | '';
  letterNoMonth: string;
  letterNoYear: string;
}

export function applyBookFormatOverrideToSettings(
  baseSettings: LetterNumberFormatSettings,
  bookId: LetterBookId | null | undefined,
  localOverride: LetterBookFormatConfig | null | undefined,
): LetterNumberFormatSettings {
  if (!bookId || !localOverride) {
    return baseSettings;
  }
  return {
    ...baseSettings,
    books: {
      ...baseSettings.books,
      [bookId]: {
        ...localOverride,
      },
    },
  };
}

export function normalizeLocalBookFormatOverride(
  bookId: LetterBookId,
  globalSettings: LetterNumberFormatSettings,
  candidateConfig: LetterBookFormatConfig,
): LetterBookFormatConfig | null {
  const globalEffective = resolveEffectiveBookFormat(bookId, globalSettings);
  if (areBookFormatsEqual(candidateConfig, globalEffective)) {
    return null;
  }
  return { ...candidateConfig };
}

export function clearFormatControlledSegmentOverrides<T extends LetterSegmentFormFields>(
  values: T,
  nextConfig: LetterBookFormatConfig,
): T {
  const trimmedSeq = values.letterNoSeq.trim();
  const nextSeq = /^\d+$/.test(trimmedSeq)
    ? String(Number.parseInt(trimmedSeq, 10)).padStart(nextConfig.seqPadding, '0')
    : values.letterNoSeq;

  return {
    ...values,
    letterNoSeq: nextSeq,
    letterNoCode: '',
    letterNoDay: '',
    letterNoIncludeDate: null,
    letterNoDateFormat: '',
    letterNoSeparator: '',
    letterNoSeqSeparator: '',
    letterNoCodeSeparator: '',
    letterNoDateSeparator: '',
    letterNoMonthSeparator: '',
    letterNoMonth: '',
    letterNoYear: '',
  };
}
