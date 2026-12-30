import { RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { BottomAction } from '../../components/bottom-action';
import { Button, LinkButton } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { FormField, SelectInput, TextInput } from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import { ToggleSwitch } from '../../components/toggle-switch';
import type {
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import { documentService } from '../../features/documents/document-service';
import {
  computeAutoLetterNumberParts,
  formatOfficialLetterNumber,
  LETTER_NUMBER_BOOKS,
} from '../../features/documents/hrga-letter-number';
import {
  areBookFormatsEqual,
  buildSettingsFromBookDrafts,
  DEFAULT_LETTER_BOOK_FORMATS,
  getDefaultBookFormat,
  pickMixedSeparatorOverrides,
  resetAllLetterNumberFormatSettings,
  resolveEffectiveBookFormat,
  resolveLetterNumberSeparators,
  updateAllBookFormatSettings,
  useLetterNumberFormatSettings,
  type LetterBookFormatConfig,
  type LetterDateFormat,
  type LetterMonthFormat,
  type LetterNumberFormatSettings,
  type LetterNumberSeparator,
  type LetterYearFormat,
} from '../../features/documents/letter-number-format-settings';
import { letterNumberRegisterService } from '../../features/documents/letter-number-register-service';
import { getTodayDateOnly } from '../../lib/date-only';

type BookDraftsMap = Record<LetterBookId, LetterBookFormatConfig>;
type BookErrorsMap = Partial<Record<LetterBookId, { code?: string }>>;

function createDraftsFromSettings(settings: LetterNumberFormatSettings): BookDraftsMap {
  return {
    pkwt: resolveEffectiveBookFormat('pkwt', settings),
    'perjanjian-kerja': resolveEffectiveBookFormat('perjanjian-kerja', settings),
    paklaring: resolveEffectiveBookFormat('paklaring', settings),
    sk: resolveEffectiveBookFormat('sk', settings),
    sp: resolveEffectiveBookFormat('sp', settings),
    st: resolveEffectiveBookFormat('st', settings),
    umum: resolveEffectiveBookFormat('umum', settings),
  };
}

export function LetterNumberFormatSettingsPage() {
  const formId = useId();
  const savedSettings = useLetterNumberFormatSettings();

  const [drafts, setDrafts] = useState<BookDraftsMap>(() =>
    createDraftsFromSettings(savedSettings),
  );
  const [fieldErrors, setFieldErrors] = useState<BookErrorsMap>({});
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [confirmResetAllOpen, setConfirmResetAllOpen] = useState(false);

  const [loadingContext, setLoadingContext] = useState(true);
  const [entries, setEntries] = useState<LetterNumberRegisterEntry[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRequest[]>([]);
  const [timeZone, setTimeZone] = useState('Asia/Jakarta');

  useEffect(() => {
    setDrafts(createDraftsFromSettings(savedSettings));
  }, [savedSettings]);

  const loadContext = useCallback(async () => {
    setLoadingContext(true);
    try {
      const [config, loadedEntries, loadedSubmissions] = await Promise.all([
        documentService.loadConfig(),
        letterNumberRegisterService.list().catch(() => [] as LetterNumberRegisterEntry[]),
        documentService.list().catch(() => [] as SubmissionRequest[]),
      ]);
      setTimeZone(config.settings.timeZone);
      setEntries(loadedEntries);
      setSubmissions(loadedSubmissions);
    } finally {
      setLoadingContext(false);
    }
  }, []);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const referenceDateIso = useMemo(() => getTodayDateOnly(timeZone), [timeZone]);

  const hasAnyCustomizationInDraft = useMemo(
    () =>
      LETTER_NUMBER_BOOKS.some(
        (book) => !areBookFormatsEqual(drafts[book.id], DEFAULT_LETTER_BOOK_FORMATS[book.id]),
      ),
    [drafts],
  );

  const previewSettings = useMemo<LetterNumberFormatSettings>(() => {
    const books: LetterNumberFormatSettings['books'] = {};
    for (const book of LETTER_NUMBER_BOOKS) {
      const candidate = drafts[book.id];
      const base = DEFAULT_LETTER_BOOK_FORMATS[book.id];
      if (!areBookFormatsEqual(candidate, base)) {
        const resolvedSeps = resolveLetterNumberSeparators(candidate);
        books[book.id] = {
          code: candidate.code.trim() || base.code,
          includeDate: candidate.includeDate,
          dateFormat: candidate.dateFormat,
          separator: resolvedSeps.seq,
          ...pickMixedSeparatorOverrides({
            separator: resolvedSeps.seq,
            seqSeparator: resolvedSeps.seq,
            codeSeparator: resolvedSeps.code,
            dateSeparator: candidate.includeDate ? resolvedSeps.date : undefined,
            monthSeparator: resolvedSeps.month,
          }),
          monthFormat: candidate.monthFormat,
          yearFormat: candidate.yearFormat,
          seqPadding: candidate.seqPadding,
          resetYearly: candidate.resetYearly,
        };
      }
    }
    return {
      schemaVersion: 1,
      books,
      updatedAt: savedSettings.updatedAt,
    };
  }, [drafts, savedSettings.updatedAt]);

  const previewByBook = useMemo(() => {
    const map = new Map<LetterBookId, string>();
    for (const book of LETTER_NUMBER_BOOKS) {
      const parts = computeAutoLetterNumberParts({
        category: book.defaultCategory,
        bookId: book.id,
        dateIso: referenceDateIso,
        fallbackDateIso: referenceDateIso,
        existingDocuments: submissions,
        registerEntries: entries,
        formatSettings: previewSettings,
      });
      map.set(book.id, formatOfficialLetterNumber(parts));
    }
    return map;
  }, [entries, previewSettings, referenceDateIso, submissions]);

  function updateDraftField<K extends keyof LetterBookFormatConfig>(
    bookId: LetterBookId,
    key: K,
    value: LetterBookFormatConfig[K],
  ) {
    setDrafts((prev) => ({
      ...prev,
      [bookId]: {
        ...prev[bookId],
        [key]: value,
      },
    }));
    if (key === 'code') {
      setFieldErrors((prev) => {
        const bookErr = prev[bookId];
        if (!bookErr) return prev;
        const nextBookErr = { ...bookErr };
        delete nextBookErr.code;
        return {
          ...prev,
          [bookId]: nextBookErr,
        };
      });
    }
  }

  function handleResetSingleBook(bookId: LetterBookId) {
    setDrafts((prev) => ({
      ...prev,
      [bookId]: getDefaultBookFormat(bookId),
    }));
    setFieldErrors((prev) => {
      if (!prev[bookId]) return prev;
      const next = { ...prev };
      delete next[bookId];
      return next;
    });
    setFeedbackMessage(
      `Draf buku "${LETTER_NUMBER_BOOKS.find((b) => b.id === bookId)?.label ?? bookId}" dikembalikan ke format standar. Klik Simpan Pengaturan untuk menerapkan.`,
    );
  }

  const handleSave = useCallback(
    (event?: FormEvent<HTMLFormElement>) => {
      event?.preventDefault();
      const nextErrors: BookErrorsMap = {};

      for (const book of LETTER_NUMBER_BOOKS) {
        const draft = drafts[book.id];
        const bookErr: { code?: string } = {};
        if (!draft.code.trim()) {
          bookErr.code = 'Kode format surat wajib diisi.';
        } else if (draft.code.trim().length > 40) {
          bookErr.code = 'Kode format maksimal 40 karakter.';
        }
        if (bookErr.code) {
          nextErrors[book.id] = bookErr;
        }
      }

      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        setFeedbackMessage('Periksa kembali kolom format penomoran yang bertanda merah.');
        return;
      }

      const normalizedDrafts = buildSettingsFromBookDrafts(drafts);
      updateAllBookFormatSettings(createDraftsFromSettings(normalizedDrafts));
      setFieldErrors({});
      setFeedbackMessage(
        'Pengaturan format 7 buku penomoran surat berhasil disimpan dan langsung aktif pada Register Nomor serta formulir dokumen.',
      );
    },
    [drafts],
  );

  function handleConfirmResetAll() {
    const resetResult = resetAllLetterNumberFormatSettings();
    setDrafts(createDraftsFromSettings(resetResult));
    setFieldErrors({});
    setConfirmResetAllOpen(false);
    setFeedbackMessage(
      'Seluruh 7 format penomoran surat dikembalikan ke format standar perusahaan.',
    );
  }

  const headerConfig = useMemo(
    () => ({
      title: 'Pengaturan Format Penomoran',
      mobileDescription: 'Format 7 buku surat resmi',
      backTo: '/dokumen/register-nomor',
      backLabel: 'Kembali ke Register Nomor Surat',
      actions: hasAnyCustomizationInDraft ? (
        <Button
          variant="secondary"
          size="sm"
          type="button"
          onClick={() => setConfirmResetAllOpen(true)}
          data-testid="header-reset-all-numbering-btn"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Format Standar</span>
          <span className="sm:hidden">Reset</span>
        </Button>
      ) : undefined,
    }),
    [hasAnyCustomizationInDraft],
  );

  usePageHeader(headerConfig);

  return (
    <PageContainer className="space-y-6">
      {feedbackMessage ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="numbering-settings-feedback"
          className="rounded-lg bg-surface border border-border-base px-4 py-3 text-sm text-ink flex items-center justify-between gap-3"
        >
          <span>{feedbackMessage}</span>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      ) : null}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface border border-border-base rounded-lg px-4 py-3.5">
        <div className="space-y-1 max-w-2xl">
          <p className="text-sm font-semibold text-ink">
            Konfigurasi 7 Format Penomoran Surat Resmi
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Sesuaikan kode surat, format bulan atau tanggal, panjang digit nomor urut, dan aturan
            reset tahunan untuk setiap buku register. Perubahan otomatis
            berlaku pada{' '}
            <Link
              to="/dokumen/register-nomor"
              className="text-brand hover:underline font-medium"
            >
              Register Nomor Surat
            </Link>{' '}
            dan seluruh formulir pembuatan dokumen baru.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {hasAnyCustomizationInDraft ? (
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => setConfirmResetAllOpen(true)}
              data-testid="reset-all-numbering-btn"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Kembalikan Format Standar</span>
            </Button>
          ) : null}
        </div>
      </div>

      {loadingContext ? (
        <LoadingState label="Memuat data register untuk pratinjau nomor..." rows={4} />
      ) : (
        <form id={formId} onSubmit={handleSave} noValidate className="space-y-5">
          {LETTER_NUMBER_BOOKS.map((book, index) => {
            const draft = drafts[book.id];
            const defaultFormat = DEFAULT_LETTER_BOOK_FORMATS[book.id];
            const isCustomized = !areBookFormatsEqual(draft, defaultFormat);
            const errors = fieldErrors[book.id];
            const livePreview = previewByBook.get(book.id) ?? '';

            return (
              <FormSectionCard
                key={book.id}
                title={`${index + 1}. ${book.label}`}
                headerExtra={
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`text-xs font-semibold ${
                        isCustomized ? 'text-brand' : 'text-ink-muted'
                      }`}
                    >
                      {isCustomized ? 'Disesuaikan' : 'Standar'}
                    </span>
                    {isCustomized ? (
                      <Button
                        variant="tertiary"
                        size="sm"
                        type="button"
                        onClick={() => handleResetSingleBook(book.id)}
                        data-testid={`reset-book-format-${book.id}`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset</span>
                      </Button>
                    ) : null}
                  </div>
                }
              >
                <div
                  data-testid={`book-format-card-${book.id}`}
                  className="space-y-4"
                >
                  <div className="rounded-lg border border-border-base bg-surface-subtle/60 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs text-ink-secondary">
                      Pratinjau nomor otomatis berikutnya
                    </span>
                    <span
                      data-testid={`book-format-preview-${book.id}`}
                      className="text-sm font-semibold font-mono text-ink tabular-nums [overflow-wrap:anywhere]"
                    >
                      {livePreview}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                    <FormField
                      id={`book-code-${book.id}`}
                      label="Kode Format"
                      required
                      error={errors?.code}
                      helperText={`Kode standar buku ini adalah ${defaultFormat.code}.`}
                    >
                      <TextInput
                        id={`book-code-${book.id}`}
                        name={`code-${book.id}`}
                        value={draft.code}
                        onChange={(event) =>
                          updateDraftField(book.id, 'code', event.target.value)
                        }
                        placeholder={defaultFormat.code}
                        hasError={Boolean(errors?.code)}
                        className="font-mono"
                        required
                      />
                    </FormField>

                    <FormField
                      id={`book-month-${book.id}`}
                      label="Jenis Bulan"
                      required
                    >
                      <SelectInput
                        id={`book-month-${book.id}`}
                        name={`monthFormat-${book.id}`}
                        value={draft.monthFormat}
                        onChange={(event) =>
                          updateDraftField(
                            book.id,
                            'monthFormat',
                            event.target.value as LetterMonthFormat,
                          )
                        }
                      >
                        <option value="roman">Bulan Romawi (I – XII)</option>
                        <option value="mm">Bulan 2 Digit (01 – 12)</option>
                      </SelectInput>
                    </FormField>

                    <FormField
                      id={`book-year-${book.id}`}
                      label="Format Tahun"
                      required
                    >
                      <SelectInput
                        id={`book-year-${book.id}`}
                        name={`yearFormat-${book.id}`}
                        value={draft.yearFormat}
                        onChange={(event) =>
                          updateDraftField(
                            book.id,
                            'yearFormat',
                            event.target.value as LetterYearFormat,
                          )
                        }
                      >
                        <option value="YYYY">4 Digit (2026)</option>
                        <option value="YY">2 Digit (26)</option>
                      </SelectInput>
                    </FormField>

                    <FormField
                      id={`book-date-format-${book.id}`}
                      label="Format Tanggal"
                      required={draft.includeDate}
                      helperText="Aktifkan sakelar di kanan untuk menyisipkan tanggal terbit surat pada nomor surat."
                      labelAction={
                        <ToggleSwitch
                          id={`book-include-date-${book.id}`}
                          testId={`book-include-date-switch-${book.id}`}
                          size="sm"
                          showStatusText={false}
                          ariaLabel={`Cantumkan tanggal pada ${book.label}`}
                          checked={draft.includeDate}
                          onCheckedChange={(next) =>
                            updateDraftField(book.id, 'includeDate', next)
                          }
                        />
                      }
                    >
                      <SelectInput
                        id={`book-date-format-${book.id}`}
                        name={`dateFormat-${book.id}`}
                        disabled={!draft.includeDate}
                        value={draft.dateFormat}
                        onChange={(event) =>
                          updateDraftField(
                            book.id,
                            'dateFormat',
                            event.target.value as LetterDateFormat,
                          )
                        }
                      >
                        <option value="dd">2 Digit (01 – 31)</option>
                        <option value="d">Normal (1 – 31)</option>
                        <option value="roman">Romawi (I – XXXI)</option>
                      </SelectInput>
                    </FormField>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <FormField
                        id={`book-separator-${book.id}`}
                        label="Pemisah Antar Bagian"
                        required
                        helperText="Setiap posisi boleh memakai /, ., atau - secara berbeda."
                      >
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {(
                            [
                              {
                                key: 'seqSeparator' as const,
                                slotField: 'seq' as const,
                                label: 'No → Kode',
                                value: resolveLetterNumberSeparators(draft).seq,
                                disabled: false,
                              },
                              {
                                key: 'codeSeparator' as const,
                                slotField: 'code' as const,
                                label: draft.includeDate ? 'Kode → Tgl' : 'Kode → Bln',
                                value: resolveLetterNumberSeparators(draft).code,
                                disabled: false,
                              },
                              {
                                key: 'dateSeparator' as const,
                                slotField: 'date' as const,
                                label: 'Tgl → Bln',
                                value: resolveLetterNumberSeparators(draft).date,
                                disabled: !draft.includeDate,
                              },
                              {
                                key: 'monthSeparator' as const,
                                slotField: 'month' as const,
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
                              <span className="text-ink-secondary whitespace-nowrap truncate">
                                {slot.label}
                              </span>
                              <select
                                id={
                                  slot.key === 'seqSeparator'
                                    ? `book-separator-${book.id}`
                                    : `book-${slot.key}-${book.id}`
                                }
                                name={`${slot.key}-${book.id}`}
                                disabled={slot.disabled}
                                value={slot.value}
                                onChange={(event) => {
                                  const nextSep = event.target.value as LetterNumberSeparator;
                                  setDrafts((prev) => {
                                    const prevDraft = prev[book.id];
                                    const current = resolveLetterNumberSeparators(prevDraft);
                                    const updated = { ...current, [slot.slotField]: nextSep };
                                    return {
                                      ...prev,
                                      [book.id]: {
                                        ...prevDraft,
                                        separator: updated.seq,
                                        seqSeparator: updated.seq,
                                        codeSeparator: updated.code,
                                        dateSeparator: updated.date,
                                        monthSeparator: updated.month,
                                      },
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
                      id={`book-padding-${book.id}`}
                      label="Digit Nomor Urut"
                      required
                    >
                      <SelectInput
                        id={`book-padding-${book.id}`}
                        name={`seqPadding-${book.id}`}
                        value={String(draft.seqPadding)}
                        onChange={(event) =>
                          updateDraftField(
                            book.id,
                            'seqPadding',
                            Number.parseInt(event.target.value, 10) || 3,
                          )
                        }
                      >
                        <option value="2">2 digit (01)</option>
                        <option value="3">3 digit (001)</option>
                        <option value="4">4 digit (0001)</option>
                        <option value="5">5 digit (00001)</option>
                      </SelectInput>
                    </FormField>

                  </div>

                  <div className="pt-1">
                    <label
                      htmlFor={`book-reset-yearly-${book.id}`}
                      className="inline-flex items-center gap-2.5 text-xs text-ink-secondary cursor-pointer select-none"
                    >
                      <input
                        id={`book-reset-yearly-${book.id}`}
                        type="checkbox"
                        checked={draft.resetYearly}
                        onChange={(event) =>
                          updateDraftField(book.id, 'resetYearly', event.target.checked)
                        }
                        className="h-4 w-4 rounded border-border-strong text-brand focus:ring-focus-ring accent-brand cursor-pointer"
                      />
                      <span>
                        Reset urutan kembali ke nomor 1 saat berganti tahun kalender
                      </span>
                    </label>
                  </div>
                </div>
              </FormSectionCard>
            );
          })}

          <div className="flex items-center justify-end gap-3 flex-wrap px-1">
            <LinkButton to="/dokumen/register-nomor" variant="secondary" size="sm">
              Kembali ke Register Nomor
            </LinkButton>
          </div>

          <BottomAction
            label="Simpan Pengaturan"
            type="submit"
            form={formId}
          />
        </form>
      )}

      <ConfirmDialog
        open={confirmResetAllOpen}
        title="Kembalikan semua 7 format ke standar?"
        description="Seluruh kode format, format bulan atau tanggal, dan jumlah digit pada 7 buku penomoran akan dikembalikan ke standar perusahaan. Arsip nomor yang sudah tersimpan tidak ikut terhapus."
        confirmLabel="Kembalikan Standar"
        onConfirm={handleConfirmResetAll}
        onCancel={() => setConfirmResetAllOpen(false)}
      />
    </PageContainer>
  );
}
