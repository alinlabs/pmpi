import { RotateCcw } from 'lucide-react';
import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Button } from '../../components/button';
import { FormField, SelectInput, TextInput } from '../../components/form-field';
import { Modal, ModalHeader } from '../../components/modal';
import { ToggleSwitch } from '../../components/toggle-switch';
import type {
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import {
  computeAutoLetterNumberParts,
  formatOfficialLetterNumber,
  getLetterBookDefinition,
} from '../../features/documents/hrga-letter-number';
import {
  areBookFormatsEqual,
  buildLetterBookFormatPattern,
  DEFAULT_LETTER_BOOK_FORMATS,
  getDefaultBookFormat,
  pickMixedSeparatorOverrides,
  resolveEffectiveBookFormat,
  resolveLetterNumberSeparators,
  updateBookFormatSettings,
  type LetterBookFormatConfig,
  type LetterDateFormat,
  type LetterMonthFormat,
  type LetterNumberFormatSettings,
  type LetterNumberSeparator,
  type LetterYearFormat,
} from '../../features/documents/letter-number-format-settings';

export type LetterFormatSaveScope = 'this-letter' | 'register-rule';

export interface RegisterFormatModalProps {
  open: boolean;
  bookId: LetterBookId;
  existingDocuments: readonly SubmissionRequest[];
  registerEntries: readonly LetterNumberRegisterEntry[];
  formatSettings: LetterNumberFormatSettings;
  referenceDateIso: string;
  allowScopeSelection?: boolean;
  initialScope?: LetterFormatSaveScope;
  activeLocalFormat?: LetterBookFormatConfig | null;
  onClose: () => void;
  onSaved: (message: string, savedConfig?: LetterBookFormatConfig) => void;
  onSavedLocal?: (config: LetterBookFormatConfig, message: string) => void;
}

interface FormatFormErrors {
  code?: string;
}

export function RegisterFormatModal({
  open,
  bookId,
  existingDocuments,
  registerEntries,
  formatSettings,
  referenceDateIso,
  allowScopeSelection = false,
  initialScope = 'this-letter',
  activeLocalFormat = null,
  onClose,
  onSaved,
  onSavedLocal,
}: RegisterFormatModalProps) {
  const formId = useId();
  const titleId = useId();

  const bookDef = useMemo(() => getLetterBookDefinition(bookId), [bookId]);
  const defaultFormat = DEFAULT_LETTER_BOOK_FORMATS[bookId];

  const [draft, setDraft] = useState<LetterBookFormatConfig>(
    () => activeLocalFormat ?? resolveEffectiveBookFormat(bookId, formatSettings),
  );
  const [scope, setScope] = useState<LetterFormatSaveScope>(initialScope);
  const [errors, setErrors] = useState<FormatFormErrors>({});

  useEffect(() => {
    setDraft(activeLocalFormat ?? resolveEffectiveBookFormat(bookId, formatSettings));
    setScope(initialScope);
    setErrors({});
  }, [open, bookId, formatSettings, activeLocalFormat, initialScope]);

  const isCustomized = !areBookFormatsEqual(draft, defaultFormat);
  const livePattern = useMemo(() => buildLetterBookFormatPattern(draft), [draft]);

  const livePreview = useMemo(() => {
    const cleanCode = draft.code.trim() || defaultFormat.code;
    const previewSettings: LetterNumberFormatSettings = {
      ...formatSettings,
      books: {
        ...formatSettings.books,
        [bookId]: {
          ...draft,
          code: cleanCode,
        },
      },
    };
    const parts = computeAutoLetterNumberParts({
      category: bookDef.defaultCategory,
      bookId,
      dateIso: referenceDateIso,
      fallbackDateIso: referenceDateIso,
      existingDocuments,
      registerEntries,
      formatSettings: previewSettings,
    });
    return formatOfficialLetterNumber(parts);
  }, [
    bookDef.defaultCategory,
    bookId,
    defaultFormat.code,
    draft,
    existingDocuments,
    formatSettings,
    referenceDateIso,
    registerEntries,
  ]);

  function handleDiscardAndClose() {
    setDraft(activeLocalFormat ?? resolveEffectiveBookFormat(bookId, formatSettings));
    setScope(initialScope);
    setErrors({});
    onClose();
  }

  function handleResetToDefault() {
    setDraft(getDefaultBookFormat(bookId));
    setErrors({});
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FormatFormErrors = {};
    const trimmedCode = draft.code.trim();

    if (!trimmedCode) {
      nextErrors.code = 'Kode format surat wajib diisi.';
    } else if (trimmedCode.length > 40) {
      nextErrors.code = 'Kode format maksimal 40 karakter.';
    }

    if (nextErrors.code) {
      setErrors(nextErrors);
      return;
    }

    const resolvedSeps = resolveLetterNumberSeparators(draft);
    const baseSep = resolvedSeps.seq;
    const savedConfig: LetterBookFormatConfig = {
      code: trimmedCode,
      includeDate: draft.includeDate,
      dateFormat: draft.dateFormat,
      separator: baseSep,
      ...pickMixedSeparatorOverrides({
        separator: baseSep,
        seqSeparator: resolvedSeps.seq,
        codeSeparator: resolvedSeps.code,
        dateSeparator: draft.includeDate ? resolvedSeps.date : undefined,
        monthSeparator: resolvedSeps.month,
      }),
      monthFormat: draft.monthFormat,
      yearFormat: draft.yearFormat,
      seqPadding: draft.seqPadding,
      resetYearly: draft.resetYearly,
    };
    const patternSummary = buildLetterBookFormatPattern(savedConfig);

    if (allowScopeSelection && scope === 'this-letter' && onSavedLocal) {
      onSavedLocal(
        savedConfig,
        `Format nomor surat untuk surat ini saja diatur ke (${patternSummary}). Aturan Register Nomor Surat tidak diubah.`,
      );
      return;
    }

    updateBookFormatSettings(bookId, savedConfig);
    onSaved(
      `Format penomoran ${bookDef.label} (${patternSummary}) disimpan ke Register Nomor Surat.`,
      savedConfig,
    );
  }

  return (
    <Modal
      open={open}
      onClose={handleDiscardAndClose}
      size="md"
      titleId={titleId}
      header={
        <ModalHeader
          title="Atur Format Penomoran Surat"
          subtitle={bookDef.label}
          titleId={titleId}
          onClose={handleDiscardAndClose}
        />
      }
      footer={
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {isCustomized ? (
            <Button
              type="button"
              variant="tertiary"
              size="sm"
              data-testid="format-modal-reset-btn"
              onClick={handleResetToDefault}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Standar</span>
            </Button>
          ) : null}
          <Button
            type="submit"
            form={formId}
            variant="primary"
            data-testid="format-modal-submit-btn"
            className={isCustomized ? 'ml-auto' : 'w-full'}
          >
            Simpan Format
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
        <div
          data-testid="format-modal-pattern-card"
          className="rounded-lg bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-700 text-white px-4 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-medium text-white/85">Pola Format</p>
            <p
              data-testid="format-modal-pattern-preview"
              className="text-xs font-mono font-medium text-white tabular-nums [overflow-wrap:anywhere]"
            >
              {livePattern}
            </p>
          </div>
          <div className="space-y-0.5 sm:text-right min-w-0">
            <p className="text-[11px] font-medium text-white/85">Nomor Berikutnya</p>
            <p
              data-testid="format-modal-next-preview"
              className="text-sm font-bold font-mono text-white tabular-nums [overflow-wrap:anywhere]"
            >
              {livePreview}
            </p>
          </div>
        </div>

        {allowScopeSelection ? (
          <fieldset className="space-y-1.5">
            <legend className="block text-xs font-medium text-ink-secondary">
              Cakupan Penerapan Aturan
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label
                htmlFor={`modal-scope-this-letter-${bookId}`}
                className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors duration-150 ${
                  scope === 'this-letter'
                    ? 'border-brand bg-brand-soft/40'
                    : 'border-border-base bg-surface hover:bg-surface-subtle'
                }`}
              >
                <input
                  id={`modal-scope-this-letter-${bookId}`}
                  data-testid="format-modal-scope-this-letter"
                  type="radio"
                  name="letterFormatScope"
                  value="this-letter"
                  checked={scope === 'this-letter'}
                  onChange={() => setScope('this-letter')}
                  className="mt-0.5 w-4 h-4 accent-brand cursor-pointer shrink-0"
                />
                <span className="space-y-0.5 min-w-0">
                  <span className="block text-xs font-semibold text-ink">
                    Untuk surat ini saja
                  </span>
                  <span className="block text-[11px] text-ink-secondary leading-snug">
                    Hanya untuk surat ini tanpa mengubah Register Nomor Surat.
                  </span>
                </span>
              </label>

              <label
                htmlFor={`modal-scope-register-rule-${bookId}`}
                className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors duration-150 ${
                  scope === 'register-rule'
                    ? 'border-brand bg-brand-soft/40'
                    : 'border-border-base bg-surface hover:bg-surface-subtle'
                }`}
              >
                <input
                  id={`modal-scope-register-rule-${bookId}`}
                  data-testid="format-modal-scope-register-rule"
                  type="radio"
                  name="letterFormatScope"
                  value="register-rule"
                  checked={scope === 'register-rule'}
                  onChange={() => setScope('register-rule')}
                  className="mt-0.5 w-4 h-4 accent-brand cursor-pointer shrink-0"
                />
                <span className="space-y-0.5 min-w-0">
                  <span className="block text-xs font-semibold text-ink">
                    Ubah aturan Register Nomor
                  </span>
                  <span className="block text-[11px] text-ink-secondary leading-snug">
                    Simpan ke buku {bookDef.shortLabel} di Register Nomor Surat.
                  </span>
                </span>
              </label>
            </div>
          </fieldset>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
          <FormField
            id={`modal-book-code-${bookId}`}
            label="Kode Format"
            required
            error={errors.code}
            helperText={`Standar: ${defaultFormat.code}`}
          >
            <TextInput
              id={`modal-book-code-${bookId}`}
              name="code"
              value={draft.code}
              onChange={(event) => {
                const value = event.target.value;
                setDraft((prev) => ({ ...prev, code: value }));
                setErrors((prev) => (prev.code ? { ...prev, code: undefined } : prev));
              }}
              placeholder={defaultFormat.code}
              hasError={Boolean(errors.code)}
              className="font-mono"
              required
            />
          </FormField>

          <FormField
            id={`modal-book-padding-${bookId}`}
            label="Digit Nomor Urut"
            required
          >
            <SelectInput
              id={`modal-book-padding-${bookId}`}
              name="seqPadding"
              value={String(draft.seqPadding)}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  seqPadding: Number.parseInt(event.target.value, 10) || 3,
                }))
              }
            >
              <option value="2">2 digit (01)</option>
              <option value="3">3 digit (001)</option>
              <option value="4">4 digit (0001)</option>
              <option value="5">5 digit (00001)</option>
            </SelectInput>
          </FormField>

          <FormField
            id={`modal-book-date-format-${bookId}`}
            label="Format Tanggal"
            required={draft.includeDate}
            helperText="Aktifkan sakelar di kanan untuk menyisipkan tanggal terbit surat pada nomor surat."
            labelAction={
              <ToggleSwitch
                id={`modal-book-include-date-${bookId}`}
                testId="modal-include-date-switch"
                size="sm"
                showStatusText={false}
                ariaLabel="Cantumkan tanggal pada nomor surat"
                checked={draft.includeDate}
                onCheckedChange={(next) =>
                  setDraft((prev) => ({
                    ...prev,
                    includeDate: next,
                  }))
                }
              />
            }
          >
            <SelectInput
              id={`modal-book-date-format-${bookId}`}
              name="dateFormat"
              disabled={!draft.includeDate}
              value={draft.dateFormat}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  dateFormat: event.target.value as LetterDateFormat,
                }))
              }
            >
              <option value="dd">2 Digit (01 – 31)</option>
              <option value="d">Normal (1 – 31)</option>
              <option value="roman">Romawi (I – XXXI)</option>
            </SelectInput>
          </FormField>

          <div className="sm:col-span-2">
            <FormField
              id={`modal-book-separator-${bookId}`}
              label="Pemisah Antar Bagian"
              required
              helperText="Setiap posisi boleh memakai /, ., atau - secara berbeda."
            >
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    {
                      key: 'seqSeparator' as const,
                      label: 'No → Kode',
                      value: resolveLetterNumberSeparators(draft).seq,
                      disabled: false,
                    },
                    {
                      key: 'codeSeparator' as const,
                      label: draft.includeDate ? 'Kode → Tgl' : 'Kode → Bln',
                      value: resolveLetterNumberSeparators(draft).code,
                      disabled: false,
                    },
                    {
                      key: 'dateSeparator' as const,
                      label: 'Tgl → Bln',
                      value: resolveLetterNumberSeparators(draft).date,
                      disabled: !draft.includeDate,
                    },
                    {
                      key: 'monthSeparator' as const,
                      label: 'Bln → Thn',
                      value: resolveLetterNumberSeparators(draft).month,
                      disabled: false,
                    },
                  ]
                ).map((slot) => (
                  <label
                    key={slot.key}
                    className={`flex items-center justify-between gap-2 min-w-0 rounded-md border border-border-base bg-surface px-2.5 py-2 text-xs ${
                      slot.disabled ? 'opacity-50' : ''
                    }`}
                  >
                    <span className="text-ink-secondary whitespace-nowrap truncate">{slot.label}</span>
                    <select
                      id={
                        slot.key === 'seqSeparator'
                          ? `modal-book-separator-${bookId}`
                          : `modal-book-${slot.key}-${bookId}`
                      }
                      name={slot.key}
                      disabled={slot.disabled}
                      value={slot.value}
                      onChange={(event) => {
                        const nextSep = event.target.value as LetterNumberSeparator;
                        setDraft((prev) => {
                          const current = resolveLetterNumberSeparators(prev);
                          const updated = {
                            ...current,
                            [slot.key === 'seqSeparator'
                              ? 'seq'
                              : slot.key === 'codeSeparator'
                                ? 'code'
                                : slot.key === 'dateSeparator'
                                  ? 'date'
                                  : 'month']: nextSep,
                          };
                          return {
                            ...prev,
                            separator: updated.seq,
                            seqSeparator: updated.seq,
                            codeSeparator: updated.code,
                            dateSeparator: updated.date,
                            monthSeparator: updated.month,
                          };
                        });
                      }}
                      className="w-8 h-7 px-0 text-center font-mono font-semibold text-ink bg-surface-subtle border border-border-base rounded cursor-pointer disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-focus-ring appearance-none shrink-0"
                    >
                      <option value="/">/</option>
                      <option value=".">.</option>
                      <option value="-">-</option>
                    </select>
                  </label>
                ))}
              </div>
            </FormField>
          </div>

          <FormField
            id={`modal-book-month-${bookId}`}
            label="Jenis Bulan"
            required
          >
            <SelectInput
              id={`modal-book-month-${bookId}`}
              name="monthFormat"
              value={draft.monthFormat}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  monthFormat: event.target.value as LetterMonthFormat,
                }))
              }
            >
              <option value="roman">Bulan Romawi (I – XII)</option>
              <option value="mm">Bulan 2 Digit (01 – 12)</option>
            </SelectInput>
          </FormField>

          <FormField
            id={`modal-book-year-${bookId}`}
            label="Format Tahun"
            required
          >
            <SelectInput
              id={`modal-book-year-${bookId}`}
              name="yearFormat"
              value={draft.yearFormat}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  yearFormat: event.target.value as LetterYearFormat,
                }))
              }
            >
              <option value="YYYY">4 Digit (2026)</option>
              <option value="YY">2 Digit (26)</option>
            </SelectInput>
          </FormField>

        </div>

        <label
          htmlFor={`modal-book-reset-yearly-${bookId}`}
          className="inline-flex items-center gap-2.5 text-xs text-ink-secondary cursor-pointer select-none"
        >
          <input
            id={`modal-book-reset-yearly-${bookId}`}
            type="checkbox"
            checked={draft.resetYearly}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, resetYearly: event.target.checked }))
            }
            className="h-4 w-4 rounded border-border-strong text-brand focus:ring-focus-ring accent-brand cursor-pointer"
          />
          <span>Reset urutan kembali ke nomor 1 saat berganti tahun kalender</span>
        </label>
      </form>
    </Modal>
  );
}
