import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../../components/button';
import { Combobox } from '../../components/custom-select';
import { FormField } from '../../components/form-field';
import type { JobRole } from '../../data/schemas/job-role-schema';
import {
  buildTembusanRoleComboboxOptions,
  hydrateTembusanRows,
  parseTembusanItems,
  serializeTembusanRows,
} from '../../features/documents/document-tembusan';

export interface DocumentTembusanEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  jobRoles?: readonly JobRole[];
  error?: string;
  label?: string;
  optionalText?: string;
  helperText?: string;
}

export function DocumentTembusanEditor({
  value,
  onChange,
  jobRoles,
  error,
  label = 'Tembusan',
  optionalText = 'Opsional',
  helperText = 'Isi 1 penerima per kolom: pilih jabatan minimal setingkat SPV atau ketik manual.',
}: DocumentTembusanEditorProps) {
  const [rows, setRows] = useState<string[]>(() => hydrateTembusanRows(value));
  const lastEmittedValueRef = useRef<string | null>(null);

  useEffect(() => {
    if (lastEmittedValueRef.current === value) {
      return;
    }

    const propCanonical = parseTembusanItems(value).join('\n');
    const localCanonical = serializeTembusanRows(rows);
    if (propCanonical !== localCanonical) {
      setRows(hydrateTembusanRows(value));
    }
    lastEmittedValueRef.current = value;
  }, [value, rows]);

  function commitRows(nextRows: string[]) {
    const normalizedRows = nextRows.length > 0 ? nextRows : [''];
    setRows(normalizedRows);
    const serialized = serializeTembusanRows(normalizedRows);
    if (serialized !== value) {
      lastEmittedValueRef.current = serialized;
      onChange(serialized);
    }
  }

  function handleRowValueChange(rowIndex: number, nextRowValue: string) {
    const nextRows = rows.map((item, idx) =>
      idx === rowIndex ? nextRowValue : item,
    );
    commitRows(nextRows);
  }

  function handleAddRow() {
    setRows((prev) => [...prev, '']);
  }

  function handleRemoveRow(rowIndex: number) {
    if (rows.length <= 1) {
      commitRows(['']);
      return;
    }
    const nextRows = rows.filter((_, idx) => idx !== rowIndex);
    commitRows(nextRows);
  }

  return (
    <div data-testid="document-tembusan-editor" className="space-y-2.5">
      <FormField
        id="doc-cc-list-0"
        label={label}
        optionalText={optionalText}
        helperText={helperText}
        error={error}
      >
        <div className="space-y-2">
          {rows.map((rowValue, index) => {
            const rowOptions = buildTembusanRoleComboboxOptions({
              jobRoles,
              selectedRecipients: rows,
              currentRowValue: rowValue,
            });
            const canRemoveOrClear = rows.length > 1 || rowValue.trim() !== '';

            return (
              <div
                key={`tembusan-row-${index}`}
                data-testid={`tembusan-row-${index}`}
                className="flex items-center gap-2"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border-base bg-surface-subtle text-xs font-medium text-ink-secondary tabular-nums"
                >
                  {index + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <Combobox
                    id={`doc-cc-list-${index}`}
                    aria-label={`Tembusan ${index + 1}`}
                    value={rowValue}
                    options={rowOptions}
                    allowCustomValue
                    hasError={Boolean(error)}
                    placeholder="Pilih jabatan (min. SPV) atau ketik manual..."
                    searchPlaceholder="Cari jabatan min. SPV atau ketik manual..."
                    onValueChange={(next) => handleRowValueChange(index, next)}
                  />
                </div>

                {canRemoveOrClear ? (
                  <button
                    type="button"
                    aria-label={
                      rows.length === 1
                        ? 'Kosongkan tembusan 1'
                        : `Hapus tembusan ${index + 1}`
                    }
                    title={rows.length === 1 ? 'Kosongkan tembusan' : 'Hapus baris tembusan'}
                    onClick={() => handleRemoveRow(index)}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border-base bg-surface text-ink-muted hover:text-danger hover:border-danger/40 hover:bg-danger-soft/40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </FormField>

      <div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleAddRow}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tembusan</span>
        </Button>
      </div>
    </div>
  );
}
