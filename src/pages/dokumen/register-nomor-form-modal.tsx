import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Button } from '../../components/button';
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from '../../components/form-field';
import { Modal, ModalHeader } from '../../components/modal';
import type {
  CreateLetterNumberRegisterInput,
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../../data/schemas/submission-type-schema';
import {
  computeAutoLetterNumberParts,
  extractLetterNumberMetadata,
  formatOfficialLetterNumber,
  getLetterBookDefinition,
  LETTER_NUMBER_BOOKS,
  resolveLetterBookFromCategory,
  resolveRegisterEntryBook,
} from '../../features/documents/hrga-letter-number';
import {
  resolveEffectiveBookFormat,
  useLetterNumberFormatSettings,
} from '../../features/documents/letter-number-format-settings';
import { getTodayDateOnly } from '../../lib/date-only';

export interface RegisterNomorFormModalProps {
  open: boolean;
  categories: readonly SubmissionCategoryCatalogItem[];
  existingDocuments: readonly SubmissionRequest[];
  registerEntries: readonly LetterNumberRegisterEntry[];
  editingEntry: LetterNumberRegisterEntry | null;
  defaultBook?: LetterBookId;
  referenceDateIso?: string;
  saving: boolean;
  saveError: string | null;
  onClose: () => void;
  onSubmit: (input: CreateLetterNumberRegisterInput) => Promise<void>;
}

interface FormFieldErrors {
  letterBook?: string;
  category?: string;
  letterNumber?: string;
  letterDate?: string;
}

export function RegisterNomorFormModal({
  open,
  categories,
  existingDocuments,
  registerEntries,
  editingEntry,
  defaultBook = 'pkwt',
  referenceDateIso,
  saving,
  saveError,
  onClose,
  onSubmit,
}: RegisterNomorFormModalProps) {
  const titleId = useId();
  const formId = useId();
  const formatSettings = useLetterNumberFormatSettings();

  const [letterBook, setLetterBook] = useState<LetterBookId>(defaultBook);
  const [category, setCategory] = useState<SubmissionCategory>(
    getLetterBookDefinition(defaultBook).defaultCategory,
  );
  const [letterNumber, setLetterNumber] = useState('');
  const [letterDate, setLetterDate] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});

  useEffect(() => {
    if (!open) return;
    if (editingEntry) {
      const resolvedBook = resolveRegisterEntryBook(editingEntry);
      setLetterBook(resolvedBook);
      setCategory(editingEntry.category);
      setLetterNumber(editingEntry.letterNumber);
      setLetterDate(editingEntry.letterDate ?? '');
      setRecipientName(editingEntry.recipientName ?? '');
      setNotes(editingEntry.notes ?? '');
    } else {
      const bookDef = getLetterBookDefinition(defaultBook);
      setLetterBook(defaultBook);
      setCategory(bookDef.defaultCategory);
      setLetterNumber('');
      setLetterDate('');
      setRecipientName('');
      setNotes('');
    }
    setFieldErrors({});
  }, [open, editingEntry, defaultBook]);

  const activeBookDef = useMemo(() => getLetterBookDefinition(letterBook), [letterBook]);

  const bookSubCategories = useMemo(() => {
    const allowed = new Set(activeBookDef.categories);
    return categories.filter((cat) => allowed.has(cat.category));
  }, [activeBookDef, categories]);

  const parsedPreview = useMemo(() => {
    if (!letterNumber.trim()) return null;
    return extractLetterNumberMetadata(letterNumber, {
      letterDate: letterDate || undefined,
    });
  }, [letterNumber, letterDate]);

  const suggestedExample = useMemo(() => {
    const effectiveDateIso = letterDate || referenceDateIso || getTodayDateOnly();
    const parts = computeAutoLetterNumberParts({
      category,
      bookId: letterBook,
      dateIso: effectiveDateIso,
      existingDocuments,
      registerEntries,
      formatSettings,
    });
    return formatOfficialLetterNumber(parts);
  }, [
    category,
    letterBook,
    letterDate,
    referenceDateIso,
    existingDocuments,
    registerEntries,
    formatSettings,
  ]);

  function handleBookChange(nextBook: LetterBookId) {
    setLetterBook(nextBook);
    const nextDef = getLetterBookDefinition(nextBook);
    if (!nextDef.categories.includes(category)) {
      setCategory(nextDef.defaultCategory);
    }
    setFieldErrors((prev) => ({ ...prev, letterBook: undefined, category: undefined }));
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FormFieldErrors = {};

    const trimmedNo = letterNumber.trim();
    if (!trimmedNo) {
      nextErrors.letterNumber = 'Nomor surat wajib diisi.';
    }

    if (letterDate && !/^\d{4}-\d{2}-\d{2}$/.test(letterDate)) {
      nextErrors.letterDate = 'Format tanggal surat tidak valid.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    const effectiveCategory = activeBookDef.categories.includes(category)
      ? category
      : resolveLetterBookFromCategory(category) === letterBook
        ? category
        : activeBookDef.defaultCategory;

    const extracted = extractLetterNumberMetadata(trimmedNo, {
      letterDate: letterDate || undefined,
    });

    await onSubmit({
      letterBook,
      category: effectiveCategory,
      letterNumber: trimmedNo,
      sequenceNumber: extracted.sequenceNumber,
      letterCode: extracted.letterCode,
      monthToken: extracted.monthToken,
      year: extracted.year,
      letterDate: letterDate || undefined,
      recipientName: recipientName.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  }

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      size="md"
      titleId={titleId}
      closeOnBackdropClick={!saving}
      closeOnEscape={!saving}
      header={
        <ModalHeader
          title={editingEntry ? 'Ubah Entri Nomor Surat' : 'Tambah Nomor Surat ke Register'}
          subtitle={
            editingEntry
              ? `Mengubah ${editingEntry.letterNumber}`
              : 'Catat nomor surat pada salah satu dari 7 buku resmi perusahaan'
          }
          titleId={titleId}
          onClose={onClose}
          closeDisabled={saving}
        />
      }
      footer={
        <Button
          variant="primary"
          type="submit"
          form={formId}
          loading={saving}
          className="w-full"
        >
          {editingEntry ? 'Simpan Perubahan' : 'Simpan ke Register'}
        </Button>
      }
    >
      <form id={formId} onSubmit={(e) => void handleFormSubmit(e)} noValidate className="space-y-4">
        {saveError ? (
          <div
            role="alert"
            className="rounded-lg border border-danger bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            {saveError}
          </div>
        ) : null}

        <FormField
          id="register-entry-book"
          label="Buku Nomor Surat (7 Buku Resmi)"
          required
          error={fieldErrors.letterBook}
          helperText={activeBookDef.description}
        >
          <SelectInput
            id="register-entry-book"
            name="letterBook"
            value={letterBook}
            onChange={(event) => handleBookChange(event.target.value as LetterBookId)}
            placeholder="Pilih buku nomor surat"
            searchPlaceholder="Cari buku nomor surat..."
            required
          >
            {LETTER_NUMBER_BOOKS.map((book) => (
              <option key={book.id} value={book.id}>
                {book.label} ({resolveEffectiveBookFormat(book.id, formatSettings).code})
              </option>
            ))}
          </SelectInput>
        </FormField>

        {bookSubCategories.length > 1 ? (
          <FormField
            id="register-entry-category"
            label="Sub-Jenis Surat"
            required
            error={fieldErrors.category}
          >
            <SelectInput
              id="register-entry-category"
              name="category"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as SubmissionCategory);
                setFieldErrors((prev) => ({ ...prev, category: undefined }));
              }}
              placeholder="Pilih sub-jenis surat"
              searchPlaceholder="Cari sub-jenis..."
              required
            >
              {bookSubCategories.map((cat) => (
                <option key={cat.category} value={cat.category}>
                  {cat.label}
                </option>
              ))}
            </SelectInput>
          </FormField>
        ) : null}

        <FormField
          id="register-entry-number"
          label="Nomor Surat"
          required
          error={fieldErrors.letterNumber}
          helperText={
            <span className="block space-y-1.5">
              <span className="block">
                {parsedPreview
                  ? `Terdeteksi: Urutan ${
                      parsedPreview.sequenceNumber !== undefined
                        ? `#${parsedPreview.sequenceNumber}`
                        : 'belum terbaca'
                    } · Tahun ${parsedPreview.year}`
                  : `Contoh urutan berikutnya: ${suggestedExample}`}
              </span>
              {!editingEntry && !letterNumber.trim() ? (
                <button
                  type="button"
                  onClick={() => {
                    setLetterNumber(suggestedExample);
                    setFieldErrors((prev) => ({ ...prev, letterNumber: undefined }));
                  }}
                  className="text-xs font-medium text-brand hover:underline cursor-pointer"
                >
                  Isi otomatis format: {suggestedExample}
                </button>
              ) : null}
            </span>
          }
        >
          <TextInput
            id="register-entry-number"
            name="letterNumber"
            value={letterNumber}
            onChange={(event) => {
              setLetterNumber(event.target.value);
              setFieldErrors((prev) => ({ ...prev, letterNumber: undefined }));
            }}
            placeholder={suggestedExample}
            hasError={Boolean(fieldErrors.letterNumber)}
            className="tabular-nums"
            required
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <FormField
            id="register-entry-date"
            label="Tanggal Surat"
            optionalText="Opsional"
            error={fieldErrors.letterDate}
          >
            <TextInput
              id="register-entry-date"
              name="letterDate"
              type="date"
              value={letterDate}
              onChange={(event) => {
                setLetterDate(event.target.value);
                setFieldErrors((prev) => ({ ...prev, letterDate: undefined }));
              }}
              hasError={Boolean(fieldErrors.letterDate)}
              className="tabular-nums"
            />
          </FormField>

          <FormField
            id="register-entry-recipient"
            label="Nama Penerima"
            optionalText="Opsional"
          >
            <TextInput
              id="register-entry-recipient"
              name="recipientName"
              value={recipientName}
              onChange={(event) => setRecipientName(event.target.value)}
              placeholder="Contoh: Budi Santoso"
            />
          </FormField>
        </div>

        <FormField
          id="register-entry-notes"
          label="Keterangan / Catatan Arsip"
          optionalText="opsional"
        >
          <TextArea
            id="register-entry-notes"
            name="notes"
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Contoh: Arsip Excel lama periode Desember 2026"
          />
        </FormField>
      </form>
    </Modal>
  );
}
