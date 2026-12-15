import { useEffect, useId, useMemo, useState } from 'react';
import { Button } from '../../components/button';
import { FormField, SelectInput, TextArea } from '../../components/form-field';
import { Modal, ModalHeader } from '../../components/modal';
import type {
  CreateLetterNumberRegisterInput,
  LetterBookId,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import {
  getLetterBookDefinition,
  LETTER_NUMBER_BOOKS,
} from '../../features/documents/hrga-letter-number';
import { parseBulkLetterNumberInput } from '../../features/documents/letter-number-register-service';

export interface RegisterNomorBulkModalProps {
  open: boolean;
  categories: readonly SubmissionCategoryCatalogItem[];
  defaultBook?: LetterBookId | 'auto';
  importing: boolean;
  importError: string | null;
  onClose: () => void;
  onImport: (inputs: readonly CreateLetterNumberRegisterInput[]) => Promise<void>;
}

const SAMPLE_PASTE_TEXT = [
  '103/PKWT-PMPI/XII/2026\t2026-12-15\tBudi Santoso\tSales',
  '060/PK/HGA.PMPI/15.12/2026\t15/12/2026\tSiti Aminah\tOL Admin Staff',
  '003/IN/HGA.PMPI/15.12/2026\t15/12/2026\tInternal Memo\tPengumuman Akhir Tahun',
].join('\n');

export function RegisterNomorBulkModal({
  open,
  categories,
  defaultBook = 'auto',
  importing,
  importError,
  onClose,
  onImport,
}: RegisterNomorBulkModalProps) {
  const titleId = useId();
  const [selectedBook, setSelectedBook] = useState<LetterBookId | 'auto'>(defaultBook);
  const [rawText, setRawText] = useState('');

  useEffect(() => {
    if (!open) return;
    setSelectedBook(defaultBook);
    setRawText('');
  }, [open, defaultBook]);

  const categoryLabelMap = useMemo(
    () => new Map(categories.map((cat) => [cat.category, cat.label])),
    [categories],
  );

  const parsedResult = useMemo(
    () =>
      parseBulkLetterNumberInput(rawText, {
        defaultBook: selectedBook,
      }),
    [rawText, selectedBook],
  );

  async function handleConfirmImport() {
    if (parsedResult.rows.length === 0) return;
    await onImport(parsedResult.rows.map((row) => row.input));
  }

  return (
    <Modal
      open={open}
      onClose={importing ? () => undefined : onClose}
      size="xl"
      titleId={titleId}
      closeOnBackdropClick={!importing}
      closeOnEscape={!importing}
      header={
        <ModalHeader
          title="Tempel Daftar Nomor Surat"
          subtitle="Salin langsung dari Excel / CSV atau ketik 1 nomor surat per baris"
          titleId={titleId}
          onClose={onClose}
          closeDisabled={importing}
        />
      }
      footer={
        <Button
          variant="primary"
          type="button"
          loading={importing}
          disabled={parsedResult.rows.length === 0}
          onClick={() => void handleConfirmImport()}
          className="w-full"
        >
          {parsedResult.rows.length > 0
            ? `Impor ${parsedResult.rows.length} Nomor`
            : 'Impor Nomor'}
        </Button>
      }
    >
      <div className="space-y-5">
        {importError ? (
          <div
            role="alert"
            className="rounded-lg border border-danger bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            {importError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <FormField
            id="bulk-register-book"
            label="Buku Nomor Surat Default"
            helperText="Otomatis mendeteksi PKWT-PMPI, PK/HGA.PMPI, SK/HRGA.PMPI, SK/HGA.PMPI, SP/HRGA.PMPI, ST/HRGA.PMPI, dan IN/HGA.PMPI."
          >
            <SelectInput
              id="bulk-register-book"
              value={selectedBook}
              onChange={(event) =>
                setSelectedBook(event.target.value as LetterBookId | 'auto')
              }
              placeholder="Pilih buku nomor surat"
              searchPlaceholder="Cari buku nomor surat..."
            >
              <option value="auto">Deteksi otomatis dari kode nomor</option>
              {LETTER_NUMBER_BOOKS.map((book) => (
                <option key={book.id} value={book.id}>
                  {book.label} ({book.defaultCode})
                </option>
              ))}
            </SelectInput>
          </FormField>

          <div className="flex md:justify-end">
            <button
              type="button"
              onClick={() => setRawText(SAMPLE_PASTE_TEXT)}
              className="text-xs font-medium text-brand hover:underline cursor-pointer"
            >
              Isi contoh format Excel
            </button>
          </div>
        </div>

        <FormField
          id="bulk-register-textarea"
          label="Daftar Nomor Surat (1 baris per nomor)"
          helperText="Mendukung tempelan langsung kolom Excel (Tab), pemisah titik koma (;), garis vertikal (|), atau cukup 1 kolom nomor surat."
        >
          <TextArea
            id="bulk-register-textarea"
            name="bulkPasteText"
            rows={6}
            value={rawText}
            onChange={(event) => setRawText(event.target.value)}
            placeholder={
              '103/PKWT-PMPI/XII/2026\t2026-12-15\tBudi Santoso\tSales\n060/PK/HGA.PMPI/15.12/2026\t15/12/2026\tSiti Aminah\n003/IN/HGA.PMPI/15.12/2026\t15/12/2026\tInternal Memo'
            }
            className="font-mono text-xs leading-relaxed"
          />
        </FormField>

        {rawText.trim().length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Pratinjau Hasil Pembacaan</h3>
              <p className="text-xs text-ink-muted tabular-nums">
                {parsedResult.rows.length} valid
                {parsedResult.duplicateInPasteCount > 0
                  ? ` · ${parsedResult.duplicateInPasteCount} duplikat diabaikan`
                  : ''}
                {parsedResult.rejected.length > 0
                  ? ` · ${parsedResult.rejected.length} baris dilewati`
                  : ''}
              </p>
            </div>

            {parsedResult.rejected.length > 0 ? (
              <div className="rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 space-y-1">
                <p className="text-xs font-medium text-ink">
                  {parsedResult.rejected.length} baris tidak dapat diimpor:
                </p>
                <ul className="text-xs text-ink-secondary space-y-0.5 tabular-nums">
                  {parsedResult.rejected.slice(0, 4).map((item) => (
                    <li key={item.lineNumber}>
                      Baris {item.lineNumber}: {item.reason}
                    </li>
                  ))}
                  {parsedResult.rejected.length > 4 ? (
                    <li className="text-ink-muted">
                      Dan {parsedResult.rejected.length - 4} baris lainnya...
                    </li>
                  ) : null}
                </ul>
              </div>
            ) : null}

            {parsedResult.rows.length > 0 ? (
              <div className="border border-border-base rounded-lg overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border-base bg-surface-subtle font-semibold text-ink-secondary sticky top-0">
                      <th scope="col" className="px-3 py-2 whitespace-nowrap">
                        Nomor Surat
                      </th>
                      <th scope="col" className="px-3 py-2 whitespace-nowrap">
                        Buku &amp; Jenis
                      </th>
                      <th scope="col" className="px-3 py-2 whitespace-nowrap">
                        Urutan / Tahun
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Penerima &amp; Catatan
                      </th>
                      <th scope="col" className="px-3 py-2 whitespace-nowrap">
                        Tanggal
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-base">
                    {parsedResult.rows.slice(0, 50).map((row) => {
                      const bookDef = getLetterBookDefinition(row.letterBook);
                      const subLabel =
                        categoryLabelMap.get(row.input.category) ?? row.input.category;
                      return (
                        <tr key={`${row.lineNumber}-${row.input.letterNumber}`}>
                          <td className="px-3 py-2 font-medium text-ink tabular-nums whitespace-nowrap">
                            {row.input.letterNumber}
                          </td>
                          <td className="px-3 py-2 text-ink-secondary whitespace-nowrap">
                            <span className="font-medium text-ink">{bookDef.shortLabel}</span>
                            {bookDef.categories.length > 1 ? ` · ${subLabel}` : ''}
                          </td>
                          <td className="px-3 py-2 text-ink-secondary tabular-nums whitespace-nowrap">
                            {row.extractedSequence !== undefined
                              ? `#${row.extractedSequence}`
                              : '—'}{' '}
                            · {row.extractedYear}
                          </td>
                          <td className="px-3 py-2 text-ink-secondary [overflow-wrap:anywhere]">
                            {[row.input.recipientName, row.input.notes]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </td>
                          <td className="px-3 py-2 text-ink-muted tabular-nums whitespace-nowrap">
                            {row.input.letterDate ?? '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
