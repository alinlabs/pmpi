import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useId, useMemo, useState, type FormEvent } from 'react';
import { BottomAction } from '../../../components/bottom-action';
import { Button } from '../../../components/button';
import { ConfirmDialog } from '../../../components/confirm-dialog';
import { FormField, SelectInput, TextArea, TextInput } from '../../../components/form-field';
import {
  FORM_CARD_GRADIENT_LINE_CLASS,
  FORM_CARD_TITLE_CLASS,
  FORM_SECTION_CARD_SHELL_CLASS,
} from '../../../components/form-section-card';
import type { KpiDirection, KpiFrequency } from '../../../data/schemas/kpi-definition-schema';
import {
  kpiGeneralUpdateInputSchema,
  type KpiGeneralConfig,
  type KpiGeneralItem,
} from '../../../data/schemas/kpi-general-schema';
import { kpiRecordService } from '../../../features/kpi/kpi-record-service';
import { formatIsoTimestampId } from '../../../lib/formatters';

export interface KpiGeneralSettingsEditorProps {
  config: KpiGeneralConfig;
  onSaved: (nextConfig: KpiGeneralConfig, notice: string) => void;
  onCancel: () => void;
}

interface EditableGeneralItem {
  code: string;
  title: string;
  outcome: string;
  unit: string;
  direction: KpiDirection;
  formulaDescription: string;
  suggestedTargetInput: string;
  frequency: KpiFrequency;
  weightInput: string;
  dataSource: string;
  active: boolean;
}

function toEditableItems(items: readonly KpiGeneralItem[]): EditableGeneralItem[] {
  return items.map((item) => ({
    code: item.code,
    title: item.title,
    outcome: item.outcome,
    unit: item.unit,
    direction: item.direction,
    formulaDescription: item.formulaDescription,
    suggestedTargetInput: item.suggestedTarget === null ? '' : String(item.suggestedTarget),
    frequency: item.frequency,
    weightInput: String(item.weight),
    dataSource: item.dataSource,
    active: item.active,
  }));
}

function generateNextGeneralCode(items: readonly EditableGeneralItem[]): string {
  let maxNumber = 0;
  for (const item of items) {
    const match = /^KPI-HRD-(\d+)$/.exec(item.code.trim());
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }
  return `KPI-HRD-${String(maxNumber + 1).padStart(2, '0')}`;
}

export function KpiGeneralSettingsEditor({
  config,
  onSaved,
  onCancel,
}: KpiGeneralSettingsEditorProps) {
  const formId = useId();
  const [generalShareInput, setGeneralShareInput] = useState(
    String(config.generalSharePercent),
  );
  const [updatedBy, setUpdatedBy] = useState(config.updatedBy);
  const [notes, setNotes] = useState(config.notes);
  const [items, setItems] = useState<EditableGeneralItem[]>(() =>
    toEditableItems(config.items),
  );
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const parsedShare = useMemo(() => {
    const n = Number(generalShareInput);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, n));
  }, [generalShareInput]);

  const roleSharePercent = Math.round((100 - parsedShare) * 100) / 100;

  const activeWeightSummary = useMemo(() => {
    let activeCount = 0;
    let totalWeight = 0;
    for (const item of items) {
      if (!item.active) continue;
      activeCount += 1;
      const weight = Number(item.weightInput);
      if (Number.isFinite(weight) && weight >= 0) {
        totalWeight += weight;
      }
    }
    const roundedTotal = Math.round(totalWeight * 100) / 100;
    return {
      activeCount,
      totalWeight: roundedTotal,
      isComplete: Math.abs(roundedTotal - parsedShare) < 1e-6,
    };
  }, [items, parsedShare]);

  function updateItem(index: number, patch: Partial<EditableGeneralItem>) {
    setItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  }

  function handleAddItem() {
    setItems((prev) => [
      ...prev,
      {
        code: generateNextGeneralCode(prev),
        title: '',
        outcome: '',
        unit: '%',
        direction: 'higher-is-better',
        formulaDescription: '',
        suggestedTargetInput: '',
        frequency: 'monthly',
        weightInput: '10',
        dataSource: '',
        active: true,
      },
    ]);
  }

  function handleRemoveItem(index: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    const parsedShareValue = Number(generalShareInput);
    if (!Number.isFinite(parsedShareValue) || parsedShareValue < 0 || parsedShareValue > 100) {
      setErrorMessage('Porsi bobot KPI Umum harus berupa angka antara 0% sampai 100%.');
      return;
    }

    const mappedItems: KpiGeneralItem[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const targetTrimmed = item.suggestedTargetInput.trim();
      const suggestedTarget = targetTrimmed === '' ? null : Number(targetTrimmed);
      if (suggestedTarget !== null && (!Number.isFinite(suggestedTarget) || suggestedTarget < 0)) {
        setErrorMessage(
          `Target standar pada indikator baris ke-${i + 1} harus berupa angka 0 atau lebih.`,
        );
        return;
      }

      const weight = Number(item.weightInput);
      if (!Number.isFinite(weight) || weight < 0 || weight > 100) {
        setErrorMessage(
          `Bobot pada indikator baris ke-${i + 1} harus berupa angka antara 0 sampai 100.`,
        );
        return;
      }

      mappedItems.push({
        code: item.code.trim().toUpperCase(),
        title: item.title.trim(),
        outcome: item.outcome.trim(),
        unit: item.unit.trim(),
        direction: item.direction,
        formulaDescription: item.formulaDescription.trim(),
        suggestedTarget,
        frequency: item.frequency,
        weight,
        dataSource: item.dataSource.trim(),
        active: item.active,
      });
    }

    if (parsedShareValue > 0 && activeWeightSummary.activeCount === 0) {
      setErrorMessage(
        'Aktifkan minimal satu indikator KPI Umum HRD atau ubah porsi KPI Umum menjadi 0%.',
      );
      return;
    }

    const parsedInput = kpiGeneralUpdateInputSchema.safeParse({
      generalSharePercent: parsedShareValue,
      updatedBy: updatedBy.trim(),
      notes: notes.trim(),
      items: mappedItems,
    });

    if (!parsedInput.success) {
      setErrorMessage(
        parsedInput.error.issues[0]?.message ??
          'Periksa kembali kolom standar KPI Umum HRD yang belum lengkap.',
      );
      return;
    }

    setSaving(true);
    try {
      const saved = await kpiRecordService.saveGeneralConfig(parsedInput.data);
      onSaved(
        saved,
        'Standar KPI Umum perusahaan (HRD) berhasil diperbarui dan diterapkan pada standar maupun pengisian record KPI.',
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Gagal menyimpan standar KPI Umum HRD.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmResetDefaults() {
    setResetting(true);
    try {
      const restored = await kpiRecordService.resetGeneralConfig();
      setConfirmResetOpen(false);
      setGeneralShareInput(String(restored.generalSharePercent));
      setUpdatedBy(restored.updatedBy);
      setNotes(restored.notes);
      setItems(toEditableItems(restored.items));
      onSaved(
        restored,
        'Standar KPI Umum (HRD) telah dikembalikan ke acuan awal perusahaan.',
      );
    } catch (error) {
      setConfirmResetOpen(false);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Gagal mengembalikan standar awal KPI Umum.',
      );
    } finally {
      setResetting(false);
    }
  }

  return (
    <form
      id={formId}
      onSubmit={(event) => void handleSubmit(event)}
      className="space-y-6"
    >
      <div className={FORM_SECTION_CARD_SHELL_CLASS}>
        <div
          aria-hidden="true"
          data-testid="form-card-gradient-line"
          className={FORM_CARD_GRADIENT_LINE_CLASS}
        />
        <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-border-base">
          <div>
            <h2 className={FORM_CARD_TITLE_CLASS}>
              Pengaturan Standar KPI Umum (HRD)
            </h2>
            {config.updatedAt ? (
              <p className="mt-1.5 text-xs text-ink-muted tabular-nums">
                Terakhir diperbarui: {formatIsoTimestampId(config.updatedAt)} oleh{' '}
                {config.updatedBy}
              </p>
            ) : null}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setConfirmResetOpen(true)}
            className="shrink-0 self-start"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Kembalikan Standar Awal</span>
          </Button>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-lg bg-danger-soft border border-danger px-4 py-3 text-sm text-danger leading-relaxed"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <FormField
            id="hrd-general-share"
            label="Total Bobot KPI Umum (%)"
            required
            helperText={`Sisa bobot KPI Khusus Posisi otomatis menjadi ${roleSharePercent}% dari total skor 100%.`}
          >
            <TextInput
              id="hrd-general-share"
              type="number"
              min={0}
              max={100}
              step="1"
              value={generalShareInput}
              onChange={(event) => setGeneralShareInput(event.target.value)}
              className="tabular-nums"
              required
            />
          </FormField>

          <FormField
            id="hrd-updated-by"
            label="Unit / Penetap Standar"
            required
            helperText="Contoh: HRD PT Putra Mandiri Perkasa Indonesia"
          >
            <TextInput
              id="hrd-updated-by"
              value={updatedBy}
              onChange={(event) => setUpdatedBy(event.target.value)}
              required
            />
          </FormField>

          <div className="sm:col-span-2 lg:col-span-1 rounded-lg bg-surface-subtle border border-border-base p-3.5 text-sm space-y-1">
            <p className="text-xs font-medium text-ink-muted">Ringkasan Komposisi &amp; Bobot</p>
            <p className="font-semibold text-ink tabular-nums">
              Umum {parsedShare}% · Posisi {roleSharePercent}%
            </p>
            <p
              className={`text-xs tabular-nums ${
                activeWeightSummary.isComplete ? 'text-success' : 'text-warning'
              }`}
            >
              {activeWeightSummary.activeCount} indikator aktif · Total bobot{' '}
              {activeWeightSummary.totalWeight}%{' '}
              {activeWeightSummary.isComplete
                ? `(Sesuai total ${parsedShare}%)`
                : `(Harus tepat ${parsedShare}%)`}
            </p>
          </div>

          <FormField
            id="hrd-notes"
            label="Catatan Kebijakan HRD"
            optionalText="opsional"
            className="sm:col-span-2 lg:col-span-3"
          >
            <TextArea
              id="hrd-notes"
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Catatan ketentuan pembobotan atau evaluasi KPI Umum perusahaan..."
            />
          </FormField>
        </div>
        </div>
      </div>

      <section
        aria-label="Daftar indikator KPI Umum HRD"
        className={FORM_SECTION_CARD_SHELL_CLASS}
      >
        <div
          aria-hidden="true"
          data-testid="form-card-gradient-line"
          className={FORM_CARD_GRADIENT_LINE_CLASS}
        />
        <div className="divide-y divide-border-base">
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className={FORM_CARD_TITLE_CLASS}>
              Daftar Indikator KPI Umum ({items.length})
            </h3>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={handleAddItem}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tambah Indikator</span>
          </Button>
        </div>

        {items.map((item, index) => (
          <div key={`${item.code}-${index}`} className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-mono font-semibold text-ink-muted tabular-nums">
                  #{index + 1}
                </span>
                <label className="inline-flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.active}
                    onChange={(event) => updateItem(index, { active: event.target.checked })}
                    className="h-4 w-4 rounded border-border-strong text-brand focus:ring-focus-ring"
                  />
                  <span>Aktif dalam penilaian</span>
                </label>
              </div>

              {items.length > 1 ? (
                <Button
                  type="button"
                  variant="tertiary"
                  size="sm"
                  onClick={() => handleRemoveItem(index)}
                  className="text-danger hover:bg-danger-soft hover:text-danger self-start sm:self-auto"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>Hapus Indikator</span>
                </Button>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <FormField
                id={`hrd-code-${index}`}
                label="Kode Indikator"
                required
                helperText="Format: KPI-HRD-01"
              >
                <TextInput
                  id={`hrd-code-${index}`}
                  value={item.code}
                  onChange={(event) => updateItem(index, { code: event.target.value })}
                  className="font-mono tabular-nums"
                  required
                />
              </FormField>

              <FormField
                id={`hrd-title-${index}`}
                label="Nama Indikator KPI Umum"
                required
                className="sm:col-span-2 lg:col-span-3"
              >
                <TextInput
                  id={`hrd-title-${index}`}
                  value={item.title}
                  onChange={(event) => updateItem(index, { title: event.target.value })}
                  placeholder="Contoh: Kehadiran & Ketepatan Waktu Kerja"
                  required
                />
              </FormField>

              <FormField id={`hrd-unit-${index}`} label="Satuan" required>
                <TextInput
                  id={`hrd-unit-${index}`}
                  value={item.unit}
                  onChange={(event) => updateItem(index, { unit: event.target.value })}
                  placeholder="%, poin, kasus"
                  required
                />
              </FormField>

              <FormField id={`hrd-direction-${index}`} label="Arah Capaian" required>
                <SelectInput
                  id={`hrd-direction-${index}`}
                  value={item.direction}
                  onChange={(event) =>
                    updateItem(index, { direction: event.target.value as KpiDirection })
                  }
                >
                  <option value="higher-is-better">Semakin tinggi semakin baik</option>
                  <option value="lower-is-better">Semakin rendah semakin baik</option>
                </SelectInput>
              </FormField>

              <FormField id={`hrd-frequency-${index}`} label="Frekuensi" required>
                <SelectInput
                  id={`hrd-frequency-${index}`}
                  value={item.frequency}
                  onChange={(event) =>
                    updateItem(index, { frequency: event.target.value as KpiFrequency })
                  }
                >
                  <option value="daily">Harian</option>
                  <option value="weekly">Mingguan</option>
                  <option value="monthly">Bulanan</option>
                  <option value="quarterly">Triwulanan</option>
                  <option value="annual">Tahunan</option>
                </SelectInput>
              </FormField>

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  id={`hrd-target-${index}`}
                  label="Target Standar"
                  optionalText="opsional"
                >
                  <TextInput
                    id={`hrd-target-${index}`}
                    type="number"
                    min={0}
                    step="any"
                    value={item.suggestedTargetInput}
                    onChange={(event) =>
                      updateItem(index, { suggestedTargetInput: event.target.value })
                    }
                    className="tabular-nums"
                    placeholder="Kosong = diisi per periode"
                  />
                </FormField>

                <FormField id={`hrd-weight-${index}`} label="Bobot (%)" required>
                  <TextInput
                    id={`hrd-weight-${index}`}
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={item.weightInput}
                    onChange={(event) => updateItem(index, { weightInput: event.target.value })}
                    className="tabular-nums"
                    required
                  />
                </FormField>
              </div>

              <FormField
                id={`hrd-outcome-${index}`}
                label="Hasil yang Diharapkan"
                required
                className="sm:col-span-2"
              >
                <TextArea
                  id={`hrd-outcome-${index}`}
                  rows={2}
                  value={item.outcome}
                  onChange={(event) => updateItem(index, { outcome: event.target.value })}
                  required
                />
              </FormField>

              <FormField
                id={`hrd-formula-${index}`}
                label="Rumus / Metode Pengukuran"
                required
                className="sm:col-span-2"
              >
                <TextArea
                  id={`hrd-formula-${index}`}
                  rows={2}
                  value={item.formulaDescription}
                  onChange={(event) =>
                    updateItem(index, { formulaDescription: event.target.value })
                  }
                  required
                />
              </FormField>

              <FormField
                id={`hrd-source-${index}`}
                label="Sumber Data / Bukti"
                required
                className="sm:col-span-2 lg:col-span-4"
              >
                <TextInput
                  id={`hrd-source-${index}`}
                  value={item.dataSource}
                  onChange={(event) => updateItem(index, { dataSource: event.target.value })}
                  required
                />
              </FormField>
            </div>
          </div>
        ))}
        </div>
      </section>

      <BottomAction ariaLabel="Aksi Standar KPI Umum HRD">
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={saving}
            className="min-h-[44px]"
          >
            <span className="sm:hidden">Kembali</span>
            <span className="hidden sm:inline">Kembali ke Standar KPI</span>
          </Button>

          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={saving}
            className="min-h-[44px] flex-1 sm:flex-none"
          >
            <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Simpan KPI</span>
            <span className="hidden sm:inline">Simpan Standar KPI Umum HRD</span>
          </Button>
        </div>
      </BottomAction>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Kembalikan standar awal HRD?"
        description="Seluruh perubahan KPI Umum HRD yang tersimpan di perangkat ini akan diganti kembali dengan standar awal perusahaan."
        confirmLabel="Kembalikan Standar Awal"
        destructive
        loading={resetting}
        onConfirm={() => void handleConfirmResetDefaults()}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </form>
  );
}
